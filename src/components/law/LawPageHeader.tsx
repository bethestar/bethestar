"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * 법령 본문 화면 위쪽 (세법·기타법 공통): 경로 → 법령 이름 → 본문 고르는 칩.
 *
 * - PC(lg 이상): 경로 한 줄, 큰 제목, 칩 줄. 고정하지 않는다 (왼쪽 목차가 따라온다).
 * - 폰·태블릿(lg 미만): "법령 › 국세 › 소득세법 시행규칙" 한 줄과 칩 줄을 한 덩어리로 묶어
 *   상단 메뉴(검색창) 바로 아래에 붙인다. 칩 줄은 옆으로 밀고, 고른 칩은 처음부터 보이게 맞춘다.
 *   이 덩어리 아래 끝 위치를 --law-sticky-bottom 으로 알려 주면 목차 줄(MobileToc)이 그 밑에 붙는다.
 */
export default function LawPageHeader({
  crumbs,
  title,
  sub,
  chips,
}: {
  crumbs: { href: string; label: string }[];
  title: string;
  /** 제목 옆 주황 글씨 (시행령 등) */
  sub?: string;
  chips: { href: string; label: string; active: boolean }[];
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLUListElement>(null);

  // 상단 메뉴 높이만큼 아래에 붙이고, 덩어리 아래 끝을 CSS 변수로 알린다.
  useEffect(() => {
    const header = document.querySelector("header");
    const box = boxRef.current;
    if (!header || !box) return;
    const root = document.documentElement;
    const update = () => {
      const h = header.getBoundingClientRect().height;
      box.style.setProperty("--law-head-top", `${h}px`);
      const sticky = getComputedStyle(box).position === "sticky";
      if (sticky) root.style.setProperty("--law-sticky-bottom", `${h + box.offsetHeight}px`);
      else root.style.removeProperty("--law-sticky-bottom");
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(header);
    ro.observe(box);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      root.style.removeProperty("--law-sticky-bottom");
    };
  }, []);

  // 고른 칩이 칩 줄 밖에 있으면 가운데쯤 오게 옆으로 민다 (세로 스크롤은 건드리지 않는다).
  useEffect(() => {
    const row = rowRef.current;
    const active = row?.querySelector<HTMLElement>("[aria-current='page']");
    if (!row || !active) return;
    const left = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
    row.scrollLeft = Math.max(0, left);
  }, [chips]);

  return (
    <div
      ref={boxRef}
      className="sticky top-[var(--law-head-top,0px)] z-30 -mx-4 -mt-6 mb-4 border-b border-gray-200 bg-white px-4 pb-2 pt-2.5 shadow-[0_6px_12px_-10px_rgba(0,0,0,0.25)] sm:-mx-6 sm:-mt-8 sm:px-6 lg:static lg:mx-0 lg:mb-6 lg:mt-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
    >
      <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-gray-400 lg:block">
        <nav aria-label="경로" className="flex shrink-0 items-center gap-1.5">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden="true">›</span>}
              <Link href={c.href} className="hover:text-brand-700">
                {c.label}
              </Link>
            </span>
          ))}
        </nav>
        <span aria-hidden="true" className="lg:hidden">
          ›
        </span>
        <h1 className="min-w-0 truncate text-[15px] font-bold text-gray-900 lg:mt-1.5 lg:overflow-visible lg:whitespace-normal lg:text-3xl">
          {title}
          {sub && <span className="text-brand-700"> {sub}</span>}
        </h1>
      </div>
      {chips.length > 0 && (
        <ul
          ref={rowRef}
          className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto scroll-px-4 whitespace-nowrap px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-4 lg:gap-2 lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {chips.map((c) => (
            <li key={c.href} className="shrink-0">
              <Link
                href={c.href}
                aria-current={c.active ? "page" : undefined}
                className={`inline-flex h-7 items-center rounded-full border px-3 text-[13px] transition-colors lg:h-8 ${
                  c.active
                    ? "border-brand-600 bg-brand-600 font-semibold text-white lg:border-brand-500 lg:bg-brand-50 lg:text-brand-700"
                    : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                }`}
              >
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
