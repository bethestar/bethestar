"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { resetHome } from "@/lib/homeReset";
import { isCalcToolPath } from "@/lib/calcTools";

/**
 * 폰 화면 하단 탭바. 어느 화면으로 가도 같은 자리에 남아 있다.
 * PC(lg 이상)에서는 숨기고 상단 메뉴를 쓴다.
 * 2026-12-15 사용자 결정: "홈"만 왼쪽에 고정하고 나머지는 좌우로 밀어 본다(실무 도구를 넣으려고 5칸 고정을 풂).
 * 칸 폭을 일부러 화면에 딱 맞추지 않아 오른쪽 끝 칸이 잘려 보이게 하고, 맨 오른쪽 회색 막대의 › 로 더 있다는 걸 알린다(사용자 제안).
 * 막대는 표시만 한다(누르지 않음, 사용자 결정). 넘기기는 손가락으로 민다. 끝까지 밀면 ‹ 로 바뀐다.
 */
type Tab = { label: string; href: string; match: (p: string) => boolean; icon: string };

const HOME: Tab = { label: "홈", href: "/", match: (p) => p === "/", icon: "M4 11l8-7 8 7v9h-5v-6h-6v6H4z" };

const TABS: Tab[] = [
  { label: "커뮤니티", href: "/community", match: (p) => p.startsWith("/community"), icon: "M4 5h16v11H9l-5 4z" },
  {
    label: "법령",
    href: "/tax",
    match: (p) => p.startsWith("/tax") || p.startsWith("/other-laws"),
    // 저울
    icon: "M12 3v18M7 21h10M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2M16 16l3-8 3 8c-.9.65-1.9 1-3 1s-2.1-.35-3-1zM2 16l3-8 3 8c-.9.65-1.9 1-3 1s-2.1-.35-3-1z",
  },
  {
    // 양식 대신 회계를 넣음(12/23). 양식은 폰 서랍 메뉴에 있다. 계정과목 사전(/accounting/accounts)은 계산기·도구 탭.
    label: "회계",
    href: "/accounting",
    match: (p) => p.startsWith("/accounting") && !p.startsWith("/accounting/accounts"),
    // 펼친 장부
    icon: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3zM5.5 8H8M5.5 12H8M16 8h2.5M16 12h2.5",
  },
  {
    label: "부동산",
    href: "/realty",
    match: (p) => p.startsWith("/realty"),
    icon: "M3 21h18M5 21V10l5-4 5 4v11M15 21v-8h4v8M8 13h4M8 17h4",
  },
  {
    // 계산기와 실무 도구를 한 탭으로 합침(12/22). 도구 화면(/close·/yearend·/biz-status·계정과목 사전)에서도 켜진다.
    label: "계산기·도구",
    href: "/calculator",
    match: isCalcToolPath,
    // 계산기: 표시창 + 동그란 단추 6개
    icon: "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 6h8v3.5H8zM8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17.5h.01M12 17.5h.01M16 17.5h.01",
  },
  {
    label: "지원사업",
    href: "/support",
    match: (p) => p.startsWith("/support"),
    // 손 위 동전
    icon: "M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17M7 21l1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9M2 16l6 6M17 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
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
        <div
          aria-hidden="true"
          className="pointer-events-none flex w-5 shrink-0 items-center justify-center border-l border-gray-200 bg-gray-100 text-gray-500"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={atEnd ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
          </svg>
        </div>
      </div>
    </nav>
  );
}
