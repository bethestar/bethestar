import Link from "next/link";
import { communityCategories } from "@/lib/menuData";
import { getLatestPosts, getPopularPosts, SEMUSA_BOARD } from "@/lib/community";
import PostList from "@/components/community/PostList";
import HomeBoardTabs from "@/components/home/HomeBoardTabs";

/** 홈 화면의 커뮤니티 영역: 이번 주 인기글 + 게시판별 최신글 */
export default async function HomeCommunity() {
  // 세무사 전용은 홈 탭에 두지 않는다(세무사가 아니면 늘 빈 목록으로 보여서)
  const boardsShown = communityCategories.filter((c) => c.id !== "jobs" && c.id !== SEMUSA_BOARD);
  const [popular, all, ...latest] = await Promise.all([
    getPopularPosts(5), // 홈은 PC·폰 모두 5개, 전체(최대 50개)는 /community
    getLatestPosts(undefined, 5),
    ...boardsShown.map((b) => getLatestPosts(b.id, 5)),
  ]);
  // 맨 앞 "전체" 탭은 게시판 구분 없는 최신글(구인·구직 포함)
  const boards = [
    { id: "all", label: "전체", posts: all },
    ...boardsShown.map((b, i) => ({ id: b.id, label: b.label, posts: latest[i] })),
  ];

  return (
    // data-nosnippet: 커뮤니티는 검색에 올리지 않기로 했으므로(src/app/community/layout.tsx),
    // 홈에 보이는 글 제목도 검색 결과의 미리보기 글에 쓰이지 않게 한다. 화면에는 영향이 없다.
    <section data-nosnippet className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-extrabold text-gray-900">이번 주 인기글</h2>
        <Link href="/community" className="text-sm text-gray-500 hover:text-brand-700">
          더보기 &rarr;
        </Link>
      </div>
      <div className="mt-1">
        <PostList posts={popular} ranked compact showBoard emptyText="이번 주 추천을 받은 글이 여기에 모여요." />
      </div>

      <div className="mt-6">
        <HomeBoardTabs boards={boards} />
      </div>
    </section>
  );
}
