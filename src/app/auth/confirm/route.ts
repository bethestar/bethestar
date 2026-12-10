import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * 가입 인증 메일 링크가 오는 곳(Supabase 메일 양식의 {{ .TokenHash }} 사용).
 * /auth/callback 의 code 방식은 가입한 브라우저에 남은 쿠키가 있어야 해서,
 * 폰 메일 앱처럼 다른 브라우저로 링크를 열면 로그인이 안 됐다.
 * token_hash 는 쿠키 없이 확인되므로 어느 브라우저에서 열어도 바로 로그인된다.
 */
const TYPES: EmailOtpType[] = ["signup", "email", "invite", "magiclink", "recovery", "email_change"];

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const typeRaw = url.searchParams.get("type") as EmailOtpType | null;
  const nextRaw = url.searchParams.get("next") ?? "/community";
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/community";

  const supabase = await createClient();
  if (supabase && tokenHash && typeRaw && TYPES.includes(typeRaw)) {
    const { error } = await supabase.auth.verifyOtp({ type: typeRaw, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    console.error("[auth/confirm] verify failed:", error.name, error.message);
  } else {
    console.error("[auth/confirm] bad link:", Boolean(tokenHash), typeRaw);
  }
  return NextResponse.redirect(new URL("/login?error=confirm", url.origin));
}
