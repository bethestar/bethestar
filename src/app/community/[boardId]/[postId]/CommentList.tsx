"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type { Comment } from "@/lib/communityShared";
import { deleteComment } from "@/app/community/actions";
import CommentForm from "./CommentForm";
import CommentEditForm from "./CommentEditForm";
import RefText from "@/components/community/RefText";

/**
 * 댓글 목록. 답글은 한 단까지: 댓글 바로 아래에 들여 쓴다.
 * 답글에 답글을 달면 같은 댓글 아래에 "@닉네임"을 붙여 이어 쓴다.
 * 내 댓글·답글에는 수정·삭제가 붙는다.
 */
export default function CommentList({
  comments,
  postId,
  boardId,
  postAuthorId,
  signedIn,
  meId,
  loginHref,
}: {
  comments: Comment[];
  postId: string;
  boardId: string;
  postAuthorId: string;
  signedIn: boolean;
  meId?: string;
  loginHref: string;
}) {
  // 열린 답글 칸: 어느 댓글 묶음 아래인지 + 미리 넣을 "@닉네임"
  const [open, setOpen] = useState<{ rootId: string; mention: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const stopEdit = useCallback(() => setEditing(null), []);

  const ids = new Set(comments.map((c) => c.id));
  const roots = comments.filter((c) => !c.parentId || !ids.has(c.parentId));
  const repliesOf = new Map<string, Comment[]>();
  for (const c of comments) {
    if (c.parentId && ids.has(c.parentId)) repliesOf.set(c.parentId, [...(repliesOf.get(c.parentId) ?? []), c]);
  }

  const actionClass = "text-xs font-semibold text-gray-500 hover:text-brand-700";

  const replyButton = (rootId: string, mention: string) =>
    signedIn ? (
      <button
        type="button"
        onClick={() => setOpen(open?.rootId === rootId && open.mention === mention ? null : { rootId, mention })}
        className={actionClass}
      >
        답글
      </button>
    ) : (
      <Link href={loginHref} className={actionClass}>답글</Link>
    );

  const ownButtons = (c: Comment) =>
    meId && c.authorId === meId && !c.deleted ? (
      <>
        <button type="button" onClick={() => setEditing(c.id)} className="text-xs text-gray-400 hover:text-gray-800">
          수정
        </button>
        <form
          action={deleteComment}
          onSubmit={(e) => {
            if (!window.confirm(c.parentId ? "이 답글을 지울까요?" : "이 댓글을 지울까요?")) e.preventDefault();
          }}
          className="inline"
        >
          <input type="hidden" name="commentId" value={c.id} />
          <input type="hidden" name="postId" value={postId} />
          <input type="hidden" name="boardId" value={boardId} />
          <button type="submit" className="text-xs text-gray-400 hover:text-red-600">삭제</button>
        </form>
      </>
    ) : null;

  /** 글쓴이 줄 + 본문(또는 고치기 칸) + 버튼 줄 */
  const body = (c: Comment, rootId: string, mention: string) => {
    if (c.deleted) return <p className="text-[15px] text-gray-400">삭제된 댓글입니다.</p>;
    return (
      <>
        <p className="text-xs text-gray-500">
          <span className="font-semibold text-gray-800">{c.authorName}</span>{c.authorRole && <> · {c.authorRole}</>} · {c.createdAt}
          {c.edited && <span className="ml-1 text-gray-400">(수정됨)</span>}
          {c.authorId === postAuthorId && <span className="ml-1 text-brand-700">글쓴이</span>}
        </p>
        {editing === c.id ? (
          <CommentEditForm commentId={c.id} postId={postId} boardId={boardId} body={c.body} onDone={stopEdit} />
        ) : (
          <>
            <RefText text={c.body} refs={c.refs ?? []} className="mt-1 whitespace-pre-wrap break-words text-[15px] text-gray-900" />
            <div className="mt-1.5 flex items-center gap-3">
              {replyButton(rootId, mention)}
              {ownButtons(c)}
            </div>
          </>
        )}
      </>
    );
  };

  return (
    <ul className="mt-3">
      {roots.map((c) => {
        const replies = repliesOf.get(c.id) ?? [];
        return (
          <li key={c.id} id={`c${c.id}`} className="scroll-mt-40 border-b border-gray-100 py-3 target:bg-brand-50/50">
            {body(c, c.id, "")}

            {(replies.length > 0 || open?.rootId === c.id) && (
              <ul className="mt-2 space-y-2 border-l-2 border-gray-200 pl-3 sm:ml-2 sm:pl-4" aria-label="답글">
                {replies.map((r) => (
                  <li key={r.id} id={`c${r.id}`} className="scroll-mt-40 rounded-lg bg-gray-50 px-3 py-2.5 target:ring-2 target:ring-brand-300">
                    {body(r, c.id, r.authorName ? `@${r.authorName} ` : "")}
                  </li>
                ))}
                {open?.rootId === c.id && (
                  <li key={`form-${open.mention}`}>
                    <CommentForm postId={postId} boardId={boardId} parentId={c.id} defaultBody={open.mention} onDone={close} onCancel={close} />
                  </li>
                )}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
