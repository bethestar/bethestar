import { notFound, redirect } from "next/navigation";
import { communityCategories } from "@/lib/menuData";
import { supabaseReady } from "@/lib/supabase/config";
import { getMe } from "@/lib/supabase/server";
import { canSeeBoard, CLOSED_BOARDS, getSemusaAccess, isBoardTag, writeHref } from "@/lib/community";
import MembersGate from "@/components/community/MembersGate";
import NotReady from "@/components/auth/NotReady";
import WriteForm from "./WriteForm";
import { getLawCatalog } from "@/lib/communityLawCatalog";
import { normalizeCaseNo, refInsertText, ruleNoFromAnchor } from "@/lib/communityRefs";
import { getExecStandards, getTaxRules } from "@/lib/taxRules";
import { getMyWriteBan } from "@/lib/moderation";
import { WriteBanNote } from "@/components/community/ModNotes";

/**
 * 통칙·집행기준·판례 화면 "이 …으로 질문하기": ?ask=bsc|exe:<메뉴>:<앵커> 또는 ?ask=case:<사건번호>
 * → 글 속 번호 알아보기가 그대로 알아보는 글("소득세법 기본통칙 89-154…1", "2015두12345")을 본문 첫머리에 넣는다.
 * 데이터에 없는 항목·이상한 번호면 아무것도 넣지 않는다.
 */
async function askText(ask: string): Promise<string | undefined> {
  const c = ask.match(/^case:([0-9가-힣]{4,30})$/);
  if (c) return normalizeCaseNo(c[1]) === c[1] ? `${c[1]} ` : undefined;
  const m = ask.match(/^(bsc|exe):([a-z-]{2,40}):([re][0-9_-]{3,30})$/);
  if (!m) return undefined;
  const [, kind, menu, anchor] = m;
  const doc = getLawCatalog().find((d) => d.rules?.menu === menu && d.rules[kind as "bsc" | "exe"]);
  if (!doc) return undefined;
  const data = kind === "bsc" ? await getTaxRules(menu) : await getExecStandards(menu);
  if (!data?.items.some((i) => i.kind === "rule" && !i.deleted && i.anchor === anchor)) return undefined;
  return `${doc.name} ${kind === "bsc" ? "기본통칙" : "집행기준"} ${ruleNoFromAnchor(anchor)} `;
}

export const metadata = { title: "글쓰기 | 세무인 커뮤니티", robots: { index: false } };

export default async function WritePage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ ref?: string | string[]; ask?: string | string[]; from?: string | string[]; tag?: string | string[] }>;
}) {
  const { boardId } = await params;
  const { ref, ask, from, tag } = await searchParams;
  const moved = CLOSED_BOARDS[boardId];
  if (moved) redirect(writeHref(moved.boardId, moved.tag));
  const board = communityCategories.find((c) => c.id === boardId);
  if (!board) notFound();
  const me = supabaseReady ? await getMe() : null;
  // 법령 화면 "이 조문으로 질문하기": ?ref=<법령ID>:<앵커> → 본문 첫머리에 그 조문을 넣어 둔다
  const refRaw = typeof ref === "string" ? ref : "";
  const refMatch = refRaw.match(/^(\d{1,12}):(a\d{1,4}(?:-\d{1,3})?)$/);
  // 목록에서 거르던 말머리: ?tag=
  const initialTag = typeof tag === "string" && isBoardTag(boardId, tag) ? tag : "";
  const refDoc = refMatch ? getLawCatalog().find((d) => d.id === refMatch[1]) : undefined;
  const askRaw = typeof ask === "string" ? ask : "";
  const askBody = !refDoc && askRaw ? await askText(askRaw) : undefined;
  const defaultBody = refDoc && refMatch ? `${refInsertText(refDoc.name, refMatch[2])} ` : askBody;
  // 계산기 "이 계산으로 질문하기": 초안은 브라우저 탭(sessionStorage)에 있고 글쓰기 칸이 꺼내 넣는다. 로그인을 거쳐도 같은 탭이면 남아 있다.
  const fromCalc = boardId === "qna" && from === "calc";
  const here = `/community/${boardId}/write${refDoc ? `?ref=${refRaw}` : askBody ? `?ask=${encodeURIComponent(askRaw)}` : fromCalc ? "?from=calc" : initialTag ? `?tag=${encodeURIComponent(initialTag)}` : ""}`;
  if (supabaseReady && !me) redirect(`/login?next=${encodeURIComponent(here)}`);
  // 글쓰기 화면 안에서 게시판을 바꿀 수 있어 어느 게시판으로 들어와도 세무사 확인 여부를 본다
  const semusa = await getSemusaAccess(Boolean(me));
  if (supabaseReady && !canSeeBoard(board.id, semusa.ok)) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6">
        <p className="text-sm text-gray-500">{board.label}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-gray-900">글쓰기</h1>
        <MembersGate kind="semusa" next={`/community/${board.id}/write`} signedIn semusaStatus={semusa.status} />
      </div>
    );
  }

  // 글쓰기 제한 중이면 쓰기 칸 대신 사유·기간 안내 (이용약관 제11조, DB 0020)
  const ban = me ? await getMyWriteBan(me.id) : null;
  if (ban) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6">
        <p className="text-sm text-gray-500">{board.label}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-gray-900">글쓰기</h1>
        <div className="mt-6"><WriteBanNote ban={ban} /></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      {supabaseReady ? (
        <WriteForm
          key={here}
          boardId={board.id}
          initialTag={initialTag}
          userId={me?.id}
          semusaOk={semusa.ok}
          lawDocs={getLawCatalog()}
          defaultBody={defaultBody}
          fromCalc={fromCalc}
        />
      ) : (
        <>
          <h1 className="text-2xl font-extrabold text-gray-900">{boardId === "qna" ? "질문하기" : "글쓰기"}</h1>
          <div className="mt-6"><NotReady /></div>
        </>
      )}
    </div>
  );
}
