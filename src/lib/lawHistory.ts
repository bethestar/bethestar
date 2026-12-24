import "server-only";
import { getLawDocument, lawSearch, lawService, parseLawDocument, type LawArticle } from "./lawGoKr";
import { inLane } from "@/lib/drfQueue";
import { docAt, koreaYmd } from "./lawChanges";
import { FIX_AFTER, fixEntries, type Promulgation } from "./lawHistoryFix";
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
// - 조문 개정 이력은 시행이 미뤄진 조문에 옛 공포본만 주고 최근 공포본을 빠뜨린다 → lawHistoryFix.ts 가 본문의 개정 표시와 부칙으로 바로잡는다.
//   그때 쓰는 공포본 목록은 lawSearch.do?target=eflaw&query=<법령명>&efYd=<기간> (공포본×시행일 한 줄씩), 부칙은 그 시행일의 법령 전문에 있다.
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
  /** 공포본을 부칙과 맞추지 못한 채 법제처 값 그대로 준 응답 (저장하지 않고 다음에 다시 맞춘다) */
  unchecked?: true;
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
export function parseHistoryPage(json: unknown, jo: string): { total: number; names: { name: string; efYd: string }[]; entries: Amendment[] } {
  const root = ((json as Raw)?.["LawSearch"] ?? {}) as Raw;
  const out: Amendment[] = [];
  const names: { name: string; efYd: string }[] = [];
  for (const law of asArray(root["law"] as Raw | Raw[])) {
    const info = (law["법령정보"] ?? {}) as Raw;
    if (str(info["법령명한글"])) names.push({ name: str(info["법령명한글"]), efYd: str(info["시행일자"]) });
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
  return { total: parseInt(str(root["totalCnt"]), 10) || 0, names, entries: out };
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
  const all = [first, ...(pages >= 2 ? [second, ...more] : [])];
  const entries = tidyEntries(all.flatMap((r) => r.entries));
  // 이름은 오늘 시행 중인 판의 것으로 (목록은 옛 판부터 와서 첫 이름은 "조세감면규제법" 같은 옛 이름일 수 있다)
  const today = koreaYmd();
  const names = all.flatMap((r) => r.names).sort((a, b) => a.efYd.localeCompare(b.efYd));
  const lawName = (names.filter((n) => n.efYd <= today).at(-1) ?? names[0])?.name ?? "";
  const base = { lawId, lawName, jo };
  if (!entries.length || !lawName) return { ...base, entries };
  try {
    // 앞으로 이름이 바뀌는 법령은 새 이름으로도 찾는다
    const query = [...new Set([lawName, ...names.filter((n) => n.efYd > today).map((n) => n.name)])];
    const known = await laterPromulgations(lawId, query);
    const fixed = await fixEntries(entries, {
      anchor: anchorOf(jo),
      lawNames: [...new Set(names.map((n) => n.name))],
      later: known.proms,
      promsOn: (date) => searchPromulgations(lawId, query, date, date),
      addenda: (proms) => addendaOf(lawId, proms, known.addenda),
      bodyAt: (a) => getArticleAt(a.mst, a.joEfYd, jo, a.efYd),
    });
    return { ...base, entries: fixed };
  } catch (err) {
    console.error("[lawHistory] fix failed:", lawId, jo, err instanceof Error ? err.message : "error");
    return { ...base, entries, unchecked: true };
  }
}

/** 6자리 조문 번호(008902) → 앵커(a89-2) */
function anchorOf(jo: string): string {
  const br = parseInt(jo.slice(4), 10);
  return `a${parseInt(jo.slice(0, 4), 10)}${br ? `-${br}` : ""}`;
}

/** 기간 안에 시행되는 이 법령의 공포본 (공포본×시행일 한 줄씩, 시행일·공포 순) */
async function searchPromulgations(lawId: string, names: string[], from: string, to: string): Promise<Promulgation[]> {
  const found = new Map<string, Promulgation>();
  for (const query of names) {
    for (let page = 1; page <= 5; page++) {
      const json = await lawSearch({ target: "eflaw", query, efYd: `${from}~${to}`, sort: "efasc", display: PER_PAGE, page });
      const root = ((json as Raw)?.["LawSearch"] ?? {}) as Raw;
      const rows = asArray(root["law"] as Raw | Raw[]);
      for (const r of rows) {
        const p = {
          mst: str(r["법령일련번호"]),
          efYd: str(r["시행일자"]),
          promulgatedAt: str(r["공포일자"]),
          no: str(r["공포번호"]).replace(/^0+/, ""),
          type: str(r["제개정구분명"]),
        };
        if (str(r["법령ID"]) === lawId && p.mst && p.efYd >= from && p.efYd <= to) found.set(`${p.mst}:${p.efYd}`, p);
      }
      if (rows.length < PER_PAGE || page * PER_PAGE >= Number(root["totalCnt"] ?? 0)) break;
    }
  }
  return [...found.values()].sort((a, b) => a.efYd.localeCompare(b.efYd) || a.promulgatedAt.localeCompare(b.promulgatedAt) || Number(a.mst) - Number(b.mst));
}

type Addenda = Record<string, string[] | undefined>;
interface Later {
  proms: Promulgation[];
  addenda: Addenda;
}
const addendumKey = (p: Promulgation) => `${p.promulgatedAt}-${p.no}`;

/** 부칙 줄. 아는 것 → 현행본 → 그 시행일의 법령 전문 순으로 찾는다 */
async function addendaOf(lawId: string, proms: Promulgation[], known: Addenda): Promise<Addenda> {
  const out: Addenda = { ...known };
  const add = (list: { date: string; no: string; lines: string[] }[] | undefined) => {
    for (const a of list ?? []) out[`${a.date.replace(/-/g, "")}-${a.no}`] ??= a.lines;
  };
  const missing = () => proms.filter((p) => !out[addendumKey(p)]);
  if (missing().length) add((await getLawDocument(lawId).catch(() => null))?.addenda);
  // 늦게 시행되는 판의 전문에 앞선 공포본의 부칙이 함께 들어 있어 뒤에서부터 받는다
  for (let left = missing(); left.length; left = missing()) {
    const p = left[left.length - 1];
    add((await docAt(p.mst, p.efYd)).addenda);
    out[addendumKey(p)] ??= []; // 전문에도 부칙이 없으면 없는 것으로 둔다
  }
  return out;
}

const laterMemo = new Map<string, { at: number; value: Promise<Later> }>();

/** FIX_AFTER 뒤에 시행되는 공포본과 부칙. 법령마다 한 번 받아 저장하고, 하루마다 새 공포본만 더 받는다 */
function laterPromulgations(lawId: string, names: string[]): Promise<Later> {
  const hit = laterMemo.get(lawId);
  if (hit && Date.now() - hit.at < DAY / 4) return hit.value;
  const key = `hist-later/${lawId}`;
  const load = async (known: Addenda) => {
    const proms = (await searchPromulgations(lawId, names, FIX_AFTER, "20991231")).filter((p) => p.efYd > FIX_AFTER);
    const all = await addendaOf(lawId, proms, known);
    const value: Later = { proms, addenda: Object.fromEntries(proms.map((p) => [addendumKey(p), all[addendumKey(p)]])) };
    later(() => writeStored(key, value));
    return value;
  };
  const value = readStored<Later>(key).then((stored) =>
    stored && Date.now() - stored.savedAt < DAY ? stored.value : load(stored?.value.addenda ?? {}),
  );
  laterMemo.set(lawId, { at: Date.now(), value });
  value.catch(() => laterMemo.delete(lawId));
  return value;
}

/** 조문 개정 이력 (저장소 → 법제처. 저장된 지 하루 지나면 뒤에서 새로 받는다). */
export async function getArticleHistory(lawId: string, jo: string): Promise<ArticleHistory> {
  const key = `hist4/${lawId}/${jo}`; // hist4: 지난 판의 공포본도 본문·부칙과 맞춘 형식
  const save = (v: ArticleHistory) => (v.unchecked ? Promise.resolve() : writeStored(key, v));
  const stored = await readStored<ArticleHistory>(key);
  if (stored) {
    if (Date.now() - stored.savedAt > DAY) later(async () => save(await inLane("refresh", () => fetchHistory(lawId, jo))));
    return stored.value;
  }
  const value = await fetchHistory(lawId, jo);
  later(() => save(value));
  return value;
}

async function fetchArticleAt(mst: string, efYd: string, jo: string): Promise<LawArticle | null> {
  const json = await lawService({ target: "eflaw", MST: mst, efYd, JO: jo });
  if (!json || typeof json !== "object" || !(json as Raw)["법령"]) return null;
  const doc = parseLawDocument(json, "");
  const anchor = anchorOf(jo);
  return doc.items.find((i): i is LawArticle => i.kind === "article" && i.anchor === anchor) ?? null;
}

/**
 * 과거 판의 조문 하나. 지난 판은 바뀌지 않으므로 한 번 받으면 저장해 두고 다시 받지 않는다.
 * 시행 전에 저장한 판은 그 뒤 공포된 개정으로 바뀔 수 있어 하루가 지나면 다시 받는다.
 * 조문 시행일이 판 시행일보다 늦은 판(분리 시행)은 판 시행일로 부르면 바뀌기 전 조문이 온다
 * (2026-12-14 실호출: 법인세법 제55조 MST 267551 판 시행 2025.1.1.·조문 시행 2026.1.1., 소득세법 제104조 MST 258015).
 * 그래서 조문 시행일로 먼저 부르고, 그 날짜의 판이 없으면 판 시행일로 부른다.
 */
export async function getArticleAt(mst: string, joEfYd: string, jo: string, efYd?: string): Promise<LawArticle | null> {
  const key = `hist-art/${mst}/${joEfYd}/${jo}`;
  const stored = await readStored<LawArticle | null>(key);
  const settled = (savedAt: number) => koreaYmd(savedAt) >= joEfYd || Date.now() - savedAt < DAY;
  if (stored && settled(stored.savedAt)) return stored.value;
  let value = await fetchArticleAt(mst, joEfYd, jo).catch(() => null);
  if (!value && efYd && efYd !== joEfYd) value = await fetchArticleAt(mst, efYd, jo);
  if (value) {
    const v = value;
    later(() => writeStored(key, v));
  }
  return value ?? stored?.value ?? null;
}
