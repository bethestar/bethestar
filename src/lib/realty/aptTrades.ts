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
/**
 * 국토교통부 연립다세대 매매 실거래가 자료 (공공데이터포털, RTMSDataSvcRHTrade). 요청 변수는 아파트와 같다.
 * 응답에 umdCd·bonbun·bubun이 있는지 확인하지 못해 umdNm(법정동 이름)·jibun("316-1")으로 맞춘다.
 * 항목 이름(mhouseNm 단지명, houseType 연립/다세대, landAr 대지권면적)은 PublicDataReader 1.1.1 목록 기준. 주소는 data.go.kr 15126467 명세(RTMSDataSvcRHTrade2, 2026-12-23 확인).
 */
const RH_TRADE = "https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2";
/**
 * 국토교통부 아파트 전월세 실거래가 자료 (공공데이터포털 15126474, RTMSDataSvcAptRent).
 * 항목(PublicDataReader 1.1.1 목록): umdNm, aptNm, jibun, excluUseAr, dealYear·dealMonth·dealDay, deposit(만원), monthlyRent(만원),
 * floor, contractTerm(계약기간), contractType(신규/갱신), useRRRight(갱신요구권 사용), preDeposit·preMonthlyRent(종전 계약).
 */
const APT_RENT = "https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent";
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
  /** 주택 유형: 아파트·연립·다세대 */
  type: string;
}

export interface AptRent {
  date: string;
  complex: string;
  floor: string;
  area: number | null;
  /** 보증금(원) */
  deposit: number | null;
  /** 월세(원), 전세는 0 */
  monthly: number | null;
  /** 신규·갱신 */
  contract: string;
  /** 계약기간(원문 그대로, 예: 26.01~28.01) */
  term: string;
  /** 갱신요구권 사용 */
  renewRight: boolean;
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

async function month(lawd: string, ym: string, base = URL_BASE): Promise<Item[]> {
  const out: Item[] = [];
  for (let page = 1; page <= 10; page++) {
    const sp = new URLSearchParams({ serviceKey: KEY, LAWD_CD: lawd, DEAL_YMD: ym, pageNo: String(page), numOfRows: "1000" });
    // 지난 달 자료는 거의 바뀌지 않지만 신고 기한(계약 후 30일) 안의 늦은 신고·해제가 있어 하루마다 새로 받는다
    const res = await fetch(`${base}?${sp}`, { next: { revalidate: 60 * 60 * 24 } } as RequestInit);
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

/** to에서 거꾸로 from이 든 달까지 계약년월(YYYYMM) 목록, 최대 24개월. */
function monthsBack(from: string, to: string): string[] {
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
  return yms;
}

const num = (v: string | undefined) => {
  const x = Number((v ?? "").replace(/,/g, ""));
  return v && v.trim() !== "" && Number.isFinite(x) ? x : null;
};
const dateOf = (r: Item) => `${r.dealYear}-${String(r.dealMonth).padStart(2, "0")}-${String(r.dealDay).padStart(2, "0")}`;
const squash = (v: string | undefined) => (v ?? "").replace(/\s+/g, "");

/**
 * 법정동 이름·지번으로 이 필지의 거래를 고른다(umdCd가 없는 자료용).
 * ld: 브이월드 법정동 이름(예: "서울특별시 강남구 대치동"). 실거래가 umdNm("대치동", 리 지역은 "○○읍 ○○리"일 수 있음)이 그 끝과 같으면 같은 동으로 본다.
 * 지번이 맞는 거래가 없으면 같은 동의 같은 단지명으로 찾는다(여러 필지 단지).
 */
function pickByName(rows: Item[], pnu: string, ld: string, name: string, nameField: string): Item[] {
  const p = parsePnu(pnu);
  // 낱말 단위로 끝을 맞춘다("신대치동"이 "대치동"으로 잡히지 않게)
  const ldWords = ld.trim().split(/\s+/).filter(Boolean);
  const sameDong = (umd: string | undefined) => {
    const w = (umd ?? "").trim().split(/\s+/).filter(Boolean);
    return w.length > 0 && w.length <= ldWords.length && w.every((x, i) => x === ldWords[ldWords.length - w.length + i]);
  };
  const inDong = rows.filter((r) => sameDong(r.umdNm));
  const lot = `${p.bun}${p.ji ? `-${p.ji}` : ""}`;
  const mine = p.mountain ? [] : inDong.filter((r) => squash(r.jibun) === lot);
  const key = squash(name);
  return mine.length || !key ? mine : inDong.filter((r) => squash(r[nameField]) === key);
}

/**
 * 계약일이 from~to(YYYY-MM-DD, 둘 다 포함)인 거래 중 이 필지(지번이 같은 단지)의 매매. 해제된 거래는 뺀다. 최근 계약이 위.
 * 아파트와 연립다세대 매매를 함께 받아 합친다(공동주택가격 화면은 둘 다 나오므로). 기간은 최대 24개월.
 */
export async function getAptTrades(pnu: string, from: string, to: string, name = "", ld = ""): Promise<{ data: AptTrade[]; warning?: string }> {
  const p = parsePnu(pnu);
  const yms = monthsBack(from, to);
  const [apt, rh] = await Promise.all([
    Promise.all(yms.map((ym) => month(p.sigunguCd, ym))).then((x) => x.flat()),
    // 연립다세대는 동 이름이 있어야 고를 수 있다. 연립다세대 쪽만 실패하면 아파트 결과는 보이고 실패 안내를 단다(0건으로 보이지 않게).
    ld
      ? Promise.all(yms.map((ym) => month(p.sigunguCd, ym, RH_TRADE)))
          .then((x) => x.flat())
          .catch((e: unknown) => (e instanceof Error ? e : new Error("조회 실패")))
      : Promise.resolve([] as Item[]),
  ]);
  const rhRows = rh instanceof Error ? [] : rh;
  const inDong = apt.filter((r) => r.umdCd === p.bjdongCd);
  let mine = inDong.filter((r) => Number(r.bonbun) === p.bun && Number(r.bubun || 0) === p.ji);
  // 실거래가에 적힌 단지 지번이 이 필지와 다르면(여러 필지 단지) 같은 법정동의 같은 단지명으로 찾는다
  const key = squash(name);
  if (!mine.length && key) mine = inDong.filter((r) => squash(r.aptNm) === key);
  const rhMine = pickByName(rhRows, pnu, ld, name, "mhouseNm");
  const out = (r: Item, complex: string, type: string): AptTrade => {
    const amt = num(r.dealAmount);
    return { date: dateOf(r), complex, dong: r.aptDong ?? "", floor: r.floor ?? "", area: num(r.excluUseAr), amount: amt === null ? null : amt * 10000, type };
  };
  const data = [
    ...mine.filter((r) => (r.cdealType ?? "").trim() === "").map((r) => out(r, r.aptNm ?? "", "아파트")),
    ...rhMine.filter((r) => (r.cdealType ?? "").trim() === "").map((r) => out(r, r.mhouseNm ?? "", (r.houseType ?? "").trim() || "연립다세대")),
  ]
    .filter((t) => t.date >= from && t.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date));
  return rh instanceof Error ? { data, warning: `연립다세대 매매는 불러오지 못했습니다. ${rh.message}` } : { data };
}

/** 이 필지(단지)의 아파트 전월세 신고. 최근 계약이 위. ld가 없으면 고를 수 없어 빈 목록. */
export async function getAptRents(pnu: string, from: string, to: string, name = "", ld = ""): Promise<AptRent[]> {
  if (!ld) return [];
  const p = parsePnu(pnu);
  const rows = (await Promise.all(monthsBack(from, to).map((ym) => month(p.sigunguCd, ym, APT_RENT)))).flat();
  const man = (v: string | undefined) => {
    const x = num(v);
    return x === null ? null : x * 10000;
  };
  return pickByName(rows, pnu, ld, name, "aptNm")
    .map((r) => ({
      date: dateOf(r),
      complex: r.aptNm ?? "",
      floor: r.floor ?? "",
      area: num(r.excluUseAr),
      deposit: man(r.deposit),
      monthly: man(r.monthlyRent),
      contract: (r.contractType ?? "").trim(),
      term: (r.contractTerm ?? "").trim(),
      renewRight: (r.useRRRight ?? "").trim() === "사용",
    }))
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
