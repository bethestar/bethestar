"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CHECKS,
  YEAREND_STEPS,
  YEAREND_YEAR,
  daysLeft,
  md,
  parseNames,
  reminderText,
  stepEnd,
  stepStates,
  type StepState,
  type CheckKey,
  type Employee,
  type YearendStep,
} from "@/lib/yearend";
import { useYearendSync } from "./useYearendSync";

/**
 * 이름·체크·2월 급여일을 이 브라우저(localStorage)에 둔다.
 * 로그인한 회원은 체크·순서·2월 급여일을 계정에도 저장한다(useYearendSync). 직원 이름은 서버로 보내지 않는다.
 */
const STORE_KEY = "semuin.yearend.2026.v1";
const DAY = ["일", "월", "화", "수", "목", "금", "토"];

interface Saved {
  employees: Employee[];
  payday: string;
}

function readSaved(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
    if (v && Array.isArray(v.employees)) return { employees: v.employees, payday: typeof v.payday === "string" ? v.payday : "" };
  } catch {
    /* 깨진 값은 버린다 */
  }
  return { employees: [], payday: "" };
}

const newId = () => Math.random().toString(36).slice(2, 10);
const dow = (d: string) => DAY[new Date(`${d}T00:00:00Z`).getUTCDay()];

/** 이름을 안 넣은 직원(다른 기기에서 넣은 직원)의 표시 이름 */
const shownName = (e: Employee, idx: number) => e.name || `직원 ${idx + 1}`;

/** 이름표 파일(번호↔이름). 서버를 거치지 않고 기기끼리 직접 옮긴다. */
const NAMES_FILE_TYPE = "semuin-yearend-names";

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function YearendBoard({ today }: { today: string }) {
  const [loaded, setLoaded] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [payday, setPayday] = useState("");
  const [paste, setPaste] = useState("");
  const [onlyTodo, setOnlyTodo] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    // 저장 값은 브라우저에만 있어 마운트 뒤에 읽는다.
    const s = readSaved();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmployees(s.employees);
    setPayday(s.payday);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORE_KEY, JSON.stringify({ employees, payday } satisfies Saved));
  }, [employees, payday, loaded]);

  const sync = useYearendSync({ loaded, employees, payday, setEmployees, setPayday });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const pay = /^\d{4}-\d{2}-\d{2}$/.test(payday) ? payday : null;
  const isDoneAll = (e: Employee) => CHECKS.every((c) => e.done[c.key]);
  const shown = onlyTodo ? employees.filter((e) => !isDoneAll(e)) : employees;
  const doneAll = employees.filter(isDoneAll).length;
  const colDone = (k: CheckKey) => employees.filter((e) => e.done[k]).length;

  const add = () => {
    const names = parseNames(paste, employees.map((e) => e.name).filter(Boolean));
    if (names.length === 0) return;
    setEmployees((prev) => [...prev, ...names.map((name) => ({ id: newId(), name, done: {} }))]);
    setPaste("");
  };
  const toggle = (id: string, k: CheckKey) =>
    setEmployees((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        const done = { ...e.done };
        if (done[k]) delete done[k];
        else done[k] = true;
        return { ...e, done };
      }),
    );
  const rename = (id: string, name: string) => setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, name: name.slice(0, 30) } : e)));
  const remove = (id: string) => {
    setEmployees((prev) => prev.filter((e) => e.id !== id));
    setOpen(null);
  };

  const unnamed = employees.filter((e) => !e.name).length;

  const exportNames = () => {
    const names = Object.fromEntries(employees.filter((e) => e.name).map((e) => [e.id, e.name]));
    const blob = new Blob([JSON.stringify({ type: NAMES_FILE_TYPE, year: YEAREND_YEAR, names }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    // 한글 파일 이름은 일부 브라우저에서 "download"로 바뀌어 확장자가 빠지므로 영문으로 둔다.
    a.download = `semuin-yearend-names-${YEAREND_YEAR}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importNames = async (file: File) => {
    try {
      const v = JSON.parse(await file.text());
      if (v?.type !== NAMES_FILE_TYPE || typeof v.names !== "object" || !v.names) throw new Error("not a names file");
      const names = v.names as Record<string, unknown>;
      let n = 0;
      const next = employees.map((e) => {
        const name = names[e.id];
        if (typeof name !== "string" || !name.trim() || name === e.name) return e;
        n += 1;
        return { ...e, name: name.trim().slice(0, 30) };
      });
      if (n > 0) setEmployees(next);
      setToast(n > 0 ? `${n}명 이름을 넣었어요` : "이 목록과 맞는 이름이 없어요");
    } catch {
      setToast("이름표 파일이 아니에요");
    }
  };

  const allReminders = useMemo(
    () =>
      employees
        .map((e, i) => reminderText({ ...e, name: shownName(e, i) }, pay, today))
        .filter((t): t is string => !!t)
        .join("\n\n"),
    [employees, pay, today],
  );

  return (
    <div className="space-y-6">
      <Timeline today={today} payday={pay} />

      <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-gray-900">직원별 진행</h2>
          <label className="flex items-center gap-2 text-sm text-gray-600">
            2월 급여일
            <input
              type="date"
              value={payday}
              min={`${YEAREND_YEAR + 1}-02-01`}
              max={`${YEAREND_YEAR + 1}-03-31`}
              onChange={(e) => setPayday(e.target.value)}
              className="rounded-lg border border-gray-300 px-2 py-1 text-sm text-gray-900"
            />
          </label>
        </div>

        <div className="mt-3 flex gap-2">
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add();
            }}
            rows={employees.length === 0 ? 3 : 1}
            placeholder={employees.length === 0 ? "직원 이름을 붙여 넣으세요 (한 줄에 한 명, 쉼표도 돼요)" : "이름 더 넣기"}
            aria-label="직원 이름 붙여넣기"
            className="min-w-0 flex-1 resize-y rounded-xl border border-gray-300 px-3 py-2 text-sm leading-relaxed text-gray-900 placeholder:text-gray-400"
          />
          <button
            type="button"
            onClick={add}
            disabled={!paste.trim()}
            className="shrink-0 self-start rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:bg-gray-200 disabled:text-gray-400"
          >
            추가
          </button>
        </div>

        {employees.length > 0 && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-sm text-gray-700">
                <b className="tabular-nums text-gray-900">{doneAll}</b> / {employees.length}명 끝
              </span>
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                <div className="h-full bg-brand-500" style={{ width: `${(doneAll / employees.length) * 100}%` }} />
              </div>
              <button
                type="button"
                onClick={() => setOnlyTodo((v) => !v)}
                aria-pressed={onlyTodo}
                className={`ml-auto rounded-full border px-3 py-1 text-sm ${onlyTodo ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
              >
                안 끝난 사람만
              </button>
            </div>

            <table className="mt-3 w-full table-fixed text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="py-2 pl-1 text-left font-medium">이름</th>
                  {CHECKS.map((c) => (
                    <th key={c.key} className="w-[52px] py-2 font-medium sm:w-24" title={c.hint}>
                      <span className="sm:hidden">{c.short}</span>
                      <span className="hidden sm:inline">{c.label}</span>
                      <span className="block text-[11px] font-normal tabular-nums text-gray-400">
                        {colDone(c.key)}/{employees.length}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-gray-500">
                      모두 끝났어요.
                    </td>
                  </tr>
                )}
                {shown.map((e) => {
                  const label = shownName(e, employees.indexOf(e));
                  const text = reminderText({ ...e, name: label }, pay, today);
                  const isOpen = open === e.id;
                  return (
                    <Row
                      key={e.id}
                      e={e}
                      label={label}
                      isOpen={isOpen}
                      text={text}
                      onOpen={() => setOpen(isOpen ? null : e.id)}
                      onToggle={(k) => toggle(e.id, k)}
                      onRename={(n) => rename(e.id, n)}
                      onRemove={() => remove(e.id)}
                      onCopy={async () => setToast(text && (await copy(text)) ? `${label}님 안내 문구를 복사했어요` : "복사하지 못했어요")}
                    />
                  );
                })}
              </tbody>
            </table>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!allReminders}
                onClick={async () => setToast((await copy(allReminders)) ? "안 끝난 사람 안내 문구를 모두 복사했어요" : "복사하지 못했어요")}
                className="rounded-xl border border-brand-600 px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:border-gray-200 disabled:text-gray-400"
              >
                안 끝난 사람 안내 문구 모두 복사
              </button>
              {!confirmClear ? (
                <button type="button" onClick={() => setConfirmClear(true)} className="ml-auto text-xs text-gray-400 hover:text-gray-600">
                  전체 지우기
                </button>
              ) : (
                <span className="ml-auto flex items-center gap-2 text-xs">
                  <span className="text-gray-600">{employees.length}명을 모두 지울까요?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmployees([]);
                      setConfirmClear(false);
                    }}
                    className="rounded-lg bg-red-600 px-2 py-1 font-semibold text-white"
                  >
                    지우기
                  </button>
                  <button type="button" onClick={() => setConfirmClear(false)} className="rounded-lg px-2 py-1 text-gray-600 hover:bg-gray-100">
                    취소
                  </button>
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-gray-400">이름을 누르면 그 사람 안내 문구를 보고 복사하거나, 이름을 고치고 지울 수 있어요. 안내 문구에 회사 할 일(명단 등록)은 넣지 않아요.</p>
          </>
        )}
        {employees.length > 0 && (
          <details className="mt-3 text-xs text-gray-500">
            <summary className="cursor-pointer select-none hover:text-gray-700">
              이름표 옮기기{unnamed > 0 && <span className="ml-1 text-amber-700">· 이름 없는 직원 {unnamed}명</span>}
            </summary>
            <p className="mt-1.5 leading-relaxed">
              직원 이름은 이 기기에만 있어요. 다른 기기에서도 이름을 보려면 이름표 파일을 내보내 그 기기에서 가져오세요. 파일은 세무인 서버를 거치지 않아요.
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={exportNames} disabled={unnamed === employees.length} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-gray-700 hover:bg-gray-50 disabled:text-gray-300">
                이름표 내보내기
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-gray-700 hover:bg-gray-50">
                이름표 가져오기
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                aria-label="이름표 파일 고르기"
                onChange={(ev) => {
                  const f = ev.target.files?.[0];
                  if (f) void importNames(f);
                  ev.target.value = "";
                }}
              />
            </div>
          </details>
        )}
        <SaveNote status={sync.status} onRetry={sync.retry} />
      </section>

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-20 z-50 mx-auto w-fit rounded-full bg-gray-900 px-4 py-2 text-sm text-white shadow-lg sm:bottom-8">
          {toast}
        </div>
      )}
    </div>
  );
}

/** 저장 위치 한 줄 안내 */
function SaveNote({ status, onRetry }: { status: ReturnType<typeof useYearendSync>["status"]; onRetry: () => void }) {
  if (status === "error" || status === "loaderror")
    return (
      <p className="mt-3 text-xs text-red-600" role="alert">
        {status === "error" ? "계정에 저장하지 못했어요. 이 브라우저에는 저장돼 있어요." : "계정에서 불러오지 못했어요. 지금 보이는 것은 이 브라우저에 저장된 내용이에요."}{" "}
        <button type="button" onClick={onRetry} className="font-semibold underline">
          다시 시도
        </button>
      </p>
    );
  if (status === "off") return <p className="mt-3 text-xs text-gray-400">이름과 체크는 이 브라우저에만 저장돼요. 서버로 보내지 않고, 주민등록번호·급여는 받지 않아요.</p>;
  if (status === "guest")
    return (
      <p className="mt-3 text-xs leading-relaxed text-gray-400">
        이름과 체크는 이 브라우저에만 저장돼요.{" "}
        <Link href="/login?next=%2Fyearend" className="font-medium text-brand-700 hover:underline">
          로그인
        </Link>
        하면 체크 상태를 계정에 저장해 다른 기기에서도 이어 쓸 수 있어요. 직원 이름은 서버로 보내지 않고, 주민등록번호·급여는 받지 않아요.
      </p>
    );
  return (
    <p className="mt-3 text-xs leading-relaxed text-gray-400">
      <span className="font-medium text-gray-600">{status === "saved" ? "내 계정에 저장됨" : status === "loading" ? "계정에서 불러오는 중…" : "계정에 저장 중…"}</span> · 체크·순서·2월 급여일만 저장하고, 직원
      이름은 이 기기에만 둬요. 주민등록번호·급여는 받지 않아요.
    </p>
  );
}

function Row({
  e,
  label,
  isOpen,
  text,
  onOpen,
  onToggle,
  onRename,
  onRemove,
  onCopy,
}: {
  e: Employee;
  label: string;
  isOpen: boolean;
  text: string | null;
  onOpen: () => void;
  onToggle: (k: CheckKey) => void;
  onRename: (n: string) => void;
  onRemove: () => void;
  onCopy: () => void;
}) {
  return (
    <>
      <tr className={`border-b border-gray-100 ${isOpen ? "bg-gray-50" : ""}`}>
        <td className="py-1 pl-1">
          <button type="button" onClick={onOpen} aria-expanded={isOpen} className={`block w-full truncate py-2 text-left font-medium hover:text-brand-700 ${e.name ? "text-gray-900" : "text-gray-400"}`}>
            {label}
          </button>
        </td>
        {CHECKS.map((c) => (
          <td key={c.key} className="text-center">
            <input
              type="checkbox"
              checked={!!e.done[c.key]}
              onChange={() => onToggle(c.key)}
              aria-label={`${label} ${c.label}`}
              className="h-5 w-5 accent-brand-600"
            />
          </td>
        ))}
      </tr>
      {isOpen && (
        <tr className="border-b border-gray-100 bg-gray-50">
          <td colSpan={5} className="px-2 pb-3 pt-1">
            {text ? (
              <pre className="whitespace-pre-wrap break-words rounded-xl border border-gray-200 bg-white p-3 font-sans text-[13px] leading-relaxed text-gray-700">{text}</pre>
            ) : (
              <p className="text-sm text-gray-500">직원에게 받을 것은 다 받았어요.</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {text && (
                <button type="button" onClick={onCopy} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-700">
                  안내 문구 복사
                </button>
              )}
              <input
                value={e.name}
                onChange={(ev) => onRename(ev.target.value)}
                placeholder="이름 넣기"
                aria-label="이름 고치기"
                className="w-32 rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-900"
              />
              <button type="button" onClick={onRemove} className="ml-auto text-sm text-red-600 hover:underline">
                지우기
              </button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Timeline({ today, payday }: { today: string; payday: string | null }) {
  const [showAll, setShowAll] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const states = stepStates(today, payday);
  const rows = YEAREND_STEPS.map((s, i) => ({ s, state: states[i] }));
  const firstIdx = rows.findIndex((r) => r.state !== "past");
  // 위 타임라인에 전체가 보이므로, 아래 카드는 지금 단계만 펼치고 나머지는 접는다(점을 누르면 그 단계가 펼쳐진다).
  const lastNow = rows.reduce((a, r, i) => (r.state === "now" ? i : a), firstIdx);
  const collapsedFrom = firstIdx < 0 ? rows.length : lastNow + 1;
  const hiddenCount = rows.filter((r, i) => i >= collapsedFrom || (r.state === "past" && i < firstIdx)).length;

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
      <h2 className="text-base font-bold text-gray-900">{YEAREND_YEAR}년 귀속 연말정산 일정</h2>
      <Stepper rows={rows} today={today} payday={payday} focus={focus} onFocus={(k) => setFocus(focus === k ? null : k)} />
      <ol className="mt-3 space-y-1">
        {rows.map(({ s, state }, i) => {
          const end = stepEnd(s, payday);
          const left = end ? daysLeft(end, today) : null;
          const hidden = !showAll && focus !== s.key && (i >= collapsedFrom || (state === "past" && i < firstIdx));
          return (
            <li
              key={s.key}
              className={`${hidden ? "hidden" : "flex"} gap-3 rounded-xl px-3 py-2.5 ${state === "now" ? "bg-brand-50" : ""} ${focus === s.key ? "ring-2 ring-brand-300" : ""} ${state === "past" ? "opacity-50" : ""}`}
            >
              <span className={`w-[76px] shrink-0 pt-0.5 text-[13px] font-bold tabular-nums ${state === "now" ? "text-brand-700" : "text-gray-500"}`}>
                <When s={s} payday={payday} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className={`text-[15px] ${state === "past" ? "text-gray-500 line-through" : "font-semibold text-gray-900"}`}>{s.title}</span>
                  {state !== "past" && left !== null && left >= 0 && left <= 30 && (
                    <span className={`rounded px-1.5 text-xs font-semibold ${left <= 7 ? "bg-red-50 text-red-600" : "bg-gray-100 text-gray-600"}`}>{left === 0 ? "오늘" : `D-${left}`}</span>
                  )}
                  <span className="text-xs text-gray-500">{s.who}</span>
                </span>
                {state !== "past" && s.note && <span className="mt-0.5 block text-xs leading-relaxed text-gray-500">{s.note}</span>}
                {state !== "past" && s.end === "payday" && !payday && <span className="mt-0.5 block text-xs text-amber-700">아래에 2월 급여일을 넣으면 D-day가 나와요.</span>}
                <span className="mt-0.5 block text-[11px] text-gray-400">
                  근거:{" "}
                  {s.basisUrl ? (
                    <a href={s.basisUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-600">
                      {s.basis}
                    </a>
                  ) : (
                    s.basis
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {hiddenCount > 0 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="mt-1 px-3 py-1 text-xs font-medium text-brand-700 hover:underline">
          {showAll ? "접기" : `전체 일정 보기 (${rows.length}단계)`}
        </button>
      )}
    </section>
  );
}

/** 가로 타임라인: 단계를 같은 간격 점으로, 오늘 위치는 지난 단계와 남은 단계 사이에 표시 */
function Stepper({
  rows,
  today,
  payday,
  focus,
  onFocus,
}: {
  rows: { s: YearendStep; state: StepState }[];
  today: string;
  payday: string | null;
  focus: string | null;
  onFocus: (key: string) => void;
}) {
  const n = rows.length;
  const pastCount = rows.filter((r) => r.state === "past").length;
  // 점 i의 위치(%) = 칸 가운데. 오늘은 마지막 지난 점과 첫 남은 점 사이(전부 지났으면 끝).
  const pos = (i: number) => ((i + 0.5) / n) * 100;
  const todayPos = pastCount === 0 ? Math.max(pos(0) - 4, 1) : pastCount >= n ? 100 : (pos(pastCount - 1) + pos(pastCount)) / 2;
  const short = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
  const dateLabel = (s: YearendStep) => {
    if (s.end === "month" && s.month) return `${Number(s.month.slice(5, 7))}월`;
    const end = stepEnd(s, payday);
    if (!end) return "급여일";
    return s.start && daysLeft(s.start, today) > 0 ? short(s.start) : short(end);
  };
  return (
    <div className="relative mt-4 pb-1 pt-7" aria-label="연말정산 단계 타임라인">
      {/* 오늘 표시 */}
      <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-gray-900 px-2 py-0.5 text-[11px] font-semibold text-white" style={{ left: `${Math.min(Math.max(todayPos, 8), 92)}%` }}>
        오늘 {short(today)}
      </span>
      <span className="absolute top-[22px] h-2 w-px -translate-x-1/2 bg-gray-900" style={{ left: `${todayPos}%` }} aria-hidden />
      {/* 선 */}
      <div className="absolute left-0 right-0 top-[37px] mx-[7%] h-1 rounded-full bg-gray-200" aria-hidden />
      <div className="absolute left-[7%] top-[37px] h-1 rounded-full bg-brand-400" style={{ width: `${Math.max(0, todayPos - 7)}%` }} aria-hidden />
      <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {rows.map(({ s, state }) => (
          <li key={s.key} className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => onFocus(s.key)}
              aria-pressed={focus === s.key}
              aria-label={`${s.title} ${dateLabel(s)}`}
              className="flex flex-col items-center gap-1 rounded-lg px-0.5 pb-1 hover:bg-gray-50"
            >
              <span
                className={`mt-0.5 h-3.5 w-3.5 rounded-full border-2 ${
                  state === "past" ? "border-brand-400 bg-brand-400" : state === "now" ? "border-brand-600 bg-white ring-4 ring-brand-100" : "border-gray-300 bg-white"
                } ${focus === s.key ? "ring-4 ring-brand-200" : ""}`}
              />
              <span className={`whitespace-nowrap text-center text-[11px] leading-tight sm:text-xs ${state === "now" ? "font-bold text-gray-900" : state === "past" ? "text-gray-400" : "text-gray-600"}`}>{s.short}</span>
              <span className="text-[10px] tabular-nums leading-none text-gray-400 sm:text-[11px]">{dateLabel(s)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function When({ s, payday }: { s: YearendStep; payday: string | null }) {
  if (s.end === "month" && s.month) return <>{Number(s.month.slice(5, 7))}월 중</>;
  if (s.end === "payday") return payday ? <>{md(payday).replace("월 ", ".").replace("일", "")}<span className="ml-0.5 text-[11px] font-medium text-gray-400">({dow(payday)})</span></> : <>2월 급여일</>;
  const e = s.end as string;
  const short = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
  if (s.start) return <>{short(s.start)}~{short(e)}</>;
  return (
    <>
      {s.event ? "" : "~"}
      {short(e)}
      <span className="ml-0.5 text-[11px] font-medium text-gray-400">({dow(e)})</span>
    </>
  );
}
