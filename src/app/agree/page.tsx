import Link from "next/link";
import { redirect } from "next/navigation";
import { agreeTerms } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "약관 동의 | 세무인", robots: { index: false } };

/** 약관 동의 기록이 없는 회원(약관 시행 전 가입, 로그인 화면에서 카카오로 처음 들어온 경우)에게 한 번 받는다 */
export default async function AgreePage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next: nextRaw = "/community", error } = await searchParams;
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/community";
  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (user.user_metadata?.terms_agreed_at) redirect(next);

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold text-gray-900">약관 동의</h1>
      <p className="mt-1 text-sm text-gray-500">세무인을 계속 이용하려면 아래 내용에 동의해 주세요.</p>
      <form action={agreeTerms} className="mt-8 space-y-4">
        <input type="hidden" name="next" value={next} />
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-gray-200 p-3.5 text-sm text-gray-700 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
          <input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 accent-brand-600" />
          <span>
            <span className="font-semibold text-gray-900">(필수)</span> 만 14세 이상이며,{" "}
            <Link href="/terms" target="_blank" className="underline">이용약관</Link>과{" "}
            <Link href="/privacy" target="_blank" className="underline">개인정보 처리방침</Link>에 동의합니다.
          </span>
        </label>
        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error === "1" ? "동의 체크를 해 주세요." : "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요."}
          </p>
        )}
        <button type="submit" className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black">
          동의하고 계속하기
        </button>
      </form>
      <p className="mt-6 text-xs leading-relaxed text-gray-400">
        동의하지 않으면 글·댓글을 쓸 수 없어요. 원하지 않으면{" "}
        <Link href="/me" className="underline hover:text-gray-600">내 정보 → 회원 탈퇴</Link>에서 바로 탈퇴할 수 있어요.
      </p>
    </div>
  );
}
