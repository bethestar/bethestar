"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { communityCategories } from "@/lib/menuData";

/**
 * 커뮤니티 게시판 칩 줄. 옆으로 밀어서 이동하고, 세로로 내려도 상단 메뉴 바로 아래에 붙어 있다.
 * 맨 앞 "인기"는 커뮤니티 첫 화면(오늘의 인기글·최신글). current 가 없으면 "인기"가 선택된다.
 */
export default function BoardTabs({ current }: { current?: string }) {
  const [top, setTop] = useState(0);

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

  const chips = [{ id: "", label: "인기" }, ...communityCategories];

  return (
    <nav
      aria-label="게시판"
      style={{ top }}
      className="sticky z-30 -mx-4 -mt-6 border-b border-gray-200 bg-white/95 backdrop-blur sm:-mx-6 sm:-mt-8"
    >
      <ul className="flex gap-2 overflow-x-auto whitespace-nowrap px-4 py-2 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
        {chips.map((c) => {
          const active = (current ?? "") === c.id;
          return (
            <li key={c.id || "popular"} className="shrink-0">
              <Link
                href={c.id ? `/community/${c.id}` : "/community"}
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] transition-colors ${
                  active
                    ? "border-brand-500 bg-brand-50 font-semibold text-brand-700"
                    : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                }`}
              >
                {!c.id && (
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-brand-600" fill="currentColor" aria-hidden="true">
                    <path d="M12 2c.5 3.2-1.1 5-2.6 6.7C7.9 10.4 6.5 12 6.5 14.6A5.5 5.5 0 0 0 12 20a5.5 5.5 0 0 0 5.5-5.4c0-2.3-1.1-4-2.3-5.2.1 1.6-.4 2.8-1.5 3.4.4-3.6-.6-7.6-1.7-10.8z" />
                  </svg>
                )}
                {c.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
