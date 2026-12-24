"use client";

import { useState } from "react";
import { MAX_STOCKS, blankItem, evaluateStock, parseStockPaste, type PriceResponse, type StockItem, type StockResult } from "@/lib/calc/listedStock";
import { Basis, Card, DateInput, Field, Notice } from "./CalcKit";
import { DailyPrices, PriceChart, QtyInput, STOCK_BASIS, STOCK_NOTES, StockConditions, StockNotices, StockPicker, StockSteps, wonText } from "./stockParts";
import { priceKey, searchStock } from "./useStock";

const btn = "min-h-10 rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50 disabled:text-gray-300";
const isBlank = (r: StockItem) => !r.code && !r.qty;
const nextId = (rows: StockItem[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;

export interface StockLine {
  item: StockItem;
  r: StockResult | null;
  /** 계산되지 않은 까닭 */
  why: string;
}
export function useStockLines(date: string, rows: StockItem[], got: Record<string, PriceResponse>) {
  const lines: StockLine[] = rows.map((item) => {
    if (!item.code) return { item, r: null, why: isBlank(item) ? "" : "종목을 골라 주세요" };
    if (!date) return { item, r: null, why: "평가기준일을 넣어 주세요" };
    const res = got[priceKey(item.code, date)];
    if (!res) return { item, r: null, why: "종가를 불러오는 중…" };
    if (!res.ok) return { item, r: null, why: res.message };
    const out = evaluateStock(date, item, res.series);
    return out.ok ? { item, r: out, why: out.avg.value === null ? "주식 수를 넣어 주세요" : "" } : { item, r: null, why: out.message };
  });
  const done = lines.filter((l): l is StockLine & { r: StockResult } => l.r !== null && l.r.avg.value !== null);
  return {
    lines,
    done,
    total: done.reduce((t, l) => t + l.r.avg.value!, BigInt(0)),
    left: lines.filter((l) => !isBlank(l.item)).length - done.length,
    failed: rows.some((r) => got[priceKey(r.code, date)]?.ok === false),
  };
}

/** 줄 옆에 붙는 표시. 합계를 믿기 전에 볼 것만 */
function marks({ item, r }: StockLine): { text: string; warn: boolean }[] {
  if (!r) return [];
  return [
    { on: r.premium > 0, text: "할증 20%", warn: false },
    { on: Boolean(r.period.before || r.period.after), text: "기간 줄임", warn: false },
    { on: Boolean(r.until), text: "잠정", warn: true },
    { on: item.halt !== "no", text: item.halt === "yes" ? "참고 값" : "정상 거래로 봄", warn: true },
    { on: r.jumps.length > 0, text: "기준가 바뀐 날 있음", warn: true },
    { on: r.idle.length > 0 && item.halt === "no", text: "거래 없는 날 있음", warn: true },
    { on: r.alts.some((a) => a.why !== "jump"), text: "다른 셈법 있음", warn: true },
    { on: r.low, text: "순자산 80% 규정", warn: true },
  ].filter((m) => m.on);
}

export default function ListedStockBatch({
  date,
  rows,
  lines: calc,
  onDate,
  onRows,
  retry,
}: {
  date: string;
  rows: StockItem[];
  lines: ReturnType<typeof useStockLines>;
  onDate: (d: string) => void;
  onRows: (r: StockItem[]) => void;
  retry: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const edit = (id: number, p: Partial<StockItem>) => onRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));

  /** 붙여 넣은 줄: 이름·코드가 하나로 정해지는 줄만 넣고, 나머지는 번호로 알린다 */
  const append = async (text: string) => {
    const { rows: pasted, bad } = parseStockPaste(text);
    if (!pasted.length) return setMsg("읽은 줄이 없어요. 종목 · 주식 수 · 최대주주등 순서인지 확인해 주세요.");
    const kept = rows.filter((r) => !isBlank(r));
    const room = pasted.slice(0, Math.max(0, MAX_STOCKS - kept.length));
    setBusy(true);
    setMsg(`${room.length}종목을 찾는 중이에요…`);
    const lost: string[] = [];
    let error = "";
    let id = nextId(kept);
    const add: StockItem[] = [];
    for (const p of room) {
      const r = await searchStock(p.query, date);
      const q = p.query.replace(/\s+/g, "").toUpperCase();
      const hit = r.ok ? r.hits.find((h) => h.code === q || h.name.replace(/\s+/g, "").toUpperCase() === q) : undefined;
      if (!r.ok && r.code !== "none") error = r.message;
      if (hit) add.push({ ...blankItem(id++), ...hit, qty: p.qty, major: p.major });
      else lost.push(p.query);
    }
    if (add.length) onRows([...kept, ...add]);
    setBusy(false);
    setMsg(
      [
        `${add.length}종목을 넣었어요.`,
        lost.length ? `찾지 못한 종목 ${lost.length}개: ${lost.slice(0, 5).join(", ")}${lost.length > 5 ? " 등" : ""}.` : "",
        error,
        bad.length ? `읽지 못한 줄 ${bad.length}개: ${bad.slice(0, 5).join(", ")}번째${bad.length > 5 ? " 등" : ""}.` : "",
        pasted.length > room.length ? `한 번에 ${MAX_STOCKS}종목까지라 ${pasted.length - room.length}줄은 뺐어요.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    if (add.length) setPasteOpen(false);
  };
  const upload = async (file: File) => {
    if (!/\.xlsx$/i.test(file.name)) return setMsg("xlsx 파일만 읽을 수 있어요. 엑셀에서 xlsx로 저장해 다시 올려 주세요.");
    if (file.size > 5_000_000) return setMsg("파일이 너무 커요(5MB까지).");
    try {
      const { readStockExcel } = await import("./stockExcel");
      await append(await readStockExcel(await file.arrayBuffer()));
    } catch {
      setMsg("파일을 읽지 못했어요. 암호가 걸렸거나 엑셀 파일이 아닌지 확인해 주세요.");
    }
  };
  const save = async (kind: "template" | "result") => {
    setBusy(true);
    try {
      const x = await import("./stockExcel");
      if (kind === "template") await x.saveStockTemplate();
      else await x.saveStockExcel(date, calc.done);
      setMsg(kind === "template" ? "서식을 채운 뒤 '엑셀 가져오기'로 올려 주세요." : `${calc.done.length}종목을 엑셀로 받았어요.${calc.left ? ` 계산되지 않은 ${calc.left}종목은 뺐어요.` : ""}`);
    } catch {
      setMsg("엑셀 파일을 만들지 못했어요. 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card>
        <div className="grid gap-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-start">
          <Field label="평가기준일" hint="상속개시일·증여일. 모든 종목에 적용">
            <DateInput ariaLabel="평가기준일" value={date} onChange={onDate} />
          </Field>
          <div className="min-w-0 sm:text-right">
            <p className="text-[13px] font-medium text-gray-600">평가액 합계 · {calc.done.length}종목</p>
            <p className="mt-1 break-all text-[30px] font-bold leading-tight tracking-tight tabular-nums text-gray-900 sm:text-[36px]">
              {calc.done.length ? wonText(calc.total) : "—"}
              {calc.done.length > 0 && <span className="ml-1 text-sm font-normal text-gray-500">원</span>}
            </p>
            {calc.left > 0 && <p className="text-xs text-amber-700">계산 안 된 {calc.left}종목은 빠졌어요</p>}
          </div>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
          <button type="button" onClick={() => save("template")} disabled={busy} className={btn}>
            기본 서식 받기
          </button>
          <button type="button" onClick={() => setPasteOpen((o) => !o)} aria-expanded={pasteOpen} className={btn}>
            엑셀 가져오기
          </button>
          <button type="button" onClick={() => save("result")} disabled={!calc.done.length || busy} className="min-h-10 rounded-xl bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800 disabled:bg-gray-300">
            결과 엑셀 받기
          </button>
          {calc.failed && (
            <button type="button" onClick={retry} className={btn}>
              종가 다시 조회
            </button>
          )}
          <span role="status" className="min-w-0 text-[13px] text-gray-600">
            {msg}
          </span>
        </div>
        {pasteOpen && (
          <div className="mb-4 grid gap-3 sm:grid-cols-[13rem_minmax(0,1fr)] print:hidden">
            <label className="relative flex min-h-16 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 text-center text-sm text-gray-700 focus-within:border-brand-500 hover:bg-gray-100">
              채운 파일 올리기
              <span className="mt-0.5 text-xs text-gray-500">xlsx, 종목 이름만 조회에 써요</span>
              <input
                type="file"
                accept=".xlsx"
                aria-label="채운 엑셀 파일 올리기"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void upload(f);
                }}
              />
            </label>
            <textarea
              aria-label="엑셀 붙여넣는 칸"
              rows={3}
              value=""
              disabled={busy}
              onChange={() => {}}
              onPaste={(e) => {
                e.preventDefault();
                void append(e.clipboardData.getData("text/plain"));
              }}
              placeholder="또는 종목 · 주식 수 · 최대주주등(예/아니오) 순서로 된 칸을 복사해 여기에 붙여 넣으세요"
              className="w-full rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>
        )}

        <ul className="divide-y divide-gray-100 border-y border-gray-100">
          {calc.lines.map((l, i) => {
            const { item, r, why } = l;
            const on = open === item.id;
            return (
              // data-benefit: 인쇄에서 종목 단위로만 안 쪼갠다(목록 카드가 통째로 밀려 첫 쪽이 비지 않게, globals.css)
              <li key={item.id} data-benefit="" className="py-3">
                <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-2 lg:grid-cols-[minmax(0,1fr)_8rem_8.5rem_10.5rem_7.5rem]">
                  <div className="col-span-2 lg:col-span-1">
                    <StockPicker label={`${i + 1}번째 종목`} item={item} date={date} onPick={(h) => edit(item.id, h ?? { code: "", name: "", market: "" })} />
                  </div>
                  <QtyInput label={`${i + 1}번째 주식 수`} value={item.qty} onChange={(v) => edit(item.id, { qty: v })} />
                  <p className="hidden text-right text-[13px] tabular-nums text-gray-600 lg:block">
                    <span className="block text-xs text-gray-500">1주당</span>
                    {r ? `${wonText(r.avg.unit)}원` : "—"}
                  </p>
                  <p className="break-all text-right font-semibold tabular-nums text-gray-900">
                    <span className="hidden text-xs font-normal text-gray-500 lg:block">평가액</span>
                    {r && r.avg.value !== null ? `${wonText(r.avg.value)}원` : "—"}
                    {r && <span className="block text-xs font-normal text-gray-500 lg:hidden">1주당 {wonText(r.avg.unit)}원</span>}
                  </p>
                  <div className="col-span-2 flex items-center justify-end gap-1 lg:col-span-1 print:hidden">
                    <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : item.id)} className="min-h-10 rounded-lg px-2.5 text-[13px] text-brand-700 hover:bg-brand-50">
                      {on ? "접기" : "조건·과정"}
                    </button>
                    <button
                      type="button"
                      aria-label={`${i + 1}번째 종목 지우기`}
                      onClick={() => onRows(rows.length > 1 ? rows.filter((x) => x.id !== item.id) : [blankItem(1)])}
                      className="h-10 w-9 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    >
                      ×
                    </button>
                  </div>
                </div>
                {(why || marks(l).length > 0) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    {r && <span className="text-gray-500">{r.avg.n}거래일 평균</span>}
                    {marks(l).map((m) => (
                      <span key={m.text} className={`rounded-md px-1.5 py-0.5 ${m.warn ? "bg-amber-50 text-amber-800" : "bg-gray-100 text-gray-600"}`}>
                        {m.text}
                      </span>
                    ))}
                    {why && <span className="text-amber-700">{why}</span>}
                  </div>
                )}
                {on && (
                  <div className="mt-3 grid items-start gap-5 rounded-xl bg-gray-50/70 p-3 sm:p-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                    <StockConditions item={item} onChange={(p) => edit(item.id, p)} />
                    {r ? (
                      <div className="min-w-0 space-y-3">
                        <PriceChart r={r} />
                        <StockNotices r={r} date={date} item={item} onJump={(d) => edit(item.id, { events: [{ kind: "rights", date: d }] })} />
                        <StockSteps r={r} item={item} />
                        <DailyPrices rows={r.used} base={r.day.base} />
                      </div>
                    ) : (
                      <Notice>{why || "종목과 평가기준일을 넣으면 계산 과정이 나와요."}</Notice>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          disabled={rows.length >= MAX_STOCKS}
          onClick={() => onRows([...rows, blankItem(nextId(rows))])}
          className="mt-3 min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm text-gray-600 hover:bg-gray-50 disabled:text-gray-300 print:hidden"
        >
          + 종목 추가
        </button>
      </Card>
      <Basis items={STOCK_BASIS} notes={STOCK_NOTES} />
    </>
  );
}
