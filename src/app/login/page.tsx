import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { KEEP_COOKIE } from "@/lib/supabase/session";
import { supabaseReady } from "@/lib/supabase/config";
import { getMe } from "@/lib/supabase/server";
import KakaoButton from "@/components/auth/KakaoButton";
import NotReady from "@/components/auth/NotReady";
import KeepSignedIn from "@/components/auth/KeepSignedIn";
import LoginForm from "./LoginForm";

// 로그인·가입 화면은 검색에 올리지 않는다 (링크는 따라간다).
export const metadata = { title: "로그인 | 세무인", robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; notice?: string }>;
}) {
  const { next: nextRaw = "/", error, notice } = await searchParams;
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";
  if (await getMe()) redirect(next);
  const keepInitial = (await cookies()).has(KEEP_COOKIE);

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold text-gray-900">로그인</h1>
      <p className="mt-1 text-sm text-gray-500">로그인하면 글과 댓글을 쓰고 추천할 수 있어요.</p>

      <div className="mt-8 space-y-6">
        {!supabaseReady ? (
          <NotReady />
        ) : (
          <>
            {notice === "verified" && !error && (
              <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-800" role="status">
                이메일 인증이 끝났어요. 가입한 이메일과 비밀번호로 로그인해 주세요.
              </p>
            )}
            {error && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
                {error === "confirm"
                  ? "인증 링크가 만료됐거나 이미 사용됐어요. 로그인해 보시고, 안 되면 다시 가입해 주세요."
                  : "로그인하지 못했어요. 다시 시도해 주세요."}
              </p>
            )}
            {/* 카카오·이메일 로그인 모두에 적용된다. 끄면 브라우저를 닫거나 2시간 동안 쓰지 않으면 로그아웃 */}
            <KeepSignedIn initial={keepInitial} />
            <KakaoButton next={next} label="카카오로 로그인" />
            <p className="-mt-3 text-xs text-gray-400">
              카카오로 처음 로그인하면{" "}
              <Link href="/terms" className="underline hover:text-gray-600">이용약관</Link>과{" "}
              <Link href="/privacy" className="underline hover:text-gray-600">개인정보 처리방침</Link>에 동의하고 가입돼요.
            </p>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span className="h-px flex-1 bg-gray-200" />또는<span className="h-px flex-1 bg-gray-200" />
            </div>
            <LoginForm next={next} />
            <p className="-mt-3 text-right text-sm">
              <Link href="/login/reset" className="text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline">
                비밀번호를 잊으셨나요?
              </Link>
            </p>
            <p className="text-center text-sm text-gray-500">
              아직 회원이 아니신가요?{" "}
              <Link href="/signup" className="font-semibold text-brand-700 hover:text-brand-800">
                회원가입
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
