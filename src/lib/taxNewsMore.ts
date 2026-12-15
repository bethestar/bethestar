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
 * 재정경제부 API의 JSON은 글 내용(contents) 안의 줄바꿈·큰따옴표를 이스케이프하지 않고 보내
 * JSON.parse가 실패한다(2026-12-15 실제 응답 확인). 그래서 한 줄짜리 필드만 줄 단위로 읽는다.
 * 응답은 필드마다 한 줄씩 들여쓴 꼴: \t\t\t\t"title" : "…",
 */
const MOFE_FIELDS = ["itemId", "registDate", "divisionName", "deptName", "title"] as const;
function mofeRecords(text: string): Record<(typeof MOFE_FIELDS)[number], string>[] {
  return text
    .split(/\r?\n[ \t]*"itemId"[ \t]*:/)
    .slice(1)
    .map((chunk) => {
      const rec = '"itemId" :' + chunk;
      const get = (f: string) => {
        const m = rec.match(new RegExp(`^[ \\t]*"${f}"[ \\t]*:[ \\t]*"(.*)"[ \\t]*,?[ \\t]*\\r?$`, "m"));
        return m ? m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\") : "";
      };
      return Object.fromEntries(MOFE_FIELDS.map((f) => [f, get(f)])) as Record<(typeof MOFE_FIELDS)[number], string>;
    });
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

export const getMofePress = unstable_cache(
  async (today: string): Promise<MofePress[]> => {
    const raw = (process.env.DATA_GO_KR_API_KEY ?? "").trim();
    if (!raw) throw new Error("DATA_GO_KR_API_KEY 없음");
    const key = raw.includes("%") ? decodeURIComponent(raw) : raw;
    const page = (n: number) =>
      getText(
        `https://apis.data.go.kr/1053000/brief/list?${new URLSearchParams({
          serviceKey: key,
          start_date: ymd8(shiftDays(today, -45)),
          end_date: ymd8(today),
          page_no: String(n),
          page_unit: "100",
          result_type: "json",
        })}`,
      );
    const text = await page(1);
    // 첫 쪽이 옛 글부터 오는 경우(11/02부터 온 것 확인)가 있어, 100건이 넘으면 마지막 쪽도 읽는다.
    const total = Number(text.match(/"totalCnt"\s*:\s*"?(\d+)/)?.[1] ?? 0);
    const last = Math.ceil(total / 100);
    const items = [...mofeRecords(text), ...(last > 1 ? mofeRecords(await page(last)) : [])];
    if (!items.length) console.warn("[tax-news] 재정경제부 목록 0건:", text.slice(0, 200));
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
  ["tax-news", "mofe-press", "v4"],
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

/**
 * 입법예고 Open API(ogLmPp.xml)는 신청서에 서버 IP를 꼭 등록해야 해서(2026-12-15 신청 화면 확인)
 * IP가 바뀌는 Vercel에서는 못 쓴다. 대신 로그인 없이 열리는 공개 목록 화면에서 제목·부처·기간만 읽는다.
 * 기본값이 "의견 접수 끝난 것 제외"라 진행 중인 것만 나온다.
 *  - 재정경제부(1053000): 국세 법령 전부 → 이름으로 거른다
 *  - 행정안전부(1741000): 지방세 법령만 lsNm=지방세로 검색
 */
const LEGIS_LIST = "https://opinion.lawmaking.go.kr/gcom/ogLmPp";
const LEGIS_QUERIES: Record<string, string>[] = [
  { cptOfiOrgCd: "1053000" },
  { cptOfiOrgCd: "1741000", lsNm: "지방세" },
];
const stripTags = (h: string) =>
  h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&middot;/g, "·").replace(/\s+/g, " ").trim();
const cell = (row: string, th: string) => row.match(new RegExp(`data-th="${th}"[^>]*>([\\s\\S]*?)</td>`))?.[1] ?? "";

export function parseLegisList(html: string): LegisNotice[] {
  const body = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
  return body
    .split(/<tr[\s>]/)
    .slice(1)
    .map((row) => {
      const id = row.match(/href="\/gcom\/ogLmPp\/(\d+)/)?.[1] ?? "";
      const title = stripTags(cell(row, "법령 제명").match(/<a[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? "").replace(/\s*입법예고\s*$/, "");
      const ministry = stripTags(cell(row, "소관부처 \\(법령종류\\)").match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? "");
      const dates = [...stripTags(cell(row, "입법의견 접수기간")).matchAll(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/g)].map(
        (m) => `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`,
      );
      return { id, title, ministry, start: dates[0] ?? "", end: dates[1] ?? "", url: `${LEGIS_LIST}/${id}` };
    })
    .filter((n) => n.id && n.title);
}

export const getLegisNotices = unstable_cache(
  async (): Promise<LegisNotice[]> => {
    const pages = await Promise.all(
      LEGIS_QUERIES.map((q) => getText(`${LEGIS_LIST}?${new URLSearchParams({ ...q, isOgYn: "Y", opYn: "Y" })}`)),
    );
    const names = taxNames();
    const seen = new Set<string>();
    const list = pages
      .flatMap(parseLegisList)
      .filter((n) => !seen.has(n.id) && seen.add(n.id) && startsWithTaxName(n.title, names))
      .sort((a, b) => a.end.localeCompare(b.end));
    if (!pages.some((h) => h.includes("<tbody"))) console.warn("[tax-news] 입법예고 목록 화면 모양이 바뀜");
    return list;
  },
  ["tax-news", "legis-notices", "v3"],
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
