"use client";

import { useState, useRef, useEffect, type MouseEvent as ReactMouseEvent } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import QuickSearch from "@/components/home/QuickSearch";
import AuthLinks, { useMeSummary } from "@/components/auth/AuthLinks";
import { signOut } from "@/app/auth/actions";
import {
  mainMenuItems,
  taxLaws,
  otherLawCategories,
  calculatorCategories,
  communityCategories,
} from "@/lib/menuData";

// 펼침 메뉴 최대 높이: 화면 높이 - 상단 메뉴 아래 끝(--nav-bottom). 넘치면 메뉴 안에서 스크롤.
const MENU_MAX_HEIGHT = "calc(100vh - var(--nav-bottom, 121px) - 8px)";
// 화면 폭 전체로 펼치는 메뉴. 나머지는 해당 메뉴 바로 아래에 작은 상자로 뜬다.
const WIDE_MENUS = new Set(["calculator"]);

// 세법·기타법: 메뉴 바로 아래 좁은 목록. 시행령·통칙 등은 법 본문 화면 위쪽 칩에서 고른다.
function TaxMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[280px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <ul className="py-2">
        {taxLaws.map((law) => (
          <li key={law.id}>
            <Link
              href={`/tax/${law.id}/law`}
              className="block px-5 py-2.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-brand-700 transition-colors"
            >
              {law.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OtherLawsMegaMenu() {
  // 한 번에 한 분야만 펼친다.
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <ul className="py-2">
        {otherLawCategories.map((category) => {
          const open = openId === category.id;
          return (
            <li key={category.id} className="border-b border-gray-100 last:border-b-0">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : category.id)}
                className={`flex items-center justify-between w-full px-5 py-2.5 text-sm text-left transition-colors hover:bg-gray-50 ${
                  open ? "font-semibold text-brand-700" : "text-gray-700"
                }`}
              >
                <span>
                  {category.label}
                  <span className="ml-1.5 text-xs font-normal text-gray-400">{category.laws.length}</span>
                </span>
                <svg
                  className={`w-4 h-4 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {open && (
                <ul className="pb-2 bg-gray-50/60">
                  {category.laws.map((law) => (
                    <li key={law.id}>
                      <Link
                        href={`/other-laws/${category.id}/${law.id}`}
                        className="block pl-8 pr-5 py-1.5 text-sm text-gray-600 hover:text-brand-700 leading-snug transition-colors"
                      >
                        {law.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CalculatorMegaMenu() {
  return (
    <div className="absolute inset-x-0 top-full bg-white shadow-xl border-t border-gray-200 z-50 overflow-y-auto overscroll-contain" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex gap-12">
          <div className="flex-1">
            <h3 className="text-sm font-bold text-gray-900 mb-4 border-b border-gray-200 pb-2">
              전문가용 계산기
            </h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {calculatorCategories.map((calc) => (
                <Link
                  key={calc.id}
                  href={`/calculator/${calc.id}?mode=professional`}
                  className="group p-3 rounded-lg hover:bg-brand-50 transition-colors"
                >
                  <div className="text-sm font-medium text-gray-900 group-hover:text-brand-700">
                    {calc.label}
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {calc.description}
                  </div>
                </Link>
              ))}
            </div>
          </div>
          <div className="w-px bg-gray-200" />
          <div className="w-64 shrink-0">
            <h3 className="text-sm font-bold text-gray-900 mb-4 border-b border-gray-200 pb-2">
              간편 계산기
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              간단한 정보 입력으로 대략적인 세액을 확인하세요.
            </p>
            <Link
              href="/calculator?mode=simple"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700 transition-colors"
            >
              간편 계산기 바로가기
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function CommunityMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain min-w-[400px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="p-6">
        <h3 className="text-sm font-bold text-gray-900 mb-4">전문가 커뮤니티</h3>
        <ul className="space-y-2">
          {communityCategories.map((cat) => (
            <li key={cat.id}>
              <Link
                href={`/community/${cat.id}`}
                className="flex items-center justify-between p-2.5 rounded-lg hover:bg-gray-50 transition-colors group"
              >
                <span className="text-sm font-medium text-gray-700 group-hover:text-brand-700 whitespace-nowrap">
                  {cat.label}
                </span>
                <span className="text-xs text-gray-400 ml-4 text-right">{cat.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function FormsMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain min-w-[280px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="p-6">
        <h3 className="text-sm font-bold text-gray-900 mb-4">세법별 양식</h3>
        <ul className="space-y-1.5">
          {taxLaws.map((law) => (
            <li key={law.id}>
              <Link
                href={`/forms/${law.id}`}
                className="text-sm text-gray-600 hover:text-brand-700 transition-colors block py-1"
              >
                {law.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 pt-4 border-t border-gray-100">
          <p className="text-xs text-gray-400">PDF, HWP, Excel 형식 제공</p>
        </div>
      </div>
    </div>
  );
}

function AccountingMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain min-w-[280px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="p-6">
        <h3 className="text-sm font-bold text-gray-900 mb-3">회계</h3>
        <p className="text-sm text-gray-500">
          회계 관련 콘텐츠가 준비 중입니다.
        </p>
        <div className="mt-4 px-3 py-2 bg-gray-50 rounded-lg">
          <p className="text-xs text-gray-400">Coming Soon</p>
        </div>
      </div>
    </div>
  );
}

function SupportMegaMenu() {
  const links = [
    { href: "/support", label: "전체 지원사업", desc: "기업마당·K-Startup·보조금24 통합 검색" },
    { href: "/support?source=kstartup&target=예비창업자", label: "창업지원", desc: "예비·초기 창업자 대상 공고" },
    { href: "/support?source=bizinfo", label: "중소기업·소상공인", desc: "기업마당 지원사업 공고" },
    { href: "/support?source=gov24", label: "보조금·혜택", desc: "보조금24 공공서비스" },
  ];
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain min-w-[360px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="p-6">
        <h3 className="text-sm font-bold text-gray-900 mb-4">정부지원사업</h3>
        <ul className="space-y-2">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="block p-2.5 rounded-lg hover:bg-gray-50 transition-colors group">
                <span className="block text-sm font-medium text-gray-700 group-hover:text-brand-700">{l.label}</span>
                <span className="block text-xs text-gray-400">{l.desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function MobileMenu({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null);
  const me = useMeSummary();
  const [expandedLaw, setExpandedLaw] = useState<string | null>(null);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="fixed right-0 top-0 bottom-0 w-80 bg-white shadow-xl overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <Image src="/semuin-logo.png" alt="세무인" width={78} height={32} className="h-8 w-auto" />
          <button onClick={onClose} className="p-2 text-gray-500 hover:text-gray-700">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-4 border-b border-gray-100 flex gap-2">
          {me ? (
            <div className="w-full">
              <p className="px-1 text-base font-bold text-gray-900">
                {me.nickname || "닉네임 없음"}
                {me.role && <span className="ml-2 text-sm font-normal text-gray-500">{me.role}</span>}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <Link
                  href="/me"
                  onClick={onClose}
                  className="text-center py-2.5 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  내 정보
                </Link>
                <Link
                  href="/me/posts"
                  onClick={onClose}
                  className="text-center py-2.5 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  내 글
                </Link>
                <form action={signOut}>
                  <button
                    type="submit"
                    className="w-full py-2.5 text-sm font-medium text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    로그아웃
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <>
              <Link
                href="/login"
                onClick={onClose}
                className="flex-1 text-center py-2.5 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                로그인
              </Link>
              <Link
                href="/signup"
                onClick={onClose}
                className="flex-1 text-center py-2.5 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700"
              >
                회원가입
              </Link>
            </>
          )}
        </div>

        <nav className="p-2">
          {mainMenuItems.map((item) => (
            <div key={item.id} className="border-b border-gray-50">
              <button
                onClick={() =>
                  setExpandedMenu(expandedMenu === item.id ? null : item.id)
                }
                className="flex items-center justify-between w-full px-4 py-3 text-sm font-medium text-gray-800 hover:bg-gray-50 rounded-lg"
              >
                {item.label}
                <svg
                  className={`w-4 h-4 text-gray-400 transition-transform ${expandedMenu === item.id ? "rotate-180" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {expandedMenu === "tax" && item.id === "tax" && (
                <div className="pl-4 pb-2">
                  {taxLaws.map((law) => (
                    <div key={law.id}>
                      <button
                        onClick={() =>
                          setExpandedLaw(expandedLaw === law.id ? null : law.id)
                        }
                        className="flex items-center justify-between w-full px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded"
                      >
                        {law.label}
                        <svg
                          className={`w-3 h-3 text-gray-400 transition-transform ${expandedLaw === law.id ? "rotate-180" : ""}`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {expandedLaw === law.id && (
                        <div className="pl-4 pb-1">
                          {law.sections.map((section) => (
                            <Link
                              key={section.id}
                              href={`/tax/${law.id}/${section.id}`}
                              onClick={onClose}
                              className="block px-4 py-1.5 text-xs text-gray-500 hover:text-brand-700"
                            >
                              {section.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {expandedMenu === "other-laws" && item.id === "other-laws" && (
                <div className="pl-4 pb-2">
                  {otherLawCategories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/other-laws/${cat.id}`}
                      onClick={onClose}
                      className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                    >
                      {cat.label}
                    </Link>
                  ))}
                </div>
              )}

              {expandedMenu === "calculator" && item.id === "calculator" && (
                <div className="pl-4 pb-2">
                  {calculatorCategories.slice(0, 8).map((calc) => (
                    <Link
                      key={calc.id}
                      href={`/calculator/${calc.id}`}
                      onClick={onClose}
                      className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                    >
                      {calc.label}
                    </Link>
                  ))}
                  <Link
                    href="/calculator"
                    onClick={onClose}
                    className="block px-4 py-2 text-sm text-brand-700 font-medium"
                  >
                    전체보기 &rarr;
                  </Link>
                </div>
              )}

              {expandedMenu === "community" && item.id === "community" && (
                <div className="pl-4 pb-2">
                  {communityCategories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/community/${cat.id}`}
                      onClick={onClose}
                      className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                    >
                      {cat.label}
                    </Link>
                  ))}
                </div>
              )}

              {expandedMenu === "forms" && item.id === "forms" && (
                <div className="pl-4 pb-2">
                  {taxLaws.map((law) => (
                    <Link
                      key={law.id}
                      href={`/forms/${law.id}`}
                      onClick={onClose}
                      className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                    >
                      {law.label}
                    </Link>
                  ))}
                </div>
              )}

              {expandedMenu === "support" && item.id === "support" && (
                <div className="pl-4 pb-2">
                  <Link
                    href="/support"
                    onClick={onClose}
                    className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                  >
                    전체 지원사업
                  </Link>
                  <Link
                    href="/support?source=kstartup&target=예비창업자"
                    onClick={onClose}
                    className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                  >
                    창업지원
                  </Link>
                </div>
              )}

              {expandedMenu === "accounting" && item.id === "accounting" && (
                <div className="pl-4 pb-2">
                  <p className="px-4 py-2 text-sm text-gray-400">준비 중</p>
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>
    </div>
  );
}

export default function Navbar() {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setActiveMenu(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 주소가 바뀌면 펼친 메뉴를 닫는다.
  const pathname = usePathname();
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setActiveMenu(null);
  }

  // 펼친 메뉴 안의 링크를 누르면 바로 닫는다(같은 주소를 다시 눌러도 닫힘).
  const closeOnLinkClick = (e: ReactMouseEvent) => {
    if ((e.target as HTMLElement).closest("a")) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setActiveMenu(null);
    }
  };

  const handleMenuEnter = (menuId: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (navRef.current) {
      const bottom = Math.max(0, navRef.current.getBoundingClientRect().bottom);
      document.documentElement.style.setProperty("--nav-bottom", `${bottom}px`);
    }
    setActiveMenu(menuId);
  };

  const handleMenuLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  };

  const renderMegaMenu = () => {
    switch (activeMenu) {
      case "tax":
        return <TaxMegaMenu />;
      case "accounting":
        return <AccountingMegaMenu />;
      case "other-laws":
        return <OtherLawsMegaMenu />;
      case "calculator":
        return <CalculatorMegaMenu />;
      case "forms":
        return <FormsMegaMenu />;
      case "community":
        return <CommunityMegaMenu />;
      case "support":
        return <SupportMegaMenu />;
      default:
        return null;
    }
  };

  return (
    <>
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40" ref={navRef}>
        {/* Logo row */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center" aria-label="세무인 홈">
              <Image src="/semuin-logo.png" alt="세무인" width={98} height={40} priority className="h-10 w-auto" />
            </Link>

            <div className="hidden sm:flex items-center gap-4 text-sm">
              <AuthLinks />
            </div>

            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 text-gray-600 hover:text-gray-900"
              aria-label="메뉴 열기"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </div>

        {/* Desktop menu row */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 hidden lg:flex items-center justify-between gap-8">
          <nav className="flex items-center gap-8 h-14">
            {mainMenuItems.map((item) => (
              <div
                key={item.id}
                className="relative h-full"
                onMouseEnter={() => handleMenuEnter(item.id)}
                onMouseLeave={handleMenuLeave}
              >
                <Link
                  href={item.href}
                  className={`h-full inline-flex items-center text-[15px] font-semibold transition-colors border-b-2 ${
                    activeMenu === item.id
                      ? "text-brand-600 border-brand-600"
                      : "text-gray-800 border-transparent hover:text-brand-600"
                  }`}
                >
                  {item.label}
                </Link>
                {activeMenu === item.id && !WIDE_MENUS.has(item.id) && (
                  <div onClick={closeOnLinkClick}>{renderMegaMenu()}</div>
                )}
              </div>
            ))}
          </nav>
          {/* 검색창(PC): 메뉴 줄 오른쪽, 모든 페이지에서 상단에 고정 */}
          <div className="w-[440px] shrink-0">
            <QuickSearch compact />
          </div>
        </div>

        {/* 검색창(휴대폰·태블릿): 로고 줄 아래, 모든 페이지에서 상단에 고정 */}
        <div className="lg:hidden max-w-7xl mx-auto px-4 sm:px-6 pb-3">
          <QuickSearch />
        </div>

        {/* Mega menu dropdown */}
        <div onClick={closeOnLinkClick} onMouseEnter={() => { if (timeoutRef.current) clearTimeout(timeoutRef.current); }} onMouseLeave={handleMenuLeave}>
          {activeMenu && WIDE_MENUS.has(activeMenu) && renderMegaMenu()}
        </div>
      </header>

      {/* 메뉴가 펼쳐진 동안 아래 화면을 어둡게 해 메뉴가 떠 있음을 보인다. 마우스·클릭은 그대로 통과. */}
      {activeMenu && (
        <div
          aria-hidden
          className="hidden lg:block fixed inset-x-0 bottom-0 z-[35] bg-black/25 pointer-events-none"
          style={{ top: "var(--nav-bottom, 121px)" }}
        />
      )}

      <MobileMenu isOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
