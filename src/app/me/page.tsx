import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import ProfileForm from "./ProfileForm";
import DeleteAccount from "./DeleteAccount";

export const metadata = { title: "내 정보 | 세무인" };

export default async function MePage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/me");
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-extrabold text-gray-900">내 정보</h1>
      <p className="mt-1 text-sm text-gray-500">{me.email || "카카오 계정으로 로그인했어요."}</p>
      <Link
        href="/me/posts"
        className="mt-6 flex h-11 items-center justify-center rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
      >
        내가 쓴 글·댓글 보기
      </Link>
      <Link
        href="/me/notifications"
        className="mt-2 flex h-11 items-center justify-center rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
      >
        알림
      </Link>
      <Link
        href="/me/bookmarks"
        className="mt-2 flex h-11 items-center justify-center rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
      >
        즐겨찾기 (법령·판례)
      </Link>
      <div className="mt-8">
        <ProfileForm nickname={me.nickname} role={me.role} />
      </div>
      <form action={signOut} className="mt-8 border-t border-gray-100 pt-6">
        <button type="submit" className="h-11 w-full rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50">
          로그아웃
        </button>
      </form>
      <DeleteAccount />
    </div>
  );
}
