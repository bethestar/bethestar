import Link from "next/link";
import { supabaseReady } from "@/lib/supabase/config";
import NotReady from "@/components/auth/NotReady";
import ResetForm from "./ResetForm";

// 로그인 화면과 같이 검색에 올리지 않는다.
export const metadata = { title: "비밀번호 재설정 | 세무인", robots: { index: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold text-gray-900">비밀번호 재설정</h1>
      <p className="mt-1 text-sm text-gray-500">가입한 이메일로 새 비밀번호를 정하는 링크를 보내 드려요.</p>

      <div className="mt-8 space-y-6">
        {!supabaseReady ? (
          <NotReady />
        ) : (
          <>
            {error && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
                링크가 만료됐거나 이미 사용됐어요. 메일을 다시 받아 주세요.
              </p>
            )}
            <ResetForm />
            <p className="text-xs leading-relaxed text-gray-400">
              카카오로 가입하셨다면 비밀번호가 없어요. 로그인 화면에서 &lsquo;카카오로 로그인&rsquo;을 눌러 주세요.
            </p>
          </>
        )}
        <p className="text-center text-sm text-gray-500">
          <Link href="/login" className="font-semibold text-brand-700 hover:text-brand-800">
            로그인으로 돌아가기
          </Link>
        </p>
      </div>
    </div>
  );
}
