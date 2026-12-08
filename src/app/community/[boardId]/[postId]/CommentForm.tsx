"use client";

import { useActionState, useEffect, useRef } from "react";
import { addComment, type FormState } from "@/app/community/actions";

export default function CommentForm({ postId, boardId }: { postId: string; boardId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addComment, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!pending && !state.error) ref.current?.reset();
  }, [pending, state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="boardId" value={boardId} />
      <label htmlFor="comment" className="sr-only">댓글</label>
      <textarea id="comment" name="body" required maxLength={5000} rows={3} placeholder="댓글을 남겨 주세요"
        className="w-full rounded-lg border border-gray-300 p-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={pending}
          className="h-10 rounded-lg bg-ink px-5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
          {pending ? "등록 중…" : "댓글 등록"}
        </button>
      </div>
    </form>
  );
}
