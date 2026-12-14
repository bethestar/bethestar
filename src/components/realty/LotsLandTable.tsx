"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLandLedger, getLandPrices } from "@/lib/realty/vworld";
import { landTotal } from "@/lib/realty/detail";

export type LotRow = { pnu: string; label: string; main?: boolean };

export type LandInfo = {
  year: number | null;
  area: number | null;
  category: string;
  pricePerM2: number | null;
  total: number | null;
  failed: boolean;
};

/** 한 번에 이만큼씩 브이월드에 묻는다(필지당 2건: 개별공시지가·토지대장) */
const CONCURRENCY = 4;
/** 필지가 아주 많은 건물은 앞에서 이만큼만 불러온다 */
const MAX_LOTS = 100;

/** 폰(640px 미만)에서는 지번·면적·총액만 보인다. 기준연도·지목·단가는 지번을 눌러 토지정보에서 본다 */
const HIDE = "hidden sm:table-cell";
const WIDE_ONLY = new Set([1, 3, 4]);

const num = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));

/**
 * 기준일이 있으면 그날 이전에 공시된 가격 중 가장 최근 연도, 없으면 최근 연도.
 * 새 가격이 공시되기 전이면 직전 가격을 쓴다(소득세법 시행령 제164조 제3항). 통합검색 토지정보 칸과 같은 규칙.
 */
function pickYear(years: { year: number; pricePerM2: number | null; noticeDate: string }[], asOf?: string) {
  if (!years.length) return null;
  if (!asOf) return years[0];
  return years.find((y) => (y.noticeDate ? y.noticeDate <= asOf : y.year < Number(asOf.slice(0, 4)))) ?? null;
}

/** 필지 하나의 기준일 기준 개별공시지가·토지대장 면적 (건물 기준시가 계산기도 쓴다) */
export async function loadOne(pnu: string, asOf?: string): Promise<LandInfo> {
  const [prices, ledger] = await Promise.all([getLandPrices(pnu), getLandLedger(pnu)]);
  const y = pickYear(prices.data.years, asOf);
  const area = ledger.data?.area ?? null;
  const pricePerM2 = y?.pricePerM2 ?? null;
  return {
    year: y?.year ?? null,
    area,
    category: ledger.data?.category ?? "",
    pricePerM2,
    total: landTotal(pricePerM2, area),
    failed: prices.source === "error" || ledger.source === "error",
  };
}

/** 부수토지 지번마다 면적·지목·개별공시지가·공시지가 총액, 맨 아래 합계(면적·총액만). */
export default function LotsLandTable({
  lots,
  shown,
  asOf,
  platArea,
}: {
  /** 대표 지번 포함 전체 */
  lots: LotRow[];
  /** 화면에 보일 줄 수(나머지는 더보기). 합계는 전체 기준 */
  shown: number;
  asOf?: string;
  /** 건축물대장 대지면적(총괄표제부 우선). 면적 합계와 다르면 안내 */
  platArea?: number | null;
}) {
  const key = lots.map((l) => l.pnu).join(",") + "|" + (asOf ?? "");
  const [state, setState] = useState<{ key: string; info: Record<string, LandInfo>; done: boolean; ms: number }>({ key: "", info: {}, done: false, ms: 0 });

  useEffect(() => {
    let alive = true;
    const targets = lots.slice(0, MAX_LOTS).filter((l) => l.pnu);
    const t0 = performance.now();
    const info: Record<string, LandInfo> = {};
    let next = 0;
    const worker = async () => {
      while (alive && next < targets.length) {
        const l = targets[next++];
        info[l.pnu] = await loadOne(l.pnu, asOf).catch(() => ({ year: null, area: null, category: "", pricePerM2: null, total: null, failed: true }));
        if (alive) setState({ key, info: { ...info }, done: false, ms: 0 });
      }
    };
    Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, worker)).then(() => {
      if (alive) setState({ key, info: { ...info }, done: true, ms: Math.round(performance.now() - t0) });
    });
    return () => {
      alive = false;
    };
    // key 가 lots·asOf 를 모두 담는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const info = state.key === key ? state.info : {};
  const done = state.key === key && state.done;
  const all = lots.slice(0, MAX_LOTS).filter((l) => l.pnu).map((l) => info[l.pnu]);
  const loaded = all.filter(Boolean) as LandInfo[];
  const missing = done && loaded.some((r) => r.area === null || r.total === null);
  const sumArea = loaded.reduce((s, r) => s + (r.area ?? 0), 0);
  const sumTotal = loaded.reduce((s, r) => s + (r.total ?? 0), 0);
  const years = new Set(loaded.map((r) => r.year).filter((y) => y !== null));
  const diff = done && platArea ? Math.round((sumArea - platArea) * 100) / 100 : 0;

  const head = ["지번", "가격 기준연도", "면적(㎡)", "지목", "개별공시지가(원/㎡)", "공시지가 총액(원)"];
  return (
    <>
      <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none" data-load-ms={done ? state.ms : undefined}>
        <table className="w-full text-[13px] sm:min-w-[640px] sm:text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
              {head.map((h, i) => (
                <th key={h} scope="col" className={`whitespace-nowrap px-2 sm:px-3 py-2.5 text-center font-semibold ${WIDE_ONLY.has(i) ? HIDE : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lots.slice(0, shown).map((l) => {
              const r = info[l.pnu];
              const cell = (v: string) => (r || !l.pnu ? v : "…");
              return (
                <tr key={l.pnu} className="border-b border-gray-100 last:border-0">
                  <td className="whitespace-nowrap px-2 sm:px-3 py-2 text-center text-gray-900">
                    {l.pnu ? (
                      <Link href={`/realty/land?pnu=${l.pnu}`} className="underline decoration-gray-300 underline-offset-2 hover:text-brand-700">
                        {l.label}
                      </Link>
                    ) : (
                      l.label
                    )}
                    {l.main && (
                      <span className="ml-1.5 inline-flex h-5 items-center rounded-full border border-brand-300 bg-brand-50 px-2 align-[1px] text-[11px] font-semibold text-brand-700">
                        대표
                      </span>
                    )}
                  </td>
                  <td className={`whitespace-nowrap px-2 sm:px-3 py-2 text-center tabular-nums text-gray-900 ${HIDE}`}>{cell(r?.year ? String(r.year) : r?.failed ? "조회 실패" : "-")}</td>
                  <td className="whitespace-nowrap px-2 sm:px-3 py-2 text-center tabular-nums text-gray-900">{cell(num(r?.area ?? null))}</td>
                  <td className={`whitespace-nowrap px-2 sm:px-3 py-2 text-center text-gray-900 ${HIDE}`}>{cell(r?.category || "-")}</td>
                  <td className={`whitespace-nowrap px-2 sm:px-3 py-2 text-center tabular-nums text-gray-900 ${HIDE}`}>{cell(num(r?.pricePerM2 ?? null))}</td>
                  <td className="whitespace-nowrap px-2 sm:px-3 py-2 text-center tabular-nums text-gray-900">{cell(num(r?.total ?? null))}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-gray-200 bg-gray-50 font-semibold text-gray-900">
              <td className="whitespace-nowrap px-2 sm:px-3 py-2.5 text-center">합계 {lots.length}필지</td>
              <td className={`px-2 sm:px-3 py-2.5 ${HIDE}`} />
              <td className="whitespace-nowrap px-2 sm:px-3 py-2.5 text-center tabular-nums">{done ? num(sumArea) : "…"}</td>
              <td className={`px-2 sm:px-3 py-2.5 ${HIDE}`} />
              <td className={`px-2 sm:px-3 py-2.5 ${HIDE}`} />
              <td className="whitespace-nowrap px-2 sm:px-3 py-2.5 text-center tabular-nums">{done ? num(sumTotal) : "…"}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mt-2 space-y-0.5 text-[13px] text-gray-500">
        <p className="sm:hidden">가격 기준연도·지목·개별공시지가는 지번을 누르면 보입니다.</p>
        <p>면적·지목은 현재 토지대장 기준, 공시지가 총액 = 개별공시지가 × 현재 면적(원 미만 반올림). 합계는 면적과 총액만 더합니다.</p>
        {years.size > 1 && <p>필지마다 가격 기준연도가 다릅니다(해당 연도 공시가 없는 필지가 있음).</p>}
        {missing && <p>값을 받지 못한 필지가 있어 합계에서 빠졌습니다.</p>}
        {lots.length > MAX_LOTS && <p>필지가 많아 앞의 {MAX_LOTS}필지만 합계에 넣었습니다.</p>}
        {done && platArea && Math.abs(diff) >= 0.01 && (
          <p>
            면적 합계({num(sumArea)}㎡)가 건축물대장 대지면적({num(platArea)}㎡)과 {num(Math.abs(diff))}㎡ 다릅니다. 건축물대장·토지대장 원본으로 확인하세요.
          </p>
        )}
      </div>
    </>
  );
}
