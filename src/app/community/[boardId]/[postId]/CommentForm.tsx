"use client";

import { useActionState, useEffect, useRef } from "react";
import { addComment, type FormState } from "@/app/community/actions";

/** 댓글 쓰기 칸. parentId를 주면 그 댓글에 다는 답글 칸이 된다. */
export default function CommentForm({
  postId,
  boardId,
  parentId,
  defaultBody = "",
  onDone,
  onCancel,
}: {
  postId: string;
  boardId: string;
  parentId?: string;
  defaultBody?: string;
  /** 저장이 끝나면(답글 칸 닫기 등) */
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(addComment, {});
  const ref = useRef<HTMLFormElement>(null);
  const sent = useRef(false);
  useEffect(() => {
    if (pending) {
      sent.current = true;
      return;
    }
    if (!sent.current) return;
    sent.current = false;
    if (!state.error) {
      ref.current?.reset();
      onDone?.();
    }
  }, [pending, state, onDone]);

  const reply = Boolean(parentId);
  const fieldId = reply ? `reply-${parentId}` : "comment";
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="boardId" value={boardId} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <label htmlFor={fieldId} className="sr-only">{reply ? "답글" : "댓글"}</label>
      <textarea
        id={fieldId}
        name="body"
        required
        maxLength={5000}
        rows={reply ? 2 : 3}
        defaultValue={defaultBody}
        autoFocus={reply}
        onFocus={(e) => {
          // "@닉네임 " 뒤에 커서를 둔다
          const el = e.currentTarget;
          el.setSelectionRange(el.value.length, el.value.length);
        }}
        placeholder={reply ? "답글을 남겨 주세요" : "댓글을 남겨 주세요"}
        className="w-full rounded-lg border border-gray-300 bg-white p-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
      />
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="h-10 rounded-lg px-4 text-sm text-gray-500 hover:text-gray-800">
            취소
          </button>
        )}
        <button type="submit" disabled={pending}
          className="h-10 rounded-lg bg-ink px-5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
          {pending ? "등록 중…" : reply ? "답글 등록" : "댓글 등록"}
        </button>
      </div>
    </form>
  );
}
