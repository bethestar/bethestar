"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { resetHome } from "@/lib/homeReset";

/**
 * 폰 화면 하단 탭바. 어느 화면으로 가도 같은 자리에 남아 있다.
 * PC(lg 이상)에서는 숨기고 상단 메뉴를 쓴다.
 */
const TABS = [
  { label: "홈", href: "/", match: (p: string) => p === "/", icon: "M4 11l8-7 8 7v9h-5v-6h-6v6H4z" },
  {
    label: "커뮤니티",
    href: "/community",
    match: (p: string) => p.startsWith("/community"),
    icon: "M4 5h16v11H9l-5 4z",
  },
  {
    label: "법령",
    href: "/tax",
    match: (p: string) => p.startsWith("/tax") || p.startsWith("/other-laws"),
    icon: "M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h6",
  },
  {
    label: "계산기",
    href: "/calculator",
    match: (p: string) => p.startsWith("/calculator"),
    icon: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v4",
  },
  {
    // 12/12 사용자 결정: 하단은 5칸 유지, "내 정보"는 상단 머리글 사람 아이콘으로 옮기고 이 자리에 부동산
    label: "부동산",
    href: "/realty",
    match: (p: string) => p.startsWith("/realty"),
    icon: "M3 21h18M5 21V10l5-4 5 4v11M15 21v-8h4v8M8 13h4M8 17h4",
  },
];

export default function BottomTabBar() {
  const pathname = usePathname() ?? "/";
  return (
    <nav
      aria-label="주요 메뉴"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {TABS.map((t) => {
          const active = t.match(pathname);
          return (
            <li key={t.href} className="relative">
              {active && <span className="absolute inset-x-3 top-0 h-0.5 bg-brand-600" aria-hidden="true" />}
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                onClick={t.href === "/" ? resetHome : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${
                  active ? "font-bold text-gray-900" : "text-gray-400"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={active ? 2 : 1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={t.icon} />
                </svg>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
