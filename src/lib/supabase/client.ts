import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL, supabaseReady } from "./config";
import { KEEP_COOKIE, authCookieOptions } from "./session";

/** 브라우저용 Supabase 클라이언트. 설정 전이면 null */
export function createClient() {
  if (!supabaseReady) return null;
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return parseCookieHeader(document.cookie).map(({ name, value }) => ({ name, value: value ?? "" }));
      },
      setAll(cookiesToSet) {
        // 로그인 유지를 고르지 않았으면 브라우저를 닫을 때 지워지는 쿠키로 쓴다 (session.ts)
        const keep = parseCookieHeader(document.cookie).some((c) => c.name === KEEP_COOKIE);
        cookiesToSet.forEach(({ name, value, options }) => {
          document.cookie = serializeCookieHeader(name, value, authCookieOptions(options, keep));
        });
      },
    },
  });
}
