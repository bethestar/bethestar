import Link from "next/link";
import { notFound } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { ANSWER_LABEL, canSeeBoard, getComments, getPost, hasLiked, isMembersOnlyBoard } from "@/lib/community";
import { getMe } from "@/lib/supabase/server";
import BoardTabs from "@/components/community/BoardTabs";
import MembersGate from "@/components/community/MembersGate";
import CommentForm from "./CommentForm";
import CommentList from "./CommentList";
import LikeButton from "./LikeButton";
import DeletePostButton from "./DeletePostButton";
import RefText, { RefChips } from "@/components/community/RefText";
import { checkRuleRefs, getRefFinder } from "@/lib/communityLawCatalog";

export async function generateMetadata({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  const post = await getPost(postId);
  // 글 화면은 본문이 회원 전용이라 검색에 올리지 않는다 (게시판 목록만 올린다).
  return { title: post ? `${post.title} | 세무인 커뮤니티` : "커뮤니티 | 세무인", robots: { index: false } };
}

export default async function PostPage({ params }: { params: Promise<{ boardId: string; postId: string }> }) {
  const { boardId, postId } = await params;
  const board = communityCategories.find((c) => c.id === boardId);
  if (!board) notFound();
  const [post, me] = await Promise.all([getPost(postId), getMe()]);
  const here = `/community/${boardId}/${postId}`;

  // 회원 전용 게시판(구인·구직) 글은 DB가 회원에게만 돌려준다. 로그아웃이면 제목도 없이 안내만.
  if (isMembersOnlyBoard(boardId) && !me && !post) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <BoardTabs current={boardId} />
        <h1 className="sr-only">{board.label}</h1>
        <MembersGate kind="board" next={here} />
      </div>
    );
  }
  // 세무사 전용 글은 DB가 세무사에게만 돌려준다. 그 밖의 사람에게는 없는 글 대신 안내를 보인다.
  if (!canSeeBoard(boardId, me?.role)) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <BoardTabs current={boardId} />
        <h1 className="sr-only">{board.label}</h1>
        <MembersGate kind="semusa" next={here} signedIn={Boolean(me)} />
      </div>
    );
  }
  if (!post || post.boardId !== boardId) notFound();

  // 글 내용(본문·댓글)은 회원만. 로그아웃이면 제목·글쓴이까지만 보이고 본문 자리에 로그인 안내.
  const membersOnly = !me || post.bodyHidden;
  const [rawComments, liked] = await Promise.all([
    membersOnly ? Promise.resolve([]) : getComments(postId),
    me ? hasLiked(postId, me.id) : Promise.resolve(false),
  ]);
  // 본문·댓글 속 근거 조문("소득세법 시행령 제154조제1항", "소령 154조")·사건번호에 링크를 건다
  const finder = getRefFinder();
  const bodyRefs = membersOnly ? [] : await checkRuleRefs(finder.find(post.body));
  const comments = await Promise.all(
    rawComments.map(async (c) => (c.deleted ? c : { ...c, refs: await checkRuleRefs(finder.find(c.body)) })),
  );
  const loginHref = `/login?next=${here}`;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs current={boardId} />

      <article className="mt-5">
        <p className="text-sm text-gray-500">
          {board.label}
          {post.tag && <> · {post.tag}</>}
          {post.answer && <> · <span className="font-semibold text-brand-700">{ANSWER_LABEL[post.answer]}</span></>}
        </p>
        <h1 className="mt-1 text-2xl font-extrabold leading-snug text-gray-900">{post.title}</h1>
        <p className="mt-2 text-sm text-gray-500">
          {post.authorName}{post.authorRole && <> · {post.authorRole}</>} · {post.createdAt}
          {post.edited && <span className="ml-1 text-gray-400">(수정됨)</span>}
        </p>
        {membersOnly ? (
          <MembersGate kind="login" next={here} />
        ) : (
          <>
            <RefText
              text={post.body}
              refs={bodyRefs}
              className="mt-6 whitespace-pre-wrap break-words border-t border-gray-100 pt-6 text-[16px] leading-relaxed text-gray-900"
            />
            <RefChips refs={bodyRefs} />
          </>
        )}

        <div className="mt-8 flex items-center justify-center gap-3">
          {me ? (
            <LikeButton postId={postId} boardId={boardId} liked={liked} likes={post.likes} />
          ) : (
            <Link href={loginHref} className="inline-flex h-11 items-center rounded-full border border-gray-300 px-5 text-sm font-semibold text-gray-700">
              추천 {post.likes}
            </Link>
          )}
          {me?.id === post.authorId && (
            <>
              <Link href={`/community/${boardId}/${postId}/edit`} className="inline-flex h-11 items-center rounded-full px-4 text-sm text-gray-500 hover:text-gray-900">
                수정
              </Link>
              <DeletePostButton postId={postId} boardId={boardId} />
            </>
          )}
        </div>
      </article>

      {!membersOnly && (
        <section className="mt-10 border-t border-gray-200 pt-6" aria-label="댓글">
          <h2 className="text-lg font-extrabold text-gray-900">댓글 {comments.filter((c) => !c.deleted).length}</h2>
          <CommentList
            comments={comments}
            postId={postId}
            boardId={boardId}
            postAuthorId={post.authorId}
            signedIn={Boolean(me)}
            meId={me?.id}
            loginHref={loginHref}
          />
          <div className="mt-4">
            {me ? (
              <CommentForm postId={postId} boardId={boardId} />
            ) : (
              <Link href={loginHref} className="block rounded-lg border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500 hover:border-gray-400">
                로그인하고 댓글 쓰기
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
