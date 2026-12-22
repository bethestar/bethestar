import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** 카카오 로그인·메일 인증 뒤 돌아오는 곳: 받은 code 로 로그인 세션을 만든다 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextRaw = url.searchParams.get("next") ?? "/";
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";

  // auth-js 는 redirectTo 에 sb_flow_id 를 붙이고, 그 값으로 이 로그인의 code-verifier 쿠키를 찾는다
  const flowId = url.searchParams.get("sb_flow_id") ?? undefined;

  const supabase = await createClient();
  if (supabase && code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error) {
      // 약관 동의 기록: 가입 화면에서 동의하고 카카오를 누른 경우 지금 남기고, 기록이 없으면 동의 화면으로 보낸다
      const agreedAt = data.user?.user_metadata?.terms_agreed_at;
      if (!agreedAt && url.searchParams.get("agreed") === "1") {
        await supabase.auth.updateUser({ data: { terms_agreed_at: new Date().toISOString() } });
      } else if (!agreedAt) {
        return NextResponse.redirect(new URL(`/agree?next=${encodeURIComponent(next)}`, url.origin));
      }
      const dest = new URL(next, url.origin);
      // 카카오 첫 로그인(=가입)이면 "가입 완료" 안내. 계정이 방금(2분 안) 만들어졌는지로 판단한다
      const created = data.user?.created_at ? Date.parse(data.user.created_at) : NaN;
      if (Date.now() - created < 2 * 60 * 1000) dest.searchParams.set("notice", "joined");
      return NextResponse.redirect(dest);
    }
    console.error("[auth/callback] exchange failed:", error.name, error.message);
    // 비밀번호 재설정 메일(기본 양식)을 요청한 브라우저가 아닌 곳에서 열었거나 링크가 만료된 경우
    if (next === "/me/password") return NextResponse.redirect(new URL("/login/reset?error=link", url.origin));
    // 옛 양식의 가입 인증 메일을 다른 브라우저(폰 메일 앱 등)에서 연 경우:
    // 인증은 Supabase 에서 이미 끝났고 로그인 세션만 못 만든 것이라 오류 대신 로그인 안내를 띄운다
    if (error.name === "AuthPKCECodeVerifierMissingError")
      return NextResponse.redirect(new URL(`/login?notice=verified&next=${encodeURIComponent(next)}`, url.origin));
  } else {
    // Supabase 가 오류로 돌려보낸 경우(error, error_description) 원인을 남긴다
    console.error("[auth/callback] no code:", url.searchParams.get("error"), url.searchParams.get("error_description"));
  }
  return NextResponse.redirect(new URL("/login?error=callback", url.origin));
}
