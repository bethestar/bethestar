import Link from "next/link";
import { notFound } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { canSeeBoard, getLatestPosts, getSemusaTitles, QNA_TAGS } from "@/lib/community";
import { getMe } from "@/lib/supabase/server";
import BoardTabs from "@/components/community/BoardTabs";
import PostList from "@/components/community/PostList";
import MembersGate from "@/components/community/MembersGate";

export function generateStaticParams() {
  return communityCategories.map((c) => ({ boardId: c.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  const board = communityCategories.find((c) => c.id === boardId);
  return { title: board ? `${board.label} | 세무인 커뮤니티` : "커뮤니티 | 세무인" };
}

/** 세무 Q&A 게시판의 거르기 칩. 글 저장소가 붙으면 ?f= 값으로 목록을 거른다. */
const QNA_FILTERS = [
  { id: "", label: "전체" },
  { id: "popular", label: "인기" },
  { id: "waiting", label: "답변 대기" },
  ...QNA_TAGS.map((t) => ({ id: t, label: t })),
];

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ f?: string }>;
}) {
  const { boardId } = await params;
  const { f = "" } = await searchParams;
  const board = communityCategories.find((c) => c.id === boardId);
  if (!board) notFound();

  // 세무사 전용 게시판: 세무사가 아니면 글쓴이를 가린 회색 목록 위에 안내 창(본문·댓글은 DB가 세무사에게만 준다)
  const me = board.id === "semusa" ? await getMe() : null;
  if (!canSeeBoard(board.id, me?.role)) {
    const titles = await getSemusaTitles(30);
    return (
      <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
        <BoardTabs current={board.id} />
        <h1 className="sr-only">{board.label}</h1>
        <p className="mt-4 text-sm text-gray-500">{board.description}</p>
        <div className="relative mt-4 min-h-[22rem] border-t border-gray-200">
          <div aria-hidden="true" inert className="pointer-events-none select-none opacity-40 grayscale">
            <PostList posts={titles} emptyText="아직 올라온 글이 없어요." />
          </div>
          <div className="absolute inset-0 bg-gray-100/50" aria-hidden="true" />
          <div className="absolute inset-x-0 top-8 mx-auto w-full max-w-md px-2">
            <div className="rounded-xl bg-white shadow-xl ring-1 ring-gray-200">
              <MembersGate kind="semusa" next={`/community/${board.id}`} signedIn={Boolean(me)} floating />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const posts = await getLatestPosts(board.id, 50, board.id === "qna" ? f : "");
  const isQna = board.id === "qna";

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs current={board.id} />

      {/* 게시판 이름은 위 탭에 이미 있으므로 화면에선 숨기고, 설명 한 줄과 PC용 글쓰기 버튼만 둔다 */}
      <h1 className="sr-only">{board.label}</h1>
      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="text-sm text-gray-500">{board.description}</p>
        <Link
          href={`/community/${board.id}/write`}
          className="hidden h-10 shrink-0 items-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 lg:inline-flex"
        >
          {isQna ? "질문하기" : "글쓰기"}
        </Link>
      </div>

      {isQna && (
        <ul className="mt-2 flex flex-wrap gap-0.5" aria-label="거르기">
          {QNA_FILTERS.map((c) => {
            const active = f === c.id;
            return (
              <li key={c.id || "all"}>
                <Link
                  href={c.id ? `/community/qna?f=${encodeURIComponent(c.id)}` : "/community/qna"}
                  aria-current={active ? "true" : undefined}
                  className={`inline-flex h-8 items-center rounded-md px-2.5 text-[13px] ${
                    active ? "bg-gray-100 font-semibold text-gray-900" : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  {c.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 border-t border-gray-200">
        <PostList
          posts={posts}
          emptyText={isQna ? "아직 올라온 질문이 없어요." : "아직 올라온 글이 없어요."}
          writeHref={`/community/${board.id}/write`}
        />
      </div>

      <Link
        href={`/community/${board.id}/write`}
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-12 items-center rounded-full bg-brand-600 px-5 text-sm font-bold text-white shadow-lg hover:bg-brand-700 lg:hidden"
      >
        {isQna ? "질문하기" : "글쓰기"}
      </Link>
    </div>
  );
}
