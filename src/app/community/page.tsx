import Link from "next/link";
import { listPosts } from "@/lib/community";
import BoardTabs from "@/components/community/BoardTabs";
import PostList from "@/components/community/PostList";
import { ListFailed } from "@/components/community/PostPager";
import WriteFab from "@/components/community/WriteFab";

export const metadata = {
  title: "커뮤니티 | 세무인",
  description: "세무사·세무사무소 직원·경리 실무자 커뮤니티",
};

/** 첫 화면에서 여는 글쓰기(게시판은 글쓰기 화면에서 바꿀 수 있다) */
const WRITE_HREF = "/community/free/write";

const more = "shrink-0 text-sm text-gray-500 hover:text-brand-700";

/**
 * 커뮤니티 첫 화면: 답변을 기다리는 질문 / 방금 올라온 글(새 댓글이 달린 글도 위로) / 이번 주 인기글.
 * 폰은 이 순서대로, PC는 방금 올라온 글이 왼쪽 넓은 칸이고 나머지가 오른쪽.
 */
export default async function CommunityPage() {
  const [waiting, latest, popular] = await Promise.all([
    listPosts({ boardId: "qna", filter: "waiting", limit: 5 }),
    listPosts({ order: "active", limit: 20 }),
    listPosts({ filter: "week", limit: 5 }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs />

      {/* 제목은 탭(홈)·하단 탭바와 겹치므로 화면에서는 숨기고 읽기 프로그램용으로만 둔다 */}
      <h1 className="sr-only">커뮤니티</h1>

      <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
        <section className="min-w-0 lg:col-start-3 lg:row-start-1" aria-labelledby="waiting-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="waiting-title" className="text-lg font-extrabold text-gray-900">답변을 기다리는 질문</h2>
            {waiting.posts.length > 0 && <Link href="/community/qna?f=waiting" className={more}>더 보기 →</Link>}
          </div>
          <div className="mt-3 border-t border-gray-200">
            {waiting.failed ? (
              <ListFailed />
            ) : waiting.posts.length > 0 ? (
              <PostList posts={waiting.posts} compact emptyText="" />
            ) : (
              <div className="flex items-center justify-between gap-3 py-3">
                <p className="text-sm text-gray-500">막힌 일이 있으면 동료에게 물어보세요.</p>
                <Link href="/community/qna/write" className="inline-flex h-9 shrink-0 items-center rounded-lg border border-brand-200 px-3.5 text-sm font-semibold text-brand-700 hover:border-brand-400">
                  질문하기
                </Link>
              </div>
            )}
          </div>
        </section>

        <section className="min-w-0 lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1" aria-labelledby="latest-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="latest-title" className="text-lg font-extrabold text-gray-900">방금 올라온 글</h2>
            <Link href="/community/all" className={more}>더 보기 →</Link>
          </div>
          <div className="mt-3 border-t border-gray-200">
            {latest.failed ? <ListFailed /> : <PostList posts={latest.posts} showBoard emptyText="아직 올라온 글이 없어요." writeHref={WRITE_HREF} />}
          </div>
        </section>

        <section className="min-w-0 lg:col-start-3 lg:row-start-2" aria-labelledby="popular-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="popular-title" className="text-lg font-extrabold text-gray-900">이번 주 인기글</h2>
            <Link href="/community/all?f=week" className={more}>더 보기 →</Link>
          </div>
          <div className="mt-3 border-t border-gray-200">
            {popular.failed ? <ListFailed /> : <PostList posts={popular.posts} ranked compact showBoard emptyText="이번 주 추천을 받은 글이 아직 없어요." />}
          </div>
        </section>
      </div>

      <WriteFab href={WRITE_HREF} />
    </div>
  );
}
