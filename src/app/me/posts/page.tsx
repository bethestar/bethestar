import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { getMyComments, getMyPosts } from "@/lib/community";
import PostList from "@/components/community/PostList";

export const metadata = { title: "내 글 | 세무인" };

export default async function MyPostsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await getMe();
  if (!me) redirect("/login?next=/me/posts");
  const { tab } = await searchParams;
  const showComments = tab === "comments";

  const tabClass = (on: boolean) =>
    `flex-1 border-b-2 py-2.5 text-center text-sm font-semibold ${on ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500"}`;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-extrabold text-gray-900">내 글</h1>
      <div className="mt-4 flex border-b border-gray-200">
        <Link href="/me/posts" className={tabClass(!showComments)}>쓴 글</Link>
        <Link href="/me/posts?tab=comments" className={tabClass(showComments)}>쓴 댓글</Link>
      </div>
      <div className="mt-2">
        {showComments ? <MyComments userId={me.id} /> : <PostList posts={await getMyPosts(me.id)} emptyText="아직 쓴 글이 없어요." />}
      </div>
    </div>
  );
}

async function MyComments({ userId }: { userId: string }) {
  const comments = await getMyComments(userId);
  if (comments.length === 0) return <p className="py-16 text-center text-sm text-gray-500">아직 쓴 댓글이 없어요.</p>;
  return (
    <ol>
      {comments.map((c) => (
        <li key={c.id} className="border-b border-gray-100 last:border-0">
          <Link href={`/community/${c.boardId}/${c.postId}`} className="block py-2.5 hover:text-brand-700">
            <span className="line-clamp-2 text-[15px] text-gray-900">{c.body}</span>
            <span className="mt-0.5 block truncate text-xs text-gray-400">
              {c.postTitle} · {c.createdAt}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
