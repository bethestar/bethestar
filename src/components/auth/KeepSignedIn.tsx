"use client";

import { useState } from "react";
import { KEEP_COOKIE, LONG_MAX_AGE } from "@/lib/supabase/session";

/**
 * 로그인 화면의 "로그인 상태 유지" 체크. 카카오·이메일 로그인 둘 다에 걸리도록 고르는 즉시 쿠키로 남긴다.
 * 끄면(기본) 브라우저를 닫거나 2시간 동안 활동이 없으면 로그아웃된다 (src/lib/supabase/session.ts).
 */
export default function KeepSignedIn({ initial = false }: { initial?: boolean }) {
  const [keep, setKeep] = useState(initial);
  const change = (on: boolean) => {
    setKeep(on);
    document.cookie = on
      ? `${KEEP_COOKIE}=1; Path=/; Max-Age=${LONG_MAX_AGE}; SameSite=Lax`
      : `${KEEP_COOKIE}=; Path=/; Max-Age=0`;
  };
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-gray-600">
      <input
        type="checkbox"
        checked={keep}
        onChange={(e) => change(e.target.checked)}
        className="h-4 w-4 accent-brand-600"
      />
      로그인 상태 유지
    </label>
  );
}
