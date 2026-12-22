"use client";

import { useRef, useState, useSyncExternalStore } from "react";

/** 숫자만 뽑아 "2026.12.11" 꼴로 (입력 중에도 연.월.일 순서로 점을 넣는다) */
function mask(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 4) return d;
  if (d.length <= 6) return `${d.slice(0, 4)}.${d.slice(4)}`;
  return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}`;
}

/** "2026.12.11" → "2026-12-11" (실제로 있는 날짜이고 min~max 안일 때만) */
function toIso(text: string, min: string, max: string) {
  const d = text.replace(/\D/g, "");
  if (d.length !== 8) return "";
  const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
  const t = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== iso) return "";
  return iso >= min && iso <= max ? iso : "";
}

const WIDE = "(min-width: 640px)";
function subscribeWide(cb: () => void) {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const isWide = () => window.matchMedia(WIDE).matches;

/**
 * 날짜 입력: 연·월·일 순서로 직접 치거나(20261211 → 2026.12.11) 달력 버튼으로 고른다.
 * 폼에는 name 값이 YYYY-MM-DD로 들어간다. 비우면 값 없음.
 */
export default function DateField({
  name,
  defaultValue,
  min,
  max,
  label,
  placeholder = "연.월.일",
  placeholderWide,
  width = "w-[7.5rem]",
}: {
  name: string;
  defaultValue: string;
  min: string;
  max: string;
  label: string;
  /** 칸 안 회색 안내 */
  placeholder?: string;
  /** 640px 이상 화면에서 쓸 안내(없으면 placeholder) */
  placeholderWide?: string;
  /** 입력 칸 너비(Tailwind) */
  width?: string;
}) {
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false);
  const [text, setText] = useState(defaultValue ? mask(defaultValue) : "");
  const picker = useRef<HTMLInputElement>(null);
  const iso = toIso(text, min, max);
  const invalid = text !== "" && iso === "";
  const range = `${mask(min)}~${mask(max)}`;

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={`relative inline-flex items-center rounded-lg border bg-white ${invalid ? "border-red-400" : "border-gray-300"}`}>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={`${label} (연월일 8자리)`}
          aria-invalid={invalid}
          placeholder={wide && placeholderWide ? placeholderWide : placeholder}
          value={text}
          onChange={(e) => setText(mask(e.target.value))}
          // 미리 채운 날짜 위에 바로 쳐도 덮어쓰게 누르면 전체 선택
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            // 엔터를 치면 "적용"을 누른 것과 같게 (한글 입력 조합 중 엔터는 제외)
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (!invalid) e.currentTarget.form?.requestSubmit();
          }}
          className={`rounded-lg bg-transparent py-1.5 pl-2.5 pr-1 text-sm tabular-nums text-gray-900 outline-none placeholder:text-gray-400 ${width}`}
        />
        <button
          type="button"
          aria-label={`${label} 달력에서 고르기`}
          onClick={() => {
            const el = picker.current;
            if (!el) return;
            if (typeof el.showPicker === "function") el.showPicker();
            else el.focus();
          }}
          className="mr-1 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15" rx="2" />
            <path strokeLinecap="round" d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
        </button>
        {/* 달력만 띄우는 숨은 칸 (값은 위 글자 칸과 같이 움직인다) */}
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          min={min}
          max={max}
          value={iso}
          onChange={(e) => setText(e.target.value ? mask(e.target.value) : "")}
          className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
        />
      </span>
      <input type="hidden" name={name} value={iso} />
      {invalid && text.replace(/\D/g, "").length === 8 && <span className="text-[13px] text-red-600">{range} 사이 날짜만 볼 수 있습니다.</span>}
    </span>
  );
}
