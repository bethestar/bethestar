"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setTagFollow } from "@/app/community/actions";
import { tagLabel } from "@/lib/communityShared";

function useFollow(boardId: string, tag: string, on: boolean) {
  const [state, flip] = useOptimistic(on);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const next = !state;
      flip(next);
      setFailed(!(await setTagFollow(boardId, tag, next)));
    });
  return { state, toggle, failed };
}

const bell = "M15 14.5H5c1-1 1.5-2.3 1.5-4.5a3.5 3.5 0 0 1 7 0c0 2.2.5 3.5 1.5 4.5ZM8.5 17a1.7 1.7 0 0 0 3 0";

export function Bell() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d={bell} />
    </svg>
  );
}

/** 게시판 목록에서 말머리를 골랐을 때: 그 말머리 새 글 알림 켜기·끄기 */
export function TagFollowButton({ boardId, tag, on }: { boardId: string; tag: string; on: boolean }) {
  const { state, toggle, failed } = useFollow(boardId, tag, on);
  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={state}
        className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[13px] ${state ? "font-semibold text-brand-700" : "text-gray-500 hover:text-gray-900"}`}
      >
        <Bell />
        {tagLabel(tag)} 새 글 알림 {state ? "받는 중" : "받기"}
      </button>
      {failed && <span className="text-[13px] text-red-600" role="alert">저장하지 못했어요</span>}
    </>
  );
}

/** 관심 말머리 고르기 화면의 말머리 하나 */
export function TagFollowChip({ boardId, tag, on }: { boardId: string; tag: string; on: boolean }) {
  const { state, toggle, failed } = useFollow(boardId, tag, on);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={state}
      className={`inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] ${
        failed ? "border-red-400 text-red-600" : state ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-gray-300 text-gray-700 hover:border-gray-400"
      }`}
    >
      {tagLabel(tag)}
      {failed && " (저장 못 함)"}
    </button>
  );
}
