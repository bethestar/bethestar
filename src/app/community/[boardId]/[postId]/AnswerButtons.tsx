"use client";

import { useActionState, useOptimistic, useTransition } from "react";
import { acceptAnswer, toggleAnswerLike, type FormState } from "@/app/community/actions";

/** 답변 추천. 누르는 즉시 숫자·색을 바꾸고, 실패하면 서버 값으로 돌아간다. 내 답변이면 받은 수만 보인다 */
export function AnswerLikeButton({ commentId, postId, liked, likes, canLike }: { commentId: string; postId: string; liked: boolean; likes: number; canLike: boolean }) {
  const [state, flip] = useOptimistic({ liked, likes }, (s) => ({ liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) }));
  const [, startTransition] = useTransition();
  if (!canLike) return <span className="text-xs text-gray-500">추천 {likes}</span>;
  return (
    <form
      action={(form) =>
        startTransition(async () => {
          flip(null);
          await toggleAnswerLike(form);
        })
      }
      className="inline"
    >
      <input type="hidden" name="commentId" value={commentId} />
      <input type="hidden" name="postId" value={postId} />
      <button
        type="submit"
        aria-pressed={state.liked}
        className={`h-8 rounded-full border px-3 text-xs font-semibold ${state.liked ? "border-brand-600 bg-brand-50 text-brand-700" : "border-gray-300 text-gray-700 hover:border-gray-400"}`}
      >
        추천 {state.likes}
      </button>
    </form>
  );
}

/** 질문한 회원에게만 보이는 채택하기·채택 취소 */
export function AcceptButton({ commentId, postId, accepted }: { commentId: string; postId: string; accepted: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(acceptAnswer, {});
  return (
    <form action={action} className="ml-auto">
      <input type="hidden" name="postId" value={postId} />
      {!accepted && <input type="hidden" name="commentId" value={commentId} />}
      <button
        type="submit"
        disabled={pending}
        className={
          accepted
            ? "h-8 px-1 text-xs text-gray-500 hover:text-gray-800 disabled:opacity-60"
            : "h-8 rounded-lg border border-brand-300 px-3 text-xs font-bold text-brand-700 hover:border-brand-600 hover:bg-brand-50 disabled:opacity-60"
        }
      >
        {pending ? "저장 중…" : accepted ? "채택 취소" : "채택하기"}
      </button>
      {state.error && <p className="mt-1 text-xs text-red-600" role="alert">{state.error}</p>}
    </form>
  );
}
