import Link from "next/link";
import { notFound } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { ANSWER_LABEL, getComments, getPost, hasLiked } from "@/lib/community";
import { getMe } from "@/lib/supabase/server";
import BoardTabs from "@/components/community/BoardTabs";
import CommentForm from "./CommentForm";
import CommentList from "./CommentList";
import LikeButton from "./LikeButton";
import DeletePostButton from "./DeletePostButton";

export async function generateMetadata({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = await params;
  const post = await getPost(postId);
  return { title: post ? `${post.title} | 세무인 커뮤니티` : "커뮤니티 | 세무인" };
}

export default async function PostPage({ params }: { params: Promise<{ boardId: string; postId: string }> }) {
  const { boardId, postId } = await params;
  const board = communityCategories.find((c) => c.id === boardId);
  const post = await getPost(postId);
  if (!board || !post || post.boardId !== boardId) notFound();

  const [comments, me] = await Promise.all([getComments(postId), getMe()]);
  const liked = me ? await hasLiked(postId, me.id) : false;
  const loginHref = `/login?next=/community/${boardId}/${postId}`;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <BoardTabs current={boardId} />

      <article className="mt-5">
        <p className="text-sm text-gray-500">
          {board.label}
          {post.tag && <> · {post.tag}</>}
          {post.answer && <> · <span className="font-semibold text-brand-700">{ANSWER_LABEL[post.answer]}</span></>}
        </p>
        <h1 className="mt-1 text-2xl font-extrabold leading-snug text-gray-900">{post.title}</h1>
        <p className="mt-2 text-sm text-gray-500">
          {post.authorName} · {post.authorRole} · {post.createdAt}
          {post.edited && <span className="ml-1 text-gray-400">(수정됨)</span>}
        </p>
        <div className="mt-6 whitespace-pre-wrap break-words border-t border-gray-100 pt-6 text-[16px] leading-relaxed text-gray-900">
          {post.body}
        </div>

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
    </div>
  );
}
