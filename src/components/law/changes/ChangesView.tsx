"use client";

import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { dotDate, viewDay, type ChangeDate, type ChangeDoc, type ChangeIndex, type ChangeGroup } from "@/lib/lawChangeTargets";
import { Skeleton } from "../ArticleHistory";

// 연도별 세법 개정 본문. 목록은 화면을 연 뒤 /api/law-changes 에서 받고(첫 HTML 에 넣지 않음),
// 조문 비교는 조문을 눌렀을 때만 받는다(ChangeDiff, 따로 받는 조각).
// 시행일이 지난 개정도 남긴다: 시행 전은 "시행예정"(강조색)·D-day, 시행 후는 회색 "YYYY 개정"으로 접어 두고 눌러서 펼친다
// (2026-12-22 사용자 결정). 시행 전·후는 보는 날 기준(viewDay)으로 가른다.

const ChangeDiff = lazy(() => import("./ChangeDiff"));

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
function dayLabel(ymd: string): string {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6)));
  return `${+ymd.slice(4, 6)}. ${+ymd.slice(6)}.(${WEEK[d.getUTCDay()]})`;
}
function dday(ymd: string, today: string): number {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6));
  return Math.round((t(ymd) - t(today)) / 86_400_000);
}
const KIND: Record<string, string> = { add: "신설", del: "삭제" };

export interface ChangeFocus {
  d?: string;
  law?: string;
  a?: string;
}

export default function ChangesView({ group, focus }: { group: ChangeGroup; focus: ChangeFocus }) {
  const [state, setState] = useState<{ data?: ChangeIndex; error?: string; tries: number }>({ tries: 0 });
  const [year, setYear] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/law-changes?g=${group}`)
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${r.status}`);
        return body as ChangeIndex;
      })
      .then((data) => alive && setState((s) => ({ ...s, data, error: undefined })))
      .catch((e: Error) => alive && setState((s) => ({ ...s, error: e.message })));
    return () => {
      alive = false;
    };
  }, [group, state.tries]);

  const data = state.data;
  const today = viewDay(data?.today);
  const years = useMemo(() => [...new Set((data?.dates ?? []).map((d) => d.date.slice(0, 4)))], [data]);
  // 처음 보이는 해: 딥링크(d=)의 해 → 다가오는 시행일이 있는 첫 해 → 마지막 해
  const nextYear = data?.dates.find((d) => d.date > today)?.date.slice(0, 4);
  const shownYear =
    year && years.includes(year)
      ? year
      : focus.d && years.includes(focus.d.slice(0, 4))
        ? focus.d.slice(0, 4)
        : (nextYear ?? years[years.length - 1]);

  if (state.error) {
    return (
      <p className="mt-6 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
        일정을 불러오지 못했어요. ({state.error}){" "}
        <button type="button" className="font-semibold text-brand-700 underline" onClick={() => setState((s) => ({ ...s, tries: s.tries + 1 }))}>
          다시 시도
        </button>
      </p>
    );
  }
  if (!data) return <div className="mt-6"><Skeleton /></div>;

  const dates = data.dates.filter((d) => d.date.startsWith(shownYear ?? ""));
  return (
    <div className="mt-5">
      {data.pending && (
        <p className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          <span>처음 견주는 개정이 있어 일부 법령은 잠시 뒤 보여요.</span>
          <button type="button" className="shrink-0 font-semibold underline" onClick={() => setState((s) => ({ ...s, tries: s.tries + 1 }))}>
            새로 고침
          </button>
        </p>
      )}

      {years.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500">
          2027년 이후 시행되는 개정이 아직 공포되지 않았어요. 공포되면 여기에 시행일별로 표시돼요.
        </p>
      ) : (
        <>
          <div role="tablist" aria-label="개정 연도" className="flex gap-1.5">
            {years.map((y) => (
              <button
                key={y}
                role="tab"
                type="button"
                aria-selected={y === shownYear}
                onClick={() => setYear(y)}
                className={`h-9 rounded-full px-4 text-sm font-semibold transition-colors ${
                  y === shownYear ? "bg-ink text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {y}
              </button>
            ))}
          </div>

          <ol className="mt-4 space-y-3">
            {dates.map((d) => (
              <DateCard key={d.date} d={d} today={today} focus={focus} />
            ))}
          </ol>
        </>
      )}

      {data.quiet.length > 0 && (
        <details className="mt-4 rounded-xl bg-gray-50 px-4 py-2.5 text-sm text-gray-600">
          <summary className="cursor-pointer">
            공포 후 표시 <span className="text-gray-400">· 시행예정 개정이 아직 공포되지 않은 법 {data.quiet.length}개</span>
          </summary>
          <p className="mt-2 leading-relaxed text-gray-500">{data.quiet.join(", ")}</p>
        </details>
      )}
    </div>
  );
}

/** 시행일 하나. 시행 전이면 펼친 채로, 시행된 날이면 회색 머리줄만 보이고 눌러서 펼친다 (딥링크로 온 날은 펼친다). */
function DateCard({ d, today, focus }: { d: ChangeDate; today: string; focus: ChangeFocus }) {
  const done = d.date <= today;
  const [open, setOpen] = useState(!done || focus.d === d.date);
  const articleCount = d.docs.reduce((n, doc) => n + doc.articles.length, 0);
  // 시행된 날은 머리줄 전체가 펼치기 단추라 제목을 단추를 감싼 h2 로 옮긴다(단추 안에 h2 를 넣지 않음).
  const Title = done ? "span" : "h2";
  const head = (
    <>
      <span className="flex min-w-0 items-center gap-2">
        <Title className={`text-[17px] font-bold ${done ? "text-gray-500" : "text-gray-900"}`}>
          {dayLabel(d.date)} <span className={`text-sm font-medium ${done ? "text-gray-400" : "text-gray-500"}`}>시행</span>
        </Title>
        {done ? (
          <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">{d.date.slice(0, 4)} 개정</span>
        ) : (
          <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">시행예정</span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-xs text-gray-400">
        <span>
          {articleCount > 0 && <>조문 {articleCount}</>}
          {!done && <>{articleCount > 0 && " · "}D-{dday(d.date, today)}</>}
        </span>
        {done && (
          <span aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>
            ▾
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className="rounded-2xl border border-gray-200 bg-white">
      {done ? (
        <h2>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left hover:bg-gray-50 ${open ? "rounded-b-none border-b border-gray-100" : ""}`}
        >
          {head}
        </button>
        </h2>
      ) : (
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">{head}</div>
      )}
      {open && (
        <ul className="divide-y divide-gray-100">
          {d.docs.map((doc) => (
            <DocRow key={`${doc.lawId}-${d.date}`} doc={doc} date={d.date} focus={focus} />
          ))}
        </ul>
      )}
    </li>
  );
}

function DocRow({ doc, date, focus }: { doc: ChangeDoc; date: string; focus: ChangeFocus }) {
  const focused = focus.law === doc.lawId && focus.d === date;
  const [open, setOpen] = useState(focused);
  const [picked, setPicked] = useState<string | null>(focused ? (focus.a ?? null) : null);

  useEffect(() => {
    if (focused && focus.a) document.getElementById(`chg-${doc.lawId}-${date}-${focus.a}`)?.scrollIntoView({ block: "center" });
  }, [focused, focus.a, doc.lawId, date]);

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        disabled={doc.pending}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-gray-800">{doc.name}</span>
          {doc.formerName && <span className="block truncate text-xs text-gray-400">옛 이름 {doc.formerName}</span>}
        </span>
        <span className="shrink-0 text-xs text-gray-500">{doc.pending ? "준비 중" : `조문 ${doc.articles.length}`}</span>
        {!doc.pending && (
          <span aria-hidden className={`shrink-0 text-xs text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}>
            ▾
          </span>
        )}
      </button>
      {open && !doc.pending && (
        <div className="px-4 pb-3">
          <p className="mb-1.5 text-[11px] leading-relaxed text-gray-400">
            {doc.promulgations.map((p) => `${p.type} · ${dotDate(p.promulgatedAt)} 공포 제${p.no}호`).join(" / ")}
          </p>
          <ul className="space-y-0.5">
            {doc.articles.map((a) => {
              const on = picked === a.anchor;
              return (
                <li key={a.anchor} id={`chg-${doc.lawId}-${date}-${a.anchor}`}>
                  <button
                    type="button"
                    onClick={() => setPicked(on ? null : a.anchor)}
                    aria-expanded={on}
                    className={`flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-[14.5px] ${on ? "bg-brand-50" : "hover:bg-gray-50"}`}
                  >
                    <span className="shrink-0 font-medium text-gray-900">{a.label}</span>
                    <span className="min-w-0 flex-1 truncate text-gray-600">{a.title}</span>
                    {KIND[a.kind] && (
                      <span className={`shrink-0 rounded px-1.5 text-[11px] ${a.kind === "add" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                        {KIND[a.kind]}
                      </span>
                    )}
                  </button>
                  {on && (
                    <Suspense fallback={<div className="py-2"><Skeleton /></div>}>
                      <ChangeDiff lawId={doc.lawId} date={date} anchor={a.anchor} />
                    </Suspense>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </li>
  );
}
