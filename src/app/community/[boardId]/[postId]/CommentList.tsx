"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type { Comment, HiddenOriginal } from "@/lib/communityShared";
import { deleteComment } from "@/app/community/actions";
import CommentForm from "./CommentForm";
import CommentEditForm from "./CommentEditForm";
import { AcceptButton, AnswerLikeButton } from "./AnswerButtons";
import { AiBadge } from "@/components/community/AiMark";
import SemusaBadge from "@/components/community/SemusaBadge";
import RefText from "@/components/community/RefText";
import MoreMenu from "@/components/community/MoreMenu";
import { HiddenNote } from "@/components/community/ModNotes";

/**
 * 댓글 목록. 답글은 한 단까지: 댓글 바로 아래에 들여 쓴다.
 * 답글에 답글을 달면 같은 댓글 아래에 "@닉네임"을 붙여 이어 쓴다.
 * 내 댓글·답글에는 수정·삭제가, 남의 댓글에는 ⋯(신고·차단)이 붙는다.
 * 세무·회계 Q&A에서는 댓글을 "답변", 답글을 "댓글"이라 부르고, 답변마다 추천을 받고, 질문한 회원이 하나를 채택한다(맨 위 고정, 나머지는 추천순).
 * 차단한 회원의 댓글은 접어 두고, 운영 정책에 따라 가려진 댓글은 안내만 보인다.
 */
export default function CommentList({
  comments,
  postId,
  boardId,
  postAuthorId,
  signedIn,
  meId,
  loginHref,
  blockedIds = [],
  originals = {},
  canWrite = true,
  acceptedId,
  likedIds = [],
}: {
  comments: Comment[];
  postId: string;
  boardId: string;
  postAuthorId: string;
  signedIn: boolean;
  meId?: string;
  loginHref: string;
  /** 내가 차단한 회원 id */
  blockedIds?: string[];
  /** 가려진 댓글의 사유·원래 내용(내 댓글만 온다) */
  originals?: Record<string, HiddenOriginal>;
  /** 글쓰기 제한 중이면 false: 답글·수정 버튼을 숨긴다 */
  canWrite?: boolean;
  /** 채택된 답변 id (세무·회계 Q&A) */
  acceptedId?: string;
  /** 내가 추천한 답변 id (세무·회계 Q&A) */
  likedIds?: string[];
}) {
  // 열린 답글 칸: 어느 댓글 묶음 아래인지 + 미리 넣을 "@닉네임"
  const [open, setOpen] = useState<{ rootId: string; mention: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const stopEdit = useCallback(() => setEditing(null), []);
  // 차단한 회원의 댓글 가운데 눌러서 펼친 것
  const [shown, setShown] = useState<string[]>([]);

  const ids = new Set(comments.map((c) => c.id));
  const isQna = boardId === "qna";
  const isAsker = Boolean(meId) && meId === postAuthorId;
  const isAccepted = (c: Comment) => c.id === acceptedId && !c.deleted && !c.hidden;
  const roots = comments.filter((c) => !c.parentId || !ids.has(c.parentId));
  // 채택된 답변이 맨 위, 나머지는 추천 많은 순(같으면 먼저 단 순서)
  if (isQna) roots.sort((a, b) => Number(isAccepted(b)) - Number(isAccepted(a)) || b.likes - a.likes);
  const nameOf = (c: Comment) => (isQna ? (c.parentId ? "댓글" : "답변") : c.parentId ? "답글" : "댓글");
  const repliesOf = new Map<string, Comment[]>();
  for (const c of comments) {
    if (c.parentId && ids.has(c.parentId)) repliesOf.set(c.parentId, [...(repliesOf.get(c.parentId) ?? []), c]);
  }

  const actionClass = "text-xs font-semibold text-gray-500 hover:text-brand-700";

  const replyButton = (rootId: string, mention: string) =>
    !canWrite ? null : signedIn ? (
      <button
        type="button"
        onClick={() => setOpen(open?.rootId === rootId && open.mention === mention ? null : { rootId, mention })}
        className={actionClass}
      >
        {isQna ? "댓글" : "답글"}
      </button>
    ) : (
      <Link href={loginHref} className={actionClass}>{isQna ? "댓글" : "답글"}</Link>
    );

  const ownButtons = (c: Comment) =>
    meId && c.authorId === meId && !c.deleted ? (
      <>
        {!c.hidden && canWrite && (
          <button type="button" onClick={() => setEditing(c.id)} className="text-xs text-gray-400 hover:text-gray-800">
            수정
          </button>
        )}
        <form
          action={deleteComment}
          onSubmit={(e) => {
            if (!window.confirm(isAccepted(c) ? "채택된 답변이에요. 지우면 채택도 풀려요. 지울까요?" : `이 ${nameOf(c)}을 지울까요?`)) e.preventDefault();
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
    if (c.deleted) return <p className="text-[15px] text-gray-400">삭제된 {nameOf(c)}입니다.</p>;
    if (c.hidden) {
      return (
        <>
          <HiddenNote what={isQna && !c.parentId ? "답변" : "댓글"} original={originals[c.id]} small />
          {ownButtons(c) && <div className="mt-1.5 flex items-center gap-3">{ownButtons(c)}</div>}
        </>
      );
    }
    if (blockedIds.includes(c.authorId) && !shown.includes(c.id)) {
      return (
        <p className="text-[15px] text-gray-400">
          차단한 회원의 {nameOf(c)}입니다.
          <button type="button" onClick={() => setShown((v) => [...v, c.id])} className="ml-2 text-xs font-semibold text-gray-500 underline-offset-2 hover:underline">
            보기
          </button>
        </p>
      );
    }
    const other = signedIn && meId && c.authorId !== meId;
    return (
      <>
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-xs text-gray-500">
            <span className="font-semibold text-gray-800">{c.authorName}</span>{c.authorSemusa && boardId !== "semusa" && <SemusaBadge />}{c.authorRole && <> · {c.authorRole}</>} · {c.createdAt}
            {c.edited && <span className="ml-1 text-gray-400">(수정됨)</span>}
            {c.authorId === postAuthorId && <span className="ml-1 text-brand-700">{isQna ? "질문자" : "글쓴이"}</span>}
            {c.ai && <AiBadge />}
          </p>
          {other && <MoreMenu postId={postId} boardId={boardId} commentId={c.id} authorId={c.authorId} authorName={c.authorName} what={nameOf(c)} />}
        </div>
        {editing === c.id ? (
          <CommentEditForm commentId={c.id} postId={postId} boardId={boardId} body={c.body} ai={c.ai} onDone={stopEdit} />
        ) : (
          <>
            <RefText text={c.body} refs={c.refs ?? []} className="mt-1 whitespace-pre-wrap break-words text-[15px] text-gray-900" />
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {isQna && !c.parentId && <AnswerLikeButton commentId={c.id} postId={postId} liked={likedIds.includes(c.id)} likes={c.likes} canLike={signedIn && canWrite && c.authorId !== meId} />}
              {replyButton(rootId, mention)}
              {ownButtons(c)}
              {isQna && !c.parentId && isAsker && canWrite && <AcceptButton commentId={c.id} postId={postId} accepted={isAccepted(c)} />}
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
          <li key={c.id} id={`c${c.id}`} className={`scroll-mt-40 ${isAccepted(c) ? "mb-2 rounded-xl border-2 border-brand-500 px-3.5 py-3 sm:px-4" : "border-b border-gray-100 py-3 target:bg-brand-50/50"}`}>
            {isAccepted(c) && (
              <p className="mb-2 flex items-center gap-1 text-sm font-bold text-brand-700">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                  <path d="m4 10.5 4 4 8-9" />
                </svg>
                채택된 답변
              </p>
            )}
            {body(c, c.id, "")}

            {(replies.length > 0 || open?.rootId === c.id) && (
              <ul className="mt-2 space-y-2 border-l-2 border-gray-200 pl-3 sm:ml-2 sm:pl-4" aria-label={isQna ? "댓글" : "답글"}>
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
