"use client";

/**
 * 계산기 공통 틀. 모든 계산기가 같은 순서로 보이게 한다.
 *   왼쪽(폰: 위) 입력 → 오른쪽(폰: 아래) 결과 큰 숫자 → 명세 → 계산 과정 → 근거 조문(접힘)
 * 폰에서는 결과 요약 막대가 화면 아래(탭바 위)에 붙어 있어 입력하면서 결과를 본다.
 * 입력값은 브라우저에만 저장한다(localStorage, 서버로 보내지 않음).
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { QNA_DRAFT_KEY } from "@/lib/qnaDraft";
import PrintButton, { PrintNote } from "@/components/PrintButton";

export const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");
export const signed = (n: number) => (n > 0 ? `+${won(n)}` : n < 0 ? `−${won(-n)}` : "0");

/* ── 입력값 저장 ───────────────────────────────────────── */

const subscribeNone = () => () => {};

/** localStorage에 저장되는 상태. 첫 화면(서버 렌더)은 기본값, 브라우저에서 저장값으로 바꾼다. */
export function useSavedState<T extends object>(key: string, initial: T) {
  const [state, setState] = useState<T>(initial);
  const loaded = useRef(false);
  const hydrated = useSyncExternalStore(subscribeNone, () => true, () => false);
  useEffect(() => {
    if (!hydrated || loaded.current) return;
    loaded.current = true;
    try {
      const raw = localStorage.getItem(key);
      // 저장 형식이 바뀌어도 깨지지 않게 기본값 위에 덮는다.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 브라우저 저장값은 마운트 뒤에만 읽을 수 있다
      if (raw) setState({ ...initial, ...JSON.parse(raw) });
    } catch {}
  }, [hydrated, key, initial]);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  }, [key, state]);
  const patch = useCallback((p: Partial<T>) => setState((s) => ({ ...s, ...p })), []);
  const reset = useCallback(() => setState(initial), [initial]);
  return [state, patch, reset] as const;
}

/* ── 화면 틀 ───────────────────────────────────────────── */

export function CalcPage({
  title,
  lead,
  asOf,
  inputs,
  result,
  mobileBar,
  tabs,
  full,
  fullOnPhone = false,
}: {
  title: string;
  lead: string;
  /** 예: "2026년 12월 14일 현행 법령 기준" */
  asOf: string;
  inputs: ReactNode;
  result: ReactNode;
  /** 폰 아래 요약 막대 내용 */
  mobileBar: ReactNode;
  /** 제목 아래 보기 전환(PC에서만 쓰는 화면이 있을 때) */
  tabs?: ReactNode;
  /** 있으면 PC에서 입력·결과 두 칸 대신 폭 전체로 보인다. 좁은 화면은 그대로 입력·결과 */
  full?: ReactNode;
  /** full 을 좁은 화면에서도 보인다 */
  fullOnPhone?: boolean;
}) {
  return (
    <div className="calc-print mx-auto max-w-6xl px-4 pb-32 pt-6 sm:px-6 lg:pb-16 lg:pt-10">
      <PrintNote />
      <nav className="mb-3 text-sm text-gray-400 print:hidden">
        <Link href="/calculator" className="hover:text-brand-700">
          계산기
        </Link>
        <span className="mx-1.5">›</span>
        <span className="text-gray-700">{title}</span>
      </nav>
      {/* 인쇄·PDF: 입력값·결과·계산 과정·기준일을 A4로 (인쇄 규칙은 globals.css .calc-print).
          PC는 제목 오른쪽, 폰은 제목이 두 줄로 꺾이지 않게 기준일 줄 오른쪽에 둔다(버튼은 하나) */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
        <h1 className="col-span-2 text-2xl font-bold tracking-tight text-gray-900 sm:col-span-1 sm:text-3xl">{title}</h1>
        <PrintButton fileName={title} className="col-start-2 row-start-3 h-8 self-center sm:row-start-1 sm:mt-1 sm:self-start" />
        <p className="col-span-2 mt-1.5 text-[15px] text-gray-500">{lead}</p>
        <p className="col-start-1 row-start-3 mt-1 self-center text-xs text-gray-400 sm:col-span-2">{asOf}</p>
      </div>

      {tabs}
      {full && (
        <div id={fullOnPhone ? "calc-full" : undefined} className={`mt-6 min-w-0 space-y-4 ${fullOnPhone ? "scroll-mt-32" : "hidden lg:block print:block"}`}>
          {full}
        </div>
      )}
      <div className={`mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start ${full ? (fullOnPhone ? "hidden" : "lg:hidden print:hidden") : ""}`}>
        <div className="min-w-0 space-y-4">{inputs}</div>
        <section id="calc-result" aria-live="polite" className="min-w-0 scroll-mt-32 space-y-4 lg:sticky lg:top-[calc(var(--nav-bottom,121px)+16px)]">
          {result}
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-gray-200 bg-white/95 px-4 py-2.5 shadow-[0_-6px_12px_-10px_rgba(0,0,0,0.3)] backdrop-blur lg:hidden print:hidden">
        <a href={full && fullOnPhone ? "#calc-full" : "#calc-result"} className="flex items-center justify-between gap-3">
          <div className="min-w-0">{mobileBar}</div>
          <span className="shrink-0 text-sm font-medium text-brand-700">결과 보기 ↓</span>
        </a>
      </div>
    </div>
  );
}

export function Card({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
      {title && (
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-bold text-gray-900">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </div>
  );
}

/* ── 입력 칸 ───────────────────────────────────────────── */

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-gray-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs leading-relaxed text-gray-400">{hint}</span>}
    </label>
  );
}

const box =
  "w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-[15px] text-gray-900 tabular-nums outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

/** 금액 입력: 쉼표 자동, 숫자 자판. 값은 원 단위 정수(빈칸은 null). */
export function MoneyInput({
  value,
  onChange,
  unit = "원",
  placeholder = "0",
  ariaLabel,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  unit?: string;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="relative">
      <input
        inputMode="numeric"
        aria-label={ariaLabel}
        className={`${box} pr-8 text-right sm:pr-10`}
        placeholder={placeholder}
        value={value === null ? "" : value.toLocaleString("ko-KR")}
        onChange={(e) => {
          const d = e.target.value.replace(/[^\d]/g, "").slice(0, 13);
          onChange(d ? Number(d) : null);
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">{unit}</span>
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  unit,
  min,
  max,
  step = 1,
  ariaLabel,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  unit: string;
  min: number;
  max: number;
  step?: number;
  ariaLabel?: string;
}) {
  return (
    <div className="relative">
      <input
        type="number"
        inputMode="decimal"
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        className={`${box} pr-12 text-right`}
        value={value === null ? "" : value}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">{unit}</span>
    </div>
  );
}

function maskDate(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 4) return d;
  if (d.length <= 6) return `${d.slice(0, 4)}.${d.slice(4)}`;
  return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}`;
}

/** 날짜: 숫자만 쳐도 "2026.11.30"이 되고, 오른쪽 달력으로도 고른다. 값은 YYYY-MM-DD 또는 "".
 *  emptyDate: 비워 두면 쓰는 날짜(YYYY-MM-DD). 회색으로 보이고, 쓰다 만 날짜는 칸을 떠날 때 지워 이 날짜로 되돌린다. */
export function DateInput({ value, onChange, ariaLabel, emptyDate }: { value: string; onChange: (v: string) => void; ariaLabel?: string; emptyDate?: string }) {
  const [text, setText] = useState(value ? maskDate(value) : "");
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setText(value ? maskDate(value) : "");
  }
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="relative">
      <input
        inputMode="numeric"
        aria-label={ariaLabel}
        placeholder={emptyDate ? maskDate(emptyDate) : "연.월.일"}
        className={`${box} pr-9 sm:pr-11`}
        value={text}
        onBlur={() => {
          if (emptyDate && !value) setText("");
        }}
        onChange={(e) => {
          const t = maskDate(e.target.value);
          setText(t);
          const d = t.replace(/\D/g, "");
          if (d.length === 8) {
            const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
            const ok = new Date(`${iso}T00:00:00Z`).toISOString?.().slice(0, 10) === iso;
            onChange(ok ? iso : "");
          } else onChange("");
        }}
      />
      <button
        type="button"
        aria-label="달력에서 고르기"
        onClick={() => picker.current?.showPicker?.()}
        className="print:hidden absolute right-0.5 top-1/2 flex h-8 w-8 sm:right-1.5 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
      >
        <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
        </svg>
      </button>
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  ariaLabel?: string;
}) {
  return (
    <select aria-label={ariaLabel} className={`${box} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%239ca3af%22><path d=%22M5.5 7.5 10 12l4.5-4.5%22/></svg>')] bg-[length:18px] bg-[right_10px_center] bg-no-repeat pr-9`} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** 2~3개 중 하나 고르기 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  ariaLabel: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="grid gap-1 rounded-xl bg-gray-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`min-h-10 rounded-lg px-2 text-sm transition ${on ? "bg-white font-semibold text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** 켜고 끄는 칩(여럿 고르기) */
export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-9 rounded-full border px-3.5 text-sm transition ${on ? "border-gray-900 bg-gray-900 font-medium text-white" : "border-gray-300 bg-white text-gray-600 hover:border-gray-400"}`}
    >
      {on ? "✓ " : ""}
      {children}
    </button>
  );
}

/* ── 결과 ──────────────────────────────────────────────── */


/** 엑셀용 결과(탭 구분)를 글로: 칸은 " | ", 숫자만 있는 칸은 천 단위 쉼표 */
function calcDraft(copy: string): string {
  const title = document.querySelector("main h1")?.textContent?.trim() || "계산기";
  const rows = copy
    .split("\n")
    .map((line) =>
      line
        .split("\t")
        .map((c) => (/^-?\d{4,}$/.test(c.trim()) ? Number(c).toLocaleString("ko-KR") : c))
        .join(" | "),
    )
    .filter((l) => l.trim());
  const basis = [...document.querySelectorAll<HTMLElement>("[data-calc-basis] li")].map((li) => `· ${(li.textContent ?? "").replace(/^·\s*/, "").trim()}`);
  return [
    "궁금한 점: ",
    "",
    `[세무인 ${title} 결과]`,
    ...rows,
    ...(basis.length ? ["", "근거", ...basis] : []),
  ]
    .join("\n")
    .slice(0, 6000);
}

/** 결과 카드 아래쪽 도구: 결과 복사(탭으로 나눠 엑셀에 바로 붙음) · 처음 값으로 · 이 계산으로 질문하기 */
export function ResultTools({ copyText, onReset }: { copyText: () => string; onReset: () => void }) {
  const [msg, setMsg] = useState("");
  return (
    <div data-result-tools className="flex flex-wrap items-center gap-2 print:hidden">
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(copyText());
            setMsg("복사했어요. 엑셀에 그대로 붙여 넣을 수 있어요.");
          } catch {
            setMsg("복사가 막혀 있어요. 표를 끌어 선택해 복사해 주세요.");
          }
          setTimeout(() => setMsg(""), 2500);
        }}
        className="min-h-10 rounded-xl bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800"
      >
        결과 복사
      </button>
      <button type="button" onClick={onReset} className="min-h-10 rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50">
        처음 값으로
      </button>
      {/* 입력값·결과·근거를 세무·회계 Q&A 본문에 채워 둔다. 글쓰기 화면에서 고치거나 지울 수 있다 */}
      <Link
        href="/community/qna/write?from=calc"
        onClick={() => {
          try {
            sessionStorage.setItem(QNA_DRAFT_KEY, calcDraft(copyText()));
          } catch {
            /* 저장이 막혀 있으면 빈 글쓰기 화면으로 간다 */
          }
        }}
        className="inline-flex min-h-10 items-center rounded-xl border border-brand-200 px-4 text-sm font-medium text-brand-700 hover:border-brand-400"
      >
        이 계산으로 질문하기
      </Link>
      <span className="text-xs text-gray-500" role="status">
        {msg}
      </span>
    </div>
  );
}

/** 계산 과정: 번호 붙은 한 줄씩 */
export function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-1.5 text-[13.5px] leading-relaxed text-gray-700">
      {items.map((s, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-semibold text-gray-500">{i + 1}</span>
          <span className="min-w-0 tabular-nums">{s}</span>
        </li>
      ))}
    </ol>
  );
}

/** 근거 조문 — 접어 두고 필요할 때 펼친다. href는 국가법령정보센터 주소. */
export function Basis({ items, notes }: { items: { text: string; href?: string }[]; notes?: string[] }) {
  return (
    <details className="group rounded-2xl border border-gray-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-gray-800 sm:px-5">
        근거 조문과 계산 기준
        <span className="text-gray-400 transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="space-y-3 border-t border-gray-100 px-4 py-4 sm:px-5">
        <ul data-calc-basis className="space-y-1.5 text-[13px] leading-relaxed text-gray-600">
          {items.map((b, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-gray-300">·</span>
              {b.href ? (
                <a href={b.href} target="_blank" rel="noreferrer" className="underline decoration-gray-300 underline-offset-2 hover:text-brand-700">
                  {b.text}
                </a>
              ) : (
                <span>{b.text}</span>
              )}
            </li>
          ))}
        </ul>
        {notes && notes.length > 0 && (
          <div className="rounded-xl bg-gray-50 px-3 py-2.5 text-xs leading-relaxed text-gray-500">
            {notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return (
    <div className={`rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed ${tone === "warn" ? "border border-amber-200 bg-amber-50 text-amber-900" : "bg-gray-50 text-gray-600"}`}>
      {children}
    </div>
  );
}

export const lawUrl = (law: string, jo: string) => `https://www.law.go.kr/법령/${encodeURIComponent(law)}/${encodeURIComponent(jo)}`;
