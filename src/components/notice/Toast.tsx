"use client";

import { useEffect, useState } from "react";

/**
 * 화면 아래 가운데에 잠깐 떴다 사라지는 안내(토스트).
 * 폰은 하단 탭바 위, PC는 화면 아래쪽. 4초 뒤 사라지고 ✕로 바로 닫을 수도 있다.
 * 같은 문구를 다시 띄우려면 부모가 key를 바꿔 다시 그린다.
 */
export default function Toast({ message, onClose }: { message: string; onClose?: () => void }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => {
      setOpen(false);
      onClose?.();
    }, 4000);
    return () => clearTimeout(t);
  }, [onClose]);
  if (!open) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-10"
    >
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3.5 text-[15px] font-medium text-white shadow-lg shadow-black/20 animate-[toast-in_.2s_ease-out]"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-5 w-5 shrink-0 text-brand-400">
          <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clipRule="evenodd" />
        </svg>
        <span className="leading-snug">{message}</span>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onClose?.();
          }}
          aria-label="닫기"
          className="-mr-1 ml-1 rounded p-1 text-white/60 hover:text-white"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
