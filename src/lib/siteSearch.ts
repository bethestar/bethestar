import "server-only";
import { createClient } from "@/lib/supabase/server";
import { TAX_LAW_IDS } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { otherLawCategories } from "@/lib/menuData";
import { timeAgo, type Post } from "@/lib/community";

// 상단 검색창의 통합·분야별 검색.
// 검색어 규칙(국가법령정보센터·국세법령정보시스템과 같은 방식): 띄어쓰기는 AND(모든 단어 포함),
// 큰따옴표로 묶으면 그 문구 그대로 찾는다.

export const SEARCH_TYPES = [
  { id: "all", label: "통합" },
  { id: "law", label: "법령" },
  { id: "case", label: "판례" },
  { id: "post", label: "커뮤니티" },
] as const;
export type SearchType = (typeof SEARCH_TYPES)[number]["id"];

export const CASE_COURTS = [
  { id: "supreme", label: "대법원" },
  { id: "lower", label: "하급심" },
  { id: "tribunal", label: "조세심판원" },
] as const;
export type CaseCourtTab = (typeof CASE_COURTS)[number]["id"];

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

// ───────────── 법령ID → 사이트 안 주소 ─────────────

const SITE_LAW_HREF = new Map<string, string>();
const TAX_SECTION = { law: "", decree: "/enforcement-decree", rule: "/enforcement-rules" } as const;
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
  "id, board_id, tag, title, answer_state, comment_count, like_count, created_at, author:profiles!posts_author_id_fkey(nickname, role)";

type Row = {
  id: number;
  board_id: string;
  tag: string | null;
  title: string;
  answer_state: Post["answer"] | null;
  comment_count: number;
  like_count: number;
  created_at: string;
  author: { nickname: string; role: string } | { nickname: string; role: string }[] | null;
};

export interface PostHitList {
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
  let req = supabase.from("posts").select(POST_COLUMNS, { count: "exact" });
  // or() 를 여러 번 걸면 서로 AND 로 묶인다: (제목에 A 또는 본문에 A) 그리고 (제목에 B 또는 본문에 B)
  for (const t of terms) req = req.or(`title.ilike.*${t}*,body.ilike.*${t}*`);
  const from = (page - 1) * perPage;
  const { data, error, count } = await req.order("created_at", { ascending: false }).range(from, from + perPage - 1);
  if (error) console.error("[search] posts failed:", error.code, error.message);
  if (error || !data) return empty;
  const items = (data as unknown as Row[]).map((r) => {
    const a = Array.isArray(r.author) ? (r.author[0] ?? null) : r.author;
    return {
      id: String(r.id),
      boardId: r.board_id,
      tag: r.tag ?? undefined,
      title: r.title,
      authorRole: a?.role ?? "",
      authorName: a?.nickname ?? "",
      createdAt: timeAgo(r.created_at),
      comments: r.comment_count,
      likes: r.like_count,
      answer: r.answer_state ?? undefined,
    };
  });
  return { total: count ?? items.length, page, perPage, items };
}
