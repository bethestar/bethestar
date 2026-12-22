"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatBNo } from "@/lib/bizStatus";
import { WATCH_MAX, shortTaxType, sttName, type WatchRow } from "@/lib/bizWatch";
import type { useBizWatch } from "./useBizWatch";

/**
 * /biz-status 아래 "지켜보는 거래처" 목록. 처음엔 접혀 있고, 새로 바뀐 거래처가 있거나 주소에 #watch 가 있으면 펼쳐서 뜬다.
 * 바뀐 거래처가 맨 위, 그다음 최근 30일 안에 바뀐 것, 나머지는 넣은 순서.
 */
const BADGE: Record<string, string> = {
  "01": "bg-emerald-50 text-emerald-700",
  "02": "bg-amber-50 text-amber-700",
  "03": "bg-red-50 text-red-700",
};
const RECENT_MS = 30 * 24 * 60 * 60 * 1000;
const kstDate = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const isRecent = (r: WatchRow) => Boolean(r.changed_at) && Date.now() - new Date(r.changed_at as string).getTime() < RECENT_MS;

function csv(rows: WatchRow[]): string {
  const head = ["메모", "사업자등록번호", "상태", "과세유형", "폐업일", "마지막 변동", "변동 내용", "마지막 확인"];
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = rows.map((r) =>
    [r.memo, formatBNo(r.b_no), sttName(r.stt_cd), shortTaxType(r.tax_type), r.end_dt, r.changed_at ? kstDate(r.changed_at) : "", r.change_note, kstDate(r.checked_at)].map(q).join(","),
  );
  return "﻿" + [head.map(q).join(","), ...lines].join("\r\n");
}

export default function WatchList({ watch }: { watch: ReturnType<typeof useBizWatch> }) {
  const { state, rows, remove, saveMemo, markSeen } = watch;
  // 누르기 전에는: 새로 바뀐 거래처가 있거나 종 알림에서 #watch 로 들어오면 펼친 채로, 아니면 접힌 채로 보인다
  const [toggled, setToggled] = useState<boolean | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const unseen = rows.filter((r) => r.unseen).length;
  const open = toggled ?? (state.status === "ready" && (unseen > 0 || (typeof location !== "undefined" && location.hash === "#watch")));
  const setOpen = (f: (v: boolean) => boolean) => setToggled(f(open));
  const seenSent = useRef(false);
  useEffect(() => {
    if (!open || seenSent.current || unseen === 0) return;
    seenSent.current = true;
    markSeen();
  }, [open, unseen, markSeen]);

  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        if (a.unseen !== b.unseen) return a.unseen ? -1 : 1;
        const ra = isRecent(a);
        const rb = isRecent(b);
        if (ra !== rb) return ra ? -1 : 1;
        if (ra && rb) return (b.changed_at as string).localeCompare(a.changed_at as string);
        return a.id - b.id;
      }),
    [rows],
  );
  const lastChecked = rows.reduce((m, r) => (r.checked_at > m ? r.checked_at : m), "");

  function download() {
    const blob = new Blob([csv(sorted)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `지켜보는거래처_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (state.status === "loading") return <div id="watch" className="mt-8 h-12 scroll-mt-24" />;
  if (state.status === "error")
    return (
      <p id="watch" className="mt-8 scroll-mt-24 rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-500">
        지켜보는 거래처 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.
      </p>
    );

  return (
    <section id="watch" className="mt-8 scroll-mt-24 rounded-xl border border-gray-200">
      <div className="flex items-center gap-2 px-4 py-3">
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-w-0 items-center gap-2 text-left">
          <svg className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? "rotate-90" : ""}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
            <path fillRule="evenodd" d="M7.2 14.8a.75.75 0 010-1.06L10.94 10 7.2 6.26a.75.75 0 111.06-1.06l4.27 4.27a.75.75 0 010 1.06l-4.27 4.27a.75.75 0 01-1.06 0z" clipRule="evenodd" />
          </svg>
          <span className="font-semibold text-gray-900">지켜보는 거래처</span>
          <span className="text-sm text-gray-500">{rows.length}곳</span>
          {unseen > 0 && <span className="whitespace-nowrap rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">바뀜 {unseen}</span>}
        </button>
        {open && rows.length > 0 && (
          <button onClick={download} className="ml-auto whitespace-nowrap text-sm font-semibold text-brand-700 hover:underline">
            엑셀로 받기
          </button>
        )}
      </div>

      {open && (
        <div className="border-t border-gray-100">
          {rows.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm leading-relaxed text-gray-500">
              조회 결과에서 ☆을 누르면 여기에 모여요.
              <br />
              매일 아침 국세청에 다시 확인해서, 휴업·폐업·과세유형이 바뀌면 위쪽 종 알림으로 알려 드려요.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {sorted.map((r) => (
                <li key={r.b_no} className={`flex items-start gap-3 px-4 py-2.5 ${r.unseen ? "bg-red-50/50" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {editing === r.b_no ? (
                        <MemoInput
                          initial={r.memo}
                          onDone={async (v) => {
                            if (v !== r.memo) await saveMemo(r.b_no, v);
                            setEditing(null);
                          }}
                          onCancel={() => setEditing(null)}
                        />
                      ) : (
                        <button
                          onClick={() => setEditing(r.b_no)}
                          className={`max-w-[12rem] truncate text-left text-[15px] ${r.memo ? "font-semibold text-gray-900" : "text-gray-400"} hover:underline`}
                          title="메모 고치기"
                        >
                          {r.memo || "메모 넣기"}
                        </button>
                      )}
                      <span className="whitespace-nowrap font-mono text-sm tabular-nums text-gray-600">{formatBNo(r.b_no)}</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[r.stt_cd] ?? "bg-gray-100 text-gray-500"}`}>{sttName(r.stt_cd)}</span>
                      {r.stt_cd && <span className="text-gray-700">{shortTaxType(r.tax_type)}</span>}
                      {r.end_dt && <span className="whitespace-nowrap text-red-600">폐업 {r.end_dt}</span>}
                    </div>
                    {r.changed_at && isRecent(r) && (
                      <p className={`mt-0.5 text-xs ${r.unseen ? "font-semibold text-red-700" : "text-gray-500"}`}>
                        {kstDate(r.changed_at)} 바뀜: {r.change_note}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => remove(r.b_no)}
                    aria-label={`${formatBNo(r.b_no)} 지켜보기 그만`}
                    title="지켜보기 그만"
                    className="-mr-1 shrink-0 rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                      <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-400">
            매일 아침 7시대에 국세청에 다시 확인해요{lastChecked && ` · 마지막 확인 ${kstDate(lastChecked)}`} · {WATCH_MAX}곳까지
          </p>
        </div>
      )}
    </section>
  );
}

function MemoInput({ initial, onDone, onCancel }: { initial: string; onDone: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState(initial);
  return (
    <input
      autoFocus
      value={v}
      maxLength={30}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => onDone(v.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onCancel();
      }}
      placeholder="거래처 이름 등(30자)"
      aria-label="메모"
      className="w-44 rounded border border-gray-300 px-2 py-0.5 text-[15px] outline-none focus:border-brand-500"
    />
  );
}
