"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  taxLaws,
  otherLawCategories,
  readyCalculators,
  communityCategories,
} from "@/lib/menuData";
import { HOME_RESET_EVENT } from "@/lib/homeReset";
import { WORK_TOOLS } from "@/lib/workTools";

interface Entry {
  kind: string;
  label: string;
  href: string;
  alias?: string;
}

// 검색창: 분야(통합·법령·판례·조세심판원·해석·커뮤니티)를 골라 /search 결과 화면으로 간다.
// 입력하는 동안에는 사이트 안의 법령·계산기·서식·커뮤니티 메뉴를 이름으로 바로가기로 보여 준다.
const SEARCH_TYPES = [
  { id: "all", label: "통합" },
  { id: "law", label: "법령" },
  { id: "case", label: "판례" },
  { id: "tribunal", label: "조세심판원" },
  { id: "interp", label: "해석" },
  { id: "post", label: "커뮤니티" },
] as const;

const entries: Entry[] = [
  ...taxLaws.map((l) => ({ kind: "세법", label: l.label, href: `/tax/${l.id}` })),
  ...taxLaws.map((l) => ({ kind: "서식", label: `${l.label} 서식`, href: `/forms/${l.id}` })),
  ...otherLawCategories.flatMap((c) =>
    c.laws.map((l) => ({ kind: c.label, label: l.label, href: `/other-laws/${c.id}/${l.id}` })),
  ),
  ...readyCalculators.map((c) => ({ kind: "계산기", label: c.label, href: `/calculator/${c.id}`, alias: c.alias })),
  ...WORK_TOOLS.map((t) => ({ kind: "도구", label: t.label, href: t.href })),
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
  // 예전 주소(type=case&court=tribunal)는 조세심판원으로 본다.
  const t = params.get("type") === "case" && params.get("court") === "tribunal" ? "tribunal" : params.get("type");
  useEffect(() => {
    if (q === null) return;
    onSync(q, SEARCH_TYPES.some((x) => x.id === t) ? (t as SearchType) : "all");
  }, [q, t, onSync]);
  return null;
}

// 분야 고르기: 브라우저 기본 목록(파란 선택 줄·각진 테두리) 대신 직접 그린 펼침 목록.
function TypeMenu({ value, onChange }: { value: SearchType; onChange: (t: SearchType) => void }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const current = SEARCH_TYPES.find((t) => t.id === value) ?? SEARCH_TYPES[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative shrink-0">
      <button
        type="button"
        aria-label="검색 분야"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 items-center gap-1 pl-2 pr-1 text-sm font-semibold text-gray-700 outline-none"
      >
        {current.label}
        <svg
          viewBox="0 0 12 12"
          aria-hidden
          className={`h-3 w-3 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="검색 분야"
          className="absolute left-0 top-full z-40 mt-2 w-36 overflow-hidden rounded-xl bg-white py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.12)]"
        >
          {SEARCH_TYPES.map((t) => {
            const on = t.id === value;
            return (
              <li key={t.id} role="option" aria-selected={on}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(t.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${
                    on ? "bg-brand-50 font-semibold text-brand-700" : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {t.label}
                  {on && (
                    <svg viewBox="0 0 12 12" aria-hidden className="h-3 w-3">
                      <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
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
    return entries.filter((e) => norm(e.label).includes(k) || norm(e.alias ?? "").includes(k) || norm(e.kind).includes(k)).slice(0, 6);
  }, [q]);

  const sync = useCallback((nq: string, nt: SearchType) => {
    setQ(nq);
    setType(nt);
  }, []);

  // 처음 상태: 분야 "통합", 검색어 비움, 바로가기 목록 닫기.
  const reset = useCallback(() => {
    setQ("");
    setType("all");
    setOpen(false);
    inputRef.current?.blur();
  }, []);

  // 로고·하단 "홈"을 누를 때만(이미 홈이어도) 처음 상태로. 뒤로 가기로 홈에 올 때는 그대로 둔다(사용자 결정 12/12).
  useEffect(() => {
    window.addEventListener(HOME_RESET_EVENT, reset);
    return () => window.removeEventListener(HOME_RESET_EVENT, reset);
  }, [reset]);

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
        <TypeMenu value={type} onChange={setType} />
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
          placeholder={compact ? "법령·판례·글 검색" : "법령·판례·커뮤니티 글 검색"}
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
