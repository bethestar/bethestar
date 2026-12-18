import "server-only";
import { createHash } from "node:crypto";
import { lawPublicUrl, lawSearch, TAX_LAW_IDS, lawService, parseLawDocument, type LawArticle, type LawDocument } from "./lawGoKr";
import { readStored, writeStored } from "./lawStore";
import { OTHER_LAW_DOCS } from "./otherLawIds";
import { otherLawCategories } from "./menuData";
import { displayLineText } from "./lawDelegation";
import { diffLines } from "./textDiff";
import {
  CHANGE_LAWS,
  LEVEL_SUFFIX,
  type ChangeArticleMeta,
  type ChangeDate,
  type ChangeDetail,
  type ChangeDoc,
  type ChangeGroup,
  type ChangeIndex,
  type ChangeLevel,
  type ChangePromulgation,
} from "./lawChangeTargets";

// 개정 법령 시행 일정: 공포됐지만 아직 시행되지 않은 개정을 시행일·조문 단위로 모은다.
//
// 자료 (국가법령정보센터 Open API):
// 1. 시행예정 판 목록: lawSearch.do?target=eflaw&query=<법령명>&efYd=<내일>~<마지막 날> (공포본×시행일 한 줄씩).
//    홈 "곧 시행"(src/lib/taxNews.ts)이 쓰는 목록과 같은 자료이고, 여기서는 법령명으로 좁혀 부른다.
// 2. 그 시행일의 조문 전체: lawService.do?target=eflaw&MST=<법령일련번호>&efYd=<시행일>.
// 3. 근거 부칙: 2의 응답에 든 부칙 중 그 시행일의 공포본(공포일·공포번호)과 같은 부칙.
//
// 견주는 기준 (2026-12-19 사용자 노트북 실호출로 확인한 사실에 맞춤):
// - 현행본 조회(target=law)는 "오늘 시행 중인 글"이 아니라 공포된 시행예정 개정까지 반영한 글이다
//   (민간임대주택법 시행령: 기본정보 시행일자 2027-04-28, eflaw 2027-04-28 판과 다른 조문 0 / 법인세법: 2028-01-01 판과 다른 조문 0).
//   → 비교의 앞쪽은 eflaw 목록에서 오늘까지 시행된 가장 최근 판(오늘 시행 중인 판)으로 받는다.
// - 시행일 판은 공포본(MST)마다 따로 만들어진 글이라 서로 맞지 않는 곳이 있다. 법인세법은 오늘 시행 중인 판(2025년 공포본)에
//   2027-01-01 시행 조문(제92조·제93조·제98조) 글이 이미 들어 있고 2027-01-01 판(2020년 공포본)에는 없어, 그대로 견주면
//   개정 전·후가 거꾸로 나온다. 계산식 표는 판마다 테두리 폭·줄바꿈이 다르다.
//   → 띄어쓰기·표 선 문자는 견주지 않고, 뒤 판 조문의 개정 표시(<개정 2025. 12. 23.> 등) 중 가장 늦은 날짜가 앞 판보다
//     이르면(= 뒤 판이 더 옛 글이면) 그 조문은 버린다. 그래서 법인세법 제92조 같은 조문은 목록에 나오지 않는다.
//
// 2는 법령 전체(소득세법 1MB 남짓)라 한 번 견준 결과(바뀐 조문의 전·후 줄과 부칙)만 영구 저장소에 둔다.
// 저장 키에 견준 판들(시행일·공포본, 오늘 시행 중인 판)을 넣어 판이 바뀌면 다시 견준다.

/** 이 날짜까지 시행되는 개정을 본다 (화면 묶음 2027·2028·2029). */
export const LAST_DAY = "20291231";
const HOUR = 60 * 60 * 1000;

type Raw = Record<string, unknown>;
const asArray = <T,>(v: T | T[] | null | undefined): T[] => (v === null || v === undefined || (v as unknown) === "" ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown) => String(v ?? "").trim();

/** 한국 날짜 YYYYMMDD */
export function koreaYmd(now = Date.now()): string {
  return new Date(now + 9 * HOUR).toISOString().slice(0, 10).replace(/-/g, "");
}
function nextDay(ymd: string): string {
  const d = new Date(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

/** 같은 키는 ttl 동안 한 번만 (실패는 남기지 않음). */
const memo = new Map<string, { at: number; value: Promise<unknown> }>();
function remember<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
  const value = load();
  memo.set(key, { at: Date.now(), value });
  value.catch(() => memo.delete(key));
  if (memo.size > 300) memo.delete(memo.keys().next().value as string);
  return value;
}

// ───────────────────────── 1. 시행예정 판 목록 ─────────────────────────

/** 법령명 검색어. 제명이 바뀌는 법은 옛 이름·새 이름이 함께 걸리는 낱말로 찾는다(결과는 법령ID로 거른다). */
const QUERY: Record<string, string> = { "small-housing-renewal": "소규모주택" };

/** 법령ID → 시행일 → 그날 시행되는 공포본들 (+ 시행일 기준 법령명) */
type Upcoming = Map<string, Map<string, { names: string[]; proms: ChangePromulgation[] }>>;
/** 법령ID → 오늘 시행 중인 판 (오늘까지 시행된 판 중 시행일이 가장 늦은 것, 같으면 늦게 공포된 것) */
type InForce = Map<string, { mst: string; date: string }>;

async function searchInForce(lawKey: string, name: string, ids: Set<string>, today: string): Promise<InForce> {
  const json = (await lawSearch({ target: "eflaw", query: QUERY[lawKey] ?? name, efYd: `19480101~${today}`, sort: "efdes", display: 100 })) as Raw;
  const rows = asArray(((json?.["LawSearch"] ?? {}) as Raw)["law"] as Raw | Raw[]);
  const best = new Map<string, { mst: string; date: string; prom: string }>();
  for (const r of rows) {
    const id = str(r["법령ID"]);
    const date = str(r["시행일자"]);
    const mst = str(r["법령일련번호"]);
    const prom = str(r["공포일자"]);
    if (!ids.has(id) || !/^\d{8}$/.test(date) || date > today || !mst) continue;
    const cur = best.get(id);
    if (!cur || date > cur.date || (date === cur.date && (prom > cur.prom || (prom === cur.prom && Number(mst) > Number(cur.mst))))) {
      best.set(id, { mst, date, prom });
    }
  }
  return new Map([...best].map(([id, v]) => [id, { mst: v.mst, date: v.date }]));
}

async function searchUpcoming(lawKey: string, name: string, ids: Set<string>, today: string): Promise<Upcoming> {
  const out: Upcoming = new Map();
  for (let page = 1; page <= 5; page++) {
    const json = (await lawSearch({
      target: "eflaw",
      query: QUERY[lawKey] ?? name,
      efYd: `${nextDay(today)}~${LAST_DAY}`,
      sort: "efasc",
      display: 100,
      page,
    })) as Raw;
    const box = (json?.["LawSearch"] ?? {}) as Raw;
    const rows = asArray(box["law"] as Raw | Raw[]);
    for (const r of rows) {
      const id = str(r["법령ID"]);
      const date = str(r["시행일자"]);
      const mst = str(r["법령일련번호"]);
      if (!ids.has(id) || !/^\d{8}$/.test(date) || date <= today || date > LAST_DAY || !mst) continue;
      const byDate = out.get(id) ?? new Map();
      const cur = byDate.get(date) ?? { names: [], proms: [] };
      if (!cur.proms.some((p: ChangePromulgation) => p.mst === mst)) {
        cur.proms.push({
          mst,
          promulgatedAt: str(r["공포일자"]),
          no: str(r["공포번호"]).replace(/^0+/, ""),
          type: str(r["제개정구분명"]),
        });
      }
      const nm = str(r["법령명한글"]);
      if (nm && !cur.names.includes(nm)) cur.names.push(nm);
      byDate.set(date, cur);
      out.set(id, byDate);
    }
    if (rows.length < 100 || page * 100 >= Number(box["totalCnt"] ?? 0)) break;
  }
  for (const byDate of out.values()) {
    for (const v of byDate.values()) v.proms.sort((a, b) => a.promulgatedAt.localeCompare(b.promulgatedAt) || Number(a.mst) - Number(b.mst));
  }
  return out;
}

function upcomingFor(lawKey: string, today: string): Promise<{ upcoming: Upcoming; inForce: InForce }> {
  const law = CHANGE_LAWS.find((l) => l.key === lawKey)!;
  const ids = new Set(Object.values(law.ids));
  return remember(`chg-search:${lawKey}:${today}`, 6 * HOUR, async () => {
    const upcoming = await searchUpcoming(lawKey, law.name, ids, today);
    // 시행예정 판이 없는 법은 오늘 시행 중인 판을 찾을 필요가 없다
    const inForce = upcoming.size ? await searchInForce(lawKey, law.name, ids, today) : new Map();
    return { upcoming, inForce };
  });
}

// ───────────────────────── 2. 시행일별 조문 비교 ─────────────────────────

type Line = { depth: number; text: string };

/** 견준 결과 한 판 (저장 단위). */
interface StoredDate {
  name: string;
  articles: (ChangeArticleMeta & { beforeTitle: string; before: Line[]; after: Line[] })[];
  addenda: { no: string; date: string; lines: string[] }[];
}

/** "<개정 2020. 8. 18.>" 같은 개정 표시. 판마다 붙는 글이라 비교에서는 뺀다 (HistoryPanel 과 같은 규칙). */
const AMEND_NOTE = /\s*<(?:개정|신설|전문개정|본조신설|제목개정|삭제|타법개정)[^>]*>/g;

function linesOf(a: LawArticle | undefined): Line[] {
  if (!a || a.deleted) return [];
  return a.lines
    .map((l, i) => ({ depth: l.depth, text: displayLineText(l, i).replace(AMEND_NOTE, "").trim() }))
    .filter((l) => l.text !== "");
}

const articleMap = (doc: LawDocument) =>
  new Map(doc.items.filter((i): i is LawArticle => i.kind === "article").map((a) => [a.anchor, a]));

/** 견줄 때 쓰는 글: 조문 제목과 줄을 이어 붙이고 띄어쓰기·표 선 문자를 뺀다(판마다 표 테두리 폭·줄바꿈이 달라서). */
function norm(a: LawArticle | undefined): string {
  if (!a || a.deleted) return "";
  return `${a.title}|${linesOf(a).map((l) => l.text).join("")}`.replace(/[\s\u2500-\u257F]/g, "");
}

export interface Snapshot {
  date: string;
  doc: LawDocument;
}

/** 조문에 붙은 개정 표시(<개정 2020. 8. 18., 2021. 12. 8.>, [본조신설 2026. 9. 8.], "삭제 <2026. 9. 8.>") 중 가장 늦은 날짜 YYYYMMDD. */
function latestMark(a: LawArticle | undefined): string {
  if (!a) return "";
  const marks = `${a.lines.map((l) => l.text).join("\n")}\n${a.note}`.match(/[<\[][^<>\[\]]*[>\]]/g) ?? [];
  let max = "";
  for (const m of marks) {
    for (const d of m.matchAll(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?/g)) {
      const ymd = d[1] + d[2].padStart(2, "0") + d[3].padStart(2, "0");
      if (ymd > max) max = ymd;
    }
  }
  return max;
}

/**
 * 오늘 시행 중인 판(base)에서 시작해 시행일 판을 차례로 견준다. 시행일마다 그날 바뀌는 조문.
 * 뒤 판 조문의 개정 표시가 앞 판보다 이르면(뒤 판이 더 옛 글: 판끼리 맞지 않는 자료) 버리고 앞 상태를 그대로 둔다.
 */
export function compareChain(base: LawDocument, snaps: Snapshot[]): Map<string, StoredDate["articles"]> {
  const state = new Map(articleMap(base)); // 조문별 지금까지 받아들인 글
  const out = new Map<string, StoredDate["articles"]>();
  for (const snap of snaps) {
    const cur = articleMap(snap.doc);
    const order = [...cur.keys(), ...[...state.keys()].filter((k) => !cur.has(k))];
    const list: StoredDate["articles"] = [];
    for (const anchor of order) {
      const before = state.get(anchor);
      const after = cur.get(anchor);
      if (norm(before) === norm(after)) continue;
      if (latestMark(after) < latestMark(before)) continue;
      const bl = linesOf(before);
      const al = linesOf(after);
      if (!bl.length && !al.length) continue;
      const bt = before && !before.deleted ? before.title : "";
      const at = after && !after.deleted ? after.title : "";
      list.push({ anchor, label: (after ?? before)!.label, title: at || bt, beforeTitle: bt, kind: !bl.length ? "add" : !al.length ? "del" : "mod", before: bl, after: al });
      if (after) state.set(anchor, after);
      else state.delete(anchor);
    }
    out.set(snap.date, list);
  }
  return out;
}

/** 시행일의 조문 전체 (같은 실행 안에서 한 번만 받는다). */
function docAt(mst: string, date: string): Promise<LawDocument> {
  return remember(`chg-doc:${mst}:${date}`, HOUR, async () => parseLawDocument(await lawService({ target: "eflaw", MST: mst, efYd: date }), ""));
}

interface DatePlan {
  lawId: string;
  date: string;
  proms: ChangePromulgation[];
  /** 이 법령의 시행예정 판 전부 (시행일 순) */
  all: { date: string; proms: ChangePromulgation[] }[];
  /** 오늘 시행 중인 판 */
  base?: { mst: string; date: string };
}

const lastMst = (proms: ChangePromulgation[]) => proms[proms.length - 1].mst;

async function computeDoc(plan: DatePlan): Promise<Record<string, StoredDate>> {
  if (!plan.base) throw new Error("오늘 시행 중인 판을 찾지 못했어요");
  const [base, ...docs] = await Promise.all([
    docAt(plan.base.mst, plan.base.date),
    ...plan.all.map((d) => docAt(lastMst(d.proms), d.date)),
  ]);
  const changed = compareChain(base, plan.all.map((d, i) => ({ date: d.date, doc: docs[i] })));
  const out: Record<string, StoredDate> = {};
  plan.all.forEach((d, i) => {
    const keys = new Set(d.proms.map((p) => `${p.promulgatedAt}-${p.no}`));
    const addenda = (docs[i].addenda ?? [])
      .filter((ad) => keys.has(`${ad.date.replace(/-/g, "")}-${ad.no}`))
      .map((ad) => ({ no: ad.no, date: ad.date.replace(/-/g, ""), lines: ad.lines }));
    out[d.date] = { name: docs[i].name, articles: changed.get(d.date) ?? [], addenda };
  });
  return out;
}

/** 저장된 비교 → 없으면 시간이 남을 때만 새로 견준다 (deadline 이 지났으면 null: 화면에 "준비 중"). 법령 하나의 시행일 전부가 한 묶음. */
async function storedDate(plan: DatePlan, deadline: number): Promise<StoredDate | null> {
  const tag = createHash("sha1")
    .update(JSON.stringify([plan.all.map((d) => [d.date, d.proms.map((p) => p.mst)]), plan.base]))
    .digest("hex")
    .slice(0, 16);
  const key = `chg3/${plan.lawId}/${tag}`;
  const all = await remember(`chg-doc-set:${key}`, 6 * HOUR, async () => {
    const stored = await readStored<Record<string, StoredDate>>(key);
    if (stored) return stored.value;
    if (Date.now() > deadline) return null;
    const value = await computeDoc(plan);
    await writeStored(key, value);
    return value;
  });
  if (all === null) memo.delete(`chg-doc-set:${key}`); // 다음 요청 때 다시 시도
  return all?.[plan.date] ?? null;
}

// ───────────────────────── 3. 묶기 ─────────────────────────

const LEVELS: ChangeLevel[] = ["law", "decree", "rule"];

interface DocPlan {
  lawId: string;
  level: ChangeLevel;
  currentName: string;
  plans: (DatePlan & { names: string[] })[];
}

async function docPlans(lawKey: string, today: string): Promise<DocPlan[]> {
  const law = CHANGE_LAWS.find((l) => l.key === lawKey)!;
  const { upcoming, inForce } = await upcomingFor(lawKey, today);
  return LEVELS.map((level) => {
    const lawId = law.ids[level];
    const byDate = upcoming.get(lawId);
    const dates = [...(byDate?.keys() ?? [])].sort();
    const all = dates.map((date) => ({ date, proms: byDate!.get(date)!.proms }));
    const plans = dates.map((date) => ({
      lawId,
      date,
      proms: byDate!.get(date)!.proms,
      names: byDate!.get(date)!.names,
      all,
      base: inForce.get(lawId),
    }));
    return { lawId, level, currentName: `${law.name}${LEVEL_SUFFIX[level]}`, plans };
  });
}

/** 법령ID → 세무인 본문 주소 (src/lib/siteSearch.ts siteLawHref 와 같은 규칙). 본문 화면이 없는 법은 국가법령정보센터로. */
const SITE_HREF = new Map<string, string>();
const TAX_SECTION = { law: "/law", decree: "/enforcement-decree", rule: "/enforcement-rules" } as const;
for (const [menuId, levels] of Object.entries(TAX_LAW_IDS)) {
  for (const [level, v] of Object.entries(levels)) SITE_HREF.set(v.id, `/tax/${menuId}${TAX_SECTION[level as ChangeLevel]}`);
}
for (const cat of otherLawCategories) {
  for (const law of cat.laws) {
    for (const d of OTHER_LAW_DOCS[law.id] ?? []) {
      if (!SITE_HREF.has(d.id)) SITE_HREF.set(d.id, `/other-laws/${cat.id}/${law.id}${d.key === "law" ? "" : `?tab=${d.key}`}`);
    }
  }
}
function hrefOf(lawId: string, name: string): string {
  return SITE_HREF.get(lawId) ?? lawPublicUrl(name);
}

/**
 * 탭(세법·부동산 법령) 하나의 일정. budgetMs 안에 견주지 못한 판은 pending 으로 돌려준다
 * (처음 한 번만 오래 걸리고, 결과는 저장소에 남는다).
 */
export async function getChangeIndex(group: ChangeGroup, budgetMs: number, today = koreaYmd()): Promise<ChangeIndex> {
  const deadline = Date.now() + budgetMs;
  const laws = CHANGE_LAWS.filter((l) => l.group === group);
  const byDate = new Map<string, ChangeDoc[]>();
  const quiet: string[] = [];
  let pending = false;
  const perLaw = await Promise.all(
    laws.map(async (law) => {
      const docs = await docPlans(law.key, today).catch(() => null);
      if (!docs) return { law, failed: true, entries: [] as [string, ChangeDoc][], pending: true };
      const entries: [string, ChangeDoc][] = [];
      let lawPending = false;
      await Promise.all(
        docs.map(async (d) => {
          // 같은 법령의 시행일은 앞 판 결과를 쓰므로 차례로, 법령끼리는 함께 (법제처 동시 호출 수는 lawGoKr 가 3으로 묶는다)
          for (const p of d.plans) {
            const r = await storedDate(p, deadline).catch(() => null);
            if (!r) lawPending = true;
            if (r && r.articles.length === 0) continue; // 조문이 바뀌지 않는 판(별표·서식만 바뀜 등)은 뺀다
            const name = r?.name || p.names[p.names.length - 1] || d.currentName;
            entries.push([
              p.date,
              {
                lawId: d.lawId,
                level: d.level,
                name,
                formerName: name !== d.currentName ? d.currentName : undefined,
                href: hrefOf(d.lawId, d.currentName),
                promulgations: p.proms,
                articles: r ? r.articles.map(({ anchor, label, title, kind }) => ({ anchor, label, title, kind })) : [],
                pending: !r || undefined,
              },
            ]);
          }
        }),
      );
      const quiet = docs.every((d) => d.plans.length === 0);
      return { law, failed: false, entries, pending: lawPending, quiet };
    }),
  );
  for (const r of perLaw) {
    if (r.pending) pending = true;
    if ("quiet" in r && r.quiet) quiet.push(r.law.name);
    for (const [date, doc] of r.entries) byDate.set(date, [...(byDate.get(date) ?? []), doc]);
  }
  const order = new Map(laws.flatMap((l, i) => LEVELS.map((lv, j) => [l.ids[lv], i * 3 + j] as const)));
  for (const docs of byDate.values()) docs.sort((a, b) => (order.get(a.lawId) ?? 0) - (order.get(b.lawId) ?? 0));
  const dates: ChangeDate[] = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, docs]) => ({ date, docs }));
  return { group, today, dates, quiet, pending };
}

/** 법령 하나의 "시행예정" 칩: 조문 앵커 → 가장 가까운 시행일. */
export async function getUpcomingChips(lawId: string, budgetMs: number, today = koreaYmd()): Promise<{ chips: Record<string, string>; pending: boolean }> {
  const law = CHANGE_LAWS.find((l) => Object.values(l.ids).includes(lawId));
  if (!law) return { chips: {}, pending: false };
  const deadline = Date.now() + budgetMs;
  const doc = (await docPlans(law.key, today)).find((d) => d.lawId === lawId)!;
  const chips: Record<string, string> = {};
  let pending = false;
  for (const p of doc.plans) {
    const r = await storedDate(p, deadline).catch(() => null);
    if (!r) {
      pending = true;
      continue;
    }
    for (const a of r.articles) if (!chips[a.anchor]) chips[a.anchor] = p.date;
  }
  return { chips, pending };
}

/** 조문 하나의 개정 전·후 비교와 근거 부칙. */
export async function getChangeDetail(lawId: string, date: string, anchor: string, budgetMs: number, today = koreaYmd()): Promise<ChangeDetail | null> {
  const law = CHANGE_LAWS.find((l) => Object.values(l.ids).includes(lawId));
  if (!law) return null;
  const doc = (await docPlans(law.key, today)).find((d) => d.lawId === lawId)!;
  const plan = doc.plans.find((p) => p.date === date);
  if (!plan) return null;
  const r = await storedDate(plan, Date.now() + budgetMs);
  const art = r?.articles.find((a) => a.anchor === anchor);
  if (!r || !art) return null;
  return {
    name: r.name || doc.currentName,
    label: art.label,
    title: art.title,
    beforeTitle: art.beforeTitle,
    date,
    kind: art.kind,
    lines: diffLines(art.before, art.after),
    promulgations: plan.proms,
    addenda: r.addenda,
    href: hrefOf(lawId, doc.currentName),
  };
}

export interface ChangedArticle {
  group: ChangeGroup;
  lawId: string;
  anchor: string;
  date: string;
  name: string;
  label: string;
  title: string;
  kind: ChangeArticleMeta["kind"];
}

/** 주간 알림용: 지켜보는 모든 법령에서 시행예정 개정으로 바뀌는 조문. */
export async function getAllChangedArticles(budgetMs: number, today = koreaYmd()) {
  const out: ChangedArticle[] = [];
  let pending = false;
  for (const group of ["tax", "realty"] as const) {
    const idx = await getChangeIndex(group, budgetMs, today);
    pending ||= idx.pending;
    for (const d of idx.dates) {
      for (const doc of d.docs) {
        for (const a of doc.articles) {
          out.push({ group, lawId: doc.lawId, anchor: a.anchor, date: d.date, name: doc.name, label: a.label, title: a.title, kind: a.kind });
        }
      }
    }
  }
  return { items: out, pending };
}
