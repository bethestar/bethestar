"use client";

import { useState, useRef, useEffect, type MouseEvent as ReactMouseEvent } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ACCOUNTING_GROUPS, isPendingDoc } from "@/lib/accountingDocs";
import Image from "next/image";
import QuickSearch from "@/components/home/QuickSearch";
import AuthLinks, { useMeSummary } from "@/components/auth/AuthLinks";
import NotificationBell from "@/components/auth/NotificationBell";
import { signOut } from "@/app/auth/actions";
import {
  mainMenuItems,
  taxLaws,
  otherLawCategories,
  communityCategories,
} from "@/lib/menuData";
import { REALTY_MENU } from "@/lib/realty/menu";
import { resetHome } from "@/lib/homeReset";
import { CALC_TOOL_GROUPS } from "@/lib/calcTools";
import { USEFUL_SITE_GROUPS } from "@/data/usefulSites";

// 펼침 메뉴 최대 높이: 화면 높이 - 상단 메뉴 아래 끝(--nav-bottom). 넘치면 메뉴 안에서 스크롤.
const MENU_MAX_HEIGHT = "calc(100vh - var(--nav-bottom, 121px) - 8px)";

// 세법 메뉴에 묶어 보여 주는 분야. 기타법 메뉴에서는 뺀다(중복 방지).
// 근거: 국세기본법 제2조 제1호(국세 세목: 개별소비세·주세 등 포함), 제2호("세법"에 국세징수법·조세범 처벌법·조세범 처벌절차법 포함).
const LOCAL_TAX_CAT = "local-tax";
const OTHER_TAX_CATS = ["other-tax-related", "tax-procedure-law"];
const TAX_MENU_CATS = new Set([LOCAL_TAX_CAT, ...OTHER_TAX_CATS]);
const MAIN_TAX_LAWS = taxLaws.filter((l) => l.id !== "local-tax");
const LOCAL_TAX_LAWS = [
  { href: "/tax/local-tax/law", label: "지방세법" },
  ...(otherLawCategories.find((c) => c.id === LOCAL_TAX_CAT)?.laws ?? []).map((l) => ({
    href: `/other-laws/${LOCAL_TAX_CAT}/${l.id}`,
    label: l.label,
  })),
];
const OTHER_TAX_LAWS = OTHER_TAX_CATS.flatMap((cid) =>
  (otherLawCategories.find((c) => c.id === cid)?.laws ?? []).map((l) => ({ href: `/other-laws/${cid}/${l.id}`, label: l.label })),
);

/** 세법 메뉴 맨 위 "예규·판례 검색" 줄이 가는 곳: 검색 화면의 판례 탭. */
const RULINGS_SEARCH_HREF = "/search?type=case";
/** 세법 메뉴 둘째 줄 "연도별 세법 개정": 2027년 이후 공포된 개정을 연도·시행일별로 모은 화면(시행된 개정도 남김). */
const LAW_CHANGES_HREF = "/tax/changes";
const CALENDAR_ICON = (
  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" /></svg>
);

const DROPDOWN_CLASS =
  "absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]";

/** 펼침 묶음 한 줄(분야 이름 + 개수 + 화살표). 누르면 아래로 법 목록이 펼쳐진다. */
function MenuGroup({
  label,
  links,
  open,
  onToggle,
}: {
  label: string;
  links: { href: string; label: string }[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <li className="border-t border-gray-100">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`flex items-center justify-between w-full px-5 py-2.5 text-sm text-left transition-colors hover:bg-gray-50 ${
          open ? "font-semibold text-brand-700" : "text-gray-700"
        }`}
      >
        <span>
          {label}
          <span className="ml-1.5 text-xs font-normal text-gray-400">{links.length}</span>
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
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="block pl-8 pr-5 py-1.5 text-sm text-gray-600 hover:text-brand-700 leading-snug transition-colors"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

// 세법: 주요 세법 8개는 바로 누르고, 지방세·기타세법은 펼쳐서 고른다.
// 시행령·통칙 등은 법 본문 화면 위쪽 칩에서 고른다.
function TaxMegaMenu() {
  const [openId, setOpenId] = useState<string | null>(null);
  const toggle = (id: string) => setOpenId(openId === id ? null : id);
  return (
    <div className={DROPDOWN_CLASS} style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <ul className="py-2">
        {/* 예규·판례 검색: 새 화면 없이 지금 검색 화면의 판례 탭으로 보낸다. */}
        <li className="border-b border-gray-100 mb-1 pb-1">
          <Link
            href={RULINGS_SEARCH_HREF}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-brand-700 hover:bg-gray-50 transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" /></svg>
            예규·판례 검색
          </Link>
          <Link
            href={LAW_CHANGES_HREF}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-brand-700 hover:bg-gray-50 transition-colors"
          >
            {CALENDAR_ICON}
            연도별 세법 개정
          </Link>
        </li>
        {MAIN_TAX_LAWS.map((law) => (
          <li key={law.id}>
            <Link
              href={`/tax/${law.id}/law`}
              className="block px-5 py-2.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-brand-700 transition-colors"
            >
              {law.label}
            </Link>
          </li>
        ))}
        <MenuGroup label="지방세" links={LOCAL_TAX_LAWS} open={openId === "local"} onToggle={() => toggle("local")} />
        <MenuGroup label="기타세법" links={OTHER_TAX_LAWS} open={openId === "other"} onToggle={() => toggle("other")} />
      </ul>
    </div>
  );
}

// 기타법: 분야 펼침(한 번에 한 분야). 세법 메뉴에 들어간 분야는 뺀다.
function OtherLawsMegaMenu() {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className={DROPDOWN_CLASS} style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <ul className="py-2 [&>li:first-child]:border-t-0">
        {otherLawCategories
          .filter((c) => !TAX_MENU_CATS.has(c.id))
          .map((category) => (
            <MenuGroup
              key={category.id}
              label={category.label}
              links={category.laws.map((l) => ({ href: `/other-laws/${category.id}/${l.id}`, label: l.label }))}
              open={openId === category.id}
              onToggle={() => setOpenId(openId === category.id ? null : category.id)}
            />
          ))}
      </ul>
    </div>
  );
}

/** 계산기·도구: 계산기와 실무 도구를 합친 메뉴(12/22). 묶음 4개, 묶음마다 작은 제목 아래 이름만 보인다. */
function CalculatorMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="py-2">
        {CALC_TOOL_GROUPS.map((g) => (
          <div key={g.id} className="py-1">
            <h3 className="px-5 pb-0.5 pt-1.5 text-xs font-semibold text-gray-400">{g.title}</h3>
            <ul>
              {g.items.map((it) => (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    className="block px-5 py-1.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-brand-700 transition-colors"
                  >
                    {it.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function CommunityMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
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

function RealtyMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="p-6">
        <h3 className="text-sm font-bold text-gray-900 mb-4">부동산 정보</h3>
        <ul className="space-y-2">
          {REALTY_MENU.map((l) => (
            <li key={l.id}>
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

function FormsMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="p-6">
        <Link href={LABOR_CONTRACT_HREF} className="mb-4 block rounded-lg bg-gray-50 p-2.5 transition-colors hover:bg-brand-50 group">
          <span className="block text-sm font-medium text-gray-700 group-hover:text-brand-700">근로계약서 작성기</span>
          <span className="block text-xs text-gray-400">칸만 채워 인쇄·한글 저장</span>
        </Link>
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
          <p className="text-xs text-gray-400">국가법령정보센터 별지 서식 (PDF·HWP)</p>
        </div>
      </div>
    </div>
  );
}

function AccountingMegaMenu() {
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
      <div className="p-6">
        <Link href="/accounting/accounts" className="mb-4 block rounded-lg bg-gray-50 p-2.5 transition-colors hover:bg-brand-50 group">
          <span className="block text-sm font-medium text-gray-700 group-hover:text-brand-700">계정과목·코드 사전</span>
          <span className="block text-xs text-gray-400">표준재무제표 계정과목·코드 찾기</span>
        </Link>
        {ACCOUNTING_GROUPS.map((g) => (
          <div key={g.id} className="mb-4 last:mb-0">
            <h3 className="mb-2 text-sm font-bold text-gray-900">{g.label}</h3>
            <ul className="space-y-1">
              {g.docs.map((d) => (
                <li key={d.slug}>
                  {isPendingDoc(d) ? (
                    <a href={d.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 py-1 text-sm text-gray-500 transition-colors hover:text-brand-700">
                      {d.short}
                      <span className="rounded-full bg-gray-100 px-1.5 py-px text-[11px] text-gray-500">검토 중</span>
                    </a>
                  ) : (
                    <Link href={`/accounting/${d.slug}`} className="block py-1 text-sm text-gray-600 transition-colors hover:text-brand-700">
                      {d.short}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 지원사업 하위 줄. PC 펼침 메뉴와 폰 서랍이 같이 쓴다. */
const SUPPORT_LINKS = [
  { href: "/support", label: "전체 지원사업", desc: "기업마당·K-Startup·판판대로·보조금24 통합 검색" },
  { href: "/support/match", label: "받을 수 있는 지원사업", desc: "사업장 조건으로 안 맞는 공고 빼고 보기" },
  { href: "/support?source=kstartup&target=예비창업자", label: "창업지원", desc: "예비·초기 창업자 대상 공고" },
  { href: "/support?source=bizinfo", label: "중소기업·소상공인", desc: "기업마당 지원사업 공고" },
  { href: "/support?source=gov24", label: "보조금·혜택", desc: "보조금24 공공서비스" },
];
/** 양식 메뉴 맨 위 줄: 근로계약서 작성기(양식 화면 카드와 같은 곳). */
const LABOR_CONTRACT_HREF = "/forms/labor-contract";

function SupportMegaMenu() {
  const links = SUPPORT_LINKS;
  return (
    <div className="absolute left-0 top-full bg-white shadow-xl border border-gray-200 z-50 rounded-b-lg overflow-y-auto overscroll-contain w-[340px]" style={{ maxHeight: MENU_MAX_HEIGHT }}>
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
              <div className="mt-3 grid grid-cols-2 gap-2">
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
                <Link
                  href="/me/bookmarks"
                  onClick={onClose}
                  className="text-center py-2.5 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  즐겨찾기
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
          {/* 한 줄을 둘로 나눈다(사용자 결정 12/20): 이름을 누르면 그 화면으로 가고, 오른쪽 화살표를 누르면 하위 목록이 펼쳐진다. */}
          {mainMenuItems.map((item) => (
            <div key={item.id} className="border-b border-gray-50">
              <div className="flex items-stretch">
                <Link
                  href={item.href}
                  onClick={onClose}
                  className="flex min-h-11 flex-1 items-center rounded-lg px-4 py-3 text-sm font-medium text-gray-800 hover:bg-gray-50"
                >
                  {item.label}
                </Link>
                <button
                  type="button"
                  aria-expanded={expandedMenu === item.id}
                  aria-label={`${item.label} 하위 메뉴 ${expandedMenu === item.id ? "접기" : "펼치기"}`}
                  onClick={() => setExpandedMenu(expandedMenu === item.id ? null : item.id)}
                  className="relative flex min-h-11 w-14 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-50 before:absolute before:inset-y-3 before:left-0 before:w-px before:bg-gray-200 before:content-['']"
                >
                  <svg
                    className={`w-4 h-4 transition-transform ${expandedMenu === item.id ? "rotate-180" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              </div>

              {expandedMenu === "tax" && item.id === "tax" && (
                <div className="pl-4 pb-2">
                  {/* PC 세법 메뉴와 같은 분류: 주요 세법 8개는 바로 가고, 지방세·기타세법은 펼쳐서 고른다. */}
                  <Link
                    href={RULINGS_SEARCH_HREF}
                    onClick={onClose}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-brand-700"
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" /></svg>
                    예규·판례 검색
                  </Link>
                  <Link
                    href={LAW_CHANGES_HREF}
                    onClick={onClose}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-brand-700"
                  >
                    {CALENDAR_ICON}
                    연도별 세법 개정
                  </Link>
                  {MAIN_TAX_LAWS.map((law) => (
                    <Link
                      key={law.id}
                      href={`/tax/${law.id}/law`}
                      onClick={onClose}
                      className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                    >
                      {law.label}
                    </Link>
                  ))}
                  {[
                    { id: "local", label: "지방세", links: LOCAL_TAX_LAWS },
                    { id: "other", label: "기타세법", links: OTHER_TAX_LAWS },
                  ].map((g) => (
                    <div key={g.id}>
                      <button
                        type="button"
                        aria-expanded={expandedLaw === g.id}
                        onClick={() => setExpandedLaw(expandedLaw === g.id ? null : g.id)}
                        className="flex items-center justify-between w-full px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded"
                      >
                        <span>
                          {g.label}
                          <span className="ml-1.5 text-xs text-gray-400">{g.links.length}</span>
                        </span>
                        <svg
                          className={`w-3 h-3 text-gray-400 transition-transform ${expandedLaw === g.id ? "rotate-180" : ""}`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {expandedLaw === g.id && (
                        <div className="pl-4 pb-1">
                          {g.links.map((l) => (
                            <Link
                              key={l.href}
                              href={l.href}
                              onClick={onClose}
                              className="block px-4 py-1.5 text-sm text-gray-500 hover:text-brand-700"
                            >
                              {l.label}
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
                  {/* 세법 메뉴에 들어간 분야(지방세·기타 국세·조세절차·처벌법)는 뺀다. PC 기타법 메뉴와 같다.
                      큰 메뉴처럼 이름을 누르면 분야 화면으로 가고, 화살표를 누르면 법 이름이 펼쳐진다(한 번에 한 분야). */}
                  {otherLawCategories
                    .filter((cat) => !TAX_MENU_CATS.has(cat.id))
                    .map((cat) => {
                      const open = expandedLaw === cat.id;
                      return (
                        <div key={cat.id}>
                          <div className="flex items-stretch">
                            <Link
                              href={`/other-laws/${cat.id}`}
                              onClick={onClose}
                              className={`flex min-h-11 flex-1 items-center px-4 py-2 text-sm hover:text-brand-700 ${open ? "font-semibold text-brand-700" : "text-gray-600"}`}
                            >
                              <span>
                                {cat.label}
                                <span className="ml-1.5 text-xs font-normal text-gray-400">{cat.laws.length}</span>
                              </span>
                            </Link>
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-label={`${cat.label} 법 목록 ${open ? "접기" : "펼치기"}`}
                              onClick={() => setExpandedLaw(open ? null : cat.id)}
                              className="flex min-h-11 w-14 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-50"
                            >
                              <svg
                                className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                aria-hidden="true"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                          </div>
                          {open && (
                            <div className="mb-1 rounded-lg bg-gray-50/60 py-1 pl-4">
                              {cat.laws.map((l) => (
                                <Link
                                  key={l.id}
                                  href={`/other-laws/${cat.id}/${l.id}`}
                                  onClick={onClose}
                                  className="block px-4 py-2 text-sm leading-snug text-gray-500 hover:text-brand-700"
                                >
                                  {l.label}
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}

              {expandedMenu === "calculator" && item.id === "calculator" && (
                <div className="pl-4 pb-2">
                  {CALC_TOOL_GROUPS.map((g) => (
                    <div key={g.id}>
                      <p className="px-4 pb-0.5 pt-2 text-xs font-semibold text-gray-400">{g.title}</p>
                      {g.items.map((it) => (
                        <Link
                          key={it.href}
                          href={it.href}
                          onClick={onClose}
                          className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                        >
                          {it.label}
                        </Link>
                      ))}
                    </div>
                  ))}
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

              {expandedMenu === "realty" && item.id === "realty" && (
                <div className="pl-4 pb-2">
                  {REALTY_MENU.map((l) => (
                    <Link
                      key={l.id}
                      href={l.href}
                      onClick={onClose}
                      className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700"
                    >
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}

              {expandedMenu === "forms" && item.id === "forms" && (
                <div className="pl-4 pb-2">
                  <Link href={LABOR_CONTRACT_HREF} onClick={onClose} className="block px-4 py-2 text-sm font-medium text-gray-700 hover:text-brand-700">
                    근로계약서 작성기
                  </Link>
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
                  {SUPPORT_LINKS.map((l) => (
                    <Link key={l.href} href={l.href} onClick={onClose} className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700">
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}

              {/* 콕링크: 사이트 53개를 늘어놓지 않고 범주 이름만 보인다. 누르면 콕링크 화면에서 그 범주가 펼쳐진 채 열린다. */}
              {expandedMenu === "links" && item.id === "links" && (
                <div className="pl-4 pb-2">
                  {USEFUL_SITE_GROUPS.map((g) => (
                    <Link key={g.id} href={`/links?g=${g.id}`} onClick={onClose} className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700">
                      {g.title}
                      <span className="ml-1.5 text-xs text-gray-400">{g.sites.length}</span>
                    </Link>
                  ))}
                </div>
              )}

              {expandedMenu === "accounting" && item.id === "accounting" && (
                <div className="pl-4 pb-2">
                  <Link href="/accounting/accounts" onClick={onClose} className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700">
                    계정과목·코드 사전
                  </Link>
                  {ACCOUNTING_GROUPS.flatMap((g) => g.docs).map((d) =>
                    isPendingDoc(d) ? (
                      <a key={d.slug} href={d.href} target="_blank" rel="noopener noreferrer" onClick={onClose} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-500 hover:text-brand-700">
                        {d.short}
                        <span className="rounded-full bg-gray-100 px-1.5 py-px text-[11px] text-gray-500">검토 중</span>
                      </a>
                    ) : (
                      <Link key={d.slug} href={`/accounting/${d.slug}`} onClick={onClose} className="block px-4 py-2 text-sm text-gray-600 hover:text-brand-700">
                        {d.short}
                      </Link>
                    ),
                  )}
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

  const openMenu = (menuId: string) => {
    if (navRef.current) {
      const bottom = Math.max(0, navRef.current.getBoundingClientRect().bottom);
      document.documentElement.style.setProperty("--nav-bottom", `${bottom}px`);
    }
    setActiveMenu(menuId);
  };

  // 다른 메뉴가 이미 열려 있으면 바로 바꾸지 않고 잠깐 기다린다.
  // 열린 목록으로 비스듬히 내려가다 옆 메뉴 이름을 스쳐도 목록이 바뀌지 않게 하려는 것이다.
  // 그 사이 원래 메뉴(목록 포함)로 들어오면 이 함수가 다시 불려 대기를 취소한다.
  const handleMenuEnter = (menuId: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    if (activeMenu && activeMenu !== menuId) {
      timeoutRef.current = setTimeout(() => openMenu(menuId), 200);
    } else {
      openMenu(menuId);
    }
  };

  // 메뉴 밖으로 잠깐 벗어나도 바로 닫지 않는다(150ms → 400ms).
  const handleMenuLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 400);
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
      case "realty":
        return <RealtyMegaMenu />;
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
            <Link href="/" onClick={resetHome} className="flex items-center" aria-label="세무인 홈">
              <Image src="/semuin-logo.png" alt="세무인" width={98} height={40} priority className="h-10 w-auto" />
            </Link>

            <div className="flex items-center gap-2 sm:gap-4">
              {/* 알림 종: 로그인했을 때만 보인다 */}
              <NotificationBell />

              {/* 폰: 내 정보(하단 탭에서 옮김). sm 이상은 옆의 로그인·내 정보 버튼을 쓴다 */}
              <Link
                href="/me"
                aria-label="내 정보"
                className="sm:hidden inline-flex h-10 w-10 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />
                </svg>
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
        </div>

        {/* Desktop menu row */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 hidden lg:flex items-center justify-between gap-6">
          {/* 1024~1279px 창에서 메뉴 글자가 두 줄로 깨지지 않게: 줄바꿈 금지, 간격·검색창 폭을 줄인다 */}
          {/* 메뉴 이름 사이 빈칸도 양옆 메뉴가 나눠 가진다(before 가상 영역): 글자 폭만 잡혀 금방 꺼지던 것을 막는다 */}
          <nav className="flex items-center gap-5 xl:gap-8 h-14">
            {mainMenuItems.map((item) => (
              <div
                key={item.id}
                className="relative h-full"
                onMouseEnter={() => handleMenuEnter(item.id)}
                onMouseLeave={handleMenuLeave}
              >
                <Link
                  href={item.href}
                  className={`relative h-full inline-flex items-center whitespace-nowrap text-[15px] font-semibold transition-colors border-b-2 before:absolute before:inset-y-0 before:-inset-x-2.5 xl:before:-inset-x-4 before:content-[''] ${
                    activeMenu === item.id
                      ? "text-brand-600 border-brand-600"
                      : "text-gray-800 border-transparent hover:text-brand-600"
                  }`}
                >
                  {item.label}
                </Link>
                {activeMenu === item.id && (
                  <div onClick={closeOnLinkClick}>{renderMegaMenu()}</div>
                )}
              </div>
            ))}
          </nav>
          {/* 검색창(PC): 메뉴 줄 오른쪽, 모든 페이지에서 상단에 고정 */}
          <div className="w-[320px] xl:w-[440px] shrink-0">
            <QuickSearch compact />
          </div>
        </div>

        {/* 검색창(휴대폰·태블릿): 로고 줄 아래, 모든 페이지에서 상단에 고정 */}
        <div className="lg:hidden max-w-7xl mx-auto px-4 sm:px-6 pb-3">
          <QuickSearch />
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
