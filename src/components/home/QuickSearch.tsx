"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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

// 검색창: 분야(통합·법령·판례·커뮤니티)를 골라 /search 결과 화면으로 간다.
// 입력하는 동안에는 사이트 안의 법령·계산기·서식·커뮤니티 메뉴를 이름으로 바로가기로 보여 준다.
const SEARCH_TYPES = [
  { id: "all", label: "통합" },
  { id: "law", label: "법령" },
  { id: "case", label: "판례" },
  { id: "post", label: "커뮤니티" },
] as const;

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

type SearchType = (typeof SEARCH_TYPES)[number]["id"];

// 검색 결과 화면(/search)에 있으면 주소의 검색어·분야를 검색창에 다시 채운다.
// useSearchParams는 Suspense 안에서만 써야 정적 페이지가 그대로 미리 만들어진다.
function SyncFromUrl({ onSync }: { onSync: (q: string, type: SearchType) => void }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const q = pathname === "/search" ? (params.get("q") ?? "") : null;
  const t = params.get("type");
  useEffect(() => {
    if (q === null) return;
    onSync(q, SEARCH_TYPES.some((x) => x.id === t) ? (t as SearchType) : "all");
  }, [q, t, onSync]);
  return null;
}

export default function QuickSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [type, setType] = useState<SearchType>("all");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const k = norm(q);
    if (!k) return [];
    return entries.filter((e) => norm(e.label).includes(k) || norm(e.kind).includes(k)).slice(0, 6);
  }, [q]);

  const sync = useCallback((nq: string, nt: SearchType) => {
    setQ(nq);
    setType(nt);
  }, []);

  const go = () => {
    const query = q.replace(/\s+/g, " ").trim();
    if (!query) return;
    const sp = new URLSearchParams({ q: query });
    if (type !== "all") sp.set("type", type);
    setOpen(false);
    inputRef.current?.blur();
    router.push(`/search?${sp}`);
  };

  return (
    <div className="relative">
      <Suspense fallback={null}>
        <SyncFromUrl onSync={sync} />
      </Suspense>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
        className="flex items-center gap-2 rounded-full border-2 border-brand-600 bg-white py-0.5 pl-2 pr-0.5"
      >
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          aria-label="검색 분야"
          className="h-10 shrink-0 cursor-pointer bg-transparent pl-2 pr-0 text-sm font-semibold text-gray-700 outline-none"
        >
          {SEARCH_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          aria-label="검색어"
          placeholder={compact ? "법령·판례·글 검색" : "법령·판례·커뮤니티 글 검색 (예: 양도소득세 비과세)"}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-gray-400 h-10"
        />
        <button
          type="submit"
          className="shrink-0 h-10 rounded-full bg-brand-600 px-5 font-bold text-white hover:bg-brand-700 transition-colors"
        >
          검색
        </button>
      </form>

      {open && q.trim() && (
        <ul className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg">
          <li>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={go}
              className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-gray-50"
            >
              <span className="shrink-0 rounded bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">
                {SEARCH_TYPES.find((t) => t.id === type)?.label}검색
              </span>
              <span className="min-w-0 truncate text-[15px] text-gray-800">&ldquo;{q.trim()}&rdquo; 검색 결과 보기</span>
            </button>
          </li>
          {results.length > 0 && (
            <li className="border-t border-gray-100 px-5 pb-1 pt-2 text-xs font-semibold text-gray-400">메뉴 바로가기</li>
          )}
          {results.map((r) => (
              <li key={r.href}>
                <Link
                  href={r.href}
                  onClick={() => {
                    setQ("");
                    setOpen(false);
                  }}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50"
                >
                  <span className="shrink-0 rounded bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">
                    {r.kind}
                  </span>
                  <span className="text-[15px] text-gray-800">{r.label}</span>
                </Link>
              </li>
          ))}
        </ul>
      )}
    </div>
  );
}
