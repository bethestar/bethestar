"use client";

import { useEffect, useState } from "react";
import { getAptTrades, type AptTradeRow } from "@/lib/realty/remote";
import type { Fetched } from "@/lib/realty/types";

const SHOW = 10;
const won = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR"));
const area = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));

/**
 * 공동주택가격 화면 아래: 같은 단지(지번)의 최근 12개월 아파트 매매 실거래가.
 * 세대를 골랐으면 그 세대와 전용면적 차이가 5% 이내인 거래에 표시를 단다(상속세 및 증여세법 시행규칙 제15조 제3항 제1호 나목의 면적 요건만 본 것).
 */
export default function AptTradesSection({ pnu, complex, unitArea }: { pnu: string; complex: string; unitArea: number | null }) {
  const [state, setState] = useState<{ key: string; r: Fetched<AptTradeRow[]> } | null>(null);
  const [open, setOpen] = useState(false);
  const key = `${pnu}|${complex}`;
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
  const shown = open ? rows : rows.slice(0, SHOW);

  return (
    <section className="mt-6">
      <h3 className="text-[15px] font-bold text-gray-900">
        실거래가 <span className="font-normal text-gray-500">최근 12개월{r ? ` · ${rows.length}건` : ""}</span>
      </h3>
      {!r ? (
        <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-500">불러오는 중…</p>
      ) : r.source === "error" ? (
        <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">실거래가를 불러오지 못했습니다. {r.message}</p>
      ) : !rows.length ? (
        <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">최근 12개월 매매 신고가 없습니다.</p>
      ) : (
        <>
          {r.source === "demo" && <p className="mt-2 text-[13px] text-amber-800">화면 확인용 예시 자료입니다.</p>}
          <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none">
            <table className="w-full text-sm sm:min-w-[560px]">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">계약일</th>
                  <th scope="col" className="hidden whitespace-nowrap px-3 py-2.5 text-center font-semibold sm:table-cell">동</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">층</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">전용면적(㎡)</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">거래금액(원)</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t, i) => (
                  <tr key={i} className="border-b border-gray-100 last:border-0">
                    <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{t.date.replace(/-/g, ".")}</td>
                    <td className="hidden whitespace-nowrap px-3 py-2 text-center text-gray-900 sm:table-cell">{t.dong ? `${t.dong.replace(/동$/, "")}동` : "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{t.floor || "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">
                      {area(t.area)}
                      {near(t.area) && <span className="ml-1.5 inline-flex h-5 items-center rounded-full border border-brand-300 bg-brand-50 px-1.5 align-[1px] text-[11px] font-semibold text-brand-700">±5%</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{won(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!open && rows.length > SHOW && (
            <p className="mt-2 text-sm print:hidden">
              <button type="button" onClick={() => setOpen(true)} className="text-brand-700 underline underline-offset-2">
                나머지 {rows.length - SHOW}건 펼치기 ▾
              </button>
            </p>
          )}
        </>
      )}
      <div className="mt-2 space-y-0.5 text-[13px] text-gray-500">
        <p>국토교통부 아파트 매매 실거래가 공개 자료입니다. 해제된 거래는 뺐고, 호는 공개되지 않습니다. 동은 소유권 이전등기가 끝난 거래만 나옵니다.</p>
        {unitArea !== null && <p>±5%: 고른 세대와 전용면적 차이가 5% 이내인 거래입니다. 상속·증여 시가(유사매매사례가액)는 공동주택가격 요건까지 따져야 하니 홈택스에서 확인하세요.</p>}
      </div>
    </section>
  );
}
