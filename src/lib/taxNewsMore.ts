import { unstable_cache } from "next/cache";
import { newsTargets, shiftDays } from "@/lib/taxNews";

// 홈 "세무 소식"의 추가 출처(2026-12-15 사용자 결정: 굵직한 것만).
// - 재정경제부 보도자료: 공공데이터포털 API(데이터셋 15162042, 공공누리 1유형) — 세제실 글과 세제·부동산 제목만.
// - 정부 입법예고: 국민참여입법센터 정보공개 API(입법예고 목록, OC=가입 ID @ 앞부분) — 세법 이름으로 시작하는 진행 중인 예고만.
// - 국회 본회의 통과: 열린국회정보 API(본회의 처리안건 법률안) — 세법 개정안 가결만.
// 키가 없거나 실패하면 그 칸만 빈다(throw → 화면에서 안내).

export interface MofePress {
  id: string;
  title: string;
  dept: string;
  date: string; // YYYY-MM-DD
  url: string;
}
export interface LegisNotice {
  id: string;
  title: string;
  ministry: string;
  start: string; // YYYY-MM-DD
  end: string;
  url: string;
}
export interface PassedBill {
  id: string;
  name: string; // 법 이름(예: 소득세법)
  title: string; // 의안명 전체
  date: string; // 본회의 처리일
  url: string;
}

const MOFE_LIST = "https://www.mofe.go.kr/nw/nes/nesdta.do?bbsId=MOSFBBS_000000000028&menuNo=4010100";
export const MOFE_LIST_URL = MOFE_LIST;
const mofeView = (id: string) =>
  `https://www.mofe.go.kr/nw/nes/detailNesDtaView.do?searchBbsId1=MOSFBBS_000000000028&searchNttId1=${encodeURIComponent(id)}&menuNo=4010100`;

const TAX_WORDS = /세제|세법|과세|세액|비과세|감면|부동산|주택|양도|상속|증여|종부세|종합부동산|부가가치세|소득세|법인세|관세|개별소비세|주세|세율|세금/;

const ymd8 = (d: string) => d.replace(/-/g, "");
const toYmd = (v: unknown) => {
  const m = String(v ?? "").match(/(\d{4})[.\-\/ ]*(\d{1,2})[.\-\/ ]*(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
};

async function getText(url: string): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15_000);
  try {
    const res = await fetch(url, { cache: "no-store", signal: ac.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    // 주소에 키가 들어 있으니 호스트·경로만 남긴다.
    const u = new URL(url);
    console.warn(`[tax-news] ${u.host}${u.pathname} 요청 실패:`, e instanceof Error ? e.message : e);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 재정경제부 API는 글 내용(contents) 안의 줄바꿈·탭을 이스케이프하지 않고 그대로 보내
 * JSON.parse가 실패한다(2026-12-15 실제 응답 확인). 문자열 안의 제어문자만 이스케이프하고,
 * 문자열 밖의 끝 쉼표(…,] / …,})는 지운다.
 */
const CLOSE_AHEAD = /\s*[\]}]/y;
function looseJson(text: string): string {
  let out = "";
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") {
        out += c + (text[i + 1] ?? "");
        i++;
      } else if (c === '"') {
        inStr = false;
        out += c;
      } else if (c < " ") {
        out += c === "\n" ? "\\n" : c === "\r" ? "\\r" : c === "\t" ? "\\t" : "";
      } else out += c;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === ",") {
      CLOSE_AHEAD.lastIndex = i + 1;
      if (!CLOSE_AHEAD.test(text)) out += c;
    } else out += c;
  }
  return out;
}

/** registDate는 "11/02/2026 00:00:00"(월/일/연) 꼴. 혹시 연-월-일로 오면 그대로 읽는다. */
function mofeDate(v: unknown): string {
  const s = String(v ?? "");
  const m = s.match(/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : toYmd(s);
}

/**
 * API itemId는 "0000079820"(10자리), 누리집 글 번호는 "MOSF_000000000079820"(15자리).
 * 0000079820 → MOSF_000000000079820 상세가 같은 글(2026.11.02 경제현안간담회, 종합정책과)인 것을 확인함.
 */
function mofeUrl(id: string): string {
  if (/^MOSF_/.test(id)) return mofeView(id);
  if (/^\d{1,15}$/.test(id)) return mofeView(`MOSF_${id.padStart(15, "0")}`);
  return MOFE_LIST;
}

/** JSON 안 어디에 있든 item 배열을 찾는다(응답 겉모양이 result/response 어느 쪽이어도). */
function findItems(v: unknown): Record<string, unknown>[] {
  if (!v || typeof v !== "object") return [];
  const o = v as Record<string, unknown>;
  if (o.items && typeof o.items === "object") {
    const it = (o.items as Record<string, unknown>).item ?? o.items;
    return (Array.isArray(it) ? it : [it]).filter((x) => x && typeof x === "object") as Record<string, unknown>[];
  }
  for (const k of Object.keys(o)) {
    const found = findItems(o[k]);
    if (found.length) return found;
  }
  return [];
}

export const getMofePress = unstable_cache(
  async (today: string): Promise<MofePress[]> => {
    const raw = (process.env.DATA_GO_KR_API_KEY ?? "").trim();
    if (!raw) throw new Error("DATA_GO_KR_API_KEY 없음");
    const key = raw.includes("%") ? decodeURIComponent(raw) : raw;
    const qs = new URLSearchParams({
      serviceKey: key,
      start_date: ymd8(shiftDays(today, -45)),
      end_date: ymd8(today),
      page_no: "1",
      page_unit: "100",
      result_type: "json",
    });
    const text = await getText(`https://apis.data.go.kr/1053000/brief/list?${qs}`);
    let json: unknown;
    try {
      json = JSON.parse(looseJson(text));
    } catch (e) {
      console.warn("[tax-news] 재정경제부 응답을 읽지 못함:", e instanceof Error ? e.message : e, text.slice(0, 120));
      throw new Error("재정경제부 응답을 읽지 못함(활용신청 승인 여부 확인)");
    }
    const items = findItems(json);
    if (!items.length) console.warn("[tax-news] 재정경제부 목록 0건:", text.slice(0, 300));
    return items
      .map((i) => {
        const id = String(i.itemId ?? "").trim();
        return {
          id,
          title: String(i.title ?? "").replace(/\s+/g, " ").trim(),
          dept: String(i.deptName ?? "").trim(),
          division: String(i.divisionName ?? "").trim(),
          date: mofeDate(i.registDate),
          url: mofeUrl(id),
        };
      })
      .filter((p) => p.title && p.date && (p.division.includes("세제") || TAX_WORDS.test(p.title)))
      .map((p) => ({ id: p.id, title: p.title, dept: p.dept, date: p.date, url: p.url }))
      .sort((a, b) => b.date.localeCompare(a.date));
  },
  ["tax-news", "mofe-press", "v3"],
  { revalidate: 3600 },
);

/** 세법 이름 목록(법·시행령·시행규칙). 입법예고명·의안명이 이 이름으로 시작하면 세법으로 본다. */
function taxNames(): string[] {
  return [...new Set(newsTargets().map((t) => t.name))].sort((a, b) => b.length - a.length);
}
const startsWithTaxName = (title: string, names: string[]) => {
  const t = title.replace(/\s+/g, "");
  return names.find((n) => t.startsWith(n.replace(/\s+/g, "")));
};

const xmlField = (rec: string, tag: string) => {
  const m = rec.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`));
  return m ? m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim() : "";
};

export const getLegisNotices = unstable_cache(
  async (): Promise<LegisNotice[]> => {
    const oc = (process.env.LAWMAKING_OC ?? "").trim();
    if (!oc) throw new Error("LAWMAKING_OC 없음");
    const xml = await getText(`https://opinion.lawmaking.go.kr/rest/ogLmPp.xml?${new URLSearchParams({ OC: oc, diff: "0" })}`);
    if (/<retMsg>\s*\d+\s*<\/retMsg>/.test(xml) && !xml.includes("<ogLmPpSeq>")) {
      console.warn("[tax-news] 입법예고 API 거절:", xml.slice(0, 200));
      throw new Error("입법예고 API 인증 실패");
    }
    const names = taxNames();
    return xml
      .split("<ogLmPpSeq>")
      .slice(1)
      .map((chunk) => {
        const rec = "<ogLmPpSeq>" + chunk;
        const id = xmlField(rec, "ogLmPpSeq");
        return {
          id,
          title: xmlField(rec, "lsNm"),
          ministry: xmlField(rec, "asndOfiNm"),
          start: toYmd(xmlField(rec, "stYd")),
          end: toYmd(xmlField(rec, "edYd")),
          url: `https://opinion.lawmaking.go.kr/gcom/ogLmPp/${id}`,
        };
      })
      .filter((n) => n.id && n.title && startsWithTaxName(n.title, names))
      .sort((a, b) => a.end.localeCompare(b.end));
  },
  ["tax-news", "legis-notices", "v2"],
  { revalidate: 3600 },
);

// 제22대 국회(임기 2028.5.29까지). 다음 국회가 열리면 23으로 바꾼다.
const ASSEMBLY_AGE = "22";

export const getPassedBills = unstable_cache(
  async (today: string, days: number): Promise<PassedBill[]> => {
    const key = (process.env.ASSEMBLY_API_KEY ?? "").trim();
    if (!key) throw new Error("ASSEMBLY_API_KEY 없음");
    const qs = new URLSearchParams({ KEY: key, Type: "json", pIndex: "1", pSize: "300", AGE: ASSEMBLY_AGE });
    const json = JSON.parse(await getText(`https://open.assembly.go.kr/portal/openapi/nwbpacrgavhjryiph?${qs}`)) as Record<string, unknown>;
    const box = json.nwbpacrgavhjryiph as { row?: Record<string, unknown>[] }[] | undefined;
    const rows = box?.find((b) => Array.isArray(b.row))?.row ?? [];
    const lawNames = [...new Set(newsTargets().filter((t) => !/시행령|시행규칙/.test(t.name)).map((t) => t.name))].sort((a, b) => b.length - a.length);
    const from = shiftDays(today, -days);
    return rows
      .map((r) => {
        const title = String(r.BILL_NM ?? "").trim();
        return {
          id: String(r.BILL_ID ?? r.BILL_NO ?? title),
          title,
          name: startsWithTaxName(title, lawNames) ?? "",
          date: toYmd(r.RGS_PROC_DT),
          result: String(r.PROC_RESULT_CD ?? ""),
          url: String(r.LINK_URL ?? "").replace(/^http:/, "https:"),
        };
      })
      .filter((b) => b.name && b.date >= from && b.result.includes("가결"))
      .map((b) => ({ id: b.id, title: b.title, name: b.name, date: b.date, url: b.url }))
      .sort((a, b) => b.date.localeCompare(a.date));
  },
  ["tax-news", "passed-bills", "v1"],
  { revalidate: 21600 },
);
