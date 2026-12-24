"use client";

import { useState } from "react";
import { blankItem, evaluateStock, dayText, type StockItem } from "@/lib/calc/listedStock";
import { Basis, CalcPage, Card, DateInput, Field, Notice, ResultTools, useSavedState } from "./CalcKit";
import ListedStockBatch, { useStockLines } from "./ListedStockBatch";
import { DailyPrices, PriceChart, QtyInput, STOCK_BASIS, STOCK_NOTES, StockConditions, StockNotices, StockPicker, StockSteps, okOf, stockCopy, wonText } from "./stockParts";
import { priceKey, useStockPrices } from "./useStock";

const INITIAL = { date: "", one: blankItem(0), rows: [blankItem(1), blankItem(2)] };

export default function ListedStockCalc() {
  const [batch, setBatch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [s, set, reset] = useSavedState("semuin-calc-listed-stock-v1", INITIAL);
  const { got, retry } = useStockPrices(batch ? s.rows.map((r) => priceKey(r.code, s.date)) : [priceKey(s.one.code, s.date)]);
  const item = s.one;
  const edit = (p: Partial<StockItem>) => set({ one: { ...item, ...p } });
  const res = got[priceKey(item.code, s.date)];
  const out = res?.ok ? evaluateStock(s.date, item, res.series) : undefined;
  const r = okOf(out);
  const lines = useStockLines(s.date, s.rows, got);

  const download = async () => {
    if (!r) return;
    setSaving(true);
    setMsg("");
    try {
      const { saveStockExcel } = await import("./stockExcel");
      await saveStockExcel(s.date, [{ item, r }]);
    } catch {
      setMsg("엑셀 파일을 만들지 못했어요. 다시 눌러 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const inputs = (
    <>
      <Card title="무엇을 평가하나요">
        <div className="space-y-3">
          <div>
            <span className="mb-1 block text-[13px] font-medium text-gray-600">종목</span>
            <StockPicker item={item} date={s.date} onPick={(h) => edit(h ?? { code: "", name: "", market: "" })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="평가기준일" hint="상속개시일 또는 증여일">
              <DateInput ariaLabel="평가기준일" value={s.date} onChange={(v) => set({ date: v })} />
            </Field>
            <Field label="주식 수">
              <QtyInput value={item.qty} onChange={(v) => edit({ qty: v })} />
            </Field>
          </div>
        </div>
      </Card>
      <Card title="해당하면 바꿔 주세요">
        <StockConditions item={item} onChange={edit} />
      </Card>
    </>
  );

  const result = (
    <>
      <Card title={item.halt === "yes" ? "참고 평가액" : r && r.jumps.length > 0 ? "평가액(권리락 반영 전)" : r && r.idle.length > 0 && item.halt === "no" ? "평가액(거래 없는 날 있음)" : r?.until ? "평가액(잠정)" : "평가액"}>
        {r ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="min-w-0 break-all text-[34px] font-bold leading-none tracking-tight tabular-nums text-gray-900 sm:text-[40px]">{wonText(r.avg.value ?? r.avg.unit)}</span>
              <span className="text-sm text-gray-500">{r.avg.value === null ? "원 (1주당)" : "원"}</span>
            </div>
            <p className="mt-2.5 text-sm text-gray-600">
              1주당 가액 <b className="tabular-nums text-gray-900">{wonText(r.avg.unit)}원</b>
              <span className="mt-0.5 block text-xs tabular-nums text-gray-500">
                {dayText(r.avg.from)} ~ {dayText(r.avg.to)}, {r.avg.n}거래일
              </span>
            </p>
            <div className="mt-4">
              <PriceChart r={r} />
            </div>
            <StockNotices r={r} date={s.date} item={item} onJump={(d) => edit({ events: [{ kind: "rights", date: d }] })} />
            <div className="mt-3 border-t border-gray-100">
              <StockSteps r={r} item={item} />
            </div>
          </>
        ) : !item.code || !s.date ? (
          <p className="text-sm text-gray-500">종목과 평가기준일을 넣으면 앞뒤 2개월 종가 평균으로 계산해요.</p>
        ) : !res ? (
          <p className="text-sm text-gray-500">종가를 불러오는 중이에요…</p>
        ) : (
          <Notice tone="warn">
            {res.ok ? out && !out.ok && out.message : res.message}
            {!res.ok && res.code !== "future" && res.code !== "early" && (
              <button type="button" onClick={retry} className="ml-1.5 font-medium underline underline-offset-2">
                다시 조회
              </button>
            )}
          </Notice>
        )}
        <div className="mt-4 space-y-2 border-t border-gray-100 pt-4 print:hidden">
          {r && (
            <button type="button" onClick={download} disabled={saving} className="min-h-10 rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50 disabled:text-gray-300">
              {saving ? "만드는 중…" : "엑셀 내려받기"}
            </button>
          )}
          {msg && (
            <p role="status" className="text-[13px] text-gray-600">
              {msg}
            </p>
          )}
          <ResultTools copyText={() => (r ? stockCopy(s.date, item, r) : "")} onReset={reset} />
        </div>
      </Card>
      {r && <DailyPrices rows={r.used} base={r.day.base} />}
      <Basis items={STOCK_BASIS} notes={STOCK_NOTES} />
    </>
  );

  const tab = (on: boolean) => `min-h-11 border-b-2 px-4 text-[15px] ${on ? "border-gray-900 font-semibold text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800"}`;
  const bar = batch ? (lines.done.length ? wonText(lines.total) : null) : r?.avg.value != null ? wonText(r.avg.value) : null;

  return (
    <CalcPage
      title="상장주식 평가"
      lead="종목과 평가기준일을 넣으면 앞뒤 2개월 종가 평균으로 상속·증여 주식의 평가액을 계산해요."
      asOf="2026년 12월 24일 현행 법령 기준"
      tabs={
        <div role="tablist" aria-label="평가 방법" className="mt-5 flex border-b border-gray-200 print:hidden">
          <button type="button" role="tab" aria-selected={!batch} onClick={() => setBatch(false)} className={tab(!batch)}>
            한 종목
          </button>
          <button type="button" role="tab" aria-selected={batch} onClick={() => setBatch(true)} className={tab(batch)}>
            여러 종목·엑셀
          </button>
        </div>
      }
      full={batch ? <ListedStockBatch date={s.date} rows={s.rows} lines={lines} onDate={(date) => set({ date })} onRows={(rows) => set({ rows })} retry={retry} /> : undefined}
      fullOnPhone
      inputs={inputs}
      result={result}
      mobileBar={
        // 가운데의 "맨 위로" 단추에 가리지 않게 두 줄로 왼쪽에 둔다
        <p className="truncate leading-tight text-gray-600">
          <b className={`${(bar?.length ?? 0) > 11 ? "text-sm" : "text-lg"} leading-tight tabular-nums text-gray-900`}>{bar === null ? "—" : `${bar}원`}</b>
          {batch && lines.done.length > 0 && <span className="block text-xs text-gray-500">{lines.done.length}종목 합계</span>}
          {!batch && r && <span className="block text-xs tabular-nums text-gray-500">1주당 {wonText(r.avg.unit)}원</span>}
        </p>
      }
    />
  );
}
