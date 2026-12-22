import type { SupabaseClient } from "@supabase/supabase-js";

/** 메일 링크로 들어온 지 이만큼 안이면 현재 비밀번호 없이 새 비밀번호를 정할 수 있다 */
const WINDOW_SEC = 30 * 60;

/**
 * 지금 로그인이 "방금 메일 링크를 눌러서" 된 것인지 본다(비밀번호 재설정 메일).
 * 로그인 토큰의 amr(인증 방법 기록)에 메일 링크 확인(otp·recovery)이 30분 안에 있으면 참.
 * 비밀번호·카카오로 한 로그인은 거짓이라, 그때는 현재 비밀번호를 물어야 한다.
 */
export async function cameByMailLink(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.auth.getClaims();
  const amr = data?.claims?.amr;
  if (!Array.isArray(amr)) return false;
  const now = Math.floor(Date.now() / 1000);
  return amr.some((a) => {
    if (typeof a !== "object" || a === null) return false;
    const { method, timestamp } = a as { method?: string; timestamp?: number };
    return (method === "otp" || method === "recovery") && typeof timestamp === "number" && now - timestamp <= WINDOW_SEC;
  });
}
