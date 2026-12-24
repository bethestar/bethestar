import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { canSeeBoard, CLOSED_BOARDS, getMyTagFollows, getSemusaAccess, getSemusaTitles, isBoardTag, isMembersOnlyBoard, isQnaStatus, listPosts, listSize, tagLabel, writeHref } from "@/lib/community";
import { getMe } from "@/lib/supabase/server";
import { supabaseReady } from "@/lib/supabase/config";
import BoardTabs from "@/components/community/BoardTabs";
import PostList from "@/components/community/PostList";
import MembersGate from "@/components/community/MembersGate";
import { ListFailed, MoreLink } from "@/components/community/PostPager";
import TagFilter from "@/components/community/TagFilter";
import { Bell, TagFollowButton } from "@/components/community/TagFollow";
import WriteFab from "@/components/community/WriteFab";

export function generateStaticParams() {
  return communityCategories.map((c) => ({ boardId: c.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  const board = communityCategories.find((c) => c.id === boardId);
  const title = board ? `${board.label} | 세무인 커뮤니티` : "커뮤니티 | 세무인";
  // 로그아웃 방문자에게 목록이 안 보이는 게시판(구인·구직, 세무사 전용)은 검색에 올리지 않는다.
  const closed = !board || isMembersOnlyBoard(board.id) || !canSeeBoard(board.id);
  return closed ? { title, robots: { index: false } } : { title };
}

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ f?: string; t?: string; n?: string }>;
}) {
  const { boardId } = await params;
  const { f: rawF, t: rawT, n } = await searchParams;
  const moved = CLOSED_BOARDS[boardId];
  if (moved) redirect(`/community/${moved.boardId}${moved.tag ? `?f=${encodeURIComponent(moved.tag)}` : ""}`);
  const board = communityCategories.find((c) => c.id === boardId);
  if (!board) notFound();

  // 회원 전용 게시판(구인·구직): 로그아웃이면 목록 없이 안내만(목록은 DB가 회원에게만 준다)
  const me = await getMe();
  if (isMembersOnlyBoard(board.id) && supabaseReady && !me) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
        <BoardTabs current={board.id} />
        <h1 className="sr-only">{board.label}</h1>
        <p className="mt-4 text-sm text-gray-500">{board.description}</p>
        <MembersGate kind="board" next={`/community/${board.id}`} />
      </div>
    );
  }

  // 세무사 전용 게시판: 세무사가 아니면 글쓴이를 가린 회색 목록 위에 안내 창(본문·댓글은 DB가 세무사에게만 준다)
  const semusa = board.id === "semusa" ? await getSemusaAccess(Boolean(me)) : { ok: false, status: "not_semusa" as const };
  if (!canSeeBoard(board.id, semusa.ok)) {
    const titles = await getSemusaTitles(30);
    return (
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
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
              <MembersGate kind="semusa" next={`/community/${board.id}`} signedIn={Boolean(me)} semusaStatus={semusa.status} floating />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isQna = board.id === "qna";
  // 거르기 값: f 는 그 게시판의 말머리 또는 세무·회계 Q&A의 인기·답변 대기·채택된 답, t 는 뒤의 셋과 함께 거를 말머리. 모르는 값이면 전체
  const f = typeof rawF === "string" ? rawF : "";
  const status = isQnaStatus(board.id, f) ? f : "";
  const picked = status ? rawT : f;
  const tag = typeof picked === "string" && isBoardTag(board.id, picked) ? picked : "";
  const size = listSize(n);
  const [{ posts, more, failed }, follows] = await Promise.all([
    listPosts({ boardId: board.id, limit: size, filter: status || tag, tag }),
    me && tag ? getMyTagFollows() : Promise.resolve(null),
  ]);
  const write = writeHref(board.id, tag);
  const inTag = tag ? `${tagLabel(tag)} 말머리에 ` : "";
  const emptyText =
    status === "waiting"
      ? `${inTag}답변을 기다리는 질문이 없어요.`
      : status === "accepted"
        ? `${inTag}답변이 채택된 질문이 아직 없어요.`
        : status === "popular"
          ? `${inTag}추천을 받은 질문이 아직 없어요.`
          : tag
            ? `${tagLabel(tag)} 말머리 글이 아직 없어요.`
            : isQna
              ? "아직 올라온 질문이 없어요."
              : "아직 올라온 글이 없어요.";

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs current={board.id} tag={tag} />

      {/* 게시판 이름은 위 탭에 이미 있으므로 화면에선 숨기고 설명 한 줄만 둔다. 글쓰기는 PC는 칩 줄 오른쪽 끝(BoardTabs), 폰은 떠 있는 버튼(WriteFab) */}
      <h1 className="sr-only">{board.label}</h1>
      <p className="mt-4 text-sm text-gray-500">
        {board.description}
        {isQna && ". 실무자끼리 나누는 의견이며 세무 상담이 아닙니다."}
      </p>

      <TagFilter boardId={board.id} status={status} tag={tag} />

      {/* 관심 말머리: 말머리를 골랐으면 그 말머리 새 글 알림을 바로 켜고, 아니면 고르는 화면으로 */}
      <div className="mt-1 flex items-center justify-end gap-2">
        {me && tag && follows ? (
          <TagFollowButton key={tag} boardId={board.id} tag={tag} on={follows.includes(`${board.id}:${tag}`)} />
        ) : (
          <Link href="/me/tags" className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[13px] text-gray-500 hover:text-gray-900">
            <Bell />
            관심 말머리 알림
          </Link>
        )}
      </div>

      <div className="mt-1 border-t border-gray-200">
        {failed ? <ListFailed /> : <PostList posts={posts} emptyText={emptyText} writeHref={write} />}
      </div>
      {more && <MoreLink path={`/community/${board.id}`} f={status || tag} t={status ? tag : ""} size={size} />}

      <WriteFab href={write} label={isQna ? "질문하기" : "글쓰기"} />
    </div>
  );
}
