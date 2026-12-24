import Link from "next/link";
import { listPosts, listSize } from "@/lib/community";
import BoardTabs from "@/components/community/BoardTabs";
import PostList from "@/components/community/PostList";
import { ListFailed, MoreLink } from "@/components/community/PostPager";
import WriteFab from "@/components/community/WriteFab";

export const metadata = { title: "전체 글 | 세무인 커뮤니티" };

const WRITE_HREF = "/community/free/write";

const VIEWS = [
  { id: "", label: "최신글", help: "모든 게시판의 글을 최신순으로 모았어요." },
  { id: "week", label: "이번 주 인기글", help: "최근 7일 동안 추천을 받은 글, 추천·댓글 많은 순" },
];

/** 게시판 구분 없는 글 목록: 최신글, 이번 주 인기글(?f=week). 글마다 게시판 이름을 붙인다 */
export default async function AllPostsPage({ searchParams }: { searchParams: Promise<{ f?: string; n?: string }> }) {
  const { f, n } = await searchParams;
  const view = VIEWS.find((v) => v.id === f) ?? VIEWS[0];
  const size = listSize(n);
  const { posts, more, failed } = await listPosts({ limit: size, filter: view.id });

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs current="all" />
      <h1 className="sr-only">전체 글</h1>
      <ul className="mt-4 flex gap-0.5" aria-label="보기">
        {VIEWS.map((v) => (
          <li key={v.id || "all"}>
            <Link
              href={v.id ? `/community/all?f=${v.id}` : "/community/all"}
              aria-current={v === view ? "true" : undefined}
              className={`inline-flex h-8 items-center rounded-md px-2.5 text-[13px] ${
                v === view ? "bg-gray-100 font-semibold text-gray-900" : "text-gray-500 hover:text-gray-900"
              }`}
            >
              {v.label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-gray-500">{view.help}</p>
      <div className="mt-4 border-t border-gray-200">
        {failed ? (
          <ListFailed />
        ) : (
          <PostList
            posts={posts}
            showBoard
            ranked={view.id === "week"}
            emptyText={view.id === "week" ? "이번 주 추천을 받은 글이 아직 없어요." : "아직 올라온 글이 없어요."}
            writeHref={WRITE_HREF}
          />
        )}
      </div>
      {more && <MoreLink path="/community/all" f={view.id} size={size} />}
      <WriteFab href={WRITE_HREF} />
    </div>
  );
}
