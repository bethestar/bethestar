"use client";

import { useMemo, useState } from "react";
import { MAX_PER_REQUEST, extractNumbers, formatBNo, type BizStatus } from "@/lib/bizStatus";
import { useBizWatch } from "./useBizWatch";
import WatchList from "./WatchList";

type Filter = "all" | "01" | "02" | "03" | "none";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "01", label: "계속" },
  { id: "02", label: "휴업" },
  { id: "03", label: "폐업" },
  { id: "none", label: "미등록" },
];

const sttKey = (r: BizStatus): Filter => (r.sttCd === "01" || r.sttCd === "02" || r.sttCd === "03" ? r.sttCd : "none");

const BADGE: Record<Filter, string> = {
  all: "",
  "01": "bg-emerald-50 text-emerald-700",
  "02": "bg-amber-50 text-amber-700",
  "03": "bg-red-50 text-red-700",
  none: "bg-gray-100 text-gray-500",
};
const STT_LABEL: Record<Filter, string> = { all: "", "01": "계속", "02": "휴업", "03": "폐업", none: "미등록" };

function csv(rows: BizStatus[]): string {
  const head = ["사업자등록번호", "상태", "과세유형", "폐업일", "최근 과세유형 전환일", "직전 과세유형", "세금계산서 적용일"];
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = rows.map((r) =>
    [formatBNo(r.bNo), r.stt || STT_LABEL[sttKey(r)], r.taxType, r.endDt, r.taxTypeChangeDt, r.rbfTaxType, r.invoiceApplyDt].map(q).join(","),
  );
  return "﻿" + [head.map(q).join(","), ...lines].join("\r\n");
}

export default function BizStatusTool() {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<BizStatus[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const parsed = useMemo(() => extractNumbers(text), [text]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, "01": 0, "02": 0, "03": 0, none: 0 };
    for (const r of rows ?? []) {
      c.all++;
      c[sttKey(r)]++;
    }
    return c;
  }, [rows]);
  const shown = useMemo(() => (rows ?? []).filter((r) => filter === "all" || sttKey(r) === filter), [rows, filter]);
  const watch = useBizWatch();
  const [watchMsg, setWatchMsg] = useState("");
  const [watchBusy, setWatchBusy] = useState(false);
  const watched = useMemo(() => new Set(watch.rows.map((r) => r.b_no)), [watch.rows]);
  const watchReady = watch.state.status === "ready";
  const notWatched = shown.filter((r) => !watched.has(r.bNo));

  async function watchAdd(items: BizStatus[]) {
    setWatchBusy(true);
    setWatchMsg(await watch.add(items));
    setWatchBusy(false);
  }


  async function run() {
    setError("");
    if (!parsed.valid.length) return setError("10자리 사업자등록번호를 넣어 주세요.");
    if (parsed.valid.length > MAX_PER_REQUEST) return setError(`한 번에 ${MAX_PER_REQUEST.toLocaleString()}개까지 조회할 수 있어요.`);
    setLoading(true);
    try {
      const res = await fetch("/api/biz-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ b_no: parsed.valid }),
      });
      const j = (await res.json().catch(() => ({}))) as { data?: BizStatus[]; error?: string };
      if (res.status === 401) setError("로그인한 회원만 조회할 수 있어요.");
      else if (!res.ok || !j.data) setError(j.error ?? "조회 중 오류가 났어요.");
      else {
        setRows(j.data);
        setFilter("all");
      }
    } catch {
      setError("조회 중 오류가 났어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  function download() {
    if (!rows) return;
    const blob = new Blob([csv(shown)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `사업자상태조회_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder={"사업자등록번호를 붙여 넣으세요 (한 줄에 하나, 하이픈 있어도 돼요)\n123-45-67890\n1112233333"}
        className="w-full rounded-xl border border-gray-300 px-4 py-3 font-mono text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        aria-label="사업자등록번호 목록"
      />
      <div className="mt-2 flex items-center gap-3">
        <span className="text-sm text-gray-500">
          {parsed.valid.length.toLocaleString()}개
          {parsed.invalid.length > 0 && <span className="text-amber-600"> · 10자리가 아닌 {parsed.invalid.length}개 제외</span>}
        </span>
        <button
          onClick={run}
          disabled={loading || !parsed.valid.length}
          className="ml-auto rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {loading ? "조회 중…" : "조회"}
        </button>
      </div>
      {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      {rows && (
        <section className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) =>
              f.id === "all" || counts[f.id] > 0 ? (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`rounded-full px-3 py-1 text-sm font-medium ${filter === f.id ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                >
                  {f.label} {counts[f.id]}
                </button>
              ) : null,
            )}
            <span className="ml-auto flex items-center gap-3">
              {watchReady && notWatched.length > 0 && (
                <button onClick={() => watchAdd(notWatched)} disabled={watchBusy} className="whitespace-nowrap text-sm font-semibold text-gray-700 hover:underline disabled:text-gray-400">
                  ☆ 모두 지켜보기
                </button>
              )}
              <button onClick={download} className="whitespace-nowrap text-sm font-semibold text-brand-700 hover:underline">
                엑셀로 받기
              </button>
            </span>
          </div>
          {watchMsg && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{watchMsg}</p>}
          <div className="mt-3 overflow-x-auto rounded-xl border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="whitespace-nowrap px-2 py-2 text-center font-medium sm:px-3">사업자등록번호</th>
                  <th className="whitespace-nowrap px-2 py-2 text-center font-medium sm:px-3">상태</th>
                  <th className="whitespace-nowrap px-2 py-2 text-center font-medium sm:px-3">과세유형</th>
                  <th className="hidden px-3 py-2 text-center font-medium sm:table-cell">폐업일</th>
                  {watchReady && (
                    <th className="w-10 px-1 py-2 text-center font-medium">
                      <span className="sr-only">지켜보기</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((r) => {
                  const k = sttKey(r);
                  return (
                    <tr key={r.bNo}>
                      <td className="whitespace-nowrap px-2 py-2 text-center font-mono tabular-nums sm:px-3">{formatBNo(r.bNo)}</td>
                      <td className="px-2 py-2 text-center sm:px-3">
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[k]}`}>{STT_LABEL[k]}</span>
                      </td>
                      <td className="px-2 py-2 text-center text-gray-700 sm:px-3">
                        {k === "none" ? <span className="text-xs text-gray-400 sm:text-sm">{r.taxType || "국세청에 등록되지 않은 번호"}</span> : <span className="whitespace-nowrap">{r.taxType.replace(/^부가가치세 /, "")}</span>}
                        {r.endDt && <span className="block whitespace-nowrap text-xs text-red-600 sm:hidden">폐업 {r.endDt}</span>}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-700 sm:table-cell">{r.endDt || "-"}</td>
                      {watchReady && (
                        <td className="px-1 py-1 text-center">
                          {watched.has(r.bNo) ? (
                            <button
                              onClick={() => watch.remove(r.bNo)}
                              aria-label={`${formatBNo(r.bNo)} 지켜보기 그만`}
                              title="지켜보는 중 (누르면 그만)"
                              className="rounded p-1.5 text-lg leading-none text-brand-600 hover:bg-gray-100"
                            >
                              ★
                            </button>
                          ) : (
                            <button
                              onClick={() => watchAdd([r])}
                              disabled={watchBusy}
                              aria-label={`${formatBNo(r.bNo)} 지켜보기`}
                              title="지켜보기 (매일 아침 다시 확인)"
                              className="rounded p-1.5 text-lg leading-none text-gray-300 hover:bg-gray-100 hover:text-brand-600"
                            >
                              ☆
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-gray-400">
            엑셀 파일에는 최근 과세유형 전환일·직전 과세유형·세금계산서 적용일도 들어가요.{watchReady && " ☆을 누르면 매일 아침 다시 확인해서 바뀌면 종 알림으로 알려 드려요."}
          </p>
        </section>
      )}

      <WatchList watch={watch} />
    </div>
  );
}
