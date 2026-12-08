import Link from "next/link";
import { communityCategories } from "@/lib/menuData";
import { getLatestPosts, getPopularPosts } from "@/lib/community";
import BoardTabs from "@/components/community/BoardTabs";
import PostList from "@/components/community/PostList";

export const metadata = {
  title: "커뮤니티 | 세무인",
  description: "세무사·세무사무소 직원·경리 실무자 커뮤니티",
};

export default async function CommunityPage() {
  const [popular, latest] = await Promise.all([getPopularPosts(5), getLatestPosts(undefined, 30)]);

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs />

      <div className="mt-5">
        <h1 className="text-2xl font-extrabold text-gray-900">커뮤니티</h1>
        <p className="mt-1 text-sm text-gray-500">세무사·세무사무소 직원·경리 실무자가 함께 묻고 답하는 곳이에요.</p>
      </div>

      <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {communityCategories.map((c) => (
          <li key={c.id}>
            <Link
              href={`/community/${c.id}`}
              className={`flex h-12 items-center justify-center rounded-xl text-sm font-semibold ${
                c.id === "qna" ? "bg-brand-50 text-brand-800" : "bg-gray-100 text-gray-800"
              } hover:bg-brand-50`}
            >
              {c.label}
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-8">
        <h2 className="text-lg font-extrabold text-gray-900">오늘의 인기글</h2>
        <div className="mt-2 border-t border-gray-200">
          <PostList posts={popular} ranked compact emptyText="추천을 받은 글이 여기에 모여요." />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-extrabold text-gray-900">최신글</h2>
        <div className="mt-2 border-t border-gray-200">
          <PostList posts={latest} emptyText="아직 올라온 글이 없어요." writeHref="/community/qna/write" />
        </div>
      </section>
    </div>
  );
}
