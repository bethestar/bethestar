import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL, supabaseReady } from "@/lib/supabase/config";
import {
  KEEP_COOKIE,
  LONG_MAX_AGE,
  SEEN_COOKIE,
  authCookieOptions,
  idleExpired,
  isAuthCookie,
} from "@/lib/supabase/session";

/**
 * 로그인 세션 쿠키를 갱신한다. 커뮤니티·로그인 관련 주소에서만 돈다
 * (법령·계산기 같은 정적 페이지에는 손대지 않는다. 그 화면의 시간 제한은 IdleLogout 이 맡는다).
 * 로그인 유지를 고르지 않은 회원은 2시간 동안 활동이 없었으면 여기서 로그아웃한다 (session.ts).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!supabaseReady) return response;

  const keep = request.cookies.has(KEEP_COOKIE);
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, authCookieOptions(options, keep)),
        );
      },
    },
  });

  const signedIn = request.cookies.getAll().some((c) => isAuthCookie(c.name));
  if (signedIn && !keep && idleExpired(request.cookies.get(SEEN_COOKIE)?.value)) {
    // 이 브라우저의 세션만 끝낸다(다른 기기의 로그인은 그대로)
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      // 서버에 못 닿아도 이 브라우저에서는 로그아웃시킨다
      response = NextResponse.next({ request });
      request.cookies.getAll().forEach(({ name }) => {
        if (!isAuthCookie(name)) return;
        request.cookies.delete(name);
        response.cookies.set(name, "", { path: "/", maxAge: 0 });
      });
    }
    response.cookies.delete(SEEN_COOKIE);
    return response;
  }

  const { data } = await supabase.auth.getUser();
  if (data.user && !keep) {
    response.cookies.set(SEEN_COOKIE, String(Date.now()), { path: "/", sameSite: "lax", maxAge: LONG_MAX_AGE });
  }
  return response;
}

export const config = {
  matcher: ["/community/:path*", "/login", "/signup", "/me", "/me/:path*", "/auth/:path*", "/admin"],
};
