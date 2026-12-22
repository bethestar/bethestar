"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import DemoPlayer, { type Chapter } from "./DemoPlayer";

/** 이 브라우저에서 시연 안내를 닫았거나 끝까지 봤는지. 다시 보려면 푸터 "사용법"(/guide). */
const SEEN_KEY = "semuin-guide-seen-v1";

/**
 * 홈 맨 위 한 줄 안내 — 처음 온 브라우저에서만 보인다.
 * 끈 뒤에는 그 자리 오른쪽에 작은 "시연 다시 보기" 글자 버튼만 남는다(메뉴에는 넣지 않음, 사용자 요청 2026-12-19).
 * [시연 보기]를 누르면 PC는 가운데 창, 폰은 아래에서 올라오는 시트로 시연(장 4개)을 띄운다.
 */
const SEEN_EVENT = "semuin-guide-seen";

function subscribe(cb: () => void) {
  window.addEventListener(SEEN_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(SEEN_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function seenNow(key: string): boolean {
  try {
    return !!localStorage.getItem(key);
  } catch {
    return true; // 저장소가 막힌 브라우저에서는 띄우지 않는다(닫아도 기억 못 해서 매번 뜨므로)
  }
}

type Props = {
  /** 본 적 있는지 기억하는 localStorage 키(화면마다 따로) */
  storageKey?: string;
  /** 한 줄 안내의 굵은 앞말 */
  lead?: string;
  /** 한 줄 안내 나머지(PC에서만 보이는 앞부분, 늘 보이는 뒷부분) */
  textPc?: string;
  text?: string;
  /** 끈 뒤 남는 작은 버튼 글자 */
  replayLabel?: string;
  /** 시연 창 제목 */
  dialogTitle?: string;
  /** 시연 내용(없으면 홈 첫 방문 시연) */
  chapters?: Chapter[];
};

export default function FirstVisitGuide({
  storageKey = SEEN_KEY,
  lead = "세무인 처음이세요?",
  textPc = "법령 읽기부터 계산·질문·개정 알림까지 ",
  text = "주요 기능을 시연으로 보여 드려요.",
  replayLabel = "시연 다시 보기",
  dialogTitle = "세무인 둘러보기",
  chapters,
}: Props = {}) {
  // 서버 화면에서는 안내를 그리지 않고(다시 오는 사람 화면이 흔들리지 않게), 브라우저에서 처음일 때만 보인다
  const seen = useSyncExternalStore(subscribe, () => seenNow(storageKey), () => true);
  const show = !seen;
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const markSeen = useCallback(() => {
    try {
      localStorage.setItem(storageKey, new Date().toISOString().slice(0, 10));
    } catch {
      /* 무시 */
    }
    window.dispatchEvent(new Event(SEEN_EVENT));
  }, [storageKey]);

  const dismiss = markSeen;

  const finish = useCallback(() => {
    setOpen(false);
    dismiss();
  }, [dismiss]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      {show ? (
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-gray-800">
            <span className="font-semibold text-gray-900">{lead}</span>{" "}
            <span className="hidden sm:inline">{textPc}</span>
            {text}
          </p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="min-h-9 shrink-0 rounded-xl bg-brand-600 px-3.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            시연 보기
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label="안내 닫기"
            className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-white hover:text-gray-700"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      ) : (
        // 안내를 끈 뒤(또는 다시 오는 사람): 메뉴 대신 홈 오른쪽 위 작은 글자 버튼으로 같은 시연을 다시 연다
        <div className="-mt-1 mb-2 flex justify-end sm:-mt-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-gray-500 hover:bg-gray-50 hover:text-brand-700"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke="none" />
            </svg>
            {replayLabel}
          </button>
        </div>
      )}

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6">
            <div className="absolute inset-0 bg-gray-900/40" onClick={() => setOpen(false)} aria-hidden="true" />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="guide-title"
              className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:max-w-xl sm:rounded-2xl sm:p-6"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 id="guide-title" className="text-sm font-semibold text-gray-500">
                  {dialogTitle}
                </h2>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="시연 닫기"
                  className="-mr-2 flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <DemoPlayer onFinish={finish} keyboard chapters={chapters} />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
