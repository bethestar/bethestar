"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

export interface Chip {
  href: string;
  label: string;
  active?: boolean;
  /** 맨 앞 "인기" 같은 칩에 붙는 작은 불꽃 아이콘 */
  flame?: boolean;
  /** 세무사 전용처럼 일부 회원만 보는 칩에 붙는 작은 자물쇠 아이콘 */
  lock?: boolean;
  /** 이 칩 앞에 옅은 세로 구분선 (법령 분야: 세법 | 일반 법) */
  dividerBefore?: boolean;
}

/**
 * 둥근 칩 줄. 옆으로 밀어서 넘기고, 세로로 내려도 상단 메뉴(header) 바로 아래에 붙어 있다.
 * 커뮤니티 게시판·법령 분야 메뉴에 같이 쓴다. action 을 주면 PC(lg 이상)에서만 줄 오른쪽 끝(칩 스크롤 밖)에 붙인다(커뮤니티 글쓰기 버튼).
 * 감싸는 페이지의 위·옆 여백(pt-6 sm:pt-8, px-4 sm:px-6)만큼 넓혀 붙인다.
 */
export default function StickyChips({ label, chips, action }: { label: string; chips: Chip[]; action?: ReactNode }) {
  const [top, setTop] = useState(0);
  const activeRef = useRef<HTMLAnchorElement>(null);

  // 상단 고정 영역(header) 높이만큼 아래에 붙인다.
  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;
    const update = () => setTop(header.getBoundingClientRect().height);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  // 선택한 칩이 화면 밖이면 보이게 옆으로 민다.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);

  return (
    <nav
      aria-label={label}
      style={{ top }}
      className="sticky z-30 -mx-4 -mt-6 border-b border-gray-200 bg-white/95 backdrop-blur sm:-mx-6 sm:-mt-8"
    >
      <div className="flex items-center">
      <ul className="flex min-w-0 flex-1 gap-2 overflow-x-auto whitespace-nowrap px-4 py-2 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
        {chips.map((c) => (
          <li key={c.href} className="flex shrink-0 items-center">
            {c.dividerBefore && <span aria-hidden="true" className="mr-2 h-4 w-px bg-gray-300" />}
            <Link
              ref={c.active ? activeRef : undefined}
              href={c.href}
              aria-current={c.active ? "page" : undefined}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] transition-colors ${
                c.active
                  ? "border-brand-500 bg-brand-50 font-semibold text-brand-700"
                  : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
              }`}
            >
              {c.flame && (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-brand-600" fill="currentColor" aria-hidden="true">
                  <path d="M12 2c.5 3.2-1.1 5-2.6 6.7C7.9 10.4 6.5 12 6.5 14.6A5.5 5.5 0 0 0 12 20a5.5 5.5 0 0 0 5.5-5.4c0-2.3-1.1-4-2.3-5.2.1 1.6-.4 2.8-1.5 3.4.4-3.6-.6-7.6-1.7-10.8z" />
                </svg>
              )}
              {c.lock && (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-gray-500" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3H9z" />
                </svg>
              )}
              {c.label}
            </Link>
          </li>
        ))}
      </ul>
      {action && <div className="hidden shrink-0 pr-4 sm:pr-6 lg:block">{action}</div>}
      </div>
    </nav>
  );
}
