import Link from "next/link";
import { getLatestPosts } from "@/lib/community";
import BoardTabs from "@/components/community/BoardTabs";
import PostList from "@/components/community/PostList";
import WriteFab from "@/components/community/WriteFab";

export const metadata = { title: "전체 글 | 세무인 커뮤니티" };

const WRITE_HREF = "/community/free/write";

/** 게시판 구분 없이 최신글. 글마다 게시판 이름을 붙인다 */
export default async function AllPostsPage() {
  const posts = await getLatestPosts(undefined, 50);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs current="all" />
      <h1 className="sr-only">전체 글</h1>
      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="text-sm text-gray-500">모든 게시판의 글을 최신순으로 모았어요.</p>
        <Link
          href={WRITE_HREF}
          className="hidden h-10 shrink-0 items-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 lg:inline-flex"
        >
          글쓰기
        </Link>
      </div>
      <div className="mt-4 border-t border-gray-200">
        <PostList posts={posts} showBoard emptyText="아직 올라온 글이 없어요." writeHref={WRITE_HREF} />
      </div>
      <WriteFab href={WRITE_HREF} />
    </div>
  );
}
