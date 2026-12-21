/**
 * 커뮤니티 글 데이터(Supabase). 테이블 구조: supabase/migrations/0001_community.sql
 * Supabase 연결 값이 없으면 모든 목록이 빈 배열이다.
 */
import { createClient } from "@/lib/supabase/server";
import { HIDDEN_BOARD_IDS, HIDDEN_BOARDS_FILTER } from "@/lib/menuData";
import { getBlockedIds, isAdmin } from "@/lib/moderation";

import { QNA_TAGS, type SemusaStatus, type AnswerState, type Comment, type Post, type PostDetail } from "@/lib/communityShared";
export * from "@/lib/communityShared";

// posts→profiles 경로가 author_id 말고 post_likes(다대다)로도 이어져 PostgREST가 모호하다고 거절한다(PGRST201).
// 그래서 외래키 이름으로 관계를 지정한다.
const POST_COLUMNS =
  "id, board_id, tag, title, answer_state, comment_count, like_count, created_at, author:profiles!posts_author_id_fkey(nickname)";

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
  created_at: string;
  body?: string;
  author_id?: string;
  author: { nickname: string } | { nickname: string }[] | null;
};

type One<T> = T | T[] | null;

function one<T>(v: One<T>): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/**
 * 글쓴이의 "하시는 일"은 다른 사람에게 보이지 않는다 (2026-12-21 결정, 로그인한 회원에게도).
 * 하시는 일은 세무사 전용 게시판 접근 권한을 정하는 데만 쓴다 (communityShared canSeeBoard, DB is_semusa()).
 * 그래서 글·댓글 목록을 읽을 때 role 을 아예 가져오지 않는다. authorRole 은 세무사 전용 회색 목록의 가림 표시("***")에만 쓴다.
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
    comments: r.comment_count,
    likes: r.like_count,
    answer: r.answer_state ?? undefined,
  };
}

/**
 * 최신글. filter: "" 전체 / "popular" 추천 1개 이상 추천순 / "waiting" 답변 대기 / 말머리(양도 등)
 */
export async function getLatestPosts(boardId?: string, limit = 20, filter = ""): Promise<Post[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  // 운영자가 가린 글(0020 hidden_at)은 목록·인기글에서 뺀다. 글 주소로 들어오면 가려진 글 안내가 보인다
  let q = supabase.from("posts").select(POST_COLUMNS).is("hidden_at", null);
  if (boardId) q = q.eq("board_id", boardId);
  else if (HIDDEN_BOARD_IDS.length) q = q.not("board_id", "in", HIDDEN_BOARDS_FILTER);
  if (filter === "popular") q = q.gt("like_count", 0).order("like_count", { ascending: false });
  else if (filter === "waiting") q = q.eq("answer_state", "waiting");
  else if ((QNA_TAGS as readonly string[]).includes(filter)) q = q.eq("tag", filter);
  // 내가 차단한 회원의 글은 목록에서 뺀다(로그아웃이면 조회하지 않는다)
  const blocked = await getBlockedIds();
  if (blocked.length) q = q.not("author_id", "in", `(${blocked.join(",")})`);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
  if (error) console.error("[community] list failed:", error.code, error.message);
  if (error || !data) return [];
  return (data as unknown as Row[]).map(toPost);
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
  const supabase = await createClient();
  if (!supabase) return [];
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  let q = supabase.from("posts").select(POST_COLUMNS).is("hidden_at", null).gte("created_at", since).gt("like_count", 0);
  if (HIDDEN_BOARD_IDS.length) q = q.not("board_id", "in", HIDDEN_BOARDS_FILTER);
  const blocked = await getBlockedIds();
  if (blocked.length) q = q.not("author_id", "in", `(${blocked.join(",")})`);
  const { data, error } = await q
    .order("like_count", { ascending: false })
    .order("comment_count", { ascending: false })
    .limit(limit);
  if (error) console.error("[community] list failed:", error.code, error.message);
  if (error || !data) return [];
  return (data as unknown as Row[]).map(toPost);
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
  const r = data as unknown as Row & { edited_at?: string | null; hidden_at?: string | null };
  return {
    ...toPost(r),
    body: r.body ?? "",
    bodyHidden,
    authorId: r.author_id ?? "",
    createdAtIso: r.created_at,
    edited: Boolean(r.edited_at),
    hidden: Boolean(r.hidden_at),
  };
}

const COMMENT_COLUMNS = "id, body, author_id, created_at, author:profiles!comments_author_id_fkey(nickname)";

export async function getComments(postId: string): Promise<Comment[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const query = (cols: string) =>
    supabase.from("comments").select(cols).eq("post_id", Number(postId)).order("created_at", { ascending: true }).limit(500);
  // 새 칸(0006 답글, 0008 수정·삭제)이 아직 없는 DB면 있는 칸만 읽는다
  let data: unknown[] | null = null;
  for (const extra of [", parent_id, deleted, edited_at, hidden_at", ", parent_id, deleted, edited_at", ", parent_id", ""]) {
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
      createdAt: timeAgo(c.created_at),
      parentId: c.parent_id ? String(c.parent_id) : undefined,
      deleted: Boolean(c.deleted),
      edited: Boolean(c.edited_at),
      hidden: Boolean(c.hidden_at),
    };
  });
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

/** 내가 쓴 글(최신순) */
export async function getMyPosts(userId: string, limit = 50): Promise<Post[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("posts")
    .select(POST_COLUMNS)
    .eq("author_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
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

/** 내가 쓴 댓글(최신순)과 그 댓글이 달린 글 */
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
  });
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
