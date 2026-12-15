"use client";

import { useEffect, useRef, useState } from "react";

export type PcTocItem =
  | { kind: "heading"; key: string; level: number; text: string }
  | { kind: "article"; key: string; anchor: string; label: string; title: string };

/**
 * PC 왼쪽 조문 목차. 본문을 스크롤하면 지금 읽는 조문을 연한 주황 음영으로 표시하고,
 * 목차 상자 안에서도 그 항목이 보이도록 따라 스크롤한다(폰 목차 줄과 같은 기준).
 */
export default function PcToc({ items }: { items: PcTocItem[] }) {
  const [current, setCurrent] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const anchors = items.filter((i) => i.kind === "article").map((i) => (i as { anchor: string }).anchor);
    const els = anchors.map((a) => document.getElementById(a)).filter((el): el is HTMLElement => Boolean(el));
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const stuck = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--law-sticky-bottom")) || 0;
        const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
        const line = Math.max(stuck, header) + 48;
        let lo = 0;
        let hi = els.length - 1;
        let found = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (els[mid].getBoundingClientRect().top <= line) {
            found = mid;
            lo = mid + 1;
          } else hi = mid - 1;
        }
        setCurrent(found >= 0 ? els[found].id : (els[0]?.id ?? null));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);

  // 지금 조문 항목이 목차 상자 밖이면 상자만 스크롤한다(페이지는 움직이지 않음).
  useEffect(() => {
    if (!current) return;
    const box = listRef.current?.closest("nav");
    const el = listRef.current?.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(current)}"]`);
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.top < b.top + 40 || r.bottom > b.bottom - 40) {
      box.scrollTo({ top: box.scrollTop + (r.top - b.top) - b.height / 3, behavior: "smooth" });
    }
  }, [current]);

  return (
    <ul ref={listRef} className="text-[13px] leading-snug">
      {items.map((item) =>
        item.kind === "heading" ? (
          <li
            key={item.key}
            title={item.text}
            className={
              item.level >= 2
                ? "line-clamp-2 px-2 pb-1 pt-2.5 text-xs font-medium text-gray-500"
                : "line-clamp-2 border-t border-gray-100 px-2 pb-1.5 pt-3.5 text-[13px] font-semibold text-gray-900 first:border-t-0 first:pt-1"
            }
          >
            {item.text}
          </li>
        ) : (
          <li key={item.key}>
            <a
              href={`#${item.anchor}`}
              data-anchor={item.anchor}
              aria-current={current === item.anchor ? "location" : undefined}
              className={`block truncate rounded-md px-2 py-[5px] transition-colors ${
                current === item.anchor ? "bg-brand-50 font-semibold text-brand-700" : "text-gray-700 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <span className={`mr-1.5 tabular-nums ${current === item.anchor ? "text-brand-600" : "text-gray-400"}`}>{item.label}</span>
              {item.title}
            </a>
          </li>
        ),
      )}
    </ul>
  );
}
