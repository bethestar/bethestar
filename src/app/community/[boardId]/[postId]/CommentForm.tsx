"use client";

import { useActionState, useEffect, useRef } from "react";
import { addComment, type FormState } from "@/app/community/actions";
import { AiCheck } from "@/components/community/AiMark";

/** 댓글 쓰기 칸. parentId를 주면 그 댓글에 다는 답글 칸이 된다. */
export default function CommentForm({
  postId,
  boardId,
  parentId,
  defaultBody = "",
  asker = false,
  onDone,
  onCancel,
}: {
  postId: string;
  boardId: string;
  parentId?: string;
  defaultBody?: string;
  /** 내가 올린 질문에 쓰는 칸 */
  asker?: boolean;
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
  const isQna = boardId === "qna";
  // 세무·회계 Q&A: 글에 바로 단 것은 답변, 그 아래는 댓글이라 부른다
  const what = isQna ? (reply ? "댓글" : "답변") : reply ? "답글" : "댓글";
  const hint = isQna && !reply ? (asker ? "직접 찾은 답이 있으면 남겨 주세요" : "아는 답을 남겨 주세요. 근거 조문을 적으면 자동으로 연결돼요") : `${what}을 남겨 주세요`;
  const fieldId = reply ? `reply-${parentId}` : "comment";
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="boardId" value={boardId} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <label htmlFor={fieldId} className="sr-only">{what}</label>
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
        placeholder={hint}
        className="w-full rounded-lg border border-gray-300 bg-white p-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
      />
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <div className="flex items-center justify-end gap-2">
        <AiCheck small />
        {onCancel && (
          <button type="button" onClick={onCancel} className="h-10 rounded-lg px-4 text-sm text-gray-500 hover:text-gray-800">
            취소
          </button>
        )}
        <button type="submit" disabled={pending}
          className="h-10 rounded-lg bg-ink px-5 text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
          {pending ? "등록 중…" : `${what} 등록`}
        </button>
      </div>
    </form>
  );
}
