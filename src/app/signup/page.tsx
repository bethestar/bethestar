import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseReady } from "@/lib/supabase/config";
import { getMe } from "@/lib/supabase/server";
import KakaoButton from "@/components/auth/KakaoButton";
import NotReady from "@/components/auth/NotReady";
import SignupForm from "./SignupForm";

export const metadata = { title: "회원가입 | 세무인" };

export default async function SignupPage() {
  if (await getMe()) redirect("/me");
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold text-gray-900">회원가입</h1>
      <p className="mt-1 text-sm text-gray-500">세무사·세무사무소 직원·경리 실무자 커뮤니티예요.</p>
      <div className="mt-8 space-y-6">
        {!supabaseReady ? (
          <NotReady />
        ) : (
          <>
            <KakaoButton />
            <p className="-mt-3 text-xs text-gray-400">카카오로 가입하면 닉네임은 카카오 별명으로 시작하고, 내 정보에서 바꿀 수 있어요.</p>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span className="h-px flex-1 bg-gray-200" />또는 이메일로<span className="h-px flex-1 bg-gray-200" />
            </div>
            <SignupForm />
            <p className="text-xs leading-relaxed text-gray-400">
              만 14세 이상만 가입할 수 있어요. 카카오나 이메일로 가입하면{" "}
              <Link href="/terms" className="underline hover:text-gray-600">이용약관</Link>과{" "}
              <Link href="/privacy" className="underline hover:text-gray-600">개인정보 처리방침</Link>에 동의하게 돼요.
            </p>
            <p className="text-center text-sm text-gray-500">
              이미 회원이신가요?{" "}
              <Link href="/login" className="font-semibold text-brand-700 hover:text-brand-800">로그인</Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
