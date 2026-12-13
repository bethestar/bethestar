"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PostList from "@/components/community/PostList";
import WriteFab from "@/components/community/WriteFab";
import type { Post } from "@/lib/communityShared";
import { HOME_RESET_EVENT } from "@/lib/homeReset";

interface BoardLatest {
  id: string;
  label: string;
  posts: Post[];
}

/** 홈 화면: 게시판별 최신글 탭(맨 앞 "전체"는 게시판 구분 없음, id "all" → /community/all) */
export default function HomeBoardTabs({ boards }: { boards: BoardLatest[] }) {
  const [active, setActive] = useState(0);
  // 홈에서 로고·홈 버튼을 다시 누르면 첫 탭으로
  useEffect(() => {
    const reset = () => setActive(0);
    window.addEventListener(HOME_RESET_EVENT, reset);
    return () => window.removeEventListener(HOME_RESET_EVENT, reset);
  }, []);
  const board = boards[active];
  // "전체" 탭은 게시판이 없으므로 자유 게시판 글쓰기로 연다(글쓰기 화면에서 게시판을 바꿀 수 있다)
  const writeHref = `/community/${board.id === "all" ? "free" : board.id}/write`;

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div role="tablist" aria-label="게시판 최신글" className="-mx-1 flex min-w-0 gap-3 overflow-x-auto lg:gap-4 px-1 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
        <div className="flex shrink-0 items-center gap-3">
          {/* PC용 글쓰기 버튼(지금 고른 탭의 게시판). 폰은 떠 있는 버튼 */}
          <Link
            href={writeHref}
            className="-mt-1 hidden h-9 items-center rounded-lg bg-brand-600 px-3.5 text-sm font-semibold text-white hover:bg-brand-700 lg:inline-flex"
          >
            {board.id === "qna" ? "질문하기" : "글쓰기"}
          </Link>
          {/* 인기글 "더보기"와 같은 자리(오른쪽 끝)·같은 모양. 고른 탭의 게시판(전체 탭이면 /community/all)으로 */}
          <Link href={`/community/${board.id}`} className="text-sm text-gray-500 hover:text-brand-700">
            더보기 &rarr;
          </Link>
        </div>
      </div>
      <div role="tabpanel" className="border-t border-gray-100">
        <PostList
          posts={board.posts}
          compact
          showBoard={board.id === "all"}
          emptyText={board.id === "qna" ? "아직 올라온 질문이 없어요." : "아직 올라온 글이 없어요."}
          writeHref={writeHref}
        />
      </div>
      {/* 폰용 떠 있는 글쓰기 버튼: 지금 고른 탭의 게시판으로 */}
      <WriteFab href={writeHref} label={board.id === "qna" ? "질문하기" : "글쓰기"} />
    </div>
  );
}
