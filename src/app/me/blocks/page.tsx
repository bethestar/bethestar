import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { getBlockedMembers } from "@/lib/moderation";
import { unblockMember } from "@/app/community/moderation";

export const metadata = { title: "차단한 회원 | 세무인", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function BlocksPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/me/blocks");
  const members = await getBlockedMembers();
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10">
      <Link href="/me" className="text-sm text-gray-500 hover:text-gray-800">‹ 내 정보</Link>
      <h1 className="mt-2 text-2xl font-extrabold text-gray-900">차단한 회원</h1>
      <p className="mt-1 text-sm text-gray-500">차단한 회원의 글과 댓글은 내 화면에서 가려지고, 그 회원의 댓글·새 글 알림이 오지 않아요.</p>
      {members.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">차단한 회원이 없어요.</p>
      ) : (
        <ul className="mt-6 divide-y divide-gray-100 rounded-xl border border-gray-200">
          {members.map((m) => (
            <li key={m.id} className="flex h-14 items-center justify-between gap-3 px-4">
              <span className="min-w-0 truncate text-[15px] text-gray-900">{m.nickname}</span>
              <form action={unblockMember}>
                <input type="hidden" name="memberId" value={m.id} />
                <button type="submit" className="h-9 shrink-0 rounded-lg border border-gray-300 px-3 text-sm text-gray-700 hover:bg-gray-50">
                  차단 풀기
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
