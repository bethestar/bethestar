import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { ANSWER_LABEL, canSeeBoard, getComments, getMyAnswerLikes, getRelatedPosts, getSemusaAccess, getPost, hasLiked, boardHref, isMembersOnlyBoard, tagLabel } from "@/lib/community";
import { createClient, getMe } from "@/lib/supabase/server";
import { getPostImages } from "@/lib/postImages";
import BoardTabs from "@/components/community/BoardTabs";
import MembersGate from "@/components/community/MembersGate";
import CommentForm from "./CommentForm";
import CommentList from "./CommentList";
import LikeButton from "./LikeButton";
import DeletePostButton from "./DeletePostButton";
import RefText, { RefChips } from "@/components/community/RefText";
import { checkRuleRefs, getRefFinder } from "@/lib/communityLawCatalog";
import { getBlockedIds, getHiddenOriginals, getMyWriteBan } from "@/lib/moderation";
import ClearDraft from "./ClearDraft";
import ViewCounter from "./ViewCounter";
import { AiBadge } from "@/components/community/AiMark";
import PostImages from "@/components/community/PostImages";
import PostList from "@/components/community/PostList";
import SemusaBadge from "@/components/community/SemusaBadge";
import MoreMenu from "@/components/community/MoreMenu";
import { HiddenNote, WriteBanNote } from "@/components/community/ModNotes";

export async function generateMetadata({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  const post = await getPost(postId);
  // 글 화면은 본문이 회원 전용이라 검색에 올리지 않는다 (게시판 목록만 올린다).
  return { title: post ? `${post.title} | 세무인 커뮤니티` : "커뮤니티 | 세무인", robots: { index: false } };
}

export default async function PostPage({ params }: { params: Promise<{ boardId: string; postId: string }> }) {
  const { boardId, postId } = await params;
  const board = communityCategories.find((c) => c.id === boardId);
  const [post, me] = await Promise.all([getPost(postId), getMe()]);
  // 게시판이 바뀐 글(닫은 게시판의 옛 주소 등)은 지금 게시판 주소로
  if (post && post.boardId !== boardId) redirect(`/community/${post.boardId}/${postId}`);
  if (!board) notFound();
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
  const semusa = boardId === "semusa" ? await getSemusaAccess(Boolean(me)) : { ok: false, status: "not_semusa" as const };
  if (!canSeeBoard(boardId, semusa.ok)) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <BoardTabs current={boardId} />
        <h1 className="sr-only">{board.label}</h1>
        <MembersGate kind="semusa" next={here} signedIn={Boolean(me)} semusaStatus={semusa.status} />
      </div>
    );
  }
  if (!post) notFound();

  // 글 내용(본문·댓글)은 회원만. 로그아웃이면 제목·글쓴이까지만 보이고 본문 자리에 로그인 안내.
  const membersOnly = !me || post.bodyHidden;
  const supabase = post.images && !membersOnly && !post.hidden ? await createClient() : null;
  const [rawComments, liked, blockedIds, ban, related, images] = await Promise.all([
    membersOnly ? Promise.resolve([]) : getComments(postId),
    me ? hasLiked(postId, me.id) : Promise.resolve(false),
    me ? getBlockedIds() : Promise.resolve([]),
    me ? getMyWriteBan(me.id) : Promise.resolve(null),
    getRelatedPosts(post),
    supabase ? getPostImages(supabase, postId) : Promise.resolve([]),
  ]);
  const isQna = boardId === "qna";
  // 세무·회계 Q&A의 답변 = 글에 바로 단 댓글
  const answers = isQna ? rawComments.filter((c) => !c.parentId && !c.deleted && !c.hidden) : [];
  const likedAnswers = me ? await getMyAnswerLikes(answers.filter((c) => c.likes > 0).map((c) => c.id)) : [];
  // 운영 정책에 따라 가려진 글·댓글이 있을 때만: 글쓴이 본인(과 운영자)에게 사유와 원래 내용을 보인다
  const anyHidden = !membersOnly && (post.hidden || rawComments.some((c) => c.hidden));
  const originals = anyHidden ? await getHiddenOriginals(postId) : { comments: {} };
  const mine = me?.id === post.authorId;
  const blockedAuthor = blockedIds.includes(post.authorId);
  // 본문·댓글 속 근거 조문("소득세법 시행령 제154조제1항", "소령 154조")·사건번호에 링크를 건다
  const finder = getRefFinder();
  const bodyRefs = membersOnly || post.hidden ? [] : await checkRuleRefs(finder.find(post.body));
  const comments = await Promise.all(
    rawComments.map(async (c) => (c.deleted || c.hidden ? c : { ...c, refs: await checkRuleRefs(finder.find(c.body)) })),
  );
  const loginHref = `/login?next=${here}`;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs current={boardId} />

      {mine && <ClearDraft />}
      {!mine && !membersOnly && !post.hidden && <ViewCounter postId={postId} />}
      <article className="mt-5">
        <p className="text-sm text-gray-500">
          {board.label}
          {post.tag && <> · {tagLabel(post.tag)}</>}
          {post.answer && <> · <span className="font-semibold text-brand-700">{ANSWER_LABEL[post.answer]}</span></>}
        </p>
        <h1 className="mt-1 text-2xl font-extrabold leading-snug text-gray-900">{post.title}</h1>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-gray-500">
            {post.authorName}{post.authorSemusa && <SemusaBadge />}{post.authorRole && <> · {post.authorRole}</>} · {post.createdAt} · 조회 {(post.views ?? 0).toLocaleString()}
            {post.edited && <span className="ml-1 text-gray-400">(수정됨)</span>}
            {post.ai && <AiBadge />}
          </p>
          {me && !mine && !membersOnly && !post.hidden && (
            <MoreMenu postId={postId} boardId={boardId} authorId={post.authorId} authorName={post.authorName} />
          )}
        </div>
        {membersOnly ? (
          <MembersGate kind="login" next={here} />
        ) : post.hidden ? (
          <div className="mt-6 border-t border-gray-100 pt-6">
            <HiddenNote what="글" original={originals.post} />
          </div>
        ) : blockedAuthor ? (
          <details className="mt-6 border-t border-gray-100 pt-6">
            <summary className="cursor-pointer text-[15px] text-gray-500 hover:text-gray-800">차단한 회원의 글입니다. 눌러서 보기</summary>
            <RefText text={post.body} refs={bodyRefs} className="mt-4 whitespace-pre-wrap break-words text-[16px] leading-relaxed text-gray-900" />
            <PostImages images={images} />
            <RefChips refs={bodyRefs} />
          </details>
        ) : post.body === "" ? (
          images.length > 0 && <div className="mt-6 border-t border-gray-100 pt-1"><PostImages images={images} /></div>
        ) : (
          <>
            <RefText
              text={post.body}
              refs={bodyRefs}
              className="mt-6 whitespace-pre-wrap break-words border-t border-gray-100 pt-6 text-[16px] leading-relaxed text-gray-900"
            />
            <PostImages images={images} />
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
          {mine && (
            <>
              {/* 가려진 글과 글쓰기 제한 중에는 고칠 수 없다(DB 0020 규칙). 지우기는 된다 */}
              {!post.hidden && !ban && (
                <Link href={`/community/${boardId}/${postId}/edit`} className="inline-flex h-11 items-center rounded-full px-4 text-sm text-gray-500 hover:text-gray-900">
                  수정
                </Link>
              )}
              <DeletePostButton postId={postId} boardId={boardId} />
            </>
          )}
        </div>
      </article>

      {!membersOnly && (
        <section className="mt-10 border-t border-gray-200 pt-6" aria-label={isQna ? "답변" : "댓글"}>
          <h2 className="text-lg font-extrabold text-gray-900">
            {isQna ? `답변 ${answers.length}` : `댓글 ${comments.filter((c) => !c.deleted && !c.hidden).length}`}
          </h2>
          {isQna && mine && !ban && post.answer === "answered" && (
            <p className="mt-1 text-[13px] text-gray-500">도움이 된 답변을 채택하면 맨 위에 고정되고, 같은 문제를 겪는 분들이 바로 찾을 수 있어요.</p>
          )}
          <CommentList
            comments={comments}
            postId={postId}
            boardId={boardId}
            postAuthorId={post.authorId}
            signedIn={Boolean(me)}
            meId={me?.id}
            loginHref={loginHref}
            blockedIds={blockedIds}
            originals={originals.comments}
            canWrite={!ban}
            acceptedId={post.acceptedId}
            likedIds={likedAnswers}
          />
          <div className="mt-4">
            {ban ? (
              <WriteBanNote ban={ban} />
            ) : me ? (
              <CommentForm postId={postId} boardId={boardId} asker={mine} />
            ) : (
              <Link href={loginHref} className="block rounded-lg border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500 hover:border-gray-400">
                로그인하고 {isQna ? "답변" : "댓글"} 쓰기
              </Link>
            )}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-10 border-t border-gray-200 pt-6" aria-labelledby="related-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="related-title" className="text-lg font-extrabold text-gray-900">{post.tag ? tagLabel(post.tag) : board.label} 다른 글</h2>
            <Link href={boardHref(boardId, "", post.tag)} className="shrink-0 text-sm text-gray-500 hover:text-brand-700">더 보기 →</Link>
          </div>
          <div className="mt-2">
            <PostList posts={related} emptyText="" />
          </div>
        </section>
      )}
    </div>
  );
}
