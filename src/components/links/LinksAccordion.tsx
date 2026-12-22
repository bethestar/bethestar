"use client";

import { useState } from "react";
import type { UsefulSiteGroup } from "@/data/usefulSites";

/**
 * 콕링크 폰 화면(lg 미만): 범주 9줄만 보이고, 누른 범주 하나만 펼친다(사용자 결정 2026-12-20, 긴 나열 지양).
 * 메뉴 서랍에서 범주를 골라 들어오면(/links?g=범주) 그 범주가 펼쳐진 채 열린다.
 */
export default function LinksAccordion({ groups, initialOpen }: { groups: UsefulSiteGroup[]; initialOpen: string | null }) {
  const [openId, setOpenId] = useState<string | null>(initialOpen);
  return (
    <ul className="mt-5 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white lg:hidden">
      {groups.map((g, i) => {
        const open = openId === g.id;
        return (
          <li key={g.id}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : g.id)}
              className="flex min-h-12 w-full items-center gap-2 px-4 py-3 text-left"
            >
              <span className="w-4 shrink-0 text-sm font-bold text-brand-600">{i + 1}</span>
              <span className="min-w-0 flex-1 text-[15px] font-bold text-gray-900">{g.title}</span>
              <span className="shrink-0 text-xs text-gray-400">{g.sites.length}</span>
              <svg
                className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {open && (
              <ul className="border-t border-gray-100 bg-gray-50/60 px-2 py-2">
                {g.sites.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="block rounded-lg px-3 py-2 active:bg-brand-50">
                      <span className="block text-sm font-medium text-gray-800">{s.name}</span>
                      <span className="block text-xs text-gray-500">{s.desc}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
