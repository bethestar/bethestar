import "server-only";
import { createClient } from "@/lib/supabase/server";
import { unstable_cache } from "next/cache";
import { TAX_LAW_IDS, getLawDocument, searchLaws, type LawArticle, type LawHit } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { HIDDEN_BOARD_IDS, HIDDEN_BOARDS_FILTER, otherLawCategories } from "@/lib/menuData";
import { timeAgo, type Post } from "@/lib/community";
import { inLane } from "@/lib/drfQueue";
import { later, lawStoreConfigured, readStored, writeStored } from "@/lib/lawStore";

// 상단 검색창의 통합·분야별 검색.
// 검색어 규칙(국가법령정보센터·국세법령정보시스템과 같은 방식): 띄어쓰기는 AND(모든 단어 포함),
// 큰따옴표로 묶으면 그 문구 그대로 찾는다.

export const SEARCH_TYPES = [
  { id: "all", label: "통합" },
  { id: "law", label: "법령" },
  { id: "case", label: "판례" },
  { id: "tribunal", label: "조세심판원" },
  { id: "interp", label: "해석" },
  { id: "post", label: "커뮤니티" },
] as const;
export type SearchType = (typeof SEARCH_TYPES)[number]["id"];

/** 판례 탭 안의 법원 칩. (조세심판원은 2026-12-15부터 따로 탭 — 예전 주소 court=tribunal 은 그 탭으로 보낸다) */
export const CASE_COURTS = [
  { id: "supreme", label: "대법원" },
  { id: "lower", label: "하급심" },
] as const;
export type CaseCourtTab = (typeof CASE_COURTS)[number]["id"];

/** 해석 탭 안의 기관 칩. 법제처 Open API 중앙부처 1차 해석(국세청 ntsCgmExpc, 기획재정부 moefCgmExpc, 행정안전부 moisCgmExpc). */
export const INTERP_AGENCIES = [
  { id: "nts", label: "국세청" },
  { id: "moef", label: "기획재정부" },
  { id: "mois", label: "행정안전부(지방세)" },
] as const;
export type InterpAgencyTab = (typeof INTERP_AGENCIES)[number]["id"];

/** 검색어 정리: 공백 하나로, 100자까지. */
export function cleanQuery(q: string): string {
  return q.replace(/\s+/g, " ").trim().slice(0, 100);
}

/** 화면 강조·커뮤니티 검색용 낱말. "문구"는 하나로, 나머지는 띄어쓰기로 나눈다(최대 5개). */
export function queryTerms(q: string): string[] {
  const terms: string[] = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(q))) {
    const t = (m[1] ?? m[2] ?? "").trim();
    if (t) terms.push(t);
  }
  return terms.slice(0, 5);
}

/**
 * 법제처 판례·심판례 본문검색에 보낼 검색어: 낱말마다 큰따옴표로 묶어 그 낱말이 그대로 들어간 결과만 받는다.
 * 따옴표 없이 보내면 "상시근로자 수"로 찾아도 "상시근로자"가 없는 판결(2025두35058 등)까지 온다.
 * 따옴표로 묶으면 조사가 붙은 말("상시근로자의")·띄어 쓴 말("상시 근로자의")까지는 찾는다 (2026-12-13 실호출).
 * 한 글자 낱말("수")만 따로 묶으면 "수의"·"수가"를 놓쳐서 앞 낱말과 한 문구로 묶는다 → "상시근로자 수".
 */
export function strictCaseQuery(q: string): string {
  return caseQueryGroups(q).map((g) => `"${g}"`).join(" ");
}

/** strictCaseQuery 가 묶는 낱말 묶음(따옴표 없이). 한 글자 낱말은 앞 낱말과 한 묶음. */
export function caseQueryGroups(q: string): string[] {
  const groups: string[] = [];
  for (const t of queryTerms(q)) {
    const word = t.replace(/"/g, "").trim();
    if (!word) continue;
    if ([...word.replace(/\s+/g, "")].length < 2 && groups.length) groups[groups.length - 1] += ` ${word}`;
    else groups.push(word);
  }
  return groups;
}

/**
 * 조세심판원 청구번호처럼 생긴 검색어("조심2026서 2935", "2026서2935", "국심 2005서 1234")를
 * 법제처 목록의 청구번호 모양("조심 2026서2935")으로 고친다. 청구번호가 아니면 "".
 * 청구번호는 본문검색(search=2)·따옴표 검색으로는 안 잡혀 제목 검색(search=1)으로 찾는다.
 */
export function tribunalClaimQuery(q: string): string {
  const m = q.replace(/\s+/g, "").match(/^(조심|국심)?(\d{4})([가-힣]{1,2})(\d{1,6})$/);
  if (!m) return "";
  const no = `${m[2]}${m[3]}${m[4]}`;
  return m[1] ? `${m[1]} ${no}` : no;
}

// ───────────── 법령ID → 사이트 안 주소 ─────────────

const SITE_LAW_HREF = new Map<string, string>();
const TAX_SECTION = { law: "/law", decree: "/enforcement-decree", rule: "/enforcement-rules" } as const;
for (const [menuId, levels] of Object.entries(TAX_LAW_IDS)) {
  for (const [level, v] of Object.entries(levels)) {
    SITE_LAW_HREF.set(v.id, `/tax/${menuId}${TAX_SECTION[level as keyof typeof TAX_SECTION]}`);
  }
}
for (const cat of otherLawCategories) {
  for (const law of cat.laws) {
    for (const doc of OTHER_LAW_DOCS[law.id] ?? []) {
      if (!SITE_LAW_HREF.has(doc.id)) {
        SITE_LAW_HREF.set(doc.id, `/other-laws/${cat.id}/${law.id}${doc.key === "law" ? "" : `?tab=${doc.key}`}`);
      }
    }
  }
}

/** 검색 결과 정렬 순서: 세법 메뉴(메뉴 순서, 법→시행령→시행규칙) → 기타법 메뉴 → 나머지. */
const SITE_LAW_RANK = new Map<string, number>();
Object.values(TAX_LAW_IDS).forEach((levels, i) => {
  (["law", "decree", "rule"] as const).forEach((lv, j) => SITE_LAW_RANK.set(levels[lv].id, i * 3 + j));
});
for (const id of SITE_LAW_HREF.keys()) if (!SITE_LAW_RANK.has(id)) SITE_LAW_RANK.set(id, 1000);

/** 세무인 메뉴에 있는 법령을 앞으로. 같은 순위끼리는 원래(가나다) 순서를 지킨다. */
export function sortLawsForSite<T extends { id: string }>(items: T[]): T[] {
  const rank = (id: string) => SITE_LAW_RANK.get(id) ?? 10_000;
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => rank(a.it.id) - rank(b.it.id) || a.i - b.i)
    .map((x) => x.it);
}

/** 세무인에 본문 화면이 있는 법령이면 그 주소, 없으면 null. */
export function siteLawHref(lawId: string): string | null {
  return SITE_LAW_HREF.get(lawId) ?? null;
}

// ───────────── 커뮤니티 글 ─────────────

const POST_COLUMNS =
  "id, board_id, tag, title, answer_state, comment_count, like_count, ai_written, view_count, image_count, created_at, author:profiles!posts_author_id_fkey(nickname, semusa_badge)";

type Row = {
  id: number;
  board_id: string;
  tag: string | null;
  title: string;
  answer_state: Post["answer"] | null;
  comment_count: number;
  like_count: number;
  ai_written: boolean;
  view_count: number;
  image_count: number;
  created_at: string;
  author: { nickname: string; semusa_badge?: boolean } | { nickname: string; semusa_badge?: boolean }[] | null;
};

export interface PostHitList {
  /** 로그아웃이라 제목에서만 찾음(본문은 회원만) */
  titleOnly?: boolean;
  total: number;
  page: number;
  perPage: number;
  items: Post[];
}

/** PostgREST or() 필터 문법에 쓰이는 글자(쉼표·괄호 등)와 LIKE 와일드카드를 뺀다. */
function likeSafe(t: string): string {
  return t.replace(/[,()%*_\\"'.:]/g, " ").replace(/\s+/g, " ").trim();
}

/** 제목·본문에 모든 낱말이 들어간 글. 최신순. */
export async function searchPosts(q: string, page = 1, perPage = 20): Promise<PostHitList> {
  const empty = { total: 0, page, perPage, items: [] };
  const terms = queryTerms(q).map(likeSafe).filter(Boolean);
  if (!terms.length) return empty;
  const supabase = await createClient();
  if (!supabase) return empty;
  const from = (page - 1) * perPage;
  const run = (withBody: boolean) => {
    let req = supabase.from("posts").select(POST_COLUMNS, { count: "exact" }).is("hidden_at", null);
    if (HIDDEN_BOARD_IDS.length) req = req.not("board_id", "in", HIDDEN_BOARDS_FILTER);
    // or() 를 여러 번 걸면 서로 AND 로 묶인다: (제목에 A 또는 본문에 A) 그리고 (제목에 B 또는 본문에 B)
    for (const t of terms) req = withBody ? req.or(`title.ilike.*${t}*,body.ilike.*${t}*`) : req.ilike("title", `%${t}%`);
    return req.order("created_at", { ascending: false }).range(from, from + perPage - 1);
  };
  let titleOnly = false;
  let { data, error, count } = await run(true);
  // 0010 뒤 로그아웃 상태는 본문(body) 칸 권한이 없다(42501) → 제목에서만 찾는다
  if (error?.code === "42501") {
    titleOnly = true;
    ({ data, error, count } = await run(false));
  }
  if (error) console.error("[search] posts failed:", error.code, error.message);
  if (error || !data) return empty;
  const items = (data as unknown as Row[]).map((r) => {
    const a = Array.isArray(r.author) ? (r.author[0] ?? null) : r.author;
    return {
      id: String(r.id),
      boardId: r.board_id,
      tag: r.tag ?? undefined,
      title: r.title,
      authorRole: "", // 하시는 일은 다른 사람에게 보이지 않는다 (src/lib/community.ts)
      authorName: a?.nickname ?? "",
      createdAt: timeAgo(r.created_at),
      comments: r.comment_count,
      likes: r.like_count,
      answer: r.answer_state ?? undefined,
      ai: r.ai_written,
      views: r.view_count,
      images: r.image_count,
      authorSemusa: Boolean(a?.semusa_badge) && r.board_id !== "semusa",
    };
  });
  return { total: count ?? items.length, page, perPage, items, titleOnly };
}

// ───────────── 조문 단위 검색 ─────────────
// 세무인 메뉴 법령(세법·기타법) 전체 조문을 미리 한 덩어리 색인으로 만들어 두고, 서버 메모리에서 찾는다.
// 색인은 법령 저장소(src/lib/lawStore.ts, Supabase Storage)에 파일 하나로 두고 하루마다 새로 만든다.
// 예전에는 검색마다 법제처 본문검색 → 법령 본문 최대 30개를 받아 찾았고, 처음 쓰는 검색어는 1~3초 걸렸다(2026-12-10 실측).
// 세무인에 없는 법령은 법제처 본문검색(searchOtherLaws)으로 따로 보여 준다.

export interface ArticleHit {
  lawId: string;
  lawName: string;
  href: string; // 세무인 조문 주소 (#a89)
  label: string; // 제89조
  title: string; // 비과세 양도소득
  snippet: string;
  titleHit: boolean;
}

export interface ArticleSearch {
  hits: ArticleHit[];
}


const squash = (t: string) => t.replace(/\s+/g, "").toLowerCase();

function articleText(a: LawArticle): string {
  return a.lines.map((l) => l.text).join("\n");
}

function makeSnippet(text: string, terms: string[]): string {
  const flat = text.replace(/\s+/g, " ");
  let at = -1;
  for (const t of terms) {
    const i = flat.indexOf(t);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return flat.slice(0, 140);
  const start = Math.max(0, at - 50);
  return `${start > 0 ? "…" : ""}${flat.slice(start, start + 160)}${start + 160 < flat.length ? "…" : ""}`;
}

/** 저장용 조문 한 줄: [법령ID, 법령명, 앵커, 제n조, 제목, 본문] */
type RawEntry = [string, string, string, string, string, string];
type Entry = { lawId: string; lawName: string; anchor: string; label: string; title: string; text: string; hay: string; titleSq: string; order: number };

const CORPUS_KEY = "search-corpus";
const CORPUS_TTL = 24 * 60 * 60 * 1000;

/** 색인 대상: 세무인에 본문 화면이 있는 법령, 메뉴 순서대로. */
function corpusLawIds(): string[] {
  return [...SITE_LAW_HREF.keys()].sort((a, b) => (SITE_LAW_RANK.get(a) ?? 10_000) - (SITE_LAW_RANK.get(b) ?? 10_000));
}

async function buildCorpus(): Promise<RawEntry[]> {
  const ids = corpusLawIds();
  const rows: RawEntry[] = [];
  // 법령 본문은 저장소·데이터 캐시에서 읽는다. 한꺼번에 몰리지 않게 8개씩.
  for (let i = 0; i < ids.length; i += 8) {
    const docs = await Promise.all(ids.slice(i, i + 8).map((id) => getLawDocument(id).catch(() => null)));
    for (const doc of docs) {
      if (!doc) continue;
      for (const item of doc.items) {
        if (item.kind !== "article" || item.deleted) continue;
        rows.push([doc.id, doc.name, item.anchor, item.label, item.title, articleText(item)]);
      }
    }
  }
  return rows;
}

function prepare(rows: RawEntry[]): Entry[] {
  const order = new Map(corpusLawIds().map((id, i) => [id, i]));
  return rows.map(([lawId, lawName, anchor, label, title, text]) => ({
    lawId,
    lawName,
    anchor,
    label,
    title,
    text,
    hay: squash(`${title}\n${text}`),
    titleSq: squash(title),
    order: order.get(lawId) ?? 10_000,
  }));
}

async function loadCorpus(): Promise<Entry[]> {
  if (lawStoreConfigured()) {
    const stored = await readStored<RawEntry[]>(CORPUS_KEY);
    if (stored?.value.length) {
      if (Date.now() - stored.savedAt > CORPUS_TTL) later(async () => writeStored(CORPUS_KEY, await inLane("refresh", buildCorpus)));
      return prepare(stored.value);
    }
  }
  const rows = await buildCorpus();
  if (rows.length) later(() => writeStored(CORPUS_KEY, rows));
  return prepare(rows);
}

/** 서버 인스턴스마다 한 번 읽어 메모리에 둔다(하루). 실패하면 다음 검색 때 다시 읽는다. */
let corpus: { at: number; value: Promise<Entry[]> } | null = null;
function getCorpus(): Promise<Entry[]> {
  if (!corpus || Date.now() - corpus.at > CORPUS_TTL) {
    const value = loadCorpus();
    corpus = { at: Date.now(), value };
    value.catch(() => (corpus = null));
  }
  return corpus.value;
}

export function searchArticles(q: string): Promise<ArticleSearch> {
  return searchArticlesShared(q);
}

const searchArticlesShared = unstable_cache(
  async (q: string): Promise<ArticleSearch> => {
    const terms = queryTerms(q);
    const squashed = terms.map(squash).filter(Boolean);
    if (!squashed.length) return { hits: [] };
    const entries = await getCorpus();
    const hits: (ArticleHit & { score: number; order: number })[] = [];
    for (const e of entries) {
      if (!squashed.every((t) => e.hay.includes(t))) continue;
      const titleHit = squashed.some((t) => e.titleSq.includes(t));
      const count = squashed.reduce((n, t) => n + (e.hay.split(t).length - 1), 0);
      const base = siteLawHref(e.lawId) ?? "";
      hits.push({
        lawId: e.lawId,
        lawName: e.lawName,
        // ?hl= 로 검색어를 넘기면 법령 화면이 그 낱말을 음영으로 칠하고 조문으로 옮긴다(LawFind).
        href: `${base}${base.includes("?") ? "&" : "?"}hl=${encodeURIComponent(q)}#${e.anchor}`,
        label: e.label,
        title: e.title,
        snippet: makeSnippet(e.text, terms),
        titleHit,
        score: (titleHit ? 1000 : 0) + Math.min(count, 50),
        order: e.order,
      });
    }
    // 조문 제목에 검색어가 있는 조문 → 검색어가 많이 나오는 조문 → 세무인 메뉴 순서
    hits.sort((a, b) => b.score - a.score || a.order - b.order);
    return {
      hits: hits.slice(0, 300).map((h) => ({
        lawId: h.lawId,
        lawName: h.lawName,
        href: h.href,
        label: h.label,
        title: h.title,
        snippet: h.snippet,
        titleHit: h.titleHit,
      })),
    };
  },
  ["site-search", "articles", "v4"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

/** 법제처 본문검색에 걸렸지만 세무인에 본문 화면이 없는 법령 (국가법령정보센터로 연결). */
export const searchOtherLaws = unstable_cache(
  async (q: string): Promise<LawHit[]> => {
    const body = await searchLaws(q, "body", 1, 100);
    return body.items.filter((h) => !siteLawHref(h.id));
  },
  ["site-search", "other-laws", "v1"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

