"use client";

import Link from "next/link";
import { STD_NAME, stdAt, stdBeforeFirst, type StdPlace } from "@/lib/realty/stdAt";
import { todayKst } from "@/lib/realty/regions";
import { Field, MoneyInput, won } from "./CalcKit";

/**
 * 기준시가 한 칸. 주소를 찾았으면 날짜에 맞는 공시가격을 읽기용으로 보여 주고, "직접 입력"을 누르면 칸이 열린다.
 * 상가·건물에 고시가격이 없으면 토지 몫만 자동이고 건물 기준시가 칸이 함께 나온다.
 */
export interface StdEntry {
  /** 직접 넣은 금액 */
  v: number | null;
  /** 찾은 공시가격 대신 직접 넣기 */
  own: boolean;
  /** 공시일을 몰라 다른 해 가격일 수 있을 때 그쪽을 씀 */
  other: boolean;
  /** 고시가격이 없는 건물의 건물 기준시가 */
  bld: number | null;
  /** 최초 공시 전 취득: 취득 때·최초 공시 때 토지 + 건물 기준시가 */
  sumAcq: number | null;
  sumFirst: number | null;
}
export const NO_STD: StdEntry = { v: null, own: false, other: false, bld: null, sumAcq: null, sumFirst: null };

/** 토지는 1990년 공시 전이면 옛 시가표준액으로 따로 구한다(시행령 제164조④) → 직접 입력 */
const convertible = (p: StdPlace) => p.kind === "apt" || p.kind === "house" || p.kind === "commercial";

/** 이 칸에서 계산에 쓸 기준시가. 비어 있으면 null */
export function stdValue(e: StdEntry, place: StdPlace | null, date: string, purchase = true): number | null {
  const hit = place && !e.own ? stdAt(place.rows, date) : null;
  if (!hit) return e.v;
  if ("before" in hit) return purchase && convertible(place!) ? stdBeforeFirst(hit.before.p, e.sumAcq ?? 0, e.sumFirst ?? 0) : e.v;
  const p = (e.other && hit.maybe ? hit.maybe : hit.row).p;
  return place!.kind === "landOnly" ? (e.bld === null ? null : p + e.bld) : p;
}

export function StdPriceField({
  label,
  hint,
  value: e,
  onChange,
  place,
  date,
  purchase = true,
}: {
  label: string;
  hint?: string;
  value: StdEntry;
  onChange: (v: StdEntry) => void;
  place: StdPlace | null;
  date: string;
  /** 산 자산의 취득 때 가격이면 최초 공시 전 환산식을 쓴다. 상속·증여 평가액에는 쓰지 않는다 */
  purchase?: boolean;
}) {
  const hit = place ? stdAt(place.rows, date) : null;
  const put = (p: Partial<StdEntry>) => onChange({ ...e, ...p });
  const link = "font-medium text-brand-700 underline-offset-2 hover:underline";
  if (!hit || e.own || ("before" in hit && !(purchase && convertible(place!))))
    return (
      <div>
        <Field label={label} hint={hit && "before" in hit && !e.own ? (convertible(place!) ? `${hit.before.y}년 첫 공시 전이라 직접 넣어 주세요` : `자료는 ${hit.before.y}년부터 있어요. 그 전 가격은 직접 넣어 주세요`) : hint}>
          <MoneyInput ariaLabel={label} value={e.v} onChange={(v) => put({ v })} />
        </Field>
        {hit && e.own && (
          <button type="button" onClick={() => put({ own: false })} className={`mt-1 text-xs ${link}`}>
            찾은 공시가격 쓰기
          </button>
        )}
      </div>
    );

  if ("before" in hit) {
    const v = stdValue(e, place, date);
    return (
      <div className="col-span-full space-y-3 rounded-xl border border-gray-200 p-3">
        <p className="text-[13px] leading-relaxed text-gray-600">
          <b className="font-medium text-gray-800">{label}</b>{" "}
          {v === null ? `첫 공시(${hit.before.y}년 ${won(hit.before.p)}원) 전에 취득해서 환산해요.` : <b className="text-gray-900 tabular-nums">{won(v)}원</b>}
        </p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3">
          <Field label="취득 때 토지+건물">
            <MoneyInput ariaLabel={`${label}: 취득 때 토지와 건물 기준시가 합계`} value={e.sumAcq} onChange={(n) => put({ sumAcq: n })} />
          </Field>
          <Field label={`${hit.before.y}년 토지+건물`}>
            <MoneyInput ariaLabel={`${label}: 첫 공시 때 토지와 건물 기준시가 합계`} value={e.sumFirst} onChange={(n) => put({ sumFirst: n })} />
          </Field>
        </div>
        <p className="text-xs leading-relaxed text-gray-400">
          공시지가와 <Link href="/realty/std" className={link}>건물 기준시가</Link>를 더한 금액.
          {place!.kind === "apt" && hit.before.y > 2004 && " 2005년 전에 국세청이 고시한 아파트면 그 금액을 직접 넣으세요."}{" "}
          <button type="button" onClick={() => put({ own: true })} className={link}>직접 입력</button>
        </p>
      </div>
    );
  }

  const row = e.other && hit.maybe ? hit.maybe : hit.row;
  const alt = hit.maybe && (e.other ? hit.row : hit.maybe);
  const landOnly = place!.kind === "landOnly";
  return (
    <div className={landOnly ? "col-span-full" : ""}>
      <span className="mb-1 block text-[13px] font-medium text-gray-600">{landOnly ? `${label} (토지)` : label}</span>
      <p data-std={label} className="flex min-h-[46px] items-center justify-end whitespace-nowrap rounded-xl bg-gray-50 px-2 text-sm font-medium sm:px-3 text-gray-900 tabular-nums">{won(row.p)}원</p>
      <p className="mt-1 text-xs leading-relaxed text-gray-400">
        {row.y}년 {STD_NAME[place!.kind]}
        {row.est ? "" : ` (${row.d.replaceAll("-", ".")}. ${place!.kind === "commercial" ? "시행" : "공시"})`}{" "}
        <button type="button" onClick={() => put({ own: true, v: e.v ?? (landOnly ? null : row.p) })} className={link}>직접 입력</button>
      </p>
      {alt && (
        <p className="mt-1 text-xs leading-relaxed text-amber-700">
          공시일 무렵이라 {alt.y}년 가격일 수 있어요.{" "}
          <button type="button" onClick={() => put({ other: !e.other })} className={link}>{alt.y}년 {won(alt.p)}원으로</button>
        </p>
      )}
      {hit.stale && (
        <p data-stale className="mt-1 text-xs leading-relaxed text-amber-700">
          {date > todayKst() ? "그 전에 새로 공시되는 가격이 있으면 그 가격으로 바꿔 넣으세요." : `${row.y}년 뒤 공시 자료가 없어요. 멸실·재건축 등으로 공시가 끊긴 곳이면 그날의 기준시가를 직접 넣으세요.`}
        </p>
      )}
      {landOnly && (
        <div className="mt-3">
          <Field label={`${label} (건물)`} hint={<>국세청 고시가격이 없는 건물이에요. <Link href="/realty/std" className={link}>건물 기준시가 계산</Link></>}>
            <MoneyInput ariaLabel={`${label} 건물`} value={e.bld} onChange={(bld) => put({ bld })} />
          </Field>
        </div>
      )}
    </div>
  );
}
