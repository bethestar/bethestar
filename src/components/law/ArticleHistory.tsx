"use client";

import { lazy, Suspense, useSyncExternalStore } from "react";

// 조문 제목 옆 "연혁" 칩 → 조문 아래 상자에 그 조문의 개정 이력과 과거 판 본문.
// 화면을 가볍게 두려고 처음 그릴 때는 칩(버튼)만 있고, 연혁 목록·본문·비교 코드는 칩을 눌렀을 때 받는다.
// 칩과 상자는 같은 조문 앵커로 열림 상태를 나눠 쓴다(조문마다 감싸는 Provider 없이 작은 저장소 하나).

const HistoryPanel = lazy(() => import("./HistoryPanel"));

const opened = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function toggle(key: string) {
  if (opened.has(key)) opened.delete(key);
  else opened.add(key);
  version++;
  for (const fn of listeners) fn();
}
function useOpen(key: string): boolean {
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  return opened.has(key);
}

/** 조문 제목 옆 칩 */
export function HistoryChip({ lawId, anchor }: { lawId: string; anchor: string }) {
  const key = `${lawId}:${anchor}`;
  const open = useOpen(key);
  return (
    <button
      type="button"
      onClick={() => toggle(key)}
      aria-expanded={open}
      aria-controls={`${anchor}-hist`}
      title="이 조문의 개정 이력과 과거 조문"
      className={`ml-1.5 inline-flex shrink-0 print:hidden items-center gap-1 rounded-full border px-2.5 py-0.5 align-middle text-xs font-medium transition-colors ${
        open ? "border-brand-500 bg-brand-50 text-brand-700" : "border-gray-200 bg-white text-gray-600 hover:border-brand-300 hover:text-brand-700"
      }`}
    >
      연혁
      <span aria-hidden className={`text-[10px] transition-transform ${open ? "rotate-180" : ""}`}>
        ▾
      </span>
    </button>
  );
}

/** 조문 제목 아래 상자 (열렸을 때만 내용 코드를 받는다) */
export function HistoryBox({ lawId, anchor, label }: { lawId: string; anchor: string; label: string }) {
  const key = `${lawId}:${anchor}`;
  const open = useOpen(key);
  if (!open) return null;
  return (
    <div id={`${anchor}-hist`} className="mb-3 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm print:hidden">
      <Suspense fallback={<Skeleton />}>
        <HistoryPanel lawId={lawId} anchor={anchor} label={label} onClose={() => toggle(key)} />
      </Suspense>
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="space-y-2 py-1" aria-label="불러오는 중">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-8 animate-pulse rounded-lg bg-gray-200/70" />
      ))}
    </div>
  );
}
