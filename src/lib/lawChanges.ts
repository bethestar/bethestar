import "server-only";
import { getLawDocument, lawPublicUrl, lawSearch, TAX_LAW_IDS, lawService, parseLawDocument, type LawArticle, type LawDocument } from "./lawGoKr";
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
//    eflaw 는 어느 공포본으로 부르든 그 날짜에 시행 중인 조문을 준다(src/lib/lawHistory.ts 2026-12-14 실호출 기록).
//    그래서 한 법령의 시행일을 차례로 놓고 "바로 앞 시행일(첫 시행일은 지금 현행본)"과 조문을 견주면
//    그 시행일에 실제로 바뀌는 조문이 나온다. 한 공포본이 여러 날짜에 나눠 시행되는 경우(소득세법 시행령 2025-02-28 공포분:
//    2026-07-01·2027-01-01·2028-01-01, korean-law 2026-12-18 확인)도 날짜별로 나뉜다.
// 3. 근거 부칙: 2의 응답에 든 부칙 중 그 시행일의 공포본(공포일·공포번호)과 같은 부칙.
//
// 2는 법령 전체(소득세법 1MB 남짓)라 한 번 견준 결과(바뀐 조문의 전·후 줄과 부칙)만 영구 저장소에 둔다.
// 공포된 판의 본문은 바뀌지 않으므로 저장 키에 견준 두 판(시행일·현행본 공포번호)을 넣고 다시 받지 않는다.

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

function upcomingFor(lawKey: string, today: string): Promise<Upcoming> {
  const law = CHANGE_LAWS.find((l) => l.key === lawKey)!;
  return remember(`chg-search:${lawKey}:${today}`, 6 * HOUR, () => searchUpcoming(lawKey, law.name, new Set(Object.values(law.ids)), today));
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

/** 두 판의 조문을 견줘 바뀐 조문만. 순서는 뒤 판(없으면 앞 판)의 조문 순서. */
export function compareDocs(before: LawDocument, after: LawDocument): StoredDate["articles"] {
  const b = articleMap(before);
  const a = articleMap(after);
  const order = [...a.keys(), ...[...b.keys()].filter((k) => !a.has(k))];
  const out: StoredDate["articles"] = [];
  for (const anchor of order) {
    const pa = b.get(anchor);
    const na = a.get(anchor);
    const bl = linesOf(pa);
    const al = linesOf(na);
    const bt = pa && !pa.deleted ? pa.title : "";
    const at = na && !na.deleted ? na.title : "";
    if (!bl.length && !al.length) continue;
    if (bt === at && bl.length === al.length && bl.every((l, i) => l.text === al[i].text && l.depth === al[i].depth)) continue;
    const kind = !bl.length ? "add" : !al.length ? "del" : "mod";
    out.push({ anchor, label: (na ?? pa)!.label, title: at || bt, beforeTitle: bt, kind, before: bl, after: al });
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
  /** 바로 앞 시행일 판 (없으면 현행본과 견준다) */
  prev?: { date: string; mst: string };
}

async function computeDate(plan: DatePlan): Promise<StoredDate> {
  const mst = plan.proms[plan.proms.length - 1].mst;
  const [before, after] = await Promise.all([plan.prev ? docAt(plan.prev.mst, plan.prev.date) : getLawDocument(plan.lawId), docAt(mst, plan.date)]);
  const keys = new Set(plan.proms.map((p) => `${p.promulgatedAt}-${p.no}`));
  const addenda = (after.addenda ?? [])
    .filter((ad) => keys.has(`${ad.date.replace(/-/g, "")}-${ad.no}`))
    .map((ad) => ({ no: ad.no, date: ad.date.replace(/-/g, ""), lines: ad.lines }));
  return { name: after.name, articles: compareDocs(before, after), addenda };
}

/** 앞 판(현행본)이 바뀌면 다시 견주도록 저장 키에 넣는다. */
async function baseTag(plan: DatePlan): Promise<string> {
  if (plan.prev) return `${plan.prev.date}`;
  const cur = await getLawDocument(plan.lawId);
  return `cur-${cur.promulgationNo || "0"}-${cur.effectiveAt.replace(/-/g, "")}`;
}

/** 저장된 비교 → 없으면 시간이 남을 때만 새로 견준다 (deadline 이 지났으면 null: 화면에 "준비 중"). */
async function storedDate(plan: DatePlan, deadline: number): Promise<StoredDate | null> {
  const msts = plan.proms.map((p) => p.mst).join("_");
  const key = `chg1/${plan.lawId}/${plan.date}/${msts}/${await baseTag(plan)}`;
  return remember(`chg-date:${key}`, 6 * HOUR, async () => {
    const stored = await readStored<StoredDate>(key);
    if (stored) return stored.value;
    if (Date.now() > deadline) return null;
    const value = await computeDate(plan);
    await writeStored(key, value);
    return value;
  }).then((v) => {
    if (v === null) memo.delete(`chg-date:${key}`); // 다음 요청 때 다시 시도
    return v;
  });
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
  const upcoming = await upcomingFor(lawKey, today);
  return LEVELS.map((level) => {
    const lawId = law.ids[level];
    const byDate = upcoming.get(lawId);
    const dates = [...(byDate?.keys() ?? [])].sort();
    const plans = dates.map((date, i) => {
      const prevDate = dates[i - 1];
      const prevProms = prevDate ? byDate!.get(prevDate)!.proms : undefined;
      return {
        lawId,
        date,
        proms: byDate!.get(date)!.proms,
        names: byDate!.get(date)!.names,
        prev: prevDate && prevProms ? { date: prevDate, mst: prevProms[prevProms.length - 1].mst } : undefined,
      };
    });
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
