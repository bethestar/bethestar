"use client";

import { useState } from "react";
import Link from "next/link";
import { taxLaws, calculatorCategories, communityCategories } from "@/lib/menuData";

interface Row {
  tag: string;
  label: string;
  sub: string;
  href: string;
}

const tabs: { name: string; more: string; rows: Row[] }[] = [
  {
    name: "세법 법령",
    more: "/tax",
    rows: taxLaws.map((l) => ({
      tag: l.shortLabel || l.label.slice(0, 3),
      label: l.label,
      sub: "법 · 시행령 · 시행규칙 · 통칙",
      href: `/tax/${l.id}`,
    })),
  },
  {
    name: "세액 계산기",
    more: "/calculator",
    rows: calculatorCategories.map((c) => ({
      tag: "계산기",
      label: c.label,
      sub: c.description,
      href: `/calculator/${c.id}`,
    })),
  },
  {
    name: "커뮤니티",
    more: "/community",
    rows: communityCategories.map((c) => ({
      tag: "커뮤니티",
      label: c.label,
      sub: c.description,
      href: `/community/${c.id}`,
    })),
  },
];

export default function HomeTabs() {
  const [active, setActive] = useState(0);
  const tab = tabs[active];
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {tabs.map((t, i) => (
            <button
              key={t.name}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`h-9 rounded-full px-4 text-sm font-semibold transition-colors ${
                i === active ? "bg-ink text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
        <Link href={tab.more} className="shrink-0 text-sm text-gray-500 hover:text-brand-700">
          전체보기 &rarr;
        </Link>
      </div>
      <ul role="tabpanel">
        {tab.rows.slice(0, 7).map((r) => (
          <li key={r.href} className="border-b border-gray-100 last:border-0">
            <Link href={r.href} className="group flex items-baseline gap-3 py-3">
              <span className="shrink-0 rounded bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">
                {r.tag}
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px] text-gray-900 group-hover:text-brand-700">
                {r.label}
              </span>
              <span className="hidden sm:block shrink-0 text-[13px] text-gray-400">{r.sub}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
