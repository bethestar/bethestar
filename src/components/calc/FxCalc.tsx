"use client";

import { useState } from "react";
import { FX_COMMON_BASIS, commaNum, defaultUnit, fmtDate, fxUse, isAmount, rateOf, toKrw, typeNum, type FxUseId } from "@/lib/calc/fx";
import { Basis, CalcPage, Card, DateInput, Field, Notice, ResultTools, Select, Steps, useSavedState } from "./CalcKit";
import FxBatch from "./FxBatch";
import { CUR_OPTIONS, FX_NOTES, USE_OPTIONS, rateSource } from "./fxShared";
import { useFxRates } from "./useFxRates";

const INITIAL = { use: "vat" as FxUseId, date: "", cur: "USD", amount: "", manual: "" };

const numBox =
  "w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-right text-[15px] text-gray-900 tabular-nums outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";


export default function FxCalc() {
  const [batch, setBatch] = useState(false);
  const [s, set, reset] = useSavedState("semuin-calc-fx-v1", INITIAL);
  const { got, retry } = useFxRates(batch || !s.date ? [] : [s.date]);
  const use = fxUse(s.use);
  const day = s.date ? got[s.date] : undefined;
  const official = day?.ok ? rateOf(day.rates, s.cur) : undefined;
  // 직접 넣은 환율도 고시단위(엔·루피아는 100)로 받는다
  const unit = official?.unit ?? defaultUnit(s.cur);
  const manual = isAmount(s.manual);
  const rate = manual ? s.manual : official?.rate;
  const krw = rate ? toKrw(s.amount, rate, unit) : null;
  const unitText = `${unit === 1 ? "" : unit}${s.cur}`;
  const applied = day?.ok ? day.applied : "";
  const moved = !manual && applied !== "" && applied !== s.date;
  const krwText = krw === null ? "" : krw.toLocaleString("ko-KR");
  const source = manual ? "직접 넣은 환율" : applied ? `${fmtDate(applied)} 고시, ${rateSource(official)}` : "";

  const copyText = () =>
    [
      `외화 환산 (${use.label})`,
      [use.dateLabel, s.date].join("\t"),
      ["외화 금액", `${commaNum(s.amount)} ${s.cur}`].join("\t"),
      ["적용 환율", `${commaNum(rate ?? "")}원 / ${unitText}`].join("\t"),
      ["환율 출처", source].join("\t"),
      ["원화 환산액", krw === null ? "" : krw.toString()].join("\t"),
    ].join("\n");

  const inputs = (
    <Card title="무엇을 환산하나요">
      <div className="space-y-3">
        <Field label="용도">
          <Select ariaLabel="용도" value={s.use} onChange={(v) => set({ use: v })} options={USE_OPTIONS} />
        </Field>
        <Field label={use.dateLabel} hint={use.dateHint}>
          <DateInput ariaLabel={use.dateLabel} value={s.date} onChange={(v) => set({ date: v, manual: "" })} />
        </Field>
        <div className="grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)] gap-3">
          <Field label="통화">
            <Select ariaLabel="통화" value={s.cur} onChange={(v) => set({ cur: v, manual: "" })} options={CUR_OPTIONS} />
          </Field>
          <Field label="외화 금액">
            <input inputMode="decimal" aria-label="외화 금액" placeholder="0" className={numBox} value={commaNum(s.amount)} onChange={(e) => set({ amount: typeNum(e.target.value, 6) })} />
          </Field>
        </div>
        <Field label={`환율 직접 넣기 (선택, ${unitText}당 원)`} hint="비워 두면 고시 환율을 써요">
          <input
            inputMode="decimal"
            aria-label="환율 직접 넣기"
            placeholder={official ? commaNum(official.rate) : "고시 환율"}
            className={numBox}
            value={commaNum(s.manual)}
            onChange={(e) => set({ manual: typeNum(e.target.value, 6) })}
          />
        </Field>
      </div>
    </Card>
  );

  const result = (
    <>
      <Card title="원화 환산액">
        {krw !== null ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="min-w-0 break-all text-[34px] font-bold leading-none tracking-tight tabular-nums text-gray-900 sm:text-[40px]">{krwText}</span>
              <span className="text-sm text-gray-500">원</span>
            </div>
            <p className="mt-2.5 text-sm text-gray-600">
              적용 환율 <b className="tabular-nums text-gray-900">{commaNum(rate!)}원</b> / {unitText}
              <span className="mt-0.5 block text-xs text-gray-400">{source}</span>
            </p>
          </>
        ) : rate ? (
          <p className="text-sm text-gray-600">
            <b className="tabular-nums text-gray-900">{commaNum(rate)}원</b> / {unitText}
            <span className="mt-0.5 block text-xs text-gray-400">{source}. 외화 금액을 넣으면 환산해 드려요.</span>
          </p>
        ) : !s.date ? (
          <p className="text-sm text-gray-500">{use.dateLabel}과 외화 금액을 넣으면 그날 환율로 환산해요.</p>
        ) : !day ? (
          <p className="text-sm text-gray-500">환율을 불러오는 중이에요…</p>
        ) : day.ok ? (
          <Notice tone="warn">{s.cur}는 이 날짜에 고시된 환율이 없어 자동으로 환산하지 못했어요. 적용할 환율이 있으면 환율 칸에 넣으면 바로 계산해요.</Notice>
        ) : (
          <Notice tone="warn">
            {day.message}
            {day.code !== "future" && day.code !== "none" && (
              <button type="button" onClick={retry} className="ml-1.5 font-medium underline underline-offset-2">
                다시 조회
              </button>
            )}
          </Notice>
        )}
        <div className="mt-3 space-y-2 empty:hidden">
          {moved && (
            <Notice>
              {fmtDate(s.date)}은 고시된 환율이 없어 직전 고시일 <b>{fmtDate(applied)}</b> 환율을 썼어요.
            </Notice>
          )}
          {!manual && day?.ok && day.gap && <Notice tone="warn">기준일이 공휴일 자료에는 없는 날인데 고시된 환율이 없어요. 직전 고시일인 {fmtDate(applied)} 환율로 계산했어요.</Notice>}
          {use.note && <Notice>{use.note}</Notice>}
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>
      {krw !== null && (
        <Card title="계산 과정">
          <Steps
            items={[
              s.date ? `${use.dateLabel} ${fmtDate(s.date)}${moved ? ` → 직전 고시일 ${fmtDate(applied)}` : ""}` : `${use.dateLabel}: 넣지 않음`,
              `${commaNum(s.amount)} ${s.cur} × ${commaNum(rate!)}원${unit === 1 ? "" : ` ÷ ${unit}`} = ${krwText}원 (원 미만 버림)`,
            ]}
          />
        </Card>
      )}
      <Basis items={[...use.basis, ...FX_COMMON_BASIS]} notes={FX_NOTES} />
    </>
  );

  const tab = (on: boolean) => `min-h-10 border-b-2 px-4 text-[15px] ${on ? "border-gray-900 font-semibold text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800"}`;

  return (
    <CalcPage
      title="외화 환산"
      lead="용도를 고르면 어느 날 환율을 쓰는지 알려 주고, 그날의 매매기준율로 원화 금액을 계산해요."
      asOf="2026년 12월 23일 현행 법령 기준"
      tabs={
        <div role="tablist" aria-label="환산 방법" className="mt-5 hidden border-b border-gray-200 lg:flex print:hidden">
          <button type="button" role="tab" aria-selected={!batch} onClick={() => setBatch(false)} className={tab(!batch)}>
            한 건
          </button>
          <button type="button" role="tab" aria-selected={batch} onClick={() => setBatch(true)} className={tab(batch)}>
            여러 건·엑셀
          </button>
        </div>
      }
      full={batch ? <FxBatch /> : undefined}
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          <b className="text-lg tabular-nums text-gray-900">{krw === null ? "—" : `${krwText}원`}</b>
          {rate && <span className="ml-1.5 text-xs text-gray-400">{commaNum(rate)}원</span>}
        </p>
      }
    />
  );
}
