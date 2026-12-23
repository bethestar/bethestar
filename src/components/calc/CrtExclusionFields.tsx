"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CRT_YEARS } from "@/data/tax-tables/crtExclusionRules";
import { NO_CRT, type CrtAsk, type CrtInput } from "@/lib/calc/crtExclusion";
import type { YesNo } from "@/lib/calc/longTermRental";
import { Card, Chip, DateInput, Field, MoneyInput, Segmented, Select } from "./CalcKit";

/** 종부세 합산배제 칸의 저장 상태. 유형 찾기 칸과 따로 저장한다 */
export const CRT_KEY = "semuin-calc-rental-crt-v1";
export const CRT_INITIAL: CrtInput = { year: 2026, ...NO_CRT };

const YES_NO: { value: YesNo; label: string }[] = [
  { value: "yes", label: "예" },
  { value: "no", label: "아니요" },
];

function Ask({ q, children }: { q: ReactNode; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 break-keep text-[13px] font-medium text-gray-600">{q}</p>
      {children}
    </div>
  );
}

/** 종부세에만 필요한 입력. 그 집의 유형에 필요한 칸만 보인다 */
export default function CrtExclusionFields({
  title,
  c,
  set,
  asks,
  build,
  hadHome,
  setHadHome,
  twoUnits,
}: {
  title: string;
  c: CrtInput;
  set: (p: Partial<CrtInput>) => void;
  asks: Set<CrtAsk>;
  build: boolean;
  /** 앞 칸에서 묻지 않았을 때만 여기서 묻는다 */
  hadHome: YesNo | null;
  setHadHome: (v: YesNo) => void;
  twoUnits: boolean;
}) {
  const yn = (k: "area149" | "adjNow" | "regBefore" | "unsold", label: string, q: ReactNode, hint?: ReactNode) => (
    <Ask q={q}>
      <Segmented ariaLabel={label} value={c[k]} onChange={(v) => set({ [k]: v })} options={YES_NO} />
      {hint}
    </Ask>
  );
  return (
    <Card title={title}>
      <div data-crt-asks className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="과세연도" hint="6.1. 현재 상태로 봐요">
            <Select ariaLabel="과세연도" value={String(c.year)} onChange={(v) => set({ year: Number(v) })} options={CRT_YEARS.map((y) => ({ value: String(y), label: `${y}년` }))} />
          </Field>
          <div>
            <span className="mb-1 block text-[13px] font-medium text-gray-600">소유자</span>
            <Segmented ariaLabel="소유자" value={c.owner} onChange={(v) => set({ owner: v })} options={[{ value: "person", label: "개인" }, { value: "corp", label: "법인" }]} />
          </div>
        </div>
        <Ask q={`${c.year}.6.1.에 세입자가 있었나요?`}>
          <Segmented
            ariaLabel="6.1. 임대 상태"
            value={c.status === "never" && !build ? "empty" : c.status}
            onChange={(v) => set({ status: v })}
            options={[{ value: "rented", label: "임대 중" }, { value: "empty", label: "비어 있음" }, ...(build ? [{ value: "never" as const, label: "첫 임대 전" }] : [])]}
          />
        </Ask>
        {asks.has("vacatedAt") && (
          <Field label="세입자가 나간 날">
            <DateInput ariaLabel="세입자가 나간 날" value={c.vacatedAt} onChange={(v) => set({ vacatedAt: v })} />
          </Field>
        )}
        {asks.has("units") && (
          <Ask q={build ? "같은 시·도에서 임대한 집은 몇 호인가요?" : "임대한 집은 몇 호인가요?"}>
            <Segmented ariaLabel="임대한 집 수(종부세)" value={c.units || (twoUnits ? "2" : "1")} onChange={(v) => set({ units: v })} options={[{ value: "1", label: "1호" }, { value: "2", label: "2~29호" }, { value: "30", label: "30호 이상" }]} />
          </Ask>
        )}
        {(asks.has("big") || asks.has("publicSupport")) && (
          <div className="flex flex-wrap gap-2">
            {asks.has("big") && (
              <Chip on={c.units === "30"} onClick={() => set({ units: c.units === "30" ? "" : "30" })}>
                30호 이상 임대
              </Chip>
            )}
            {asks.has("publicSupport") && (
              <Chip on={c.publicSupport} onClick={() => set({ publicSupport: !c.publicSupport })}>
                공공지원민간임대
              </Chip>
            )}
          </div>
        )}
        {asks.has("area149") && yn("area149", "전용 149㎡ 이하", "전용면적이 149㎡ 이하인가요?")}
        {asks.has("regBefore") && yn("regBefore", "보존등기 전 등록", "소유권보존등기 전에 임대사업자 등록을 했나요?")}
        {asks.has("firstPrice") && (
          <Field label={c.status === "never" ? "그해 6.1. 공시가격" : "처음 신고하는 해 6.1. 공시가격"} hint={c.status === "never" ? undefined : "합산배제를 처음 신고했거나 신고할 해"}>
            <MoneyInput ariaLabel="합산배제 신고 기준 공시가격" value={c.firstPrice} onChange={(v) => set({ firstPrice: v })} />
          </Field>
        )}
        {asks.has("price2005") && (
          <Field label="2005.6.1. 공시가격">
            <MoneyInput ariaLabel="2005년 공시가격" value={c.price2005} onChange={(v) => set({ price2005: v })} />
          </Field>
        )}
        {asks.has("unsold") && yn("unsold", "지방 미분양 5호 이상", "2008.6.10.까지 미분양이던 집을 5호 이상 임대하고 시·군·구 확인서가 있나요?")}
        {asks.has("raisedAt") && (
          <Field label="5% 넘게 올린 계약일" hint="여러 번이면 가장 최근 계약일">
            <DateInput ariaLabel="5% 넘게 올린 계약일" value={c.raisedAt} onChange={(v) => set({ raisedAt: v })} />
          </Field>
        )}
        {hadHome !== null && asks.has("hadHome") && (
          <Ask q="취득(계약)할 때 세대에 다른 집이 있었나요?">
            <Segmented ariaLabel="취득할 때 다른 집(종부세)" value={hadHome} onChange={setHadHome} options={YES_NO} />
          </Ask>
        )}
        {asks.has("adjNow") &&
          yn(
            "adjNow",
            "6.1. 현재 조정대상지역",
            `${c.year}.6.1.에 조정대상지역이었나요?`,
            <Link href="/realty" className="mt-1 inline-block text-xs text-gray-500 underline decoration-gray-300 underline-offset-2 hover:text-brand-700 print:hidden">
              부동산 정보에서 주소와 날짜로 확인하기
            </Link>,
          )}
        {asks.has("noticeAt") && (
          <Field label="조정대상지역 지정 공고일" hint="해제됐다가 다시 지정됐으면 나중 공고일">
            <DateInput ariaLabel="조정대상지역 지정 공고일" value={c.noticeAt} onChange={(v) => set({ noticeAt: v })} />
          </Field>
        )}
        {asks.has("noticeAt") && c.owner === "person" && (
          <Chip on={c.inherited} onClick={() => set({ inherited: !c.inherited })}>
            상속·재건축으로 취득
          </Chip>
        )}
      </div>
    </Card>
  );
}
