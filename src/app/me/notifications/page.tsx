import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { getBizWatchUnseen, getNotifications } from "@/lib/notifications";
import MarkSeen from "./MarkSeen";
import { getModNotices, type ModNoticeKind } from "@/lib/moderation";
import { CONTACT_EMAIL } from "@/lib/communityShared";

export const metadata = { title: "알림 | 세무인" };
export const dynamic = "force-dynamic";

const KIND_TEXT = {
  comment: "님이 내 글에 댓글을 남겼어요",
  reply: "님이 내 댓글에 답글을 남겼어요",
  accepted: "님이 내 답변을 채택했어요",
  tag: "님이 관심 말머리에 새 글을 올렸어요",
} as const;
/** 세무·회계 Q&A 는 댓글을 답변, 답글을 댓글이라 부른다 */
const QNA_KIND_TEXT = { ...KIND_TEXT, comment: "님이 내 질문에 답변을 남겼어요", reply: "님이 내 답변·댓글에 댓글을 남겼어요" } as const;

/** 운영 알림 문구. 가림·삭제·이용 제한은 사유를 함께 보인다(정보통신망법 제44조의2제2항 통지, 이용약관 제11조제2항) */
const MOD_TEXT: Record<ModNoticeKind, string> = {
  hidden: "내 글·댓글이 운영 정책에 따라 가려졌어요",
  restored: "가려졌던 내 글·댓글이 다시 보여요",
  removed: "내 글·댓글이 운영 정책에 따라 삭제되었어요",
  report_done: "신고하신 글·댓글을 조치했어요",
  report_dismissed: "신고하신 글·댓글을 확인했고, 조치하지 않았어요",
  warn: "운영자 경고를 받았어요",
  write_ban: "글쓰기가 제한되었어요",
  lifted: "글쓰기 제한이 풀렸어요",
  semusa_ok: "세무사 확인이 끝났어요. 세무사 전용 게시판을 볼 수 있어요",
  semusa_no: "세무사 확인이 되지 않았어요",
};
/**
 * 알림 아래 줄. DB 0020 이 종류마다 적는 칸이 다르다:
 * 가림·삭제 = subject 대상 글, detail 사유 / 경고·글쓰기 제한 = subject 사유, detail 기한 / 신고 결과 = subject 대상 글, detail 조치(가림·삭제)
 */
function modLines(n: { kind: ModNoticeKind; subject: string; detail: string }): string[] {
  const out: string[] = [];
  if (n.kind === "warn" || n.kind === "write_ban") {
    if (n.detail) out.push(`기간: ${n.detail}`);
    if (n.subject) out.push(`사유: ${n.subject}`);
    return out;
  }
  if (n.kind === "semusa_no") return n.detail ? [`사유: ${n.detail}`] : [];
  if (n.subject) out.push(`대상: ${n.subject}`);
  if ((n.kind === "hidden" || n.kind === "removed") && n.detail) out.push(`사유: ${n.detail}`);
  if (n.kind === "report_done" && n.detail) out.push(`조치: ${n.detail}`);
  return out;
}

export default async function NotificationsPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/me/notifications");
  const [items, bizChanged, mods] = await Promise.all([getNotifications(me.id), getBizWatchUnseen(me.id), getModNotices(me.id)]);
  const unread = items.filter((n) => !n.read).length + mods.filter((n) => !n.read).length;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">
        <div className="flex items-end justify-between">
          <h1 className="text-2xl font-extrabold text-gray-900">알림</h1>
          {unread > 0 && <MarkSeen />}
        </div>
        <p className="mt-1 text-sm text-gray-500">
          <a href="/me/tags" className="font-semibold text-brand-700 underline-offset-2 hover:underline">관심 말머리</a>를 고르면 새 글도 알려 드려요.
        </p>
        {bizChanged > 0 && (
          // 지켜보는 거래처 변동: 누르면 사업자 상태 일괄조회의 목록이 펼쳐진 채로 열리고, 그때 이 줄이 사라진다
          <a href="/biz-status#watch" className="mt-4 flex items-center gap-3 rounded-xl border border-red-100 bg-red-50/60 px-3 py-3 hover:bg-red-50">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-gray-900">지켜보는 거래처 {bizChanged}곳의 상태가 바뀌었어요</span>
              <span className="mt-0.5 block text-sm text-gray-600">휴업·폐업·과세유형 변동을 사업자 상태 일괄조회에서 확인하세요</span>
            </span>
            <span aria-hidden className="text-gray-400">›</span>
          </a>
        )}
        {mods.length > 0 && (
          <section className="mt-4" aria-label="운영 알림">
            <h2 className="text-sm font-semibold text-gray-500">운영 알림</h2>
            <ol className="mt-2 border-t border-gray-100">
              {mods.map((n) => (
                <li key={n.id} className={`flex gap-3 border-b border-gray-100 px-2 py-3 ${n.read ? "" : "bg-brand-50/60"}`}>
                  <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-brand-600"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] text-gray-900">
                      {MOD_TEXT[n.kind] ?? "운영 알림"}
                      {!n.read && <span className="sr-only"> (안 읽음)</span>}
                    </span>
                    {modLines(n).map((line) => (
                      <span key={line} className="mt-0.5 block break-words text-sm text-gray-600">{line}</span>
                    ))}
                    <span className="mt-0.5 block text-xs text-gray-400">{n.createdAt}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[13px] text-gray-500">
              조치에 이의가 있으면 <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">{CONTACT_EMAIL}</a>로 알려 주세요.
            </p>
            {items.length > 0 && <h2 className="mt-6 text-sm font-semibold text-gray-500">댓글·새 글</h2>}
          </section>
        )}
        {items.length === 0 && bizChanged === 0 && mods.length === 0 ? (
          <p className="py-16 text-center text-sm text-gray-500">
            아직 알림이 없어요.
            <br />
            내 글에 댓글·답변이 달리거나 내 답변이 채택되거나 관심 말머리에 새 글이 올라오면 여기에 보여요.
          </p>
        ) : items.length === 0 ? null : (
          <ol className="mt-4 border-t border-gray-100">
            {items.map((n) => (
              <li key={n.id} className="border-b border-gray-100">
                {/* 누르면 읽음 처리 후 그 댓글로 이동 */}
                <a href={`/me/notifications/go/${n.id}`} className={`flex gap-3 px-2 py-3 hover:bg-gray-50 ${n.read ? "" : "bg-brand-50/60"}`}>
                  <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-brand-600"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] text-gray-900">
                      <b className="font-semibold">{n.actorName}</b>
                      {(n.boardId === "qna" ? QNA_KIND_TEXT : KIND_TEXT)[n.kind]}
                      {!n.read && <span className="sr-only"> (안 읽음)</span>}
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-sm text-gray-600">{n.kind === "tag" ? n.postTitle : n.commentBody}</span>
                    <span className="mt-0.5 block truncate text-xs text-gray-400">
                      {n.kind === "tag" ? n.tagName : n.postTitle} · {n.createdAt}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
