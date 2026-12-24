"use client";

import { useActionState, useEffect, useRef } from "react";
import { updateComment, type FormState } from "@/app/community/actions";
import { AiCheck } from "@/components/community/AiMark";

/** 댓글·답글 고치기 칸(그 자리에서 열린다) */
export default function CommentEditForm({
  commentId,
  postId,
  boardId,
  body,
  ai = false,
  onDone,
}: {
  commentId: string;
  postId: string;
  boardId: string;
  body: string;
  ai?: boolean;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateComment, {});
  const sent = useRef(false);
  useEffect(() => {
    if (pending) {
      sent.current = true;
      return;
    }
    if (sent.current && state.ok) {
      sent.current = false;
      onDone();
    }
  }, [pending, state, onDone]);

  return (
    <form action={action} className="mt-2 space-y-2">
      <input type="hidden" name="commentId" value={commentId} />
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="boardId" value={boardId} />
      <label htmlFor={`edit-${commentId}`} className="sr-only">고칠 내용</label>
      <textarea
        id={`edit-${commentId}`}
        name="body"
        required
        maxLength={5000}
        rows={3}
        defaultValue={body}
        autoFocus
        className="w-full rounded-lg border border-gray-300 bg-white p-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
      />
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <div className="flex items-center justify-end gap-2">
        <AiCheck small defaultChecked={ai} />
        <button type="button" onClick={onDone} className="h-10 rounded-lg px-4 text-sm text-gray-500 hover:text-gray-800">
          취소
        </button>
        <button type="submit" disabled={pending}
          className="h-10 rounded-lg bg-ink px-5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
          {pending ? "저장 중…" : "저장"}
        </button>
      </div>
    </form>
  );
}
