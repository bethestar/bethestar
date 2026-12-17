"use client";

import { useState } from "react";
import AddendumLines from "./AddendumLines";
import { addendumDate, type AddendumRow } from "@/lib/lawAddenda";

const FIRST = 5;

/**
 * 지난 부칙 목록: 한 줄(공포번호·공포일)씩 접어 두고, 누를 때만 /api/law-addenda 로 그 부칙 본문을 받는다.
 * 처음에는 5건만 보이고 "더 보기"로 나머지를 편다(소득세법은 부칙이 100건이 넘는다).
 */
export default function AddendaMore({ lawId, rows }: { lawId: string; rows: AddendumRow[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <div className="print:hidden">
      <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
        {shown.map((r) => (
          <Row key={r.key} lawId={lawId} row={r} />
        ))}
      </ul>
      {!all && rows.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-2 w-full rounded-lg border border-gray-200 py-2 text-sm text-gray-600 hover:bg-gray-50"
        >
          지난 부칙 {rows.length - FIRST}건 더 보기
        </button>
      )}
    </div>
  );
}

type Load = { state: "idle" } | { state: "loading" } | { state: "done"; lines: string[] } | { state: "error"; message: string };

function Row({ lawId, row }: { lawId: string; row: AddendumRow }) {
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ state: "idle" });

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && (load.state === "idle" || load.state === "error")) {
      setLoad({ state: "loading" });
      fetch(`/api/law-addenda?id=${encodeURIComponent(lawId)}&k=${encodeURIComponent(row.key)}`)
        .then(async (res) => {
          const body = (await res.json().catch(() => ({}))) as { lines?: string[]; error?: string };
          if (!res.ok || !body.lines) throw new Error(body.error ?? "불러오지 못했어요");
          setLoad({ state: "done", lines: body.lines });
        })
        .catch((err: unknown) => setLoad({ state: "error", message: err instanceof Error ? err.message : "불러오지 못했어요" }));
    }
  };

  return (
    <li>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-gray-50"
      >
        <span className={`text-gray-400 transition-transform ${open ? "rotate-90" : ""}`} aria-hidden>
          ›
        </span>
        <span className="shrink-0 font-medium text-gray-800">{row.no ? `제${row.no}호` : "부칙"}</span>
        <span className="shrink-0 tabular-nums text-gray-500">{addendumDate(row.date)}</span>
        {row.tag && (
          <span className="ml-auto min-w-0 truncate rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500">{row.tag}</span>
        )}
      </button>
      {open && (
        <div className="border-t border-gray-100 bg-gray-50/60 px-3 py-3">
          {load.state === "done" ? (
            <AddendumLines lines={load.lines} />
          ) : load.state === "error" ? (
            <p className="text-sm text-rose-600">{load.message}</p>
          ) : (
            <p className="text-sm text-gray-400">불러오는 중…</p>
          )}
        </div>
      )}
    </li>
  );
}
