import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { supabaseReady } from "@/lib/supabase/config";
import { getMe } from "@/lib/supabase/server";
import { canSeeBoard } from "@/lib/community";
import MembersGate from "@/components/community/MembersGate";
import NotReady from "@/components/auth/NotReady";
import WriteForm from "./WriteForm";
import { getLawCatalog } from "@/lib/communityLawCatalog";
import { refInsertText } from "@/lib/communityRefs";

export const metadata = { title: "글쓰기 | 세무인 커뮤니티" };

export default async function WritePage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const { boardId } = await params;
  const { ref } = await searchParams;
  const board = communityCategories.find((c) => c.id === boardId);
  if (!board) notFound();
  const me = supabaseReady ? await getMe() : null;
  // 법령 화면 "이 조문으로 질문하기": ?ref=<법령ID>:<앵커> → 본문 첫머리에 그 조문을 넣어 둔다
  const refRaw = typeof ref === "string" ? ref : "";
  const refMatch = refRaw.match(/^(\d{1,12}):(a\d{1,4}(?:-\d{1,3})?)$/);
  const lawDocs = boardId === "qna" ? getLawCatalog() : undefined;
  const refDoc = refMatch ? getLawCatalog().find((d) => d.id === refMatch[1]) : undefined;
  const defaultBody = refDoc && refMatch ? `${refInsertText(refDoc.name, refMatch[2])} ` : undefined;
  const here = `/community/${boardId}/write${refDoc ? `?ref=${refRaw}` : ""}`;
  if (supabaseReady && !me) redirect(`/login?next=${encodeURIComponent(here)}`);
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
      {/* 어느 게시판에 쓸지 여기서 바꾼다(인기 화면·홈에서 들어와도 고를 수 있게). 바꾸면 쓰던 내용은 지워지므로 맨 위에 둔다 */}
      <ul className="flex flex-wrap gap-1.5" aria-label="게시판 고르기">
        {communityCategories.map((c) => {
          const active = c.id === board.id;
          return (
            <li key={c.id}>
              <Link
                href={`/community/${c.id}/write`}
                replace
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-8 items-center rounded-full border px-3 text-[13px] ${
                  active ? "border-brand-600 bg-brand-600 font-semibold text-white" : "border-gray-300 text-gray-600 hover:border-gray-400"
                }`}
              >
                {c.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <h1 className="mt-4 text-2xl font-extrabold text-gray-900">{boardId === "qna" ? "질문하기" : "글쓰기"}</h1>
      <div className="mt-6">{supabaseReady ? <WriteForm boardId={board.id} lawDocs={lawDocs} defaultBody={defaultBody} /> : <NotReady />}</div>
    </div>
  );
}
