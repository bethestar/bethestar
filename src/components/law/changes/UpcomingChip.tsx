"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { CHANGE_LAWS, shortDate, TRACKED_LAW_IDS } from "@/lib/lawChangeTargets";

// 법령 조문 제목 옆 "시행예정 2027.1.1" 칩. 시행예정 개정이 있는 조문에만 보인다.
// 처음 그릴 때는 아무것도 없고, 화면이 뜬 뒤 법령마다 한 번 /api/law-changes?id= 로 조문 목록(수백 바이트)을 받는다.
// 누르면 개정 법령 시행 일정 화면에서 그 조문의 개정 전·후 비교를 연다.

type Chips = Record<string, string>;
const store = new Map<string, Chips>();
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
    .then((body: { chips?: Chips } | null) => {
      if (!body?.chips) return;
      store.set(lawId, body.chips);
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
  return (
    <Link
      href={`/tax/changes?g=${group}&d=${date}&law=${lawId}&a=${anchor}`}
      title="이 조문의 시행예정 개정 보기"
      className="ml-1.5 inline-flex shrink-0 items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 align-middle text-xs font-medium text-amber-800 hover:border-amber-400 print:hidden"
    >
      시행예정 {shortDate(date)}
    </Link>
  );
}
