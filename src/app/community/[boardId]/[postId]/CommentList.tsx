"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type { Comment } from "@/lib/communityShared";
import CommentForm from "./CommentForm";

/**
 * 댓글 목록. 답글은 한 단까지: 댓글 바로 아래에 들여 쓴다.
 * 답글에 답글을 달면 같은 댓글 아래에 "@닉네임"을 붙여 이어 쓴다.
 */
export default function CommentList({
  comments,
  postId,
  boardId,
  postAuthorId,
  signedIn,
  loginHref,
}: {
  comments: Comment[];
  postId: string;
  boardId: string;
  postAuthorId: string;
  signedIn: boolean;
  loginHref: string;
}) {
  // 열린 답글 칸: 어느 댓글 묶음 아래인지 + 미리 넣을 "@닉네임"
  const [open, setOpen] = useState<{ rootId: string; mention: string } | null>(null);
  const close = useCallback(() => setOpen(null), []);

  const ids = new Set(comments.map((c) => c.id));
  const roots = comments.filter((c) => !c.parentId || !ids.has(c.parentId));
  const repliesOf = new Map<string, Comment[]>();
  for (const c of comments) {
    if (c.parentId && ids.has(c.parentId)) repliesOf.set(c.parentId, [...(repliesOf.get(c.parentId) ?? []), c]);
  }

  const replyButton = (rootId: string, mention: string) =>
    signedIn ? (
      <button
        type="button"
        onClick={() => setOpen(open?.rootId === rootId && open.mention === mention ? null : { rootId, mention })}
        className="text-xs font-semibold text-gray-500 hover:text-brand-700"
      >
        답글
      </button>
    ) : (
      <Link href={loginHref} className="text-xs font-semibold text-gray-500 hover:text-brand-700">답글</Link>
    );

  const meta = (c: Comment) => (
    <p className="text-xs text-gray-500">
      <span className="font-semibold text-gray-800">{c.authorName}</span> · {c.authorRole} · {c.createdAt}
      {c.authorId === postAuthorId && <span className="ml-1 text-brand-700">글쓴이</span>}
    </p>
  );

  return (
    <ul className="mt-3">
      {roots.map((c) => {
        const replies = repliesOf.get(c.id) ?? [];
        return (
          <li key={c.id} id={`c${c.id}`} className="scroll-mt-40 target:bg-brand-50/50 border-b border-gray-100 py-3">
            {meta(c)}
            <p className="mt-1 whitespace-pre-wrap break-words text-[15px] text-gray-900">{c.body}</p>
            <div className="mt-1.5">{replyButton(c.id, "")}</div>

            {(replies.length > 0 || open?.rootId === c.id) && (
              <ul className="mt-2 space-y-2 border-l-2 border-gray-200 pl-3 sm:ml-2 sm:pl-4" aria-label="답글">
                {replies.map((r) => (
                  <li key={r.id} id={`c${r.id}`} className="scroll-mt-40 rounded-lg bg-gray-50 px-3 py-2.5 target:ring-2 target:ring-brand-300">
                    {meta(r)}
                    <p className="mt-1 whitespace-pre-wrap break-words text-[15px] text-gray-900">{r.body}</p>
                    <div className="mt-1.5">{replyButton(c.id, r.authorName ? `@${r.authorName} ` : "")}</div>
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
