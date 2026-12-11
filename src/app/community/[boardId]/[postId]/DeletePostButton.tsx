"use client";

import { deletePost } from "@/app/community/actions";

/** 글 삭제: 한 번 더 묻고 지운다(댓글도 같이 지워진다) */
export default function DeletePostButton({ postId, boardId }: { postId: string; boardId: string }) {
  return (
    <form
      action={deletePost}
      onSubmit={(e) => {
        if (!window.confirm("이 글을 지울까요? 달린 댓글도 함께 지워지고 되돌릴 수 없어요.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="boardId" value={boardId} />
      <button type="submit" className="h-11 rounded-full px-4 text-sm text-gray-400 hover:text-red-600">삭제</button>
    </form>
  );
}
