"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { HIDDEN_BOARD_IDS, HIDDEN_BOARDS_FILTER } from "@/lib/menuData";

/**
 * 상단 종 아이콘: 로그인했을 때만 보이고, 안 읽은 알림 수를 빨간 숫자로 보인다.
 * 안 읽은 수 = 댓글·답글 알림 + 새로 바뀐 지켜보는 거래처 수 + 운영 알림(신고 결과·가려짐·이용 제한).
 * 화면을 옮길 때, 창으로 돌아올 때, 알림을 읽었을 때("semuin:notifications"), 1분마다 다시 센다.
 */
export default function NotificationBell({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  const [state, setState] = useState<{ signedIn: boolean; unread: number }>({ signedIn: false, unread: 0 });

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let alive = true;
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return alive && setState({ signedIn: false, unread: 0 });
      // 안 읽은 댓글·답글 알림 + 새로 바뀐 지켜보는 거래처(0019_biz_watch, 표가 없거나 실패하면 0으로 셈)
      // 운영 알림(0020_moderation mod_notices)도 같은 방식으로 더한다
      // 숨긴 게시판 글의 알림은 알림 화면에 없으므로 세지 않는다
      const notes = HIDDEN_BOARD_IDS.length
        ? supabase
            .from("notifications")
            .select("id, post:posts!notifications_post_id_fkey!inner(board_id)", { count: "exact", head: true })
            .not("post.board_id", "in", HIDDEN_BOARDS_FILTER)
        : supabase.from("notifications").select("id", { count: "exact", head: true });
      const [n, w, m] = await Promise.all([
        notes.eq("user_id", uid).is("read_at", null),
        supabase.from("biz_watch").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("unseen", true),
        supabase.from("mod_notices").select("id", { count: "exact", head: true }).eq("user_id", uid).is("read_at", null),
      ]);
      const unread = (n.error ? 0 : (n.count ?? 0)) + (w.error ? 0 : (w.count ?? 0)) + (m.error ? 0 : (m.count ?? 0));
      if (alive) setState({ signedIn: true, unread });
    };
    load();
    const timer = setInterval(load, 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("semuin:notifications", onFocus);
    // 휴대폰 브라우저에서 "뒤로"로 돌아오면 예전 화면을 그대로 꺼내 쓰므로 그때도 다시 센다
    window.addEventListener("pageshow", onFocus);
    const { data } = supabase.auth.onAuthStateChange(() => load());
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("semuin:notifications", onFocus);
      window.removeEventListener("pageshow", onFocus);
      data.subscription.unsubscribe();
    };
  }, [pathname]);

  if (!state.signedIn) return null;
  const { unread } = state;
  return (
    <Link
      href="/me/notifications"
      aria-label={unread > 0 ? `알림 ${unread}개 안 읽음` : "알림"}
      className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900 ${className}`}
    >
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
      </svg>
      {unread > 0 && (
        <span className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[11px] font-bold leading-[18px] text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
