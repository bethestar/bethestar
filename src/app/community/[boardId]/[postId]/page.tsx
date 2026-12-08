import Link from "next/link";
import { notFound } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { ANSWER_LABEL, getComments, getPost, hasLiked } from "@/lib/community";
import { getMe } from "@/lib/supabase/server";
import { deletePost, toggleLike } from "@/app/community/actions";
import BoardTabs from "@/components/community/BoardTabs";
import CommentForm from "./CommentForm";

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
        </p>
        <div className="mt-6 whitespace-pre-wrap break-words border-t border-gray-100 pt-6 text-[16px] leading-relaxed text-gray-900">
          {post.body}
        </div>

        <div className="mt-8 flex items-center justify-center gap-3">
          {me ? (
            <form action={toggleLike}>
              <input type="hidden" name="postId" value={postId} />
              <input type="hidden" name="boardId" value={boardId} />
              <button type="submit" aria-pressed={liked}
                className={`h-11 rounded-full border px-5 text-sm font-semibold ${liked ? "border-brand-600 bg-brand-50 text-brand-700" : "border-gray-300 text-gray-700 hover:border-gray-400"}`}>
                추천 {post.likes}
              </button>
            </form>
          ) : (
            <Link href={loginHref} className="inline-flex h-11 items-center rounded-full border border-gray-300 px-5 text-sm font-semibold text-gray-700">
              추천 {post.likes}
            </Link>
          )}
          {me?.id === post.authorId && (
            <form action={deletePost}>
              <input type="hidden" name="postId" value={postId} />
              <input type="hidden" name="boardId" value={boardId} />
              <button type="submit" className="h-11 rounded-full px-4 text-sm text-gray-400 hover:text-red-600">삭제</button>
            </form>
          )}
        </div>
      </article>

      <section className="mt-10 border-t border-gray-200 pt-6" aria-label="댓글">
        <h2 className="text-lg font-extrabold text-gray-900">댓글 {comments.length}</h2>
        <ul className="mt-3">
          {comments.map((c) => (
            <li key={c.id} className="border-b border-gray-100 py-3">
              <p className="text-xs text-gray-500">
                <span className="font-semibold text-gray-800">{c.authorName}</span> · {c.authorRole} · {c.createdAt}
                {c.authorId === post.authorId && <span className="ml-1 text-brand-700">글쓴이</span>}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-[15px] text-gray-900">{c.body}</p>
            </li>
          ))}
        </ul>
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
