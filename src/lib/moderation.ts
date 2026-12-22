/**
 * 신고·차단·이용 제한·운영 알림(Supabase). 표 구조와 권한: supabase/migrations/0020_moderation.sql
 * 0020 을 아직 실행하지 않은 DB 에서는 모든 조회가 "없음"으로 떨어진다(화면은 예전과 같다).
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { HiddenOriginal } from "@/lib/communityShared";

/** 로그인 쿠키가 있는가(없으면 회원 전용 조회를 아예 하지 않아 로그아웃 화면 속도는 그대로다) */
async function hasSessionCookie(): Promise<boolean> {
  return (await cookies()).getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
}

/** 내가 차단한 회원 id. 한 화면을 그리는 동안 한 번만 조회한다 */
export const getBlockedIds = cache(async (): Promise<string[]> => {
  if (!(await hasSessionCookie())) return [];
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("user_blocks").select("blocked_id").limit(500);
  if (error || !data) return [];
  return (data as { blocked_id: string }[]).map((r) => r.blocked_id).filter((id) => /^[0-9a-f-]{36}$/.test(id));
});

export interface BlockedMember {
  id: string;
  nickname: string;
}

/** 차단한 회원 목록(내 정보 → 차단한 회원) */
export async function getBlockedMembers(): Promise<BlockedMember[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("user_blocks")
    .select("blocked_id, created_at, member:profiles!user_blocks_blocked_id_fkey(nickname)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) console.error("[moderation] blocks failed:", error.code, error.message);
  if (error || !data) return [];
  type R = { blocked_id: string; member: { nickname: string } | { nickname: string }[] | null };
  return (data as unknown as R[]).map((r) => {
    const m = Array.isArray(r.member) ? r.member[0] : r.member;
    return { id: r.blocked_id, nickname: m?.nickname || "회원" };
  });
}

export interface WriteBan {
  reason: string;
  /** "2026-12-28 21:00까지" 또는 "기한 없음" */
  untilText: string;
}

/** 한국 시간 "YYYY-MM-DD HH:MM" */
export function kstText(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 지금 걸려 있는 내 글쓰기 제한. 없으면 null */
export const getMyWriteBan = cache(async (userId: string): Promise<WriteBan | null> => {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("member_sanctions")
    .select("reason, until")
    .eq("user_id", userId)
    .eq("kind", "write_ban")
    .is("lifted_at", null)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error || !data) return null;
  const now = Date.now();
  const live = (data as { reason: string; until: string | null }[]).find((s) => !s.until || new Date(s.until).getTime() > now);
  if (!live) return null;
  return { reason: live.reason, untilText: live.until ? `${kstText(live.until)}까지` : "기한 없음" };
});

/** 지금 사용자가 운영자인가 */
export const isAdmin = cache(async (): Promise<boolean> => {
  if (!(await hasSessionCookie())) return false;
  const supabase = await createClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("is_admin");
  return !error && data === true;
});

/** 가려진 글·댓글의 원래 내용과 사유. 글쓴이 본인과 운영자에게만 돌아온다(그 밖에는 빈 결과) */
export async function getHiddenOriginals(postId: string): Promise<{ post?: HiddenOriginal; comments: Record<string, HiddenOriginal> }> {
  const out: { post?: HiddenOriginal; comments: Record<string, HiddenOriginal> } = { comments: {} };
  const supabase = await createClient();
  if (!supabase) return out;
  const id = Number(postId);
  const [p, c] = await Promise.all([
    supabase.from("mod_hidden").select("title, body, reason").eq("post_id", id).maybeSingle(),
    supabase
      .from("mod_hidden")
      .select("comment_id, body, reason, comment:comments!mod_hidden_comment_id_fkey!inner(post_id)")
      .eq("comment.post_id", id)
      .limit(200),
  ]);
  if (p.data) {
    const r = p.data as { title: string | null; body: string; reason: string };
    out.post = { title: r.title ?? undefined, body: r.body, reason: r.reason };
  }
  for (const r of (c.data ?? []) as unknown as { comment_id: number; body: string; reason: string }[]) {
    out.comments[String(r.comment_id)] = { body: r.body, reason: r.reason };
  }
  return out;
}

export type ModNoticeKind = "hidden" | "restored" | "removed" | "report_done" | "report_dismissed" | "warn" | "write_ban" | "lifted" | "semusa_ok" | "semusa_no";

export interface ModNotice {
  id: string;
  kind: ModNoticeKind;
  subject: string;
  detail: string;
  createdAt: string;
  read: boolean;
}

/** 내 운영 알림(최신순): 내 글이 가려짐·삭제됨, 신고 처리 결과, 이용 제한 */
export async function getModNotices(userId: string, limit = 30): Promise<ModNotice[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("mod_notices")
    .select("id, kind, subject, detail, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  type R = { id: number; kind: ModNoticeKind; subject: string; detail: string; read_at: string | null; created_at: string };
  return (data as R[]).map((r) => ({
    id: String(r.id),
    kind: r.kind,
    subject: r.subject,
    detail: r.detail,
    createdAt: kstText(r.created_at).slice(5),
    read: Boolean(r.read_at),
  }));
}
