import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { getBizWatchUnseen, getNotifications } from "@/lib/notifications";
import MarkSeen from "./MarkSeen";

export const metadata = { title: "알림 | 세무인" };
export const dynamic = "force-dynamic";

const KIND_TEXT = {
  comment: "님이 내 글에 댓글을 남겼어요",
  reply: "님이 내 댓글에 답글을 남겼어요",
} as const;

export default async function NotificationsPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/me/notifications");
  const [items, bizChanged] = await Promise.all([getNotifications(me.id), getBizWatchUnseen(me.id)]);
  const unread = items.filter((n) => !n.read).length;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">
        <div className="flex items-end justify-between">
          <h1 className="text-2xl font-extrabold text-gray-900">알림</h1>
          {unread > 0 && <MarkSeen />}
        </div>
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
        {items.length === 0 && bizChanged === 0 ? (
          <p className="py-16 text-center text-sm text-gray-500">
            아직 알림이 없어요.
            <br />
            내 글에 댓글이 달리거나 내 댓글에 답글이 달리면 여기에 보여요.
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
                      {KIND_TEXT[n.kind]}
                      {!n.read && <span className="sr-only"> (안 읽음)</span>}
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-sm text-gray-600">{n.commentBody}</span>
                    <span className="mt-0.5 block truncate text-xs text-gray-400">
                      {n.postTitle} · {n.createdAt}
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
