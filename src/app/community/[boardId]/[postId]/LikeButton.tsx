"use client";

import { useOptimistic, useTransition } from "react";
import { toggleLike } from "@/app/community/actions";

/** 추천 버튼: 누르는 즉시 숫자·색을 바꾸고, 저장은 뒤에서 한다. 실패하면 서버 값으로 돌아간다. */
export default function LikeButton({ postId, boardId, liked, likes }: { postId: string; boardId: string; liked: boolean; likes: number }) {
  const [state, flip] = useOptimistic({ liked, likes }, (s) => ({ liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) }));
  const [, startTransition] = useTransition();

  return (
    <form
      action={(form) =>
        startTransition(async () => {
          flip(null);
          await toggleLike(form);
        })
      }
    >
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="boardId" value={boardId} />
      <button type="submit" aria-pressed={state.liked}
        className={`h-11 rounded-full border px-5 text-sm font-semibold ${state.liked ? "border-brand-600 bg-brand-50 text-brand-700" : "border-gray-300 text-gray-700 hover:border-gray-400"}`}>
        추천 {state.likes}
      </button>
    </form>
  );
}
