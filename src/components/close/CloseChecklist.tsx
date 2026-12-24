"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { WHO_LABEL, type CloseItem, type Who } from "@/lib/monthClose";

const DAY = ["일", "월", "화", "수", "목", "금", "토"];
const STORE_KEY = "semuin.close.done.v1";
const FILTERS: { id: "all" | Who; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "employer", label: WHO_LABEL.employer },
  { id: "corp", label: WHO_LABEL.corp },
  { id: "individual", label: WHO_LABEL.individual },
  { id: "realty", label: WHO_LABEL.realty },
];

function readDone(): Record<string, true> {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export interface CloseMonth {
  y: number;
  m: number;
  items: CloseItem[];
  /** 그 해 공휴일 목록이 없어 토·일요일만 반영 */
  weekendOnly: boolean;
}

interface Nav {
  href: string;
  label: string;
}

/**
 * 할 일 목록. 이번 달과 다음 달을 받아 PC(lg)에서는 나란히, 폰에서는 이번 달만 보인다.
 * 분류 단추는 두 달 공통 한 줄. 체크 표시는 이 브라우저(localStorage)에만 남는다 — 서버로 보내지 않는다.
 */
export default function CloseChecklist({ months, today, prev, next }: { months: CloseMonth[]; today: string; prev: Nav; next: Nav }) {
  const [done, setDone] = useState<Record<string, true>>({});
  const [filter, setFilter] = useState<"all" | Who>("all");

  useEffect(() => {
    // 저장된 체크 상태는 브라우저에만 있어 마운트 뒤에 읽는다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDone(readDone());
  }, []);

  const toggle = (key: string) => {
    const n = { ...readDone() };
    if (n[key]) delete n[key];
    else n[key] = true;
    localStorage.setItem(STORE_KEY, JSON.stringify(n));
    setDone(n);
  };

  const todayMs = Date.parse(`${today}T00:00:00Z`);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`rounded-full border px-3 py-1 text-sm ${
              filter === f.id ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        {months.map((mo, idx) => {
          const shown = mo.items.filter((i) => filter === "all" || i.who.includes(filter));
          const doneCount = shown.filter((i) => done[i.key]).length;
          const first = idx === 0;
          return (
            <section key={`${mo.y}-${mo.m}`} className={`flex flex-col ${first ? "" : "hidden lg:flex"}`} aria-label={`${mo.y}년 ${mo.m}월`}>
              <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-center">
                <span>
                  {first && (
                    <Link href={prev.href} className="rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100" aria-label="이전 달">
                      ← {prev.label}
                    </Link>
                  )}
                </span>
                <h2 className="text-lg font-bold text-gray-900">
                  {mo.y}년 {mo.m}월
                </h2>
                <span className="text-right">
                  {/* 다음 달 화살표: 폰은 이번 달 칸에 "다음 달", PC는 오른쪽 칸에 그다음 달 이름(누르면 두 달이 한 달씩 넘어감) */}
                  <Link
                    href={next.href}
                    className={`rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 ${first ? "lg:hidden" : ""}`}
                    aria-label="다음 달"
                  >
                    {first ? next.label : `${(mo.m % 12) + 1}월`} →
                  </Link>
                </span>
              </div>
              <p className="mb-2 text-right text-sm text-gray-500">
                {doneCount} / {shown.length} 완료
              </p>
              {mo.weekendOnly && (
                <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{mo.y}년 공휴일 목록이 아직 없어 토·일요일만 반영했어요.</p>
              )}
              <ul className="flex-1 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                {shown.length === 0 && <li className="px-4 py-10 text-center text-sm text-gray-500">이 달에는 해당 항목이 없어요.</li>}
                {shown.map((i) => {
                  const d = new Date(`${i.date}T00:00:00Z`);
                  const left = Math.round((d.getTime() - todayMs) / 86_400_000);
                  const isDone = !!done[i.key];
                  return (
                    <li key={i.key} className="flex gap-3 px-4 py-3">
                      <input
                        id={i.key}
                        type="checkbox"
                        checked={isDone}
                        onChange={() => toggle(i.key)}
                        className="mt-1 h-5 w-5 shrink-0 accent-brand-600"
                      />
                      <label htmlFor={i.key} className="min-w-0 flex-1 cursor-pointer">
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          <span className="whitespace-nowrap text-[15px] font-bold text-brand-600">
                            {d.getUTCMonth() + 1}.{d.getUTCDate()}
                            <span className="ml-0.5 text-xs font-medium text-gray-400">({DAY[d.getUTCDay()]})</span>
                          </span>
                          <span className={`text-[15px] ${isDone ? "text-gray-400 line-through" : "text-gray-900"}`}>{i.label}</span>
                          {!isDone && left >= 0 && left <= 7 && (
                            <span className="rounded bg-red-50 px-1.5 text-xs font-semibold text-red-600">{left === 0 ? "오늘" : `D-${left}`}</span>
                          )}
                          {!isDone && left < 0 && <span className="text-xs text-gray-400">지남</span>}
                        </span>
                        {i.movedWhy && (
                          <span className="mt-0.5 block text-xs text-gray-500">
                            원래 {Number(i.due.slice(5, 7))}.{Number(i.due.slice(8, 10))} → {i.movedWhy}이라 미뤄짐
                          </span>
                        )}
                        {i.note && <span className="mt-0.5 block text-xs text-gray-500">{i.note}</span>}
                        <span className="mt-1 flex flex-wrap gap-1">
                          {i.who.map((w) => (
                            <span key={w} className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600">
                              {WHO_LABEL[w]}
                            </span>
                          ))}
                          <span className="text-[11px] text-gray-400">근거: {i.basis}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
