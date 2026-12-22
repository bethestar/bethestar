import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseReady } from "@/lib/supabase/config";
import { getMe } from "@/lib/supabase/server";
import NotReady from "@/components/auth/NotReady";
import SignupChoices from "./SignupChoices";

// 로그인·가입 화면은 검색에 올리지 않는다 (링크는 따라간다).
export const metadata = { title: "회원가입 | 세무인", robots: { index: false } };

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
            <SignupChoices />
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
