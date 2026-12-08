"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  taxLaws,
  otherLawCategories,
  calculatorCategories,
  communityCategories,
} from "@/lib/menuData";

interface Entry {
  kind: string;
  label: string;
  href: string;
}

// 사이트 안의 법령·계산기·서식·커뮤니티 메뉴를 이름으로 찾는다.
const entries: Entry[] = [
  ...taxLaws.map((l) => ({ kind: "세법", label: l.label, href: `/tax/${l.id}` })),
  ...taxLaws.map((l) => ({ kind: "서식", label: `${l.label} 서식`, href: `/forms/${l.id}` })),
  ...otherLawCategories.flatMap((c) =>
    c.laws.map((l) => ({ kind: c.label, label: l.label, href: `/other-laws/${c.id}/${l.id}` })),
  ),
  ...calculatorCategories.map((c) => ({ kind: "계산기", label: c.label, href: `/calculator/${c.id}` })),
  ...communityCategories.map((c) => ({ kind: "커뮤니티", label: c.label, href: `/community/${c.id}` })),
];

const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();

export default function QuickSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const k = norm(q);
    if (!k) return [];
    return entries.filter((e) => norm(e.label).includes(k) || norm(e.kind).includes(k)).slice(0, 8);
  }, [q]);

  return (
    <div className="relative">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (results[0]) {
            router.push(results[0].href);
            setQ("");
          }
        }}
        className="flex items-center gap-3 rounded-full border-2 border-brand-600 bg-white py-0.5 pl-5 pr-0.5"
      >
        {!compact && (
          <span className="hidden sm:block shrink-0 text-sm font-bold text-brand-600">법령·계산기 찾기</span>
        )}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQ("");
          }}
          aria-label="찾을 법령이나 계산기 이름"
          placeholder="법령·계산기·서식 이름 (예: 양도소득세)"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-gray-400 h-10"
        />
        <button
          type="submit"
          className="shrink-0 h-10 rounded-full bg-brand-600 px-6 font-bold text-white hover:bg-brand-700 transition-colors"
        >
          찾기
        </button>
      </form>

      {q && (
        <ul className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg">
          {results.length === 0 ? (
            <li className="px-5 py-4 text-sm text-gray-500">일치하는 메뉴가 없어요.</li>
          ) : (
            results.map((r) => (
              <li key={r.href}>
                <Link href={r.href} onClick={() => setQ("")} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50">
                  <span className="shrink-0 rounded bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">
                    {r.kind}
                  </span>
                  <span className="text-[15px] text-gray-800">{r.label}</span>
                </Link>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
