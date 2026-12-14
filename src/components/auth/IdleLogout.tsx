"use client";

import { useEffect } from "react";
import { parseCookieHeader } from "@supabase/ssr";
import { createClient } from "@/lib/supabase/client";
import { KEEP_COOKIE, LONG_MAX_AGE, SEEN_COOKIE, idleExpired, isAuthCookie } from "@/lib/supabase/session";

/** 활동 기록을 너무 자주 쓰지 않도록 1분에 한 번만 남긴다 */
const WRITE_EVERY_MS = 60 * 1000;
const CHECK_EVERY_MS = 60 * 1000;

/**
 * 로그인 유지를 고르지 않은 회원이 2시간 동안 아무 활동(클릭·키 입력·스크롤·터치)이 없으면 로그아웃한다.
 * 법령·계산기처럼 proxy 가 돌지 않는 화면까지 맡는다 (src/lib/supabase/session.ts). 화면에는 아무것도 그리지 않는다.
 */
export default function IdleLogout() {
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    const cookies = () => parseCookieHeader(document.cookie);
    const watching = () => {
      const all = cookies();
      return all.some((c) => isAuthCookie(c.name)) && !all.some((c) => c.name === KEEP_COOKIE);
    };
    const seen = () => cookies().find((c) => c.name === SEEN_COOKIE)?.value;
    const writeSeen = () => {
      document.cookie = `${SEEN_COOKIE}=${Date.now()}; Path=/; Max-Age=${LONG_MAX_AGE}; SameSite=Lax`;
    };

    let busy = false;
    const check = async () => {
      if (busy || !watching()) return false;
      if (!idleExpired(seen())) return false;
      busy = true;
      await supabase.auth.signOut({ scope: "local" }).catch(() => null);
      // 서버에 못 닿아 세션이 남았어도 이 브라우저에서는 로그인 쿠키를 지운다(새로고침이 되풀이되지 않게)
      cookies().forEach(({ name }) => {
        if (isAuthCookie(name)) document.cookie = `${name}=; Path=/; Max-Age=0`;
      });
      document.cookie = `${SEEN_COOKIE}=; Path=/; Max-Age=0`;
      // 서버에서 그린 화면(내 정보·글쓰기 등)도 로그아웃 상태로 다시 그린다
      window.location.reload();
      return true;
    };

    let lastWrite = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastWrite < WRITE_EVERY_MS || !watching()) return;
      // 오래 비워 둔 탭으로 돌아온 첫 활동이면 기록을 새로 쓰기 전에 먼저 로그아웃한다
      if (idleExpired(seen(), now)) {
        check();
        return;
      }
      lastWrite = now;
      writeSeen();
    };

    // 처음 열 때: 시간이 지났으면 로그아웃, 아니면 지금을 활동으로 남긴다
    check().then((out) => {
      if (!out && watching()) {
        lastWrite = Date.now();
        writeSeen();
      }
    });

    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
