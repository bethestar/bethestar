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
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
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
    <ul ref={listRef} className="space-y-0.5 text-sm">
      {items.map((item) =>
        item.kind === "heading" ? (
          <li key={item.key} className={`pt-3 pb-1 font-semibold text-gray-800 ${item.level >= 2 ? "pl-2 text-xs text-gray-600" : ""}`}>
            {item.text}
          </li>
        ) : (
          <li key={item.key}>
            <a
              href={`#${item.anchor}`}
              data-anchor={item.anchor}
              aria-current={current === item.anchor ? "location" : undefined}
              className={`block truncate rounded px-2 py-1 hover:bg-brand-50 hover:text-brand-700 ${
                current === item.anchor ? "bg-brand-100 font-semibold text-brand-800" : "text-gray-600"
              }`}
            >
              <span className={`mr-1 ${current === item.anchor ? "text-brand-700" : "text-gray-400"}`}>{item.label}</span>
              {item.title}
            </a>
          </li>
        ),
      )}
    </ul>
  );
}
