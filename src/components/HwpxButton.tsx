"use client";

import { useState } from "react";

/**
 * 한글(.hwpx) 파일로 저장하는 버튼.
 *
 * 인쇄할 때 보이는 본문(main 안, print:hidden 제외)을 문단·표로 옮겨 .hwpx 를 만들고 내려받게 한다.
 * 모든 쪽 머리말에 "세무인(www.semuin.co.kr)에서 저장 · 날짜 · 출처"를, 꼬리말에 쪽 번호를 넣는다.
 * 출처는 같은 화면의 PrintNote 가 <html data-print-source> 에 적어 둔 값을 쓴다.
 * 파일 만드는 코드는 누를 때 불러온다(처음 화면을 무겁게 하지 않도록).
 */
export default function HwpxButton({ fileName, className = "", primary = false, header }: { fileName: string; className?: string; primary?: boolean; /** 머리말을 바꿀 때(계약서처럼 출처 표시가 맞지 않는 문서는 "") */ header?: string }) {
  const [busy, setBusy] = useState(false);
  const onClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await saveHwpx({ fileName, header });
    } catch (e) {
      console.error(e);
      alert("한글 파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      title="한글(.hwpx) 파일로 저장"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border transition-colors disabled:opacity-60 print:hidden ${
        primary
          ? "border-brand-600 bg-white px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          : "border-gray-300 bg-white px-3 text-[13px] text-gray-700 hover:border-brand-400 hover:text-brand-700"
      } ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4">
        <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M3.5 13v2.75c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25V13" strokeLinecap="round" />
      </svg>
      {busy ? "만드는 중…" : "한글"}
    </button>
  );
}

/**
 * 본문을 .hwpx 로 내려받는다.
 * skip: 빼고 저장할 요소 (조문 골라 저장할 때 고르지 않은 조문 등).
 */
export async function saveHwpx({ fileName, skip, header: custom }: { fileName: string; skip?: (el: HTMLElement) => boolean; header?: string }) {
  const [{ buildHwpx }, { domToBlocks }] = await Promise.all([import("@/lib/hwpx/build"), import("@/lib/hwpx/dom")]);
  const root = document.querySelector("main");
  if (!root) throw new Error("본문을 찾지 못함");
  const blocks = domToBlocks(root as HTMLElement, skip);
  const source = document.documentElement.getAttribute("data-print-source") || "";
  const header = custom ?? `세무인(www.semuin.co.kr)에서 저장 · ${today(".")}${source ? ` · 출처: ${source}` : ""}`;
  const bytes = buildHwpx(blocks, { header, title: fileName });
  const blob = new Blob([bytes as BlobPart], { type: "application/hwp+zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName(fileName)}_${today("")}.hwpx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function safeName(s: string) {
  return s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "세무인";
}

function today(sep: string) {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())].join(sep);
}
