/**
 * 커뮤니티 글 데이터(Supabase). 테이블 구조: supabase/migrations/0001_community.sql
 * Supabase 연결 값이 없으면 모든 목록이 빈 배열이다.
 */
import { createClient } from "@/lib/supabase/server";
import { HIDDEN_BOARD_IDS, HIDDEN_BOARDS_FILTER } from "@/lib/menuData";
import { getBlockedIds, isAdmin } from "@/lib/moderation";

import { isBoardTag, SEMUSA_BOARD, type SemusaStatus, type AnswerState, type Comment, type Post, type PostDetail } from "@/lib/communityShared";
export * from "@/lib/communityShared";

// posts→profiles 경로가 author_id 말고 post_likes(다대다)로도 이어져 PostgREST가 모호하다고 거절한다(PGRST201).
// 그래서 외래키 이름으로 관계를 지정한다.
const POST_COLUMNS =
  "id, board_id, tag, title, answer_state, comment_count, like_count, ai_written, view_count, image_count, created_at, author:profiles!posts_author_id_fkey(nickname, semusa_badge)";

/** "3분 전", "2시간 전", "12.3" 처럼 짧게. 한국 시간 기준 */
export function timeAgo(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  const d = new Date(new Date(iso).getTime() + 9 * 3600000);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()}`;
}

type Row = {
  id: number;
  board_id: string;
  tag: string | null;
  title: string;
  answer_state: AnswerState | null;
  comment_count: number;
  like_count: number;
  ai_written: boolean;
  view_count: number;
  image_count: number;
  created_at: string;
  active_at?: string;
  body?: string;
  author_id?: string;
  author: One<{ nickname: string; semusa_badge?: boolean }>;
};

type One<T> = T | T[] | null;

function one<T>(v: One<T>): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/**
 * 글쓴이의 "하시는 일"은 다른 사람에게 보이지 않는다 (2026-12-21 결정, 로그인한 회원에게도).
 * 하시는 일은 세무사 전용 게시판 접근 권한을 정하는 데만 쓴다 (communityShared canSeeBoard, DB is_semusa()).
 * 그래서 글·댓글 목록을 읽을 때 role 을 아예 가져오지 않는다. 확인된 세무사가 스스로 켠 표시(semusa_badge, DB 0026)만 보인다. authorRole 은 세무사 전용 회색 목록의 가림 표시("***")에만 쓴다.
 */
function toPost(r: Row): Post {
  const a = one(r.author);
  return {
    id: String(r.id),
    boardId: r.board_id,
    tag: r.tag ?? undefined,
    title: r.title,
    authorRole: "",
    authorName: a?.nickname ?? "",
    createdAt: timeAgo(r.created_at),
    freshComment: isFreshComment(r),
    comments: r.comment_count,
    likes: r.like_count,
    answer: r.answer_state ?? undefined,
    ai: r.ai_written,
    views: r.view_count,
    images: r.image_count,
    // 세무사 전용 게시판은 모두 세무사라 표시를 붙이지 않는다
    authorSemusa: Boolean(a?.semusa_badge) && r.board_id !== SEMUSA_BOARD,
  };
}

/** 글을 쓴 뒤에, 최근 하루 안에 댓글이 달렸는가. active_at(DB 0024)을 읽은 목록에서만 참이 된다 */
function isFreshComment(r: Row): boolean {
  if (!r.active_at || r.comment_count === 0) return false;
  const active = new Date(r.active_at).getTime();
  return active > new Date(r.created_at).getTime() && Date.now() - active < 86400000;
}

/** 목록에서 한 번에 보이는 글 수와 "더 보기"로 늘릴 수 있는 끝 */
export const PAGE_SIZE = 50;
export const MAX_LIST = 500;

/** 주소의 ?n= 값(보일 글 수)을 50 단위로 맞춘다. 이상한 값이면 50 */
export function listSize(n: string | undefined): number {
  const v = Math.ceil(Number(n) / PAGE_SIZE) * PAGE_SIZE;
  return Number.isFinite(v) ? Math.min(Math.max(v, PAGE_SIZE), MAX_LIST) : PAGE_SIZE;
}

export interface PostPage {
  posts: Post[];
  /** 더 볼 글이 있음 */
  more: boolean;
  /** 읽지 못함. "글이 없어요"와 구분해 알린다 */
  failed: boolean;
}

/**
 * 글 목록 한 쪽.
 * filter: "" 전체 / "popular" 추천 1개 이상 추천순 / "week" 이번 주 인기글(최근 7×24시간, 추천·댓글순) / "waiting" 답변 대기 / "accepted" 답변 채택 / 그 게시판의 말머리
 * tag: filter 가 답변 상태·인기일 때 함께 거를 말머리
 * order "active": 새 글과 새 댓글이 달린 글을 함께 최근 움직임 순으로(커뮤니티 첫 화면)
 */
export async function listPosts({
  boardId,
  limit = PAGE_SIZE,
  filter = "",
  tag = "",
  order = "created",
}: { boardId?: string; limit?: number; filter?: string; tag?: string; order?: "created" | "active" } = {}): Promise<PostPage> {
  const supabase = await createClient();
  if (!supabase) return { posts: [], more: false, failed: false };
  // 내가 차단한 회원의 글은 목록에서 뺀다(로그아웃이면 조회하지 않는다)
  const blocked = await getBlockedIds();
  const run = (byActive: boolean) => {
    // 운영자가 가린 글(0020 hidden_at)은 목록·인기글에서 뺀다. 글 주소로 들어오면 가려진 글 안내가 보인다
    let q = supabase.from("posts").select(byActive ? `${POST_COLUMNS}, active_at` : POST_COLUMNS).is("hidden_at", null);
    if (boardId) q = q.eq("board_id", boardId);
    else if (HIDDEN_BOARD_IDS.length) q = q.not("board_id", "in", HIDDEN_BOARDS_FILTER);
    if (filter === "popular") q = q.gt("like_count", 0).order("like_count", { ascending: false });
    else if (filter === "week")
      q = q
        .gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString())
        .gt("like_count", 0)
        .order("like_count", { ascending: false })
        .order("comment_count", { ascending: false });
    else if (filter === "waiting" || filter === "accepted") q = q.eq("answer_state", filter);
    else if (boardId && isBoardTag(boardId, filter)) q = q.eq("tag", filter);
    if (boardId && isBoardTag(boardId, tag)) q = q.eq("tag", tag);
    if (blocked.length) q = q.not("author_id", "in", `(${blocked.join(",")})`);
    // 한 건 더 읽어 "더 보기"가 필요한지 안다
    return q.order(byActive ? "active_at" : "created_at", { ascending: false }).limit(limit + 1);
  };
  let { data, error } = await run(order === "active");
  // 0024(active_at) 전 DB면 글 쓴 순서로 읽는다
  if (error && order === "active") ({ data, error } = await run(false));
  if (error) console.error("[community] list failed:", error.code, error.message);
  if (error || !data) return { posts: [], more: false, failed: true };
  const rows = data as unknown as Row[];
  return { posts: rows.slice(0, limit).map(toPost), more: rows.length > limit, failed: false };
}

/** 같은 게시판·같은 말머리의 다른 글(최신순). 말머리가 없는 예전 글이면 게시판 최신글 */
export async function getRelatedPosts(post: Post, limit = 5): Promise<Post[]> {
  const { posts } = await listPosts({ boardId: post.boardId, filter: post.tag ?? "", limit: limit + 1 });
  return posts.filter((p) => p.id !== post.id).slice(0, limit);
}

/** 최신글(홈 화면 탭) */
export async function getLatestPosts(boardId?: string, limit = 20): Promise<Post[]> {
  return (await listPosts({ boardId, limit })).posts;
}

/**
 * 세무사 전용 게시판을 세무사가 아닌 사람에게 회색 목록으로 보일 때 쓰는 목록.
 * DB 함수 semusa_titles(0010)가 제목·댓글 수·추천 수·날짜만 돌려준다. 글쓴이는 *** 로 가린다.
 */
export async function getSemusaTitles(limit = 50): Promise<Post[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("semusa_titles", { lim: limit });
  if (error) console.error("[community] semusa titles failed:", error.code, error.message);
  if (error || !data) return [];
  return (data as { id: number; title: string; comment_count: number; like_count: number; created_at: string }[]).map((r) => ({
    id: String(r.id),
    boardId: "semusa",
    title: r.title,
    authorRole: "***",
    authorName: "",
    createdAt: timeAgo(r.created_at),
    comments: r.comment_count,
    likes: r.like_count,
  }));
}

/** 이번 주 인기글: 최근 7일(지금부터 거꾸로 7×24시간) 글 중 추천 1개 이상, 추천·댓글 많은 순 */
export async function getPopularPosts(limit = 5): Promise<Post[]> {
  return (await listPosts({ limit, filter: "week" })).posts;
}

export async function getPost(id: string): Promise<PostDetail | null> {
  if (!/^\d+$/.test(id)) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  const get = (cols: string) => supabase.from("posts").select(cols).eq("id", Number(id)).maybeSingle();
  // 0010 뒤에는 로그아웃 상태에 본문(body) 칸 권한이 없다(42501) → 본문 없이 목록 칸만 읽는다.
  // 0008(edited_at) 전 DB면 edited_at 없이 다시 읽는다.
  let data: unknown = null;
  let error: { code: string; message: string } | null = null;
  let bodyHidden = false;
  // 0020(hidden_at) 전 DB면 hidden_at 없이 다시 읽는다.
  for (const extra of [
    ", body, author_id, edited_at, hidden_at, accepted_comment_id",
    ", body, author_id, edited_at, hidden_at",
    ", body, author_id, edited_at",
    ", body, author_id",
    ", author_id, edited_at, hidden_at",
    ", author_id, edited_at",
    ", author_id",
  ]) {
    ({ data, error } = await get(`${POST_COLUMNS}${extra}`));
    if (!error) {
      bodyHidden = !extra.includes("body");
      break;
    }
  }
  if (error) console.error("[community] getPost failed:", error.code, error.message);
  if (!data) return null;
  // 숨긴 게시판의 글은 없는 글로 본다(제목이 브라우저 탭 이름으로도 나가지 않게)
  if (HIDDEN_BOARD_IDS.includes((data as Row).board_id)) return null;
  const r = data as unknown as Row & { edited_at?: string | null; hidden_at?: string | null; accepted_comment_id?: number | null };
  return {
    ...toPost(r),
    body: r.body ?? "",
    bodyHidden,
    authorId: r.author_id ?? "",
    createdAtIso: r.created_at,
    edited: Boolean(r.edited_at),
    hidden: Boolean(r.hidden_at),
    acceptedId: r.accepted_comment_id ? String(r.accepted_comment_id) : undefined,
  };
}

const COMMENT_COLUMNS = "id, body, author_id, created_at, author:profiles!comments_author_id_fkey(nickname, semusa_badge)";

export async function getComments(postId: string): Promise<Comment[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const query = (cols: string) =>
    supabase.from("comments").select(cols).eq("post_id", Number(postId)).order("created_at", { ascending: true }).limit(500);
  // 새 칸(0006 답글, 0008 수정·삭제)이 아직 없는 DB면 있는 칸만 읽는다
  let data: unknown[] | null = null;
  for (const extra of [", parent_id, deleted, edited_at, hidden_at, like_count, ai_written", ", parent_id, deleted, edited_at, hidden_at", ", parent_id, deleted, edited_at", ", parent_id", ""]) {
    const res = await query(`${COMMENT_COLUMNS}${extra}`);
    if (!res.error) {
      data = res.data as unknown[];
      break;
    }
    console.error("[community] comments failed:", res.error.code, res.error.message);
  }
  if (!data) return [];
  return (
    data as unknown as {
      id: number;
      body: string;
      author_id: string;
      created_at: string;
      parent_id?: number | null;
      deleted?: boolean;
      edited_at?: string | null;
      hidden_at?: string | null;
      like_count?: number;
      ai_written?: boolean;
      author: Row["author"];
    }[]
  ).map((c) => {
    const a = one(c.author);
    return {
      id: String(c.id),
      body: c.body,
      authorId: c.author_id,
      authorName: a?.nickname ?? "",
      authorRole: "",
      authorSemusa: Boolean(a?.semusa_badge),
      createdAt: timeAgo(c.created_at),
      parentId: c.parent_id ? String(c.parent_id) : undefined,
      deleted: Boolean(c.deleted),
      edited: Boolean(c.edited_at),
      hidden: Boolean(c.hidden_at),
      likes: c.like_count ?? 0,
      ai: Boolean(c.ai_written),
    };
  });
}

/** 이 질문의 답변 가운데 내가 추천한 것(본인 추천만 읽을 수 있다, DB 0025) */
export async function getMyAnswerLikes(commentIds: string[]): Promise<string[]> {
  if (!commentIds.length) return [];
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("comment_likes").select("comment_id").in("comment_id", commentIds.map(Number));
  if (error) console.error("[community] answer likes failed:", error.code, error.message);
  return ((data ?? []) as { comment_id: number }[]).map((r) => String(r.comment_id));
}

/** 내가 고른 관심 말머리("게시판:말머리"). 읽지 못하면 null */
export async function getMyTagFollows(): Promise<string[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("tag_follows").select("board_id, tag");
  if (error) console.error("[community] tag follows failed:", error.code, error.message);
  return data ? (data as { board_id: string; tag: string }[]).map((r) => `${r.board_id}:${r.tag}`) : null;
}

/** 내 답변 가운데 질문한 회원이 채택한 수(내 질문에 내가 단 답을 스스로 채택한 것은 뺀다) */
export async function getMyAcceptedCount(userId: string): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { count, error } = await supabase
    .from("comments")
    .select("id, post:posts!posts_accepted_comment_id_fkey!inner(id)", { count: "exact", head: true })
    .eq("author_id", userId)
    .eq("deleted", false)
    .is("hidden_at", null)
    .neq("post.author_id", userId);
  if (error) console.error("[community] accepted count failed:", error.code, error.message);
  return count ?? 0;
}

/** 확인된 세무사 표시를 켰는가 */
export async function getMySemusaBadge(userId: string): Promise<boolean> {
  const supabase = await createClient();
  if (!supabase) return false;
  const { data } = await supabase.from("profiles").select("semusa_badge").eq("id", userId).maybeSingle();
  return Boolean(data?.semusa_badge);
}

/** 지금 사용자가 이 글을 추천했는지 */
export async function hasLiked(postId: string, userId: string): Promise<boolean> {
  const supabase = await createClient();
  if (!supabase) return false;
  const { data } = await supabase
    .from("post_likes")
    .select("post_id")
    .eq("post_id", Number(postId))
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

/** 내가 쓴 글(최신순). 숨긴 게시판 글은 뺀다 */
export async function getMyPosts(userId: string, limit = 50): Promise<Post[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  let q = supabase.from("posts").select(POST_COLUMNS).eq("author_id", userId);
  if (HIDDEN_BOARD_IDS.length) q = q.not("board_id", "in", HIDDEN_BOARDS_FILTER);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
  if (error) console.error("[community] my posts failed:", error.code, error.message);
  if (error || !data) return [];
  return (data as unknown as Row[]).map(toPost);
}

export interface MyComment {
  id: string;
  body: string;
  createdAt: string;
  postId: string;
  boardId: string;
  postTitle: string;
}

/** 내가 쓴 댓글(최신순)과 그 댓글이 달린 글. 숨긴 게시판 글에 단 댓글은 뺀다 */
export async function getMyComments(userId: string, limit = 50): Promise<MyComment[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const mine = () =>
    supabase
      .from("comments")
      .select("id, body, created_at, post_id, post:posts!comments_post_id_fkey(title, board_id)")
      .eq("author_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
  // 지운 댓글(자리만 남은 것)은 빼고, 0008 전 DB면 그냥 읽는다
  let { data, error } = await mine().eq("deleted", false);
  if (error) ({ data, error } = await mine());
  if (error) console.error("[community] my comments failed:", error.code, error.message);
  if (error || !data) return [];
  type R = {
    id: number;
    body: string;
    created_at: string;
    post_id: number;
    post: { title: string; board_id: string } | { title: string; board_id: string }[] | null;
  };
  return (data as unknown as R[]).map((r) => {
    const p = one(r.post);
    return {
      id: String(r.id),
      body: r.body,
      createdAt: timeAgo(r.created_at),
      postId: String(r.post_id),
      boardId: p?.board_id ?? "",
      postTitle: p?.title ?? "",
    };
  }).filter((r) => !HIDDEN_BOARD_IDS.includes(r.boardId));
}

export interface ReceivedComment {
  id: string;
  body: string;
  createdAt: string;
  createdAtIso: string;
  authorName: string;
  /** post: 내 글에 단 댓글 / reply: 내 댓글에 단 답글 */
  kind: "post" | "reply";
  postId: string;
  boardId: string;
  postTitle: string;
}

/**
 * 받은 댓글: 남이 내 글에 단 댓글 + 남이 내 댓글에 단 답글(최신순).
 * 답글은 "내 댓글 묶음 아래 답글"과 "내 답글에 단 답글(reply_to_author)" 둘 다 찾는다.
 */
export async function getReceivedComments(userId: string, limit = 50): Promise<ReceivedComment[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const COLS =
    "id, body, created_at, post_id, author_id, deleted, author:profiles!comments_author_id_fkey(nickname), post:posts!comments_post_id_fkey!inner(title, board_id, author_id)";
  type R = {
    id: number;
    body: string;
    created_at: string;
    post_id: number;
    author_id: string;
    deleted?: boolean;
    author: One<{ nickname: string }>;
    post: One<{ title: string; board_id: string; author_id: string }>;
  };
  const base = () => supabase.from("comments").select(COLS).neq("author_id", userId).order("created_at", { ascending: false }).limit(limit);

  const { data: myComments } = await supabase
    .from("comments")
    .select("id")
    .eq("author_id", userId)
    .order("created_at", { ascending: false })
    .limit(300);
  const myIds = (myComments ?? []).map((c) => (c as { id: number }).id);

  const [onPosts, underMine, toMe] = await Promise.all([
    base().eq("post.author_id", userId),
    myIds.length ? base().in("parent_id", myIds) : Promise.resolve({ data: [], error: null }),
    base().eq("reply_to_author", userId),
  ]);
  for (const r of [onPosts, underMine, toMe]) if (r.error) console.error("[community] received failed:", r.error.code, r.error.message);

  const seen = new Map<number, ReceivedComment>();
  const add = (rows: unknown, kind: "post" | "reply") => {
    for (const r of (rows ?? []) as R[]) {
      if (r.deleted) continue;
      const p = one(r.post);
      if (p && HIDDEN_BOARD_IDS.includes(p.board_id)) continue;
      // 같은 댓글이 둘 다에 걸리면 "답글"로 본다
      if (seen.has(r.id) && kind === "post") continue;
      seen.set(r.id, {
        id: String(r.id),
        body: r.body,
        createdAt: timeAgo(r.created_at),
        createdAtIso: r.created_at,
        authorName: one(r.author)?.nickname || "회원",
        kind,
        postId: String(r.post_id),
        boardId: p?.board_id ?? "",
        postTitle: p?.title ?? "",
      });
    }
  };
  add(underMine.data, "reply");
  add(toMe.data, "reply");
  add(onPosts.data, "post");
  return [...seen.values()].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)).slice(0, limit);
}

/**
 * 세무사 전용 게시판 열람 여부와 내 확인 상태(DB 0022). 로그아웃이면 조회하지 않는다.
 * ok: 확인된 세무사이거나 운영자. 상태를 읽지 못하면 status "error"(열지 않고 화면에 알린다).
 */
export async function getSemusaAccess(signedIn: boolean): Promise<{ ok: boolean; status: SemusaStatus }> {
  if (!signedIn) return { ok: false, status: "not_semusa" };
  const supabase = await createClient();
  if (!supabase) return { ok: false, status: "error" };
  const [{ data, error }, admin] = await Promise.all([supabase.rpc("my_semusa_status"), isAdmin()]);
  if (error) console.error("[community] semusa status failed:", error.code, error.message);
  const status: SemusaStatus = error ? "error" : (["not_semusa", "none", "requested", "verified", "rejected"].includes(String(data)) ? (data as SemusaStatus) : "error");
  return { ok: status === "verified" || admin, status };
}
