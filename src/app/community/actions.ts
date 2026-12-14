"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { communityCategories } from "@/lib/menuData";
import { QNA_TAGS, SEMUSA_BOARD } from "@/lib/community";

export interface FormState {
  error?: string;
  ok?: boolean;
}

async function requireUser() {
  const supabase = await createClient();
  if (!supabase) return { supabase: null, user: null } as const;
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user } as const;
}

/** 약관 동의 기록이 없는 회원은 글·댓글을 쓰기 전에 동의 화면(/agree)으로 보낸다 */
function requireAgreed(user: { user_metadata?: Record<string, unknown> }, back: string) {
  if (!user.user_metadata?.terms_agreed_at) redirect(`/agree?next=${encodeURIComponent(back)}`);
}

export async function createPost(_prev: FormState, form: FormData): Promise<FormState> {
  const boardId = String(form.get("boardId") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const tagRaw = String(form.get("tag") ?? "");
  if (!communityCategories.some((c) => c.id === boardId)) return { error: "게시판을 찾을 수 없어요." };
  if (title.length < 2 || title.length > 100) return { error: "제목은 2~100자로 써 주세요." };
  if (body.length < 2 || body.length > 20000) return { error: "본문을 2자 이상 써 주세요." };
  const tag = boardId === "qna" && (QNA_TAGS as readonly string[]).includes(tagRaw) ? tagRaw : null;
  if (boardId === "qna" && !tag) return { error: "세목(말머리)을 골라 주세요." };

  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/${boardId}/write`);
  requireAgreed(user, `/community/${boardId}/write`);

  const { data, error } = await supabase
    .from("posts")
    .insert({ board_id: boardId, tag, title, body, author_id: user.id })
    .select("id")
    .single();
  if (error || !data) {
    // 세무사 전용 게시판은 DB 규칙(0010)이 세무사가 아닌 회원의 글을 거절한다(42501)
    if (boardId === SEMUSA_BOARD && error?.code === "42501") return { error: "세무사 회원만 글을 쓸 수 있어요." };
    return { error: "글을 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  }

  revalidatePath("/community", "layout");
  revalidatePath("/");
  redirect(`/community/${boardId}/${data.id}`);
}

export async function addComment(_prev: FormState, form: FormData): Promise<FormState> {
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  const body = String(form.get("body") ?? "").trim();
  const parentRaw = String(form.get("parentId") ?? "");
  if (!/^\d+$/.test(postId)) return { error: "글을 찾을 수 없어요." };
  if (parentRaw && !/^\d+$/.test(parentRaw)) return { error: "댓글을 찾을 수 없어요." };
  if (body.length < 1 || body.length > 5000) return { error: parentRaw ? "답글을 써 주세요." : "댓글을 써 주세요." };

  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/${boardId}/${postId}`);
  requireAgreed(user, `/community/${boardId}/${postId}`);

  // 답글에 단 답글은 DB(0006 트리거)가 맨 위 댓글 아래로 붙인다
  const row = { post_id: Number(postId), body, author_id: user.id, ...(parentRaw ? { parent_id: Number(parentRaw) } : {}) };
  const { error } = await supabase.from("comments").insert(row);
  if (error) {
    console.error("[community] comment insert failed:", error.code, error.message);
    return { error: parentRaw ? "답글을 저장하지 못했어요." : "댓글을 저장하지 못했어요." };
  }
  revalidatePath(`/community/${boardId}/${postId}`);
  return {};
}

export async function toggleLike(form: FormData) {
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  if (!/^\d+$/.test(postId)) return;
  const { supabase, user } = await requireUser();
  if (!supabase) return;
  if (!user) redirect(`/login?next=/community/${boardId}/${postId}`);

  const id = Number(postId);
  const { data } = await supabase
    .from("post_likes")
    .select("post_id")
    .eq("post_id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (data) await supabase.from("post_likes").delete().eq("post_id", id).eq("user_id", user.id);
  else await supabase.from("post_likes").insert({ post_id: id, user_id: user.id });
  revalidatePath(`/community/${boardId}/${postId}`);
}

export async function deletePost(form: FormData) {
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  if (!/^\d+$/.test(postId)) return;
  const { supabase, user } = await requireUser();
  if (!supabase || !user) return;
  await supabase.from("posts").delete().eq("id", Number(postId)).eq("author_id", user.id);
  revalidatePath("/community", "layout");
  redirect(`/community/${boardId}`);
}

/** 글 고치기: 본인 글만(RLS도 막는다). 말머리는 세무 Q&A만 */
export async function updatePost(_prev: FormState, form: FormData): Promise<FormState> {
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const tagRaw = String(form.get("tag") ?? "");
  if (!/^\d+$/.test(postId)) return { error: "글을 찾을 수 없어요." };
  if (title.length < 2 || title.length > 100) return { error: "제목은 2~100자로 써 주세요." };
  if (body.length < 2 || body.length > 20000) return { error: "본문을 2자 이상 써 주세요." };
  const tag = boardId === "qna" && (QNA_TAGS as readonly string[]).includes(tagRaw) ? tagRaw : null;
  if (boardId === "qna" && !tag) return { error: "세목(말머리)을 골라 주세요." };

  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/${boardId}/${postId}/edit`);

  const { data, error } = await supabase
    .from("posts")
    .update({ title, body, tag })
    .eq("id", Number(postId))
    .eq("author_id", user.id)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[community] post update failed:", error.code, error.message);
    return { error: "글을 고치지 못했어요." };
  }
  revalidatePath("/community", "layout");
  redirect(`/community/${boardId}/${postId}`);
}

/** 댓글·답글 고치기 */
export async function updateComment(_prev: FormState, form: FormData): Promise<FormState> {
  const commentId = String(form.get("commentId") ?? "");
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!/^\d+$/.test(commentId) || !/^\d+$/.test(postId)) return { error: "댓글을 찾을 수 없어요." };
  if (body.length < 1 || body.length > 5000) return { error: "내용을 써 주세요." };

  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/${boardId}/${postId}`);

  const { data, error } = await supabase
    .from("comments")
    .update({ body })
    .eq("id", Number(commentId))
    .eq("author_id", user.id)
    .eq("deleted", false)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[community] comment update failed:", error.code, error.message);
    return { error: "고치지 못했어요." };
  }
  revalidatePath(`/community/${boardId}/${postId}`);
  return { ok: true };
}

/**
 * 댓글·답글 지우기. 답글이 달린 댓글은 답글을 살리려고 "삭제된 댓글입니다."로만 바꾼다.
 * 답글을 지워 "삭제된 댓글" 아래에 답글이 하나도 안 남으면 그 댓글도 지운다.
 */
export async function deleteComment(form: FormData) {
  const commentId = String(form.get("commentId") ?? "");
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  if (!/^\d+$/.test(commentId) || !/^\d+$/.test(postId)) return;
  const { supabase, user } = await requireUser();
  if (!supabase || !user) return;
  const id = Number(commentId);

  const { data: target } = await supabase
    .from("comments")
    .select("id, parent_id, author_id")
    .eq("id", id)
    .maybeSingle();
  if (!target || target.author_id !== user.id) return;

  const { count } = await supabase.from("comments").select("id", { count: "exact", head: true }).eq("parent_id", id);
  if ((count ?? 0) > 0) {
    await supabase.from("comments").update({ deleted: true }).eq("id", id).eq("author_id", user.id);
  } else {
    await supabase.from("comments").delete().eq("id", id).eq("author_id", user.id);
    if (target.parent_id) {
      // 남은 답글이 없는 "삭제된 댓글"은 치운다(본인 것일 때만 RLS가 허락)
      const { count: left } = await supabase
        .from("comments")
        .select("id", { count: "exact", head: true })
        .eq("parent_id", target.parent_id);
      if ((left ?? 0) === 0) {
        await supabase.from("comments").delete().eq("id", target.parent_id).eq("deleted", true).eq("author_id", user.id);
      }
    }
  }
  revalidatePath(`/community/${boardId}/${postId}`);
}
