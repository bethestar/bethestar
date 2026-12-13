import { notFound, redirect } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { supabaseReady } from "@/lib/supabase/config";
import { getMe } from "@/lib/supabase/server";
import { canSeeBoard } from "@/lib/community";
import MembersGate from "@/components/community/MembersGate";
import NotReady from "@/components/auth/NotReady";
import WriteForm from "./WriteForm";

export const metadata = { title: "글쓰기 | 세무인 커뮤니티" };

export default async function WritePage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  const board = communityCategories.find((c) => c.id === boardId);
  if (!board) notFound();
  const me = supabaseReady ? await getMe() : null;
  if (supabaseReady && !me) redirect(`/login?next=/community/${boardId}/write`);
  if (supabaseReady && !canSeeBoard(board.id, me?.role)) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6">
        <p className="text-sm text-gray-500">{board.label}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-gray-900">글쓰기</h1>
        <MembersGate kind="semusa" next={`/community/${board.id}/write`} signedIn />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      <p className="text-sm text-gray-500">{board.label}</p>
      <h1 className="mt-1 text-2xl font-extrabold text-gray-900">{boardId === "qna" ? "질문하기" : "글쓰기"}</h1>
      <div className="mt-6">{supabaseReady ? <WriteForm boardId={board.id} /> : <NotReady />}</div>
    </div>
  );
}
