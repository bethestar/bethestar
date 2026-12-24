import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import ProfileInfo from "./ProfileInfo";
import DeleteAccount from "./DeleteAccount";
import BadgeSwitch from "./BadgeSwitch";
import { getMyAcceptedCount, getMySemusaBadge, getSemusaAccess } from "@/lib/community";
import { isAdmin } from "@/lib/moderation";

export const metadata = { title: "내 정보 | 세무인" };

const MENU = [
  { href: "/me/posts", label: "내가 쓴 글·댓글" },
  { href: "/me/notifications", label: "알림" },
  { href: "/me/tags", label: "관심 말머리" },
  { href: "/me/bookmarks", label: "즐겨찾기·메모 (법령·판례)" },
  { href: "/me/blocks", label: "차단한 회원" },
];

export default async function MePage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/me");
  // 운영자 계정에만 운영자 화면 줄을 보인다(DB 0020 admins)
  const [admin, accepted, semusa, badge] = await Promise.all([isAdmin(), getMyAcceptedCount(me.id), getSemusaAccess(true), getMySemusaBadge(me.id)]);
  const menu = admin ? [...MENU, { href: "/admin", label: "운영자 화면" }] : MENU;
  const login = me.provider === "kakao" ? "카카오" : me.email ? `이메일 · ${me.email}` : "이메일";
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10">
      {/* 첫 화면은 보기 전용: 이름·하시는 일만 보여 주고, 고치는 건 아래 가입 정보의 [변경]에서 */}
      <div className="flex items-center gap-4">
        <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xl font-bold text-brand-700">
          {(me.nickname || "?").slice(0, 1)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-xl font-extrabold text-gray-900">{me.nickname || "닉네임 없음"}</p>
          <p className="mt-0.5 text-sm text-gray-500">{me.role || "하시는 일 미선택"}</p>
        </div>
      </div>

      <ul className="mt-8 divide-y divide-gray-100 rounded-xl border border-gray-200">
        {menu.map((m) => (
          <li key={m.href}>
            <Link href={m.href} className="flex h-14 items-center justify-between px-4 text-[15px] text-gray-900 hover:bg-gray-50">
              <span className="min-w-0 flex-1">{m.label}</span>
              {m.href === "/me/posts" && accepted > 0 && <span className="mr-1 shrink-0 text-[13px] font-semibold text-brand-700">채택된 답변 {accepted}개</span>}
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5 text-gray-300" aria-hidden="true">
                <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z" clipRule="evenodd" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="mb-2 mt-8 text-sm font-semibold text-gray-500">가입 정보</h2>
      <ProfileInfo nickname={me.nickname} role={me.role} login={login} hasPassword={me.provider !== "kakao" && Boolean(me.email)} />

      {semusa.status === "verified" && <BadgeSwitch on={badge} nickname={me.nickname || "닉네임"} />}

      <div className="mt-10 flex items-center justify-center gap-3 text-sm">
        <form action={signOut}>
          <button type="submit" className="text-gray-500 hover:text-gray-800">로그아웃</button>
        </form>
        <span className="text-gray-200" aria-hidden="true">|</span>
        <DeleteAccount />
      </div>
    </div>
  );
}
