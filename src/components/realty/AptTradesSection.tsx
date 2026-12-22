"use client";

import { useEffect, useState } from "react";
import { getAptTrades, type AptTradeRow } from "@/lib/realty/remote";
import { useRealtyReload } from "@/lib/realty/reload";
import type { Fetched } from "@/lib/realty/types";

const SHOW = 10;
/** 홈택스 상속·증여재산 평가하기(화면 UTERNAAW41, 세금신고 > 상속세 신고 > 재산평가하기·모의계산). 로그인해야 열린다. */
const HOMETAX_EVAL = "https://hometax.go.kr/websquare/websquare.html?w2xPath=/ui/pp/index_pp.xml&tmIdx=41&tm2lIdx=4108000000&tm3lIdx=4108040100";
const won = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR"));
const area = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
const day = (d: string) => d.replace(/-/g, ".");
/** 요약 줄 금액: 1억 이상은 "16.5억", 그 아래는 "9,800만" */
const short = (v: number | null) => {
  if (v === null) return "-";
  if (v >= 100_000_000) return `${(Math.round(v / 10_000_000) / 10).toLocaleString("ko-KR")}억`;
  return `${Math.round(v / 10_000).toLocaleString("ko-KR")}만`;
};

/**
 * 공동주택가격 화면 아래: 같은 단지(지번)의 최근 12개월 아파트 매매 실거래가.
 * 늘 필요하지는 않아 기본은 접어 두고 한 줄 요약(건수·가장 최근 거래)만 보인다. 인쇄는 화면 그대로.
 * 세대를 골랐으면 그 세대와 전용면적 차이가 5% 이내인 거래에 표시를 단다(상속세 및 증여세법 시행규칙 제15조 제3항 제1호의 면적 요건만 본 것).
 */
export default function AptTradesSection({ pnu, complex, unitArea, className = "mt-6" }: { pnu: string; complex: string; unitArea: number | null; className?: string }) {
  const [state, setState] = useState<{ key: string; r: Fetched<AptTradeRow[]> } | null>(null);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const reload = useRealtyReload();
  const key = `${pnu}|${complex}|${reload}`;
  useEffect(() => {
    let on = true;
    getAptTrades(pnu, complex).then((r) => on && setState({ key, r }));
    return () => {
      on = false;
    };
  }, [pnu, complex, key]);
  const r = state?.key === key ? state.r : null;
  const near = (a: number | null) => unitArea !== null && a !== null && Math.abs(a - unitArea) <= unitArea * 0.05;
  const rows = r?.data ?? [];
  const shown = all ? rows : rows.slice(0, SHOW);
  const latest = rows[0];
  const summary = !r
    ? "불러오는 중…"
    : r.source === "error"
      ? "불러오지 못했습니다"
      : !rows.length
        ? "최근 12개월 매매 신고 없음"
        : `${rows.length}건 · 최근 ${day(latest.date)} ${area(latest.area)}㎡ ${latest.floor ? `${latest.floor}층 ` : ""}${short(latest.amount)}`;

  return (
    <section className={className}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-2 py-3 text-left sm:px-4 hover:border-gray-300 print:rounded-none"
      >
        <span className="min-w-0">
          <span className="text-[15px] font-bold text-gray-900">실거래가</span>
          <span className="ml-2 text-sm text-gray-500">최근 12개월</span>
          <span className={`mt-0.5 block break-keep text-sm sm:ml-3 sm:mt-0 sm:inline ${r?.source === "error" ? "text-red-600" : "text-gray-700"}`}>{summary}</span>
        </span>
        {/* 펼침 표시: 흐린 화살표만 있을 때는 눌러 펼치는 줄인지 알아보기 어려워 글자와 진한 화살표로 보인다 */}
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-700 print:hidden">
          {open ? "접기" : "펼치기"}
          <span aria-hidden="true" className={`inline-block text-base leading-none transition-transform ${open ? "rotate-180" : ""}`}>
            ▾
          </span>
        </span>
      </button>

      {open && r && (
        <>
          {r.source === "error" && <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">실거래가를 불러오지 못했습니다. {r.message}</p>}
          {r.source !== "error" && rows.length > 0 && (
            <>
              {r.source === "demo" && <p className="mt-2 text-[13px] text-amber-800">화면 확인용 예시 자료입니다.</p>}
              <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none">
                <table className="w-full text-sm sm:min-w-[560px]">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                      <th scope="col" className="whitespace-nowrap px-1 py-2.5 text-center font-semibold sm:px-3">계약일</th>
                      <th scope="col" className="hidden whitespace-nowrap px-3 py-2.5 text-center font-semibold sm:table-cell">동</th>
                      <th scope="col" className="whitespace-nowrap px-1 py-2.5 text-center font-semibold sm:px-3">층</th>
                      <th scope="col" className="whitespace-nowrap px-1 py-2.5 text-center font-semibold sm:px-3">전용면적<span className="max-sm:block">(㎡)</span></th>
                      <th scope="col" className="whitespace-nowrap px-1 py-2.5 text-center font-semibold sm:px-3">거래금액<span className="max-sm:block">(원)</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((t, i) => (
                      <tr key={i} className="border-b border-gray-100 last:border-0">
                        <td className="whitespace-nowrap px-1 py-2 text-center tabular-nums text-gray-900 sm:px-3">{day(t.date)}</td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-center text-gray-900 sm:table-cell">{t.dong ? `${t.dong.replace(/동$/, "")}동` : "-"}</td>
                        <td className="whitespace-nowrap px-1 py-2 text-center tabular-nums text-gray-900 sm:px-3">{t.floor || "-"}</td>
                        <td className="whitespace-nowrap px-1 py-2 text-center tabular-nums text-gray-900 sm:px-3">
                          {area(t.area)}
                          {near(t.area) && <span className="ml-1 inline-flex h-5 items-center rounded-full border border-brand-300 bg-brand-50 px-1.5 align-[1px] text-[11px] font-semibold text-brand-700 max-sm:mx-auto max-sm:mt-0.5 max-sm:flex max-sm:w-fit">±5%</span>}
                        </td>
                        <td className="whitespace-nowrap px-1 py-2 text-center tabular-nums text-gray-900 sm:px-3">{won(t.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-sm print:hidden">
                {rows.length > SHOW && !all ? (
                  <button type="button" onClick={() => setAll(true)} className="text-brand-700 underline underline-offset-2">
                    나머지 {rows.length - SHOW}건 펼치기 ▾
                  </button>
                ) : (
                  <button type="button" onClick={() => (setAll(false), setOpen(false))} className="text-brand-700 underline underline-offset-2">
                    접기 ▴
                  </button>
                )}
              </p>
            </>
          )}
          <div className="mt-2 space-y-0.5 text-[13px] text-gray-500">
            <p>국토교통부 아파트 매매 실거래가 공개 자료입니다. 해제된 거래는 뺐고, 호는 공개되지 않습니다. 동은 소유권 이전등기가 끝난 거래만 나옵니다.</p>
            {unitArea !== null && rows.length > 0 && <p>±5%: 고른 세대와 전용면적 차이가 5% 이내인 거래입니다.</p>}
            <p>
              이 목록은 공동주택가격(기준시가) 비교를 하지 않아 상속·증여 시가로 쓰는 유사매매사례가액과 다릅니다. 유사매매사례가액은 홈택스에서 확인하세요.{" "}
              <a href={HOMETAX_EVAL} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-brand-700 underline underline-offset-2">
                홈택스 상속·증여재산 평가하기 ↗
              </a>{" "}
              (로그인 필요)
            </p>
          </div>
        </>
      )}
    </section>
  );
}
