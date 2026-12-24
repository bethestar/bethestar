"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { communityCategories } from "@/lib/menuData";
import { isBoardTag, isBodyOptional, SEMUSA_BOARD } from "@/lib/community";
import { refRows } from "@/lib/communityRefs";
import { checkRuleRefs, getRefFinder } from "@/lib/communityLawCatalog";
import { getMyWriteBan } from "@/lib/moderation";
import { imagePathsOf, parseImages, removeFiles, setPostImages, sweepMyFiles } from "@/lib/postImages";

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
type Supa = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/**
 * 세무·회계 Q&A 글·댓글의 근거 조문을 post_refs 에 다시 적는다(법령 화면 "Q&A n" 칩이 센다, DB 0013).
 * 본문에서 찾은 조문을 조 단위로 적고, 예전 것은 지운다. 표가 아직 없거나 실패해도 글 저장은 그대로 둔다.
 */
async function syncRefs(supabase: Supa, boardId: string, postId: number, commentId: number | null, body: string | null) {
  if (boardId !== "qna") return;
  // 폼의 게시판 값만 믿지 않고 실제 글의 게시판을 다시 본다
  const { data: post } = await supabase.from("posts").select("board_id").eq("id", postId).maybeSingle();
  if (post?.board_id !== "qna") return;
  let del = supabase.from("post_refs").delete().eq("post_id", postId);
  del = commentId === null ? del.is("comment_id", null) : del.eq("comment_id", commentId);
  const { error: delErr } = await del;
  if (delErr) {
    console.error("[community] post_refs delete failed:", delErr.code, delErr.message);
    return;
  }
  const keys = body ? refRows(await checkRuleRefs(getRefFinder().find(body))).slice(0, 30) : [];
  if (!keys.length) return;
  // 조문은 doc_id·anchor, 통칙·집행기준·판례는 ref_key (DB 0014)
  // 두 묶음을 따로 넣어 한쪽이 실패해도(예: 0014 실행 전) 다른 쪽은 남게 한다
  const articles = keys.flatMap((k) => ("refKey" in k ? [] : [{ post_id: postId, comment_id: commentId, doc_id: k.docId, anchor: k.anchor }]));
  const others = keys.flatMap((k) => ("refKey" in k ? [{ post_id: postId, comment_id: commentId, ref_key: k.refKey }] : []));
  for (const rows of [articles, others] as Record<string, unknown>[][]) {
    if (!rows.length) continue;
    const { error } = await supabase.from("post_refs").insert(rows);
    if (error) console.error("[community] post_refs insert failed:", error.code, error.message);
  }
}

/** DB가 쓰기를 거절했을 때(42501): 글쓰기 제한 중이면 그 안내 문구, 아니면 null (DB 0020) */
async function banMessage(code: string | undefined, userId: string): Promise<string | null> {
  if (code !== "42501") return null;
  const ban = await getMyWriteBan(userId);
  return ban ? `글쓰기가 제한되어 있어요 (${ban.untilText}). 사유는 알림에서 볼 수 있어요.` : null;
}

/** DB가 쓰기 횟수 제한으로 거절했는가(0022 posts_rate_limit·comments_rate_limit) */
function isRateLimited(error: { code?: string; message?: string } | null | undefined): boolean {
  return error?.code === "P0001" && /write rate limit/.test(error.message ?? "");
}

function requireAgreed(user: { user_metadata?: Record<string, unknown> }, back: string) {
  if (!user.user_metadata?.terms_agreed_at) redirect(`/agree?next=${encodeURIComponent(back)}`);
}

/** 새 글·고친 글 검사. 문제가 없으면 null */
function checkPost(boardId: string, tag: string, title: string, body: string): string | null {
  if (!isBoardTag(boardId, tag)) return "말머리를 골라 주세요.";
  if (title.length < 2 || title.length > 100) return "제목은 2~100자로 써 주세요.";
  if (body.length > 20000) return "본문은 20,000자까지 쓸 수 있어요.";
  if (body.length < 2 && !(isBodyOptional(boardId) && body === "")) return "본문을 2자 이상 써 주세요.";
  return null;
}

export async function createPost(_prev: FormState, form: FormData): Promise<FormState> {
  const boardId = String(form.get("boardId") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const tag = String(form.get("tag") ?? "");
  if (!communityCategories.some((c) => c.id === boardId)) return { error: "게시판을 찾을 수 없어요." };
  const invalid = checkPost(boardId, tag, title, body);
  if (invalid) return { error: invalid };

  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/${boardId}/write`);
  requireAgreed(user, `/community/${boardId}/write`);
  const images = parseImages(form.get("images"), user.id);
  if (!images) return { error: "그림을 올리지 못했어요. 그림을 뺐다가 다시 넣어 주세요." };

  const { data, error } = await supabase
    .from("posts")
    .insert({ board_id: boardId, tag, title, body, ai_written: form.get("ai") === "on", author_id: user.id })
    .select("id")
    .single();
  if (error || !data) {
    const banned = await banMessage(error?.code, user.id);
    if (banned) return { error: banned };
    // 세무사 전용 게시판은 DB 규칙(0010)이 세무사가 아닌 회원의 글을 거절한다(42501)
    if (boardId === SEMUSA_BOARD && error?.code === "42501") return { error: "운영자가 확인한 세무사 회원만 글을 쓸 수 있어요." };
    if (isRateLimited(error)) return { error: "글을 너무 자주 쓰고 있어요. 10분에 3개, 하루 20개까지 쓸 수 있어요. 잠시 뒤 다시 시도해 주세요." };
    return { error: "글을 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  }
  if (images.length) {
    // 그림을 잇지 못하면 그림 빠진 글이 남지 않게 글을 거두고 다시 올리게 한다(쓰던 칸은 그대로 남는다)
    if (!(await setPostImages(supabase, Number(data.id), images))) {
      await supabase.from("posts").delete().eq("id", data.id).eq("author_id", user.id);
      return { error: "그림을 저장하지 못했어요. 잠시 뒤 다시 올려 주세요." };
    }
    after(() => sweepMyFiles(supabase, user.id));
  }
  await syncRefs(supabase, boardId, Number(data.id), null, body);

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
  // 세무·회계 Q&A: 글에 바로 단 것은 답변, 그 아래는 댓글이라 부른다
  const what = boardId === "qna" ? (parentRaw ? "댓글" : "답변") : parentRaw ? "답글" : "댓글";
  if (body.length < 1 || body.length > 5000) return { error: `${what} 내용을 1~5,000자로 써 주세요.` };

  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/${boardId}/${postId}`);
  requireAgreed(user, `/community/${boardId}/${postId}`);

  // 답글에 단 답글은 DB(0006 트리거)가 맨 위 댓글 아래로 붙인다
  const row = { post_id: Number(postId), body, ai_written: form.get("ai") === "on", author_id: user.id, ...(parentRaw ? { parent_id: Number(parentRaw) } : {}) };
  const { data: added, error } = await supabase.from("comments").insert(row).select("id").single();
  if (error || !added) {
    if (error) console.error("[community] comment insert failed:", error.code, error.message);
    const banned = await banMessage(error?.code, user.id);
    if (banned) return { error: banned };
    if (isRateLimited(error)) return { error: "너무 자주 쓰고 있어요. 댓글·답변은 1분에 5개, 하루 100개까지 쓸 수 있어요. 잠시 뒤 다시 시도해 주세요." };
    return { error: `${what}을 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.` };
  }
  await syncRefs(supabase, boardId, Number(postId), Number(added.id), body);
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

/** 세무·회계 Q&A 답변 추천·추천 취소. 내 답변은 추천할 수 없다(DB 0025) */
export async function toggleAnswerLike(form: FormData) {
  const commentId = String(form.get("commentId") ?? "");
  const postId = String(form.get("postId") ?? "");
  if (!/^\d+$/.test(commentId) || !/^\d+$/.test(postId)) return;
  const { supabase, user } = await requireUser();
  if (!supabase) return;
  if (!user) redirect(`/login?next=/community/qna/${postId}`);
  const id = Number(commentId);
  const { data } = await supabase.from("comment_likes").select("comment_id").eq("comment_id", id).maybeSingle();
  const { error } = data
    ? await supabase.from("comment_likes").delete().eq("comment_id", id).eq("user_id", user.id)
    : await supabase.from("comment_likes").insert({ comment_id: id, user_id: user.id });
  if (error) console.error("[community] answer like failed:", error.code, error.message);
  revalidatePath(`/community/qna/${postId}`);
}

/** 답변 채택(commentId)·채택 취소(commentId 없음). 질문한 회원만 된다(DB 0025 함수가 확인) */
export async function acceptAnswer(_prev: FormState, form: FormData): Promise<FormState> {
  const postId = String(form.get("postId") ?? "");
  const commentId = String(form.get("commentId") ?? "");
  if (!/^\d+$/.test(postId) || (commentId && !/^\d+$/.test(commentId))) return { error: "답변을 찾을 수 없어요." };
  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/qna/${postId}`);
  const { error } = commentId
    ? await supabase.rpc("accept_answer", { p_comment: Number(commentId) })
    : await supabase.rpc("unaccept_answer", { p_post: Number(postId) });
  if (error) {
    console.error("[community] accept failed:", error.code, error.message);
    const banned = await banMessage(error.code, user.id);
    return { error: banned ?? (commentId ? "채택하지 못했어요. 새로고침한 뒤 다시 시도해 주세요." : "채택을 취소하지 못했어요. 새로고침한 뒤 다시 시도해 주세요.") };
  }
  revalidatePath("/community", "layout");
  revalidatePath("/");
  return { ok: true };
}

export async function deletePost(form: FormData) {
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  if (!/^\d+$/.test(postId)) return;
  const { supabase, user } = await requireUser();
  if (!supabase || !user) return;
  const files = await imagePathsOf(supabase, Number(postId));
  const { data: gone } = await supabase.from("posts").delete().eq("id", Number(postId)).eq("author_id", user.id).select("id");
  if (gone?.length) await removeFiles(supabase, files);
  revalidatePath("/community", "layout");
  redirect(`/community/${boardId}`);
}

/** 글 고치기: 본인 글만(RLS도 막는다). 게시판은 바꾸지 않는다 */
export async function updatePost(_prev: FormState, form: FormData): Promise<FormState> {
  const postId = String(form.get("postId") ?? "");
  const boardId = String(form.get("boardId") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  const tag = String(form.get("tag") ?? "");
  if (!/^\d+$/.test(postId)) return { error: "글을 찾을 수 없어요." };
  const invalid = checkPost(boardId, tag, title, body);
  if (invalid) return { error: invalid };

  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) redirect(`/login?next=/community/${boardId}/${postId}/edit`);
  const images = parseImages(form.get("images"), user.id);
  if (!images) return { error: "그림을 올리지 못했어요. 그림을 뺐다가 다시 넣어 주세요." };

  const { data, error } = await supabase
    .from("posts")
    .update({ title, body, tag, ai_written: form.get("ai") === "on" })
    .eq("id", Number(postId))
    .eq("author_id", user.id)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[community] post update failed:", error.code, error.message);
    // 글쓰기 제한 중이거나 가려진 글이면 DB가 고친 줄 0개로 돌려준다(0020)
    const ban = await getMyWriteBan(user.id);
    return { error: ban ? `글쓰기가 제한되어 있어요 (${ban.untilText}).` : "글을 고치지 못했어요." };
  }
  if (!(await setPostImages(supabase, Number(postId), images))) return { error: "글은 고쳤지만 그림을 저장하지 못했어요. 다시 저장해 주세요." };
  await syncRefs(supabase, boardId, Number(postId), null, body);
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
    .update({ body, ai_written: form.get("ai") === "on" })
    .eq("id", Number(commentId))
    .eq("author_id", user.id)
    .eq("deleted", false)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[community] comment update failed:", error.code, error.message);
    return { error: "고치지 못했어요." };
  }
  await syncRefs(supabase, boardId, Number(postId), Number(commentId), body);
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
    // 남은 자리의 근거는 지운다(댓글을 아주 지우면 DB가 같이 지운다)
    await syncRefs(supabase, boardId, Number(postId), id, null);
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

/** 관심 말머리 켜기·끄기(DB 0026). 저장했으면 true */
export async function setTagFollow(boardId: string, tag: string, on: boolean): Promise<boolean> {
  if (!isBoardTag(boardId, tag)) return false;
  const { supabase, user } = await requireUser();
  if (!supabase || !user) return false;
  const { error } = on
    ? await supabase.from("tag_follows").insert({ user_id: user.id, board_id: boardId, tag })
    : await supabase.from("tag_follows").delete().eq("user_id", user.id).eq("board_id", boardId).eq("tag", tag);
  // 다른 창에서 이미 켠 것(23505)은 켜진 것으로 본다
  const ok = !error || error.code === "23505";
  if (!ok) console.error("[community] tag follow failed:", error.code, error.message);
  revalidatePath("/me/tags");
  revalidatePath(`/community/${boardId}`);
  return ok;
}

/** 확인된 세무사 표시 켜기·끄기. 확인된 세무사가 아니면 DB(0026 on_profile_badge)가 꺼진 채로 둔다 */
export async function setSemusaBadge(on: boolean): Promise<boolean> {
  const { supabase, user } = await requireUser();
  if (!supabase || !user) return false;
  const { data, error } = await supabase.from("profiles").update({ semusa_badge: on }).eq("id", user.id).select("semusa_badge").maybeSingle();
  if (error) console.error("[community] badge failed:", error.code, error.message);
  revalidatePath("/community", "layout");
  revalidatePath("/me");
  revalidatePath("/");
  return data?.semusa_badge === on;
}

/** 세무사 확인 요청(DB 0022). 하시는 일이 세무사인 회원만 보낼 수 있다 */
export async function requestSemusaCheck(_prev: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  const office = String(form.get("office") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim();
  if (name.length < 2 || name.length > 30) return { error: "성명을 2~30자로 적어 주세요." };
  if (office.length < 2 || office.length > 60) return { error: "사무소명을 2~60자로 적어 주세요." };
  if (phone.length > 20) return { error: "전화번호를 20자 안으로 적어 주세요." };
  const { supabase, user } = await requireUser();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  if (!user) return { error: "로그인해 주세요." };
  const { error } = await supabase.rpc("request_semusa_check", { p_name: name, p_office: office, p_phone: phone });
  if (error) {
    console.error("[community] semusa request failed:", error.code, error.message);
    return { error: error.code === "42501" ? "내 정보에서 하시는 일을 세무사로 바꾼 뒤 요청해 주세요." : "요청을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  }
  revalidatePath("/community/semusa");
  return { ok: true };
}
