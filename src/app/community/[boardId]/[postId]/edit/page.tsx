import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { getPost } from "@/lib/community";
import { createClient, getMe } from "@/lib/supabase/server";
import { getPostImages } from "@/lib/postImages";
import WriteForm from "../../write/WriteForm";
import { getMyWriteBan } from "@/lib/moderation";

export const metadata = { title: "글 고치기 | 세무인 커뮤니티", robots: { index: false } };

export default async function EditPostPage({ params }: { params: Promise<{ boardId: string; postId: string }> }) {
  const { boardId, postId } = await params;
  const board = communityCategories.find((c) => c.id === boardId);
  const post = await getPost(postId);
  if (!board || !post || post.boardId !== boardId) notFound();
  const me = await getMe();
  if (!me) redirect(`/login?next=/community/${boardId}/${postId}/edit`);
  // 남의 글, 가려진 글, 글쓰기 제한 중이면 고칠 수 없다(DB 0020 규칙과 같다)
  if (me.id !== post.authorId || post.hidden || (await getMyWriteBan(me.id))) redirect(`/community/${boardId}/${postId}`);

  const supabase = post.images ? await createClient() : null;
  const images = supabase ? await getPostImages(supabase, postId) : [];

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      <p className="text-sm text-gray-500">{board.label}</p>
      <h1 className="mt-1 text-2xl font-extrabold text-gray-900">글 고치기</h1>
      <div className="mt-6">
        <WriteForm boardId={board.id} userId={me.id} initial={{ postId, title: post.title, body: post.body, tag: post.tag, ai: post.ai, images }} />
      </div>
      <Link href={`/community/${boardId}/${postId}`} className="mt-3 block text-center text-sm text-gray-500 hover:text-gray-800">
        취소
      </Link>
    </div>
  );
}
