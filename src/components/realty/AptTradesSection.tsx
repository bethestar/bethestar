"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getAptRents, getAptTrades, type AptRentRow, type AptTradeRow } from "@/lib/realty/remote";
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
/** 전세 "8.5억", 월세 "3억/120만" */
const rentShort = (t: AptRentRow) => (t.monthly ? `${short(t.deposit)}/${short(t.monthly)}` : `전세 ${short(t.deposit)}`);

type Tab = "sale" | "rent";

function useFetched<T>(key: string, load: () => Promise<Fetched<T[]>>) {
  const [state, setState] = useState<{ key: string; r: Fetched<T[]> } | null>(null);
  useEffect(() => {
    let on = true;
    load().then((r) => on && setState({ key, r }));
    return () => {
      on = false;
    };
    // load는 key가 같으면 같은 요청이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state?.key === key ? state.r : null;
}

function saleSummary(r: Fetched<AptTradeRow[]> | null) {
  if (!r) return "불러오는 중…";
  if (r.source === "error") return "불러오지 못했습니다";
  const t = r.data[0];
  if (!t) return "최근 12개월 매매 신고 없음";
  return `${r.data.length}건 · 최근 ${day(t.date)} ${area(t.area)}㎡ ${t.floor ? `${t.floor}층 ` : ""}${short(t.amount)}`;
}

function rentSummary(r: Fetched<AptRentRow[]> | null) {
  if (!r) return "불러오는 중…";
  if (r.source === "error") return "불러오지 못했습니다";
  const t = r.data[0];
  if (!t) return "최근 12개월 전월세 신고 없음";
  return `${r.data.length}건 · 최근 ${day(t.date)} ${area(t.area)}㎡ ${rentShort(t)}`;
}

/** 접힌 한 줄(제목·요약·펼치기 표시). 인쇄는 화면 그대로. */
function FoldRow({ title, summary, error, open, onToggle }: { title: string; summary: ReactNode; error: boolean; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-2 py-3 text-left sm:px-4 hover:border-gray-300 print:rounded-none"
    >
      <span className="min-w-0">
        <span className="text-[15px] font-bold text-gray-900">{title}</span>
        <span className="ml-2 text-sm text-gray-500">최근 12개월</span>
        <span className={`mt-0.5 block break-keep text-sm sm:ml-3 sm:mt-0 sm:inline ${error ? "text-red-600" : "text-gray-700"}`}>{summary}</span>
      </span>
      {/* 펼침 표시: 흐린 화살표만 있을 때는 눌러 펼치는 줄인지 알아보기 어려워 글자와 진한 화살표로 보인다 */}
      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-700 print:hidden">
        {open ? "접기" : "펼치기"}
        <span aria-hidden="true" className={`inline-block text-base leading-none transition-transform ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
      </span>
    </button>
  );
}

const TH = "whitespace-nowrap px-1 py-2.5 text-center font-semibold sm:px-3";
const TD = "whitespace-nowrap px-1 py-2 text-center tabular-nums text-gray-900 sm:px-3";

function MoreOrClose({ total, all, onAll, onClose }: { total: number; all: boolean; onAll: () => void; onClose: () => void }) {
  return (
    <p className="mt-2 text-sm print:hidden">
      {total > SHOW && !all ? (
        <button type="button" onClick={onAll} className="text-brand-700 underline underline-offset-2">
          나머지 {total - SHOW}건 펼치기 ▾
        </button>
      ) : (
        <button type="button" onClick={onClose} className="text-brand-700 underline underline-offset-2">
          접기 ▴
        </button>
      )}
    </p>
  );
}

function SaleBody({ r, unitArea, onClose }: { r: Fetched<AptTradeRow[]>; unitArea: number | null; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const rows = r.data;
  const shown = all ? rows : rows.slice(0, SHOW);
  const near = (a: number | null) => unitArea !== null && a !== null && Math.abs(a - unitArea) <= unitArea * 0.05;
  // 연립·다세대 거래가 섞였을 때만 유형 칸을 보인다
  const mixed = rows.some((t) => t.type && t.type !== "아파트");
  return (
    <>
      {r.source === "error" && <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">실거래가를 불러오지 못했습니다. {r.message}</p>}
      {r.source !== "error" && r.message && <p className="mt-2 text-[13px] text-red-600">{r.message}</p>}
      {r.source !== "error" && rows.length > 0 && (
        <>
          {r.source === "demo" && <p className="mt-2 text-[13px] text-amber-800">화면 확인용 예시 자료입니다.</p>}
          <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none">
            <table className="w-full text-sm sm:min-w-[560px]">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                  <th scope="col" className={TH}>계약일</th>
                  {mixed && <th scope="col" className={TH}>유형</th>}
                  <th scope="col" className={`hidden ${TH} sm:table-cell`}>동</th>
                  <th scope="col" className={TH}>층</th>
                  <th scope="col" className={TH}>전용면적<span className="max-sm:block">(㎡)</span></th>
                  <th scope="col" className={TH}>거래금액<span className="max-sm:block">(원)</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t, i) => (
                  <tr key={i} className="border-b border-gray-100 last:border-0">
                    <td className={TD}>{day(t.date)}</td>
                    {mixed && <td className={TD}>{t.type || "-"}</td>}
                    <td className={`hidden ${TD} sm:table-cell`}>{t.dong ? `${t.dong.replace(/동$/, "")}동` : "-"}</td>
                    <td className={TD}>{t.floor || "-"}</td>
                    <td className={TD}>
                      {area(t.area)}
                      {near(t.area) && <span className="ml-1 inline-flex h-5 items-center rounded-full border border-brand-300 bg-brand-50 px-1.5 align-[1px] text-[11px] font-semibold text-brand-700 max-sm:mx-auto max-sm:mt-0.5 max-sm:flex max-sm:w-fit">±5%</span>}
                    </td>
                    <td className={TD}>{won(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MoreOrClose total={rows.length} all={all} onAll={() => setAll(true)} onClose={() => (setAll(false), onClose())} />
        </>
      )}
      <div className="mt-2 space-y-0.5 text-[13px] text-gray-500">
        <p>국토교통부 아파트·연립다세대 매매 실거래가 공개 자료입니다. 해제된 거래는 뺐고, 호는 공개되지 않습니다. 동은 소유권 이전등기가 끝난 아파트 거래만 나옵니다.</p>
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
  );
}

function RentBody({ r, onClose }: { r: Fetched<AptRentRow[]>; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const rows = r.data;
  const shown = all ? rows : rows.slice(0, SHOW);
  return (
    <>
      {r.source === "error" && <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">전월세 실거래가를 불러오지 못했습니다. {r.message}</p>}
      {r.source !== "error" && rows.length > 0 && (
        <>
          {r.source === "demo" && <p className="mt-2 text-[13px] text-amber-800">화면 확인용 예시 자료입니다.</p>}
          <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none">
            <table className="w-full text-sm sm:min-w-[560px]">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                  <th scope="col" className={TH}>계약일</th>
                  <th scope="col" className={`hidden ${TH} sm:table-cell`}>층</th>
                  <th scope="col" className={TH}>전용면적<span className="max-sm:block">(㎡)</span></th>
                  <th scope="col" className={TH}>보증금<span className="max-sm:block">(원)</span></th>
                  <th scope="col" className={TH}>월세<span className="max-sm:block">(원)</span></th>
                  <th scope="col" className={`hidden ${TH} sm:table-cell`}>구분</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t, i) => (
                  <tr key={i} className="border-b border-gray-100 last:border-0">
                    <td className={TD}>
                      {day(t.date)}
                      {/* 폰은 칸이 좁아 구분을 계약일 아래에 */}
                      {t.contract && <span className="block text-[11px] text-gray-500 sm:hidden">{t.contract}{t.renewRight ? "·갱신요구권" : ""}</span>}
                    </td>
                    <td className={`hidden ${TD} sm:table-cell`}>{t.floor || "-"}</td>
                    <td className={TD}>{area(t.area)}</td>
                    <td className={TD}>{won(t.deposit)}</td>
                    <td className={TD}>{t.monthly ? won(t.monthly) : "전세"}</td>
                    <td className={`hidden ${TD} sm:table-cell`}>
                      {t.contract || "-"}
                      {t.renewRight && <span className="block text-[11px] text-gray-500">갱신요구권</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MoreOrClose total={rows.length} all={all} onAll={() => setAll(true)} onClose={() => (setAll(false), onClose())} />
        </>
      )}
      <p className="mt-2 text-[13px] text-gray-500">국토교통부 아파트 전월세 실거래가 공개 자료입니다. 신고된 계약만 나오고 동·호는 공개되지 않습니다. 구분의 갱신요구권은 임차인이 계약갱신요구권을 쓴 계약입니다.</p>
    </>
  );
}

/**
 * 공동주택가격 화면 아래: 같은 단지(지번)의 최근 12개월 실거래가.
 * 매매는 아파트·연립다세대를 함께, 전월세는 아파트만(연립다세대 전월세 API는 활용신청 전).
 * 늘 필요하지는 않아 기본은 접어 두고 한 줄 요약(건수·가장 최근 거래)만 보인다. 인쇄는 화면 그대로.
 * 세대를 골랐으면 그 세대와 전용면적 차이가 5% 이내인 매매에 표시를 단다(상속세 및 증여세법 시행규칙 제15조 제3항 제1호의 면적 요건만 본 것).
 * ld: 법정동 이름. 연립다세대 매매·전월세는 법정동 이름과 지번으로 고르므로 없으면 아파트 매매만 나온다.
 */
export default function AptTradesSection({
  pnu,
  complex,
  unitArea,
  ld = "",
  className = "mt-6",
}: {
  pnu: string;
  complex: string;
  unitArea: number | null;
  ld?: string;
  className?: string;
}) {
  const reload = useRealtyReload();
  const key = `${pnu}|${complex}|${ld}|${reload}`;
  const sale = useFetched(key, () => getAptTrades(pnu, complex, undefined, ld));
  const rent = useFetched(key, () => getAptRents(pnu, complex, ld));
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("sale");

  const rentCount = rent && rent.source !== "error" ? rent.data.length : null;
  return (
    <section className={className}>
      <FoldRow
        title="실거래가"
        summary={
          <>
            {saleSummary(sale)}
            {rentCount !== null && rentCount > 0 && <span className="text-gray-500"> · 전월세 {rentCount}건</span>}
          </>
        }
        error={sale?.source === "error"}
        open={open}
        onToggle={() => setOpen(!open)}
      />
      {open && (
        <>
          <div role="group" aria-label="거래 종류" className="mt-2 inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-sm">
            {(
              [
                ["sale", "매매", sale && sale.source !== "error" ? sale.data.length : null],
                ["rent", "전월세", rentCount],
              ] as const
            ).map(([id, label, n]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-md px-3 py-1.5 font-semibold ${tab === id ? "bg-brand-600 text-white" : "text-gray-600 hover:text-gray-900"}`}
              >
                {label}
                {n !== null && <span className={`ml-1 font-normal ${tab === id ? "text-white/80" : "text-gray-400"}`}>{n}</span>}
              </button>
            ))}
          </div>
          {tab === "sale" && sale && <SaleBody r={sale} unitArea={unitArea} onClose={() => setOpen(false)} />}
          {tab === "rent" && rent && <RentBody r={rent} onClose={() => setOpen(false)} />}
        </>
      )}
    </section>
  );
}
