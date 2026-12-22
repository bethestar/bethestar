import "server-only";
import { parsePnu } from "./pnu";

/**
 * 국토교통부 아파트 매매 실거래가 상세 자료 (공공데이터포털 15126468).
 * https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev
 * 요청: serviceKey, LAWD_CD(법정동코드 앞 5자리 = 시군구), DEAL_YMD(계약년월 6자리), pageNo, numOfRows.
 * 응답(XML) 항목 중 쓰는 것: umdCd(법정동 뒤 5자리)·bonbun·bubun(지번), aptNm, aptDong(소유권 이전등기 된 건만 공개),
 * excluUseAr(전용면적), dealYear·dealMonth·dealDay(계약일), dealAmount(만원, 쉼표), floor, cdealType(해제 여부, "O").
 * 호는 공개 항목에 없다. 항목 이름은 공개 라이브러리(PublicDataReader)의 목록으로 확인했고, 실제 응답으로 다시 확인해야 한다.
 */
const KEY = (process.env.DATA_GO_KR_API_KEY ?? "").trim();
const URL_BASE = "https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev";
export const aptTradesConfigured = Boolean(KEY);

export interface AptTrade {
  /** 계약일 YYYY-MM-DD */
  date: string;
  complex: string;
  dong: string;
  floor: string;
  area: number | null;
  /** 거래금액(원) */
  amount: number | null;
}

type Item = Record<string, string>;

/** <item>…</item> 안의 <tag>값</tag> 들을 읽는다(속성·중첩 없는 단순한 응답). */
function parseItems(xml: string): Item[] {
  const out: Item[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it: Item = {};
    for (const f of m[1].matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)) it[f[1]] = f[2].replace(/<!\[CDATA\[|\]\]>/g, "").trim();
    out.push(it);
  }
  return out;
}

async function month(lawd: string, ym: string): Promise<Item[]> {
  const out: Item[] = [];
  for (let page = 1; page <= 10; page++) {
    const sp = new URLSearchParams({ serviceKey: KEY, LAWD_CD: lawd, DEAL_YMD: ym, pageNo: String(page), numOfRows: "1000" });
    // 지난 달 자료는 거의 바뀌지 않지만 신고 기한(계약 후 30일) 안의 늦은 신고·해제가 있어 하루마다 새로 받는다
    const res = await fetch(`${URL_BASE}?${sp}`, { next: { revalidate: 60 * 60 * 24 } } as RequestInit);
    const text = await res.text();
    const code = /<resultCode>([^<]*)</.exec(text)?.[1] ?? "";
    if (!res.ok || (code && code !== "00" && code !== "000")) {
      const msg = /<resultMsg>([^<]*)</.exec(text)?.[1] ?? /<returnAuthMsg>([^<]*)</.exec(text)?.[1] ?? "";
      throw new Error(`실거래가 응답 오류 ${res.status}${msg ? ` (${msg})` : ""}`);
    }
    const items = parseItems(text);
    out.push(...items);
    const total = Number(/<totalCount>(\d+)</.exec(text)?.[1] ?? 0);
    if (out.length >= total || items.length === 0) break;
  }
  return out;
}

/**
 * 계약일이 from~to(YYYY-MM-DD, 둘 다 포함)인 거래 중 이 필지(지번이 같은 단지)의 매매. 해제된 거래는 뺀다. 최근 계약이 위.
 * 기간은 최대 24개월(그보다 길면 to 쪽 24개월만).
 */
export async function getAptTrades(pnu: string, from: string, to: string, name = ""): Promise<AptTrade[]> {
  const p = parsePnu(pnu);
  let y = Number(to.slice(0, 4));
  let m = Number(to.slice(5, 7));
  const stop = from.slice(0, 7).replace("-", "");
  const yms: string[] = [];
  while (yms.length < 24) {
    const ym = `${y}${String(m).padStart(2, "0")}`;
    yms.push(ym);
    if (ym <= stop) break;
    if (--m === 0) {
      m = 12;
      y--;
    }
  }
  const all = (await Promise.all(yms.map((ym) => month(p.sigunguCd, ym)))).flat();
  const inDong = all.filter((r) => r.umdCd === p.bjdongCd);
  let mine = inDong.filter((r) => Number(r.bonbun) === p.bun && Number(r.bubun || 0) === p.ji);
  // 실거래가에 적힌 단지 지번이 이 필지와 다르면(여러 필지 단지) 같은 법정동의 같은 단지명으로 찾는다
  const key = name.replace(/\s+/g, "");
  if (!mine.length && key) mine = inDong.filter((r) => (r.aptNm ?? "").replace(/\s+/g, "") === key);
  const num = (v: string | undefined) => {
    const x = Number((v ?? "").replace(/,/g, ""));
    return v && Number.isFinite(x) ? x : null;
  };
  return mine
    .filter((r) => (r.cdealType ?? "").trim() === "")
    .map((r) => {
      const amt = num(r.dealAmount);
      return {
        date: `${r.dealYear}-${String(r.dealMonth).padStart(2, "0")}-${String(r.dealDay).padStart(2, "0")}`,
        complex: r.aptNm ?? "",
        dong: r.aptDong ?? "",
        floor: r.floor ?? "",
        area: num(r.excluUseAr),
        amount: amt === null ? null : amt * 10000,
      };
    })
    .filter((t) => t.date >= from && t.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** 날짜(YYYY-MM-DD)에 개월 수를 더한다. 그 달에 같은 날이 없으면 말일. */
export function addMonths(date: string, n: number): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + n;
  const d = Number(date.slice(8, 10));
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
