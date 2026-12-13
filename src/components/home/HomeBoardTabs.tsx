"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PostList from "@/components/community/PostList";
import { PencilIcon } from "@/components/community/WriteFab";
import type { Post } from "@/lib/communityShared";
import { HOME_RESET_EVENT } from "@/lib/homeReset";

interface BoardLatest {
  id: string;
  label: string;
  posts: Post[];
}

/** 홈 화면: 게시판별 최신글 탭 */
export default function HomeBoardTabs({ boards }: { boards: BoardLatest[] }) {
  const [active, setActive] = useState(0);
  // 홈에서 로고·홈 버튼을 다시 누르면 첫 탭으로
  useEffect(() => {
    const reset = () => setActive(0);
    window.addEventListener(HOME_RESET_EVENT, reset);
    return () => window.removeEventListener(HOME_RESET_EVENT, reset);
  }, []);
  const board = boards[active];

  return (
    <div>
      <div role="tablist" aria-label="게시판 최신글" className="-mx-1 flex gap-4 overflow-x-auto px-1 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {boards.map((b, i) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={`border-b-2 pb-2 text-[15px] font-bold ${
              i === active ? "border-brand-600 text-brand-600" : "border-transparent text-gray-500 hover:text-gray-900"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="border-t border-gray-100">
        <PostList
          posts={board.posts}
          compact
          emptyText={board.id === "qna" ? "아직 올라온 질문이 없어요." : "아직 올라온 글이 없어요."}
          writeHref={`/community/${board.id}/write`}
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <Link href={`/community/${board.id}`} className="text-sm text-gray-500 hover:text-brand-700">
          {`${board.label} 전체 보기 →`}
        </Link>
        <Link
          href={`/community/${board.id}/write`}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700"
        >
          <PencilIcon />
          {board.id === "qna" ? "질문하기" : "글쓰기"}
        </Link>
      </div>
    </div>
  );
}
