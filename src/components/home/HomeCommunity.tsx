import Link from "next/link";
import { communityCategories } from "@/lib/menuData";
import { getLatestPosts, getPopularPosts } from "@/lib/community";
import PostList from "@/components/community/PostList";
import HomeBoardTabs from "@/components/home/HomeBoardTabs";

/** 홈 화면의 커뮤니티 영역: 오늘의 인기글 + 게시판별 최신글 */
export default async function HomeCommunity() {
  const boardsShown = communityCategories.filter((c) => c.id !== "jobs");
  const [popular, ...latest] = await Promise.all([
    getPopularPosts(5),
    ...boardsShown.map((b) => getLatestPosts(b.id, 5)),
  ]);
  const boards = boardsShown.map((b, i) => ({ id: b.id, label: b.label, posts: latest[i] }));

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-extrabold text-gray-900">오늘의 인기글</h2>
        <Link href="/community" className="text-sm text-gray-500 hover:text-brand-700">
          커뮤니티 &rarr;
        </Link>
      </div>
      <div className="mt-1">
        <PostList posts={popular} ranked compact emptyText="추천을 받은 글이 여기에 모여요." />
      </div>

      <div className="mt-6">
        <HomeBoardTabs boards={boards} />
      </div>
    </section>
  );
}
