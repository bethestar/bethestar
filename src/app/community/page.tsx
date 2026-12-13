import { getLatestPosts, getPopularPosts } from "@/lib/community";
import BoardTabs from "@/components/community/BoardTabs";
import Link from "next/link";
import PostList from "@/components/community/PostList";
import WriteFab, { PencilIcon } from "@/components/community/WriteFab";

export const metadata = {
  title: "커뮤니티 | 세무인",
  description: "세무사·세무사무소 직원·경리 실무자 커뮤니티",
};

/** 인기 화면에서 여는 글쓰기(게시판은 글쓰기 화면 위 칩에서 바꿀 수 있다) */
const WRITE_HREF = "/community/free/write";

export default async function CommunityPage() {
  const [popular, latest] = await Promise.all([getPopularPosts(5), getLatestPosts(undefined, 30)]);

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs />

      {/* 제목은 탭(전체)·하단 탭바와 겹치므로 화면에서는 숨기고 읽기 프로그램용으로만 둔다 */}
      <h1 className="sr-only">커뮤니티</h1>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-extrabold text-gray-900">오늘의 인기글</h2>
          {/* PC용 글쓰기 버튼. 폰은 아래 떠 있는 버튼. 인기 화면은 게시판이 없으므로 자유 게시판으로 열고 글쓰기 화면에서 바꾼다 */}
          <Link
            href={WRITE_HREF}
            className="hidden h-10 shrink-0 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 lg:inline-flex"
          >
            <PencilIcon />
            글쓰기
          </Link>
        </div>
        <div className="mt-2 border-t border-gray-200">
          <PostList posts={popular} ranked compact emptyText="추천을 받은 글이 여기에 모여요." />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-extrabold text-gray-900">최신글</h2>
        <div className="mt-2 border-t border-gray-200">
          <PostList posts={latest} emptyText="아직 올라온 글이 없어요." writeHref={WRITE_HREF} />
        </div>
      </section>

      <WriteFab href={WRITE_HREF} />
    </div>
  );
}
