"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";

/**
 * 즐겨찾기 모아 인쇄: 인쇄 순서 목록.
 * 오른쪽 ≡ 손잡이를 잡고 위아래로 끌어 옮긴다 (마우스·손가락 모두, 손잡이에서만 시작해 화면 스크롤과 안 섞인다).
 * 손잡이에 초점이 있을 때 ↑/↓ 키, 작은 ↑↓ 버튼으로도 옮길 수 있다.
 * 순서가 바뀌면 주소의 id 순서를 바꿔 아래 본문을 다시 그린다 (부모가 key 로 이 목록을 새로 만든다).
 */
export default function OrderList({ items }: { items: { id: string; label: string }[] }) {
  const router = useRouter();
  const [list, setList] = useState(items);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; h: number } | null>(null);
  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const start = useRef<{ y: number; mids: number[] } | null>(null);

  const commit = (next: typeof list) => {
    setList(next);
    router.replace(`/me/bookmarks/print?${next.map((v) => `id=${v.id}`).join("&")}`, { scroll: false });
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= list.length || from === to) return;
    const next = [...list];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    commit(next);
  };

  const onDown = (i: number) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rects = rowRefs.current.map((el) => el?.getBoundingClientRect());
    start.current = { y: e.clientY, mids: rects.map((r) => (r ? r.top + r.height / 2 : 0)) };
    setDrag({ from: i, to: i, dy: 0, h: rects[i]?.height ?? 0 });
  };
  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag || !start.current) return;
    const dy = e.clientY - start.current.y;
    const center = start.current.mids[drag.from] + dy;
    // 끌고 있는 줄의 가운데가 지난 다른 줄 수만큼 자리가 바뀐다
    let to = drag.from;
    start.current.mids.forEach((m, j) => {
      if (j < drag.from && center < m) to = Math.min(to, j);
      if (j > drag.from && center > m) to = Math.max(to, j);
    });
    setDrag({ ...drag, dy, to });
  };
  const onUp = () => {
    if (drag) move(drag.from, drag.to);
    setDrag(null);
    start.current = null;
  };

  // 끄는 동안 다른 줄은 비켜 준다
  const shift = (j: number) => {
    if (!drag || j === drag.from) return 0;
    if (drag.from < drag.to && j > drag.from && j <= drag.to) return -drag.h;
    if (drag.to < drag.from && j >= drag.to && j < drag.from) return drag.h;
    return 0;
  };

  const small = "flex h-7 w-7 items-center justify-center rounded-full text-xs text-gray-400 hover:bg-gray-50 hover:text-gray-700 disabled:opacity-0";

  return (
    <ol className="select-none">
      {list.map((it, i) => {
        const dragging = drag?.from === i;
        return (
          <li
            key={it.id}
            ref={(el) => {
              rowRefs.current[i] = el;
            }}
            style={{ transform: `translateY(${dragging ? drag.dy : shift(i)}px)` }}
            className={`relative flex items-center gap-2 border-b border-gray-100 bg-white px-4 py-2 last:border-0 ${
              dragging ? "z-10 rounded-lg shadow-[0_8px_20px_-6px_rgba(0,0,0,0.3)] ring-1 ring-brand-300" : drag ? "transition-transform duration-150" : ""
            }`}
          >
            <span className="w-5 shrink-0 text-right text-xs text-gray-400">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-gray-800">{it.label}</span>
            <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`${it.label} 위로`} className={small}>
              ↑
            </button>
            <button type="button" onClick={() => move(i, i + 1)} disabled={i === list.length - 1} aria-label={`${it.label} 아래로`} className={small}>
              ↓
            </button>
            <button
              type="button"
              aria-label={`${it.label} 끌어서 순서 바꾸기 (↑↓ 키로도 옮겨요)`}
              title="끌어서 순서 바꾸기"
              onPointerDown={onDown(i)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => {
                setDrag(null);
                start.current = null;
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  move(i, i - 1);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  move(i, i + 1);
                }
              }}
              className={`flex h-9 w-9 shrink-0 touch-none items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 ${
                dragging ? "cursor-grabbing bg-gray-100" : "cursor-grab"
              }`}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true" className="h-5 w-5" fill="currentColor">
                <rect x="3" y="5" width="14" height="1.8" rx="0.9" />
                <rect x="3" y="9.1" width="14" height="1.8" rx="0.9" />
                <rect x="3" y="13.2" width="14" height="1.8" rx="0.9" />
              </svg>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
