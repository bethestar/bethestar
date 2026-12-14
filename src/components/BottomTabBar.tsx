"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { resetHome } from "@/lib/homeReset";

/** 미리보기 전용: ?tabbar=a|b|c 로 세 안을 바꿔 본다. */
type Tab = { label: string; href: string; match: (p: string) => boolean; icon: string };

const I = {
  home: "M4 11l8-7 8 7v9h-5v-6h-6v6H4z",
  community: "M4 5h16v11H9l-5 4z",
  law: "M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h6",
  calc: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v4",
  realty: "M3 21h18M5 21V10l5-4 5 4v11M15 21v-8h4v8M8 13h4M8 17h4",
  tools: "M3 9h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM8 9V6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h18M11 13v2h2v-2",
  forms: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5",
  support: "M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8L3.5 9.2l5.9-.9z",
  accounting: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  all: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
};

const T = {
  home: { label: "홈", href: "/", match: (p: string) => p === "/", icon: I.home },
  community: { label: "커뮤니티", href: "/community", match: (p: string) => p.startsWith("/community"), icon: I.community },
  law: { label: "법령", href: "/tax", match: (p: string) => p.startsWith("/tax") || p.startsWith("/other-laws"), icon: I.law },
  calc: { label: "계산기", href: "/calculator", match: (p: string) => p.startsWith("/calculator"), icon: I.calc },
  tools: { label: "실무 도구", href: "/tools", match: (p: string) => p.startsWith("/tools") || p.startsWith("/close") || p.startsWith("/biz-status"), icon: I.tools },
  realty: { label: "부동산", href: "/realty", match: (p: string) => p.startsWith("/realty"), icon: I.realty },
  forms: { label: "양식", href: "/forms", match: (p: string) => p.startsWith("/forms"), icon: I.forms },
  support: { label: "지원사업", href: "/support", match: (p: string) => p.startsWith("/support"), icon: I.support },
  accounting: { label: "회계", href: "/accounting", match: (p: string) => p.startsWith("/accounting"), icon: I.accounting },
} satisfies Record<string, Tab>;

function Icon({ d, active }: { d: string; active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={active ? 2 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function TabLink({ t, active, className = "" }: { t: Tab; active: boolean; className?: string }) {
  return (
    <Link
      href={t.href}
      aria-current={active ? "page" : undefined}
      onClick={t.href === "/" ? resetHome : undefined}
      className={`relative flex h-14 flex-col items-center justify-center gap-0.5 whitespace-nowrap text-[11px] ${active ? "font-bold text-gray-900" : "text-gray-400"} ${className}`}
    >
      {active && <span className="absolute inset-x-3 top-0 h-0.5 bg-brand-600" aria-hidden="true" />}
      <Icon d={t.icon} active={active} />
      {t.label}
    </Link>
  );
}

const subscribe = () => () => {};
function useVariant() {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
}

const navCls = "fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden";

export default function BottomTabBar() {
  const pathname = usePathname() ?? "/";
  const q = new URLSearchParams(useVariant());
  const v = q.get("tabbar") ?? "a";
  const open = q.get("open") === "1";
  if (v === "b") return <VariantB pathname={pathname} initialOpen={open} />;
  if (v === "c") return <VariantC pathname={pathname} />;
  const tabs = [T.home, T.community, T.law, T.tools, T.realty];
  return (
    <nav aria-label="주요 메뉴" className={navCls}>
      <ul className="grid grid-cols-5">
        {tabs.map((t) => (
          <li key={t.href}>
            <TabLink t={t} active={t.match(pathname)} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function VariantB({ pathname, initialOpen }: { pathname: string; initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const tabs = [T.home, T.community, T.law, T.calc];
  const more = [T.tools, T.realty, T.forms, T.support, T.accounting];
  return (
    <>
      {open && <button aria-label="닫기" className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />}
      <nav aria-label="주요 메뉴" className={navCls}>
        {open && (
          <div className="absolute inset-x-0 bottom-full rounded-t-2xl border-t border-gray-200 bg-white px-4 pb-3 pt-4 shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-200" />
            <ul className="grid grid-cols-5 gap-1">
              {more.map((t) => (
                <li key={t.href}>
                  <Link href={t.href} className="flex flex-col items-center gap-1.5 rounded-xl py-2 text-[12px] text-gray-700 hover:bg-gray-50">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <Icon d={t.icon} active={false} />
                    </span>
                    {t.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ul className="grid grid-cols-5">
          {tabs.map((t) => (
            <li key={t.href}>
              <TabLink t={t} active={!open && t.match(pathname)} />
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className={`relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] ${open || more.some((t) => t.match(pathname)) ? "font-bold text-gray-900" : "text-gray-400"}`}
            >
              {open && <span className="absolute inset-x-3 top-0 h-0.5 bg-brand-600" aria-hidden="true" />}
              <Icon d={open ? "M6 6l12 12M18 6L6 18" : I.all} active={open} />
              전체
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

function VariantC({ pathname }: { pathname: string }) {
  const rest = [T.community, T.law, T.calc, T.tools, T.realty, T.forms, T.support];
  return (
    <nav aria-label="주요 메뉴" className={navCls}>
      <div className="flex">
        <div className="w-[72px] shrink-0 border-r border-gray-100">
          <TabLink t={T.home} active={T.home.match(pathname)} />
        </div>
        <div className="relative min-w-0 flex-1">
          <ul className="flex snap-x overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {rest.map((t) => (
              <li key={t.href} className="w-[68px] shrink-0 snap-start">
                <TabLink t={t} active={t.match(pathname)} />
              </li>
            ))}
          </ul>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-3 bg-gradient-to-l from-white" aria-hidden="true" />
        </div>
      </div>
    </nav>
  );
}
