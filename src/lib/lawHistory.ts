import "server-only";
import { lawSearch, lawService, parseLawDocument, type LawArticle } from "./lawGoKr";
import { inLane } from "@/lib/drfQueue";
import { later, readStored, writeStored } from "./lawStore";

// 조문 연혁: 조문 하나의 개정 이력 목록과, 그 조문의 과거 판 본문.
//
// 국가법령정보센터 Open API (2026-12-14 사용자 노트북에서 실호출로 확인):
// - 조문 개정 이력: lawSearch.do?target=lsJoHstInf&ID=<법령ID>&JO=<6자리>&fromRegDt=19480101&toRegDt=20991231&display=100&page=N
//   → { LawSearch: { totalCnt, law: [{ 법령정보: {법령일련번호, 시행일자, 공포일자, 공포번호, 제개정구분명, …}, 조문정보: "" | { jo: {…} } }] } }
//   법령의 모든 판이 한 줄씩 오고(소득세법 172판), 그 조문이 바뀐 판만 조문정보가 채워져 있다(제89조 30판).
//   100줄에 약 65KB·2초라 화면에서 바로 부르지 않고 서버가 바뀐 판만 추려(수 KB) 저장해 둔다.
// - 과거 판 조문: lawService.do?target=eflaw&MST=<법령일련번호>&efYd=<시행일자>&JO=<6자리> → 조문 하나(4~9KB, 0.3~1.5초).
//   ID+efYd 로는 빈 객체({})가 온다. MST 로만 된다.
// - 법령 전문(target=law)은 소득세법 1.3MB라 연혁에는 쓰지 않는다.

/** 법제처 조문 개정 이력 한 줄 (개정 하나). */
export interface Amendment {
  /** 법령일련번호 (공포본 하나) */
  mst: string;
  /** 그 공포본의 시행일 YYYYMMDD */
  efYd: string;
  /** 이 조문의 시행일 YYYYMMDD (공포본 시행일과 다를 수 있음: 분리 시행) */
  joEfYd: string;
  promulgatedAt: string; // YYYYMMDD
  promulgationNo: string; // "33"
  /** 제개정구분명: 제정·일부개정·전부개정·타법개정 … */
  amendType: string;
  /** 변경사유: 조문변경·전부개정·신설·삭제 … */
  reason: string;
}

/**
 * 화면의 "판" 하나 = 조문이 바뀐 시행일 하나.
 * 법제처 조문 본문 조회(eflaw)는 어느 공포본으로 부르든 그 날짜에 시행 중인 조문을 돌려준다(2026-12-14 실호출:
 * 소득세법 제89조 2009.1.30. 공포·2022.1.1. 시행 판의 본문이 2021.12.8. 개정까지 반영한 2022.1.1. 본문과 같음).
 * 그래서 공포본마다 따로 보이면 같은 날 시행된 개정끼리 "바뀐 곳 없음"으로 보인다. 같은 시행일의 개정은 한 판으로 묶는다.
 */
export interface HistoryEntry extends Amendment {
  /** 이 시행일에 함께 시행된 개정들 (공포 순). 대표(위 필드)는 가장 늦게 공포된 것. */
  amends: Amendment[];
  /** 전부개정(폐지제정) 포함 여부: 조문 체계를 새로 짜서 직전 판과 비교하지 않는다. */
  whole: boolean;
}

export interface ArticleHistory {
  lawId: string;
  lawName: string;
  jo: string;
  entries: HistoryEntry[]; // 조문 시행일 순: 오래된 판 → 최근 판
}

type Raw = Record<string, unknown>;
const DAY = 24 * 60 * 60 * 1000;

function asArray<T>(v: T | T[] | null | undefined): T[] {
  if (v === null || v === undefined || (v as unknown) === "") return [];
  return Array.isArray(v) ? v : [v];
}
const str = (v: unknown) => String(v ?? "").trim();

/** 앵커(a89, a89-2) → 조문 번호 6자리(008900, 008902) */
export function joCode(anchor: string): string | null {
  const m = anchor.match(/^a(\d{1,4})(?:-(\d{1,2}))?$/);
  if (!m) return null;
  return m[1].padStart(4, "0") + (m[2] ?? "0").padStart(2, "0");
}

/** lsJoHstInf 응답 한 쪽에서 그 조문이 바뀐 판만 뽑는다. */
export function parseHistoryPage(json: unknown, jo: string): { total: number; name: string; entries: Amendment[] } {
  const root = ((json as Raw)?.["LawSearch"] ?? {}) as Raw;
  const out: Amendment[] = [];
  let name = "";
  for (const law of asArray(root["law"] as Raw | Raw[])) {
    const info = (law["법령정보"] ?? {}) as Raw;
    name ||= str(info["법령명한글"]);
    const joInfo = law["조문정보"];
    if (!joInfo || typeof joInfo !== "object") continue;
    for (const j of asArray((joInfo as Raw)["jo"] as Raw | Raw[])) {
      if (str(j["조문번호"]) && str(j["조문번호"]) !== jo) continue;
      out.push({
        mst: str(info["법령일련번호"]),
        efYd: str(info["시행일자"]),
        joEfYd: str(j["조문시행일"]) || str(info["시행일자"]),
        promulgatedAt: str(info["공포일자"]),
        promulgationNo: str(info["공포번호"]).replace(/^0+/, ""),
        amendType: str(info["제개정구분명"]),
        reason: str(j["변경사유"]),
      });
    }
  }
  return { total: parseInt(str(root["totalCnt"]), 10) || 0, name, entries: out };
}

/** 개정 이력을 조문 시행일별 판으로 묶는다. */
export function tidyEntries(rows: Amendment[]): HistoryEntry[] {
  const byDate = new Map<string, Amendment[]>();
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.mst || !/^\d{8}$/.test(r.joEfYd)) continue;
    const k = `${r.mst}:${r.joEfYd}`;
    if (seen.has(k)) continue;
    seen.add(k);
    byDate.set(r.joEfYd, [...(byDate.get(r.joEfYd) ?? []), r]);
  }
  const isWhole = (a: Amendment) => /전부개정|폐지제정/.test(a.amendType) || a.reason === "전부개정";
  return [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, list]) => {
      const amends = [...list].sort((a, b) => a.promulgatedAt.localeCompare(b.promulgatedAt) || Number(a.mst) - Number(b.mst));
      return { ...amends[amends.length - 1], amends, whole: amends.some(isWhole) };
    });
}

const PER_PAGE = 100;
const MAX_PAGES = 10;

async function fetchHistory(lawId: string, jo: string): Promise<ArticleHistory> {
  const page = (n: number) =>
    lawSearch({ target: "lsJoHstInf", ID: lawId, JO: jo, fromRegDt: "19480101", toRegDt: "20991231", display: PER_PAGE, page: n });
  // 한 쪽에 약 2초라 1·2쪽은 같이 부른다(세법은 대개 100~200판: 소득세법 172판). 그보다 많으면 나머지를 이어서 부른다.
  const [first, second] = await Promise.all([page(1), page(2)].map((p) => p.then((j) => parseHistoryPage(j, jo))));
  const pages = Math.min(MAX_PAGES, Math.ceil(first.total / PER_PAGE));
  const more = await Promise.all(Array.from({ length: Math.max(0, pages - 2) }, (_, i) => page(i + 3).then((j) => parseHistoryPage(j, jo))));
  const rest = pages >= 2 ? [second, ...more] : [];
  return {
    lawId,
    lawName: first.name || rest.find((r) => r.name)?.name || "",
    jo,
    entries: tidyEntries([first, ...rest].flatMap((r) => r.entries)),
  };
}

/** 조문 개정 이력 (저장소 → 법제처. 저장된 지 하루 지나면 뒤에서 새로 받는다). */
export async function getArticleHistory(lawId: string, jo: string): Promise<ArticleHistory> {
  const key = `hist2/${lawId}/${jo}`; // hist2: 시행일별로 묶은 형식
  const stored = await readStored<ArticleHistory>(key);
  if (stored) {
    if (Date.now() - stored.savedAt > DAY) later(async () => writeStored(key, await inLane("refresh", () => fetchHistory(lawId, jo))));
    return stored.value;
  }
  const value = await fetchHistory(lawId, jo);
  later(() => writeStored(key, value));
  return value;
}

async function fetchArticleAt(mst: string, efYd: string, jo: string): Promise<LawArticle | null> {
  const json = await lawService({ target: "eflaw", MST: mst, efYd, JO: jo });
  if (!json || typeof json !== "object" || !(json as Raw)["법령"]) return null;
  const doc = parseLawDocument(json, "");
  const no = parseInt(jo.slice(0, 4), 10);
  const br = parseInt(jo.slice(4), 10);
  const anchor = `a${no}${br ? `-${br}` : ""}`;
  return doc.items.find((i): i is LawArticle => i.kind === "article" && i.anchor === anchor) ?? null;
}

/**
 * 과거 판의 조문 하나. 지난 판은 바뀌지 않으므로 한 번 받으면 저장해 두고 다시 받지 않는다.
 * 조문 시행일이 판 시행일보다 늦은 판(분리 시행)은 판 시행일로 부르면 바뀌기 전 조문이 온다
 * (2026-12-14 실호출: 법인세법 제55조 MST 267551 판 시행 2025.1.1.·조문 시행 2026.1.1., 소득세법 제104조 MST 258015).
 * 그래서 조문 시행일로 먼저 부르고, 그 날짜의 판이 없으면 판 시행일로 부른다.
 */
export async function getArticleAt(mst: string, joEfYd: string, jo: string, efYd?: string): Promise<LawArticle | null> {
  const key = `hist-art/${mst}/${joEfYd}/${jo}`;
  const stored = await readStored<LawArticle | null>(key);
  if (stored) return stored.value;
  let value = await fetchArticleAt(mst, joEfYd, jo).catch(() => null);
  if (!value && efYd && efYd !== joEfYd) value = await fetchArticleAt(mst, efYd, jo);
  if (value) {
    const v = value;
    later(() => writeStored(key, v));
  }
  return value;
}
