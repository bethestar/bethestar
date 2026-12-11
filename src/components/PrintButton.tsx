"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * 인쇄·PDF 저장 버튼 (법령 본문·판례·조세심판례 화면).
 *
 * 브라우저 인쇄 창을 연다. PC 크롬·엣지는 대상에서 "PDF로 저장", 아이폰은 공유 → "PDF로 저장"
 * 식으로 같은 창에서 PDF 를 만든다. 인쇄할 때 숨길 화면(메뉴·목차·칩 등)은 print:hidden 과
 * globals.css 의 @media print 에서 정한다.
 *
 * fileName 을 주면 인쇄 창이 열려 있는 동안 문서 제목을 바꿔 PDF 기본 파일 이름으로 쓰이게 한다.
 */
export default function PrintButton({ fileName, className = "", primary = false }: { fileName?: string; className?: string; primary?: boolean }) {
  // 인쇄 창을 닫으면 원래 제목으로 돌린다 (브라우저 메뉴·Ctrl+P 로 인쇄할 때도 같은 이름).
  useEffect(() => {
    if (!fileName) return;
    let saved = "";
    const before = () => {
      // 조문을 골라 인쇄할 때(PrintPick)는 그쪽이 파일 이름을 정한다
      if (document.documentElement.hasAttribute("data-print-pick")) return;
      saved = document.title;
      document.title = `${fileName}_${today("")}`;
    };
    const after = () => {
      if (saved) document.title = saved;
      saved = "";
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, [fileName]);

  return (
    <button
      type="button"
      onClick={() => window.print()}
      title="인쇄하거나 PDF로 저장"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border transition-colors print:hidden ${
        primary
          ? "border-brand-600 bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          : "border-gray-300 bg-white px-3 text-[13px] text-gray-700 hover:border-brand-400 hover:text-brand-700"
      } ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4">
        <path d="M5.5 7V2.75h9V7" strokeLinejoin="round" />
        <rect x="2.5" y="7" width="15" height="7" rx="1.5" />
        <path d="M5.5 11.5h9v5.75h-9z" strokeLinejoin="round" fill="white" />
      </svg>
      인쇄·PDF
    </button>
  );
}

/**
 * 인쇄물 머리글: "세무인(www.semuin.co.kr)에서 저장 · 날짜 · 출처", 바닥글: 쪽 번호.
 *
 * - 크롬·엣지·삼성 인터넷 등 크로미움 131 이상: CSS 쪽 여백 상자(@page @top-left 등)로 **모든 쪽** 위·아래에 넣는다.
 *   (https://developer.chrome.com/blog/print-margins — Chrome 131 부터 지원)
 * - 그 밖(사파리·파이어폭스 등 여백 상자 미지원): 본문 맨 위 한 줄로 첫 쪽에만 넣는다.
 * 날짜는 인쇄 창을 열 때마다 다시 정한다.
 */
export function PrintNote({ source }: { source?: string }) {
  const date = useSyncExternalStore(noop, () => today("."), () => "");
  useEffect(() => {
    const root = document.documentElement;
    const m = navigator.userAgent.match(/Chrom(?:e|ium)\/(\d+)/);
    const marginBoxes = Boolean(m && Number(m[1]) >= 131);
    root.setAttribute("data-print-head", marginBoxes ? "margin" : "flow");
    // 한글 저장(HwpxButton) 머리말에도 같은 출처를 쓴다
    if (source) root.setAttribute("data-print-source", source);
    const style = document.createElement("style");
    style.setAttribute("data-print-head-style", "");
    const write = () => {
      const q = (t: string) => JSON.stringify(t);
      style.textContent = marginBoxes
        ? `@media print { @page {
            @top-left { content: ${q(`세무인(www.semuin.co.kr)에서 저장 · ${today(".")}`)}; font-size: 8pt; color: #777; vertical-align: bottom; padding-bottom: 3mm; }
            ${source ? `@top-right { content: ${q(`출처: ${source}`)}; font-size: 8pt; color: #777; vertical-align: bottom; padding-bottom: 3mm; }` : ""}
            @bottom-center { content: counter(page) " / " counter(pages); font-size: 8pt; color: #777; }
          } }`
        : "";
    };
    write();
    document.head.appendChild(style);
    window.addEventListener("beforeprint", write);
    return () => {
      window.removeEventListener("beforeprint", write);
      style.remove();
      root.removeAttribute("data-print-head");
      root.removeAttribute("data-print-source");
    };
  }, [source]);
  return (
    <p className="print-head-flow hidden text-[9pt] text-gray-500 print:block">
      세무인(www.semuin.co.kr)에서 저장{date && ` · ${date}`}
      {source && ` · 출처: ${source}`}
    </p>
  );
}

const noop = () => () => {};

function today(sep: string) {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())].join(sep);
}
