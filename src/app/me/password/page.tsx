import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getMe } from "@/lib/supabase/server";
import { cameByMailLink } from "@/lib/supabase/mailProof";
import PasswordForm from "./PasswordForm";

export const metadata = { title: "비밀번호 변경 | 세무인", robots: { index: false } };

export default async function PasswordPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/me/password");
  const hasPassword = me.provider !== "kakao" && Boolean(me.email);
  // 재설정 메일 링크로 방금 들어왔으면 현재 비밀번호를 묻지 않는다
  const supabase = await createClient();
  const byMail = hasPassword && supabase ? await cameByMailLink(supabase) : false;

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold text-gray-900">{byMail ? "새 비밀번호 정하기" : "비밀번호 변경"}</h1>
      <p className="mt-1 truncate text-sm text-gray-500">{hasPassword ? me.email : "카카오로 로그인한 계정"}</p>

      <div className="mt-8 space-y-6">
        {hasPassword ? (
          <PasswordForm askCurrent={!byMail} />
        ) : (
          <p className="rounded-xl bg-gray-50 p-5 text-sm leading-relaxed text-gray-700">
            카카오로 로그인한 계정은 비밀번호가 없어요. 로그인은 카카오에서 관리합니다.
          </p>
        )}
        <p className="text-center text-sm text-gray-500">
          <Link href="/me" className="font-semibold text-brand-700 hover:text-brand-800">내 정보로 돌아가기</Link>
        </p>
      </div>
    </div>
  );
}
