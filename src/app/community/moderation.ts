"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { communityCategories } from "@/lib/menuData";
import { REPORT_REASON_LABEL } from "@/lib/communityShared";
import { sendReportMail } from "@/lib/moderationMail";

export interface ModState {
  error?: string;
  done?: string;
  at?: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function requireUser(back: string) {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(back)}`);
  return { supabase, user: data.user };
}

/** 글·댓글 신고(DB 0020 reports). 누가 신고했는지는 운영자만 본다 */
export async function reportContent(_prev: ModState, form: FormData): Promise<ModState> {
  const postId = String(form.get("postId") ?? "");
  const commentId = String(form.get("commentId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim();
  if (!/^\d+$/.test(postId) || (commentId && !/^\d+$/.test(commentId))) return { error: "대상을 찾을 수 없어요." };
  if (!REPORT_REASON_LABEL[reason]) return { error: "신고 사유를 골라 주세요." };
  if (note.length > 200) return { error: "메모는 200자까지 쓸 수 있어요." };

  const ctx = await requireUser(`/community/${boardId}/${postId}`);
  if (!ctx) return { error: "회원 기능 준비 중이에요." };
  const { error } = await ctx.supabase
    .from("reports")
    .insert({ post_id: Number(postId), comment_id: commentId ? Number(commentId) : null, reason, note });
  if (error) {
    if (error.code === "23505") return { error: "이미 신고하신 글이에요. 운영자가 확인하고 있어요." };
    if (error.code === "P0001") return { error: "오늘은 더 신고할 수 없어요. 내일 다시 해 주세요." };
    console.error("[moderation] report failed:", error.code, error.message);
    return { error: "신고하지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  const board = communityCategories.find((c) => c.id === boardId);
  await sendReportMail(board?.label ?? "커뮤니티", Boolean(commentId), reason);
  revalidatePath("/admin");
  return { done: "신고가 접수되었습니다. 운영자가 확인한 뒤 알려 드려요.", at: Date.now() };
}

/** 회원 차단: 그 회원의 글·댓글이 내 화면에서 가려지고 알림이 오지 않는다 */
export async function blockMember(_prev: ModState, form: FormData): Promise<ModState> {
  const memberId = String(form.get("memberId") ?? "");
  const back = String(form.get("back") ?? "/community");
  if (!UUID.test(memberId)) return { error: "회원을 찾을 수 없어요." };
  const ctx = await requireUser(back.startsWith("/") && !back.startsWith("//") ? back : "/community");
  if (!ctx) return { error: "회원 기능 준비 중이에요." };
  if (ctx.user.id === memberId) return { error: "나를 차단할 수는 없어요." };
  const { error } = await ctx.supabase.from("user_blocks").insert({ blocked_id: memberId });
  if (error && error.code !== "23505") {
    console.error("[moderation] block failed:", error.code, error.message);
    return { error: "차단하지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  revalidatePath("/community", "layout");
  revalidatePath("/");
  return { done: "차단했어요. 내 정보 → 차단한 회원에서 풀 수 있어요.", at: Date.now() };
}

/** 차단 풀기(내 정보 → 차단한 회원) */
export async function unblockMember(form: FormData) {
  const memberId = String(form.get("memberId") ?? "");
  if (!UUID.test(memberId)) return;
  const ctx = await requireUser("/me/blocks");
  if (!ctx) return;
  await ctx.supabase.from("user_blocks").delete().eq("blocker_id", ctx.user.id).eq("blocked_id", memberId);
  revalidatePath("/community", "layout");
  revalidatePath("/me/blocks");
  revalidatePath("/");
}
