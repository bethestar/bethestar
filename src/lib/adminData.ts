/**
 * 운영자 화면(/admin) 자료. 모든 조회는 로그인한 운영자 권한(DB 0020 is_admin 규칙)으로 읽는다.
 * 서비스 키를 쓰지 않으므로 운영자가 아니면 DB가 빈 결과나 오류를 돌려준다.
 * 회원 이메일은 어디에서도 읽지 않는다(닉네임만).
 */
import { createClient } from "@/lib/supabase/server";
import { kstText } from "@/lib/moderation";

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export interface AdminTarget {
  postId: string;
  commentId?: string;
  boardId: string;
  /** 글 제목(댓글이면 그 댓글이 달린 글 제목) */
  postTitle: string;
  /** 글 본문 또는 댓글 내용 */
  body: string;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export interface ReportGroup extends AdminTarget {
  key: string;
  /** 사유별 건수 */
  reasons: Record<string, number>;
  /** 신고자가 적은 메모 */
  notes: string[];
  reporters: string[];
  firstAt: string;
}

export interface Loaded<T> {
  items: T[];
  /** 읽지 못했으면 true (0건과 구분해 화면에 알린다) */
  failed: boolean;
}

/** 처리 기다리는 신고를 대상(글·댓글)별로 묶는다. 오래된 것부터 */
export async function getOpenReports(): Promise<Loaded<ReportGroup>> {
  const supabase = await createClient();
  if (!supabase) return { items: [], failed: true };
  const { data, error } = await supabase
    .from("reports")
    .select(
      "id, post_id, comment_id, reason, note, created_at, reporter:profiles!reports_reporter_id_fkey(nickname), post:posts!reports_post_id_fkey(board_id, title, body, author_id, created_at, author:profiles!posts_author_id_fkey(nickname)), comment:comments!reports_comment_id_fkey(body, author_id, created_at, author:profiles!comments_author_id_fkey(nickname))",
    )
    .eq("status", "open")
    .order("created_at", { ascending: true })
    .limit(500);
  if (error || !data) {
    if (error) console.error("[admin] reports failed:", error.code, error.message);
    return { items: [], failed: true };
  }
  type P = { board_id: string; title: string; body: string; author_id: string; created_at: string; author: One<{ nickname: string }> };
  type C = { body: string; author_id: string; created_at: string; author: One<{ nickname: string }> };
  type R = { post_id: number; comment_id: number | null; reason: string; note: string; created_at: string; reporter: One<{ nickname: string }>; post: One<P>; comment: One<C> };
  const groups = new Map<string, ReportGroup>();
  for (const r of data as unknown as R[]) {
    const post = one(r.post);
    const comment = one(r.comment);
    if (!post || (r.comment_id && !comment)) continue;
    const key = `${r.post_id}-${r.comment_id ?? 0}`;
    let g = groups.get(key);
    if (!g) {
      const src = comment ?? post;
      g = {
        key,
        postId: String(r.post_id),
        commentId: r.comment_id ? String(r.comment_id) : undefined,
        boardId: post.board_id,
        postTitle: post.title,
        body: src.body,
        authorId: src.author_id,
        authorName: one(src.author)?.nickname || "회원",
        createdAt: kstText(src.created_at),
        reasons: {},
        notes: [],
        reporters: [],
        firstAt: kstText(r.created_at),
      };
      groups.set(key, g);
    }
    g.reasons[r.reason] = (g.reasons[r.reason] ?? 0) + 1;
    if (r.note) g.notes.push(r.note);
    g.reporters.push(one(r.reporter)?.nickname || "회원");
  }
  return { items: [...groups.values()], failed: false };
}

export interface HiddenItem extends AdminTarget {
  key: string;
  reason: string;
  hiddenAt: string;
  /** 가린 뒤 지난 날 수 */
  days: number;
}

/** 가려 둔 글·댓글(오래된 것부터). 임시조치 기간은 30일 이내(정보통신망법 제44조의2제4항)라 지난 날 수를 함께 준다 */
export async function getHiddenItems(now = Date.now()): Promise<Loaded<HiddenItem>> {
  const supabase = await createClient();
  if (!supabase) return { items: [], failed: true };
  const { data, error } = await supabase
    .from("mod_hidden")
    .select(
      "id, post_id, comment_id, author_id, title, body, reason, created_at, author:profiles!mod_hidden_author_id_fkey(nickname), post:posts!mod_hidden_post_id_fkey(board_id, created_at), comment:comments!mod_hidden_comment_id_fkey(post_id, created_at, post:posts!comments_post_id_fkey(board_id, title))",
    )
    .order("created_at", { ascending: true })
    .limit(300);
  if (error || !data) {
    if (error) console.error("[admin] hidden failed:", error.code, error.message);
    return { items: [], failed: true };
  }
  type R = {
    id: number; post_id: number | null; comment_id: number | null; author_id: string; title: string | null; body: string; reason: string; created_at: string;
    author: One<{ nickname: string }>;
    post: One<{ board_id: string; created_at: string }>;
    comment: One<{ post_id: number; created_at: string; post: One<{ board_id: string; title: string }> }>;
  };
  const items: HiddenItem[] = [];
  for (const r of data as unknown as R[]) {
    const post = one(r.post);
    const comment = one(r.comment);
    const parent = comment ? one(comment.post) : null;
    const postId = r.post_id ?? comment?.post_id;
    const boardId = post?.board_id ?? parent?.board_id;
    if (!postId || !boardId) continue;
    items.push({
      key: String(r.id),
      postId: String(postId),
      commentId: r.comment_id ? String(r.comment_id) : undefined,
      boardId,
      postTitle: r.title ?? parent?.title ?? "",
      body: r.body,
      authorId: r.author_id,
      authorName: one(r.author)?.nickname || "회원",
      createdAt: kstText((post ?? comment)!.created_at),
      reason: r.reason,
      hiddenAt: kstText(r.created_at),
      days: Math.floor((now - new Date(r.created_at).getTime()) / 86400000),
    });
  }
  return { items, failed: false };
}

/** PostgREST or() 안에 넣을 검색어: 구분 기호와 와일드카드를 뺀다 */
function likeTerm(q: string): string {
  return q.replace(/[%_,()\\"'*]/g, " ").trim().slice(0, 40);
}

/** 최근 글·댓글(가려진 것 제외). q 가 있으면 제목·내용에서 찾는다 */
export async function getRecentContent(q: string): Promise<Loaded<AdminTarget & { key: string }>> {
  const supabase = await createClient();
  if (!supabase) return { items: [], failed: true };
  const term = likeTerm(q);
  let posts = supabase
    .from("posts")
    .select("id, board_id, title, body, author_id, created_at, author:profiles!posts_author_id_fkey(nickname)")
    .is("hidden_at", null)
    .order("created_at", { ascending: false })
    .limit(20);
  let comments = supabase
    .from("comments")
    .select("id, post_id, body, author_id, created_at, author:profiles!comments_author_id_fkey(nickname), post:posts!comments_post_id_fkey!inner(board_id, title)")
    .is("hidden_at", null)
    .eq("deleted", false)
    .order("created_at", { ascending: false })
    .limit(20);
  if (term) {
    posts = posts.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
    comments = comments.ilike("body", `%${term}%`);
  }
  const [p, c] = await Promise.all([posts, comments]);
  if (p.error || c.error) {
    console.error("[admin] recent failed:", p.error?.message, c.error?.message);
    return { items: [], failed: true };
  }
  type P = { id: number; board_id: string; title: string; body: string; author_id: string; created_at: string; author: One<{ nickname: string }> };
  type C = { id: number; post_id: number; body: string; author_id: string; created_at: string; author: One<{ nickname: string }>; post: One<{ board_id: string; title: string }> };
  const rows: (AdminTarget & { key: string; at: string })[] = [];
  for (const r of (p.data ?? []) as unknown as P[]) {
    rows.push({ key: `p${r.id}`, postId: String(r.id), boardId: r.board_id, postTitle: r.title, body: r.body, authorId: r.author_id, authorName: one(r.author)?.nickname || "회원", createdAt: kstText(r.created_at), at: r.created_at });
  }
  for (const r of (c.data ?? []) as unknown as C[]) {
    const post = one(r.post);
    if (!post) continue;
    rows.push({ key: `c${r.id}`, postId: String(r.post_id), commentId: String(r.id), boardId: post.board_id, postTitle: post.title, body: r.body, authorId: r.author_id, authorName: one(r.author)?.nickname || "회원", createdAt: kstText(r.created_at), at: r.created_at });
  }
  rows.sort((a, b) => (a.at < b.at ? 1 : -1));
  return { items: rows.slice(0, 30), failed: false };
}

export interface AdminMember {
  id: string;
  nickname: string;
  joined: string;
  posts: number;
  comments: number;
  warns: number;
  /** 하시는 일 */
  role: string;
  ban?: { id: string; untilText: string; reason: string };
}

/** 회원 목록(글쓰기 제한 중인 회원이 먼저, 그다음 최근 가입 순). 닉네임으로 찾는다 */
export async function getMembers(q: string): Promise<Loaded<AdminMember>> {
  const supabase = await createClient();
  if (!supabase) return { items: [], failed: true };
  const { data, error } = await supabase.rpc("admin_members", { p_query: q.trim().slice(0, 40), p_limit: 50 });
  if (error || !data) {
    if (error) console.error("[admin] members failed:", error.code, error.message);
    return { items: [], failed: true };
  }
  type R = { id: string; nickname: string; role: string | null; created_at: string; post_count: number; comment_count: number; warn_count: number; ban_id: number | null; ban_until: string | null; ban_reason: string | null };
  return {
    failed: false,
    items: (data as R[]).map((r) => ({
      id: r.id,
      nickname: r.nickname || "닉네임 없음",
      joined: kstText(r.created_at).slice(0, 10),
      posts: Number(r.post_count),
      comments: Number(r.comment_count),
      warns: Number(r.warn_count),
      role: r.role ?? "",
      ban: r.ban_id ? { id: String(r.ban_id), untilText: r.ban_until ? `${kstText(r.ban_until)}까지` : "기한 없음", reason: r.ban_reason ?? "" } : undefined,
    })),
  };
}

export interface SourceStat {
  source: string;
  medium: string;
  campaign: string;
  visits: number;
  signups: number;
}

/** 홍보 유입 경로(DB 0021): 최근 days 일 동안 꼬리표별 방문·가입 수. 가입이 많은 순 */
export async function getSourceStats(days: number): Promise<Loaded<SourceStat>> {
  const supabase = await createClient();
  if (!supabase) return { items: [], failed: true };
  const { data, error } = await supabase.rpc("admin_source_stats", { p_days: days });
  if (error || !data) {
    if (error) console.error("[admin] source stats failed:", error.code, error.message);
    return { items: [], failed: true };
  }
  type R = { source: string; medium: string; campaign: string; visits: number; signups: number };
  return {
    failed: false,
    items: (data as R[]).map((r) => ({
      source: r.source,
      medium: r.medium,
      campaign: r.campaign,
      visits: Number(r.visits),
      signups: Number(r.signups),
    })),
  };
}

export interface SemusaCheck {
  userId: string;
  nickname: string;
  role: string;
  realName: string;
  office: string;
  phone: string;
  status: "requested" | "verified" | "rejected";
  rejectReason: string;
  requestedAt: string;
  decidedAt: string;
}

/** 세무사 확인 요청(DB 0022): 기다리는 요청이 먼저, 그다음 최근 처리 순. 성명·전화는 처리 뒤 지워져 빈 칸이다 */
export async function getSemusaChecks(): Promise<Loaded<SemusaCheck>> {
  const supabase = await createClient();
  if (!supabase) return { items: [], failed: true };
  const { data, error } = await supabase.rpc("admin_semusa_checks", { p_limit: 100 });
  if (error || !data) {
    if (error) console.error("[admin] semusa checks failed:", error.code, error.message);
    return { items: [], failed: true };
  }
  type R = { user_id: string; nickname: string; role: string; real_name: string; office: string; phone: string; status: SemusaCheck["status"]; reject_reason: string; requested_at: string; decided_at: string | null };
  return {
    failed: false,
    items: (data as R[]).map((r) => ({
      userId: r.user_id,
      nickname: r.nickname || "닉네임 없음",
      role: r.role,
      realName: r.real_name,
      office: r.office,
      phone: r.phone,
      status: r.status,
      rejectReason: r.reject_reason,
      requestedAt: kstText(r.requested_at),
      decidedAt: r.decided_at ? kstText(r.decided_at) : "",
    })),
  };
}
