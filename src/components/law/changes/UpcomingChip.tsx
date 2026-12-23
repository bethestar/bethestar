"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { CHANGE_LAWS, shortDate, TRACKED_LAW_IDS, viewDay } from "@/lib/lawChangeTargets";

// 법령 조문 제목 옆 개정 칩. 2027년 이후 개정이 있는 조문에만 보인다 (2026-12-22 사용자 결정).
// - 시행 전: 강조색 "시행예정 2027.1.1."
// - 시행 후(보는 날 기준): 회색 "2027 개정" (시행일은 title 로)
// 처음 그릴 때는 아무것도 없고, 화면이 뜬 뒤 법령마다 한 번 /api/law-changes?id= 로 조문 목록(수백 바이트)을 받는다.
// 누르면 연도별 세법 개정 화면에서 그 조문의 개정 전·후 비교를 연다.

type Chips = Record<string, string>;
const store = new Map<string, Chips>();
const servedDay = new Map<string, string>();
const started = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function start(lawId: string) {
  if (started.has(lawId) || !TRACKED_LAW_IDS.has(lawId)) return;
  started.add(lawId);
  fetch(`/api/law-changes?id=${lawId}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((body: { chips?: Chips; today?: string } | null) => {
      if (!body?.chips) return;
      store.set(lawId, body.chips);
      if (body.today) servedDay.set(lawId, body.today);
      version++;
      for (const fn of listeners) fn();
    })
    .catch(() => {});
}

export default function UpcomingChip({ lawId, anchor }: { lawId: string; anchor: string }) {
  useEffect(() => start(lawId), [lawId]);
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  const date = store.get(lawId)?.[anchor];
  if (!date) return null;
  const group = CHANGE_LAWS.find((l) => Object.values(l.ids).includes(lawId))?.group ?? "tax";
  const done = date <= viewDay(servedDay.get(lawId));
  return (
    <Link
      href={`/tax/changes?g=${group}&d=${date}&law=${lawId}&a=${anchor}`}
      title={done ? `${shortDate(date)}. 시행된 개정 보기` : "이 조문의 시행예정 개정 보기"}
      className={`ml-1.5 inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 align-middle text-xs font-medium print:hidden ${
        done
          ? "border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300"
          : "border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-400"
      }`}
    >
      {done ? `${date.slice(0, 4)} 개정` : `시행예정 ${shortDate(date)}.`}
    </Link>
  );
}
