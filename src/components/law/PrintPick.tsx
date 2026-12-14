"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { saveHwpx } from "@/components/HwpxButton";

/**
 * 법령 본문에서 조문을 골라 인쇄하기.
 *
 * 조문 제목 앞 체크박스(PrintPickBox)로 고르면 화면 아래에 "n개 조문 선택 · 선택한 조문 인쇄" 바가 뜬다.
 * 인쇄할 때는 <html data-print-pick> 를 켜고 고른 조문 section 에만 data-print-on 을 붙인다.
 * globals.css 의 @media print 가 나머지 조문과 장·절 제목을 숨긴다. 인쇄 창을 닫으면 되돌린다.
 * 위쪽 [인쇄·PDF] 버튼(PrintButton)은 지금처럼 전체를 인쇄한다.
 */

interface Ctx {
  unit: string;
  picked: Set<string>;
  toggle: (anchor: string, on: boolean) => void;
}
const PickCtx = createContext<Ctx | null>(null);

export function PrintPickProvider({
  docName,
  labels,
  unit = "조문",
  children,
}: {
  docName: string;
  labels: Record<string, string>;
  /** 고르는 단위 이름 (통칙·집행기준·사무처리규정은 "항목") */
  unit?: string;
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set());

  const toggle = useCallback((anchor: string, on: boolean) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(anchor);
      else next.delete(anchor);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ unit, picked, toggle }), [unit, picked, toggle]);

  const printPicked = () => {
    if (picked.size === 0) return;
    const root = document.documentElement;
    const marked: HTMLElement[] = [];
    for (const a of picked) {
      const el = document.getElementById(a);
      if (el) {
        el.setAttribute("data-print-on", "");
        marked.push(el);
      }
    }
    // 본문 순서대로 첫 조문 이름을 PDF 파일 이름에 쓴다
    const first = marked.sort((x, y) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0];
    const firstLabel = first ? labels[first.id] : "";
    const savedTitle = document.title;
    root.setAttribute("data-print-pick", "");
    document.title = `${docName} ${firstLabel}${marked.length > 1 ? ` 외 ${marked.length - 1}개` : ""}_${today()}`;
    const done = () => {
      root.removeAttribute("data-print-pick");
      marked.forEach((el) => el.removeAttribute("data-print-on"));
      document.title = savedTitle;
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  };

  // 고른 조문만 한글 파일로 (인쇄와 같은 규칙: 고르지 않은 조문·장절 제목은 뺀다)
  const [saving, setSaving] = useState(false);
  const hwpxPicked = async () => {
    if (picked.size === 0 || saving) return;
    const order = Array.from(picked)
      .map((a) => document.getElementById(a))
      .filter((el): el is HTMLElement => Boolean(el))
      .sort((x, y) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const firstLabel = order[0] ? labels[order[0].id] : "";
    setSaving(true);
    try {
      await saveHwpx({
        fileName: `${docName} ${firstLabel}${order.length > 1 ? ` 외 ${order.length - 1}개` : ""}`,
        skip: (el) =>
          (el.tagName === "SECTION" && Boolean(el.id) && Boolean(el.closest("main article")) && !picked.has(el.id)) ||
          (el.tagName === "H2" && Boolean(el.closest("main article"))),
      });
    } catch (e) {
      console.error(e);
      alert("한글 파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PickCtx.Provider value={value}>
      {children}
      {picked.size > 0 && (
        <div
          role="region"
          aria-label={`고른 ${unit} 인쇄`}
          className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] z-40 flex justify-center px-4 print:hidden lg:bottom-6"
        >
          <div className="flex items-center gap-2 rounded-full border border-gray-200 bg-white py-1.5 pl-4 pr-1.5 text-sm shadow-[0_8px_24px_-8px_rgba(0,0,0,0.3)]">
            <span className="whitespace-nowrap font-semibold text-gray-900">{picked.size}개 {unit}</span>
            <button
              type="button"
              onClick={() => setPicked(new Set())}
              className="whitespace-nowrap rounded-full px-2.5 py-1.5 text-gray-500 hover:bg-gray-50 hover:text-gray-800"
            >
              선택 해제
            </button>
            <button
              type="button"
              onClick={printPicked}
              className="whitespace-nowrap rounded-full bg-brand-600 px-4 py-1.5 font-semibold text-white hover:bg-brand-700"
            >
              <span className="hidden sm:inline">선택한 {unit} </span>인쇄·PDF
            </button>
            <button
              type="button"
              onClick={hwpxPicked}
              disabled={saving}
              title={`고른 ${unit}을 한글(.hwpx) 파일로 저장`}
              className="whitespace-nowrap rounded-full border border-brand-600 px-3 py-1.5 font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60"
            >
              {saving ? "만드는 중…" : "한글"}
            </button>
          </div>
        </div>
      )}
    </PickCtx.Provider>
  );
}

/** 조문 제목 앞 체크박스 */
export function PrintPickBox({ anchor, label }: { anchor: string; label: string }) {
  const c = useContext(PickCtx);
  const ref = useRef<HTMLInputElement>(null);
  const toggle = c?.toggle;
  // 항목이 많은 화면은 화면이 준비되기 전에 누른 체크가 빠질 수 있어, 준비되면 눌린 상태를 그대로 반영한다
  useEffect(() => {
    if (ref.current?.checked) toggle?.(anchor, true);
  }, [anchor, toggle]);
  if (!c) return null;
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={c.picked.has(anchor)}
      onChange={(e) => c.toggle(anchor, e.target.checked)}
      aria-label={`${label} 인쇄할 ${c.unit}으로 고르기`}
      title="골라서 인쇄"
      className="mr-2 h-4 w-4 shrink-0 cursor-pointer align-[-2px] accent-brand-600 print:hidden"
    />
  );
}

function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}
