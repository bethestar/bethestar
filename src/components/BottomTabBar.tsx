"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { resetHome } from "@/lib/homeReset";

/**
 * 폰 화면 하단 탭바. 어느 화면으로 가도 같은 자리에 남아 있다.
 * PC(lg 이상)에서는 숨기고 상단 메뉴를 쓴다.
 * 2026-12-15 사용자 결정: "홈"만 왼쪽에 고정하고 나머지는 좌우로 밀어 본다(실무 도구를 넣으려고 5칸 고정을 풂).
 * 칸 폭을 일부러 화면에 딱 맞추지 않아 오른쪽 끝 칸이 잘려 보이게 하고, 맨 오른쪽 회색 막대의 › 로 더 있다는 걸 알린다(사용자 제안).
 * 막대를 누르면 옆으로 넘어가고, 끝까지 가면 ‹ 로 바뀌어 처음으로 돌아간다.
 */
type Tab = { label: string; href: string; match: (p: string) => boolean; icon: string };

const HOME: Tab = { label: "홈", href: "/", match: (p) => p === "/", icon: "M4 11l8-7 8 7v9h-5v-6h-6v6H4z" };

const TABS: Tab[] = [
  { label: "커뮤니티", href: "/community", match: (p) => p.startsWith("/community"), icon: "M4 5h16v11H9l-5 4z" },
  {
    label: "법령",
    href: "/tax",
    match: (p) => p.startsWith("/tax") || p.startsWith("/other-laws"),
    icon: "M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h6",
  },
  {
    label: "계산기",
    href: "/calculator",
    match: (p) => p.startsWith("/calculator"),
    icon: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v4",
  },
  {
    // 실무 도구 목록은 src/lib/workTools.ts. 각 도구 화면에서도 이 탭이 켜진다.
    label: "실무 도구",
    href: "/tools",
    match: (p) =>
      p.startsWith("/tools") || p.startsWith("/close") || p.startsWith("/biz-status") || p.startsWith("/accounting/accounts"),
    icon: "M3 9h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM8 9V6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h18M11 13v2h2v-2",
  },
  {
    label: "부동산",
    href: "/realty",
    match: (p) => p.startsWith("/realty"),
    icon: "M3 21h18M5 21V10l5-4 5 4v11M15 21v-8h4v8M8 13h4M8 17h4",
  },
  { label: "양식", href: "/forms", match: (p) => p.startsWith("/forms"), icon: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5" },
  {
    label: "지원사업",
    href: "/support",
    match: (p) => p.startsWith("/support"),
    icon: "M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8L3.5 9.2l5.9-.9z",
  },
];

function TabLink({ t, active }: { t: Tab; active: boolean }) {
  return (
    <Link
      href={t.href}
      aria-current={active ? "page" : undefined}
      onClick={t.href === "/" ? resetHome : undefined}
      className={`relative flex h-14 flex-col items-center justify-center gap-0.5 whitespace-nowrap text-[11px] ${
        active ? "font-bold text-gray-900" : "text-gray-400"
      }`}
    >
      {active && <span className="absolute inset-x-3 top-0 h-0.5 bg-brand-600" aria-hidden="true" />}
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
  );
}

export default function BottomTabBar() {
  const pathname = usePathname() ?? "/";
  const listRef = useRef<HTMLUListElement>(null);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const ul = listRef.current;
    if (!ul) return;
    const update = () => setAtEnd(ul.scrollLeft + ul.clientWidth >= ul.scrollWidth - 4);
    update();
    ul.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      ul.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const page = () => {
    const ul = listRef.current;
    if (!ul) return;
    if (atEnd) ul.scrollTo({ left: 0, behavior: "smooth" });
    else ul.scrollBy({ left: ul.clientWidth * 0.8, behavior: "smooth" });
  };

  // 화면 밖에 있는 탭(예: 지원사업)으로 들어오면 그 탭이 보이게 밀어 둔다.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);

  return (
    <nav
      aria-label="주요 메뉴"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="flex">
        <div className="w-[72px] shrink-0 border-r border-gray-100">
          <TabLink t={HOME} active={HOME.match(pathname)} />
        </div>
        <div className="min-w-0 flex-1">
          <ul
            ref={listRef}
            className="flex snap-x overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {TABS.map((t) => (
              <li key={t.href} className="w-[68px] shrink-0 snap-start">
                <TabLink t={t} active={t.match(pathname)} />
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={page}
          aria-label={atEnd ? "메뉴 처음으로" : "메뉴 더 보기"}
          className="flex w-5 shrink-0 items-center justify-center border-l border-gray-200 bg-gray-100 text-gray-500 active:bg-gray-200"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={atEnd ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
          </svg>
        </button>
      </div>
    </nav>
  );
}
