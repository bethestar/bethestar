"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ArticlePrec } from "@/lib/lawPrecs";

// 조문 제목 옆 "판례 N" 칩 → 조문 아래 회색 상자(1단)에 판례 목록 → 판례를 누르면 주황 상자(2단)에 판시사항.
// 상자 모양·폭은 위임 문구 펼침(DelegatedLine)과 같다.

const PAGE = 10;

interface Ctx {
  open: boolean;
  toggle: () => void;
  count: number;
  boxId: string;
}
const PrecCtx = createContext<Ctx | null>(null);

export interface PrecTarget {
  /** 메뉴 세목 id (income-tax) */
  menuId: string;
  level: "law" | "decree" | "rule";
}

/** 한 조문 범위. 칩과 상자가 같은 열림 상태를 쓴다. */
export function ArticlePrecProvider({ count, anchor, children }: { count: number; anchor: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, toggle: () => setOpen((o) => !o), count, boxId: `${anchor}-precs` }), [open, count, anchor]);
  return <PrecCtx.Provider value={value}>{children}</PrecCtx.Provider>;
}

/** 조문 제목 옆 칩 */
export function PrecChip() {
  const c = useContext(PrecCtx);
  if (!c || c.count === 0) return null;
  return (
    <button
      type="button"
      onClick={c.toggle}
      aria-expanded={c.open}
      aria-controls={c.boxId}
      className={`ml-1.5 inline-flex shrink-0 print:hidden items-center gap-1 rounded-full border px-2.5 py-0.5 align-middle text-xs font-medium transition-colors ${
        c.open ? "border-brand-500 bg-brand-50 text-brand-700" : "border-gray-200 bg-white text-gray-600 hover:border-brand-300 hover:text-brand-700"
      }`}
    >
      판례 {c.count}
      <span aria-hidden className={`text-[10px] transition-transform ${c.open ? "rotate-180" : ""}`}>
        ▾
      </span>
    </button>
  );
}

/** 조문 본문 아래 판례 상자 */
export function PrecBox({ target, anchor, articleLabel }: { target: PrecTarget; anchor: string; articleLabel: string }) {
  const c = useContext(PrecCtx);
  const [data, setData] = useState<{ items: ArticlePrec[]; builtAt: string } | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<string>("");
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);

  const open = c?.open ?? false;
  useEffect(() => {
    if (!open || data) return;
    let alive = true;
    fetch(`/api/law-precs?law=${encodeURIComponent(target.menuId)}&level=${target.level}&a=${encodeURIComponent(anchor)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [open, data, target.menuId, target.level, anchor]);

  // 항 단위 거르기: "제1항 제1호 · 제5항" → 제1항, 제5항
  const paras = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of data?.items ?? []) {
      const set = new Set(it.detail.match(/제\d+항/g) ?? []);
      for (const p of set) m.set(p, (m.get(p) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => parseInt(a[0].slice(1)) - parseInt(b[0].slice(1)));
  }, [data]);

  if (!c || !open) return null;

  const items = (data?.items ?? []).filter((it) => !filter || new RegExp(`${filter}(?!\\d)`).test(it.detail));
  const visible = items.slice(0, shown);

  return (
    <div id={c.boxId} className="mb-3 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-gray-500">
          {articleLabel}를 참조조문으로 든 대법원 판례 <span className="text-brand-700">{c.count}건</span>
        </p>
        <button type="button" onClick={c.toggle} className="shrink-0 rounded-full px-2 py-0.5 text-xs text-gray-500 hover:bg-gray-200">
          접기 ▴
        </button>
      </div>

      {error && <p className="py-2 text-sm text-gray-500">판례 목록을 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>}
      {!data && !error && (
        <div className="space-y-2 py-1" aria-label="불러오는 중">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-gray-200/70" />
          ))}
        </div>
      )}

      {data && paras.length > 1 && (
        <div className="-mx-1 mb-1 flex flex-wrap gap-1.5 px-1 pb-1">
          {[["", data.items.length] as const, ...paras].map(([p, n]) => (
            <button
              key={p || "all"}
              type="button"
              onClick={() => {
                setFilter(p);
                setShown(PAGE);
              }}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${
                filter === p ? "border-brand-500 bg-white font-semibold text-brand-700" : "border-gray-200 bg-white text-gray-600"
              }`}
            >
              {p || "전체"} <span className="text-gray-400">{n}</span>
            </button>
          ))}
        </div>
      )}

      {data && (
        <ul className="divide-y divide-gray-200">
          {visible.map((it) => {
            const on = openId === it.id;
            return (
              <li key={it.id} className="py-2.5">
                <button type="button" onClick={() => setOpenId(on ? null : it.id)} aria-expanded={on} className="group block w-full text-left">
                  <span className={`block font-medium ${on ? "text-brand-800" : "text-gray-900 group-hover:text-brand-700"}`}>{it.name || it.no}</span>
                  {/* 사건명은 "양도소득세부과처분취소" 처럼 비슷해 판시사항 첫 줄을 미리 보여 준다 */}
                  {!on && it.holdings && <span className="mt-0.5 line-clamp-2 text-[13px] text-gray-600">{firstHolding(it.holdings)}</span>}
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                    <span>
                      {it.court || "대법원"} {fmtDate(it.date)} {it.no}
                    </span>
                    {it.detail && <span className="rounded bg-white px-1.5 py-px text-gray-600 ring-1 ring-gray-200">{it.detail}</span>}
                    {it.old && <span className="rounded bg-gray-200 px-1.5 py-px text-gray-600" title="개정 전 법 조문을 인용한 판례입니다. 지금 조문과 내용이 다를 수 있습니다.">구법</span>}
                  </span>
                </button>
                {on && (
                  <div className="-mx-[17px] mt-2 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3">
                    <p className="mb-1 text-xs font-semibold text-brand-800">판시사항</p>
                    <p className="whitespace-pre-line text-[14px] text-gray-700">{it.holdings || "판시사항이 없는 판례입니다."}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                      <Link href={`/tax/${target.menuId}/rulings/${it.id}`} className="font-medium text-brand-700 hover:underline">
                        판결 전문 보기 ›
                      </Link>
                      <a
                        href={`https://www.law.go.kr/LSW/precInfoP.do?precSeq=${encodeURIComponent(it.id)}&mode=0`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-gray-500 hover:text-brand-700"
                      >
                        국가법령정보센터 ↗
                      </a>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {data && items.length > shown && (
        <button
          type="button"
          onClick={() => setShown((s) => s + PAGE)}
          className="mt-1 w-full rounded-lg border border-gray-200 bg-white py-2 text-sm text-gray-600 hover:border-brand-300 hover:text-brand-700"
        >
          더 보기 ({items.length - shown}건 남음)
        </button>
      )}
      {data && (
        <p className="mt-2 text-[11px] text-gray-400">
          국가법령정보센터 대법원 판례의 참조조문 기준 · 전문개정 전 옛 조문 번호를 인용한 판례는 제외 · {fmtDate(data.builtAt.slice(0, 10))} 갱신
        </p>
      )}
    </div>
  );
}

/** 판시사항 첫 항목 ("[1] …" 의 본문) */
function firstHolding(h: string) {
  return h.split(/\n\s*\n|\s(?=\[\d+\])/)[0].replace(/^\[\d+\]\s*/, "").trim();
}

function fmtDate(d: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : d;
}
