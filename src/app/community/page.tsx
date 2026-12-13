import Link from "next/link";
import { getPopularPosts } from "@/lib/community";
import BoardTabs from "@/components/community/BoardTabs";
import PostList from "@/components/community/PostList";
import WriteFab from "@/components/community/WriteFab";

export const metadata = {
  title: "커뮤니티 | 세무인",
  description: "세무사·세무사무소 직원·경리 실무자 커뮤니티",
};

/** 인기 화면에서 여는 글쓰기(게시판은 글쓰기 화면 위 칩에서 바꿀 수 있다) */
const WRITE_HREF = "/community/free/write";

/** 커뮤니티 첫 화면 = 이번 주 인기글 전체. 게시판 구분 없는 최신글은 /community/all */
export default async function CommunityPage() {
  const popular = await getPopularPosts(50);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs />

      {/* 제목은 탭(전체)·하단 탭바와 겹치므로 화면에서는 숨기고 읽기 프로그램용으로만 둔다 */}
      <h1 className="sr-only">커뮤니티</h1>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-gray-900">이번 주 인기글</h2>
            <p className="mt-0.5 text-xs text-gray-500">최근 7일 동안 추천을 받은 글, 추천·댓글 많은 순</p>
          </div>
          {/* PC용 글쓰기 버튼. 폰은 아래 떠 있는 버튼 */}
          <Link
            href={WRITE_HREF}
            className="hidden h-10 shrink-0 items-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 lg:inline-flex"
          >
            글쓰기
          </Link>
        </div>
        <div className="mt-3 border-t border-gray-200">
          <PostList posts={popular} ranked showBoard emptyText="이번 주 추천을 받은 글이 아직 없어요." writeHref={WRITE_HREF} />
        </div>
        <Link href="/community/all" className="mt-3 inline-block text-sm text-gray-500 hover:text-brand-700">
          전체 글 보기 →
        </Link>
      </section>

      <WriteFab href={WRITE_HREF} />
    </div>
  );
}
