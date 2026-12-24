"use client";

import { useState, type ClipboardEvent } from "react";
import { FX_COMMON_BASIS, MAX_ROWS, commaNum, defaultUnit, fmtDate, fxUse, isAmount, parsePaste, rateOf, toKrw, typeNum, type FxRow, type FxUseId } from "@/lib/calc/fx";
import { Basis, Card, DateInput, Field, Notice, Select, useSavedState } from "./CalcKit";
import { CUR_OPTIONS, FX_NOTES, USE_OPTIONS } from "./fxShared";
import { useFxRates } from "./useFxRates";

const blank = (id: number, cur = "USD"): FxRow => ({ id, memo: "", date: "", cur, amount: "", manual: "" });
const INITIAL = { use: "overseas" as FxUseId, rows: [blank(1), blank(2), blank(3)] };
const nextId = (rows: FxRow[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
const isBlank = (r: FxRow) => !r.date && !r.amount && !r.memo && !r.manual;

const cellBox = "w-full min-w-0 rounded-xl border border-gray-300 bg-white px-2.5 py-2.5 text-[15px] text-gray-900 tabular-nums outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const btn = "min-h-10 rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50";

/** 여러 건 환산(PC). 엑셀에서 붙여 넣고, 계산 결과를 엑셀로 받는다. 넣은 값은 브라우저에만 저장된다. */
export default function FxBatch() {
  const [s, set] = useSavedState("semuin-calc-fx-rows-v1", INITIAL);
  const [msg, setMsg] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [undo, setUndo] = useState<FxRow[] | null>(null);
  const [saving, setSaving] = useState(false);
  const { got, retry } = useFxRates(s.rows.map((r) => r.date));
  const use = fxUse(s.use);

  const lines = s.rows.map((r) => {
    const day = r.date ? got[r.date] : undefined;
    const official = day?.ok ? rateOf(day.rates, r.cur) : undefined;
    const unit = official?.unit ?? defaultUnit(r.cur);
    const manual = isAmount(r.manual);
    const rate = manual ? r.manual : official?.rate;
    const krw = r.date && rate ? toKrw(r.amount, rate, unit) : null;
    const applied = !manual && day?.ok ? day.applied : "";
    let state = "";
    let bad = false;
    if (manual) state = "직접 넣은 환율";
    else if (r.date && !day) state = "불러오는 중…";
    else if (day && !day.ok) [state, bad] = [day.message, true];
    else if (day?.ok && !official) [state, bad] = [`${r.cur} 자료 없음, 직접 입력`, true];
    else if (day?.ok && day.gap) [state, bad] = [`고시 없음, 직전 고시일 ${fmtDate(applied)}`, true];
    else if (applied && applied !== r.date) state = `직전 고시일 ${fmtDate(applied)}`;
    return { r, unit, rate, bok: !manual && official?.src === "bok", manual, krw, applied, state, bad };
  });
  const done = lines.filter((l) => l.krw !== null);
  const total = done.reduce((t, l) => t + l.krw!, BigInt(0));
  const pending = s.rows.filter((r) => !isBlank(r)).length - done.length;
  const failed = lines.some((l) => l.r.date && got[l.r.date] && !got[l.r.date].ok);

  const edit = (id: number, p: Partial<FxRow>) => set({ rows: s.rows.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const append = (text: string) => {
    const { rows, bad } = parsePaste(text);
    const kept = s.rows.filter((r) => !isBlank(r));
    const start = nextId(kept);
    const room = rows.slice(0, Math.max(0, MAX_ROWS - kept.length));
    if (room.length) set({ rows: [...kept, ...room.map((r, i) => ({ ...r, id: start + i }))] });
    setMsg(
      [
        `${room.length}줄을 넣었어요.`,
        bad.length ? `읽지 못한 줄 ${bad.length}개: ${bad.slice(0, 5).join(", ")}번째${bad.length > 5 ? " 등" : ""}(날짜·통화·금액 순서인지 확인해 주세요).` : "",
        rows.length > room.length ? `한 번에 ${MAX_ROWS}줄까지라 ${rows.length - room.length}줄은 뺐어요.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    return room.length > 0;
  };
  // 표 안 어느 칸에 붙여도 여러 칸짜리면 줄로 넣는다
  const onPaste = (e: ClipboardEvent) => {
    const t = e.clipboardData.getData("text/plain");
    if (!t.includes("\t")) return;
    e.preventDefault();
    append(t);
  };

  const download = async () => {
    setSaving(true);
    try {
      const { saveFxExcel } = await import("./fxExcel");
      await saveFxExcel(
        use,
        done.map((l) => ({ memo: l.r.memo, date: l.r.date, cur: l.r.cur, amount: l.r.amount, unit: l.unit, rate: l.rate!, applied: l.applied, manual: l.manual, bok: l.bok, krw: l.krw! })),
      );
      setMsg(`${done.length}줄을 엑셀로 받았어요.${pending > 0 ? ` 계산되지 않은 ${pending}줄은 뺐어요.` : ""}`);
    } catch {
      setMsg("엑셀 파일을 만들지 못했어요. 다시 눌러 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const template = async () => {
    try {
      const { saveFxTemplate } = await import("./fxExcel");
      await saveFxTemplate();
      setMsg("서식을 채운 뒤 '엑셀 가져오기'로 올려 주세요.");
    } catch {
      setMsg("서식 파일을 만들지 못했어요. 다시 눌러 주세요.");
    }
  };
  const upload = async (file: File) => {
    if (!/\.xlsx$/i.test(file.name)) return setMsg("xlsx 파일만 읽을 수 있어요. 엑셀에서 xlsx로 저장해 다시 올려 주세요.");
    if (file.size > 5_000_000) return setMsg("파일이 너무 커요(5MB까지). 입력 시트만 남겨 다시 올려 주세요.");
    try {
      const { readFxExcel } = await import("./fxExcel");
      const text = await readFxExcel(await file.arrayBuffer());
      if (!text.split("\n").some((l, i) => i > 0 && l.trim())) return setMsg("파일의 첫 시트에 내용이 없어요. 날짜·통화·금액을 채웠는지 확인해 주세요.");
      setUndo(null);
      if (append(text)) setPasteOpen(false);
    } catch {
      setMsg("파일을 읽지 못했어요. 암호가 걸렸거나 엑셀 파일이 아닌지 확인해 주세요.");
    }
  };

  return (
    <>
      <Card>
        <div className="grid grid-cols-[minmax(0,20rem)_minmax(0,1fr)] items-end gap-5">
          <Field label="용도">
            <Select ariaLabel="용도" value={s.use} onChange={(v) => set({ use: v })} options={USE_OPTIONS} />
          </Field>
          <p className="pb-2.5 text-[13px] leading-relaxed text-gray-600">
            기준일: <b className="text-gray-900">{use.dateLabel}</b>. {use.dateHint}
          </p>
        </div>
        {use.note && (
          <div className="mt-3">
            <Notice>{use.note}</Notice>
          </div>
        )}
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
          <button type="button" onClick={template} className={btn}>
            기본 서식 받기
          </button>
          <button type="button" onClick={() => setPasteOpen((o) => !o)} aria-expanded={pasteOpen} className={btn}>
            엑셀 가져오기
          </button>
          <button type="button" onClick={download} disabled={!done.length || saving} className="min-h-10 rounded-xl bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800 disabled:bg-gray-300">
            {saving ? "만드는 중…" : "결과 엑셀 받기"}
          </button>
          {failed && (
            <button type="button" onClick={retry} className={btn}>
              환율 다시 조회
            </button>
          )}
          <span role="status" className="min-w-0 text-[13px] text-gray-600">
            {msg || (done.length ? "" : "날짜와 금액을 넣으면 결과를 받을 수 있어요.")}
          </span>
          <button
            type="button"
            onClick={() => {
              if (undo) {
                set({ rows: undo });
                setUndo(null);
                setMsg("");
              } else {
                setUndo(s.rows);
                set({ rows: INITIAL.rows });
                setMsg("모두 지웠어요.");
              }
            }}
            className="ml-auto min-h-10 px-2 text-sm text-gray-500 underline-offset-2 hover:underline"
          >
            {undo ? "지운 것 되돌리기" : "모두 지우기"}
          </button>
        </div>
        {pasteOpen && (
          <div className="mb-4 grid grid-cols-[13rem_minmax(0,1fr)] gap-3 print:hidden">
            <label className="relative flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 text-center text-sm text-gray-700 focus-within:border-brand-500 hover:bg-gray-100">
              채운 파일 올리기
              <span className="mt-0.5 text-xs text-gray-500">xlsx, 서버로 보내지 않아요</span>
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
              onChange={() => {}}
              onPaste={(e) => {
                e.preventDefault();
                setUndo(null);
                if (append(e.clipboardData.getData("text/plain"))) setPasteOpen(false);
              }}
              placeholder="또는 날짜 · 통화 · 금액 · 메모(선택) 순서로 된 칸을 복사해 여기에 붙여 넣으세요"
              className="w-full rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>
        )}
        <table className="w-full table-fixed text-sm" onPaste={onPaste}>
          <colgroup>
            <col className="w-[15%]" />
            <col className="w-[17%]" />
            <col className="w-[17%]" />
            <col className="w-[16%]" />
            <col className="w-[17%]" />
            <col className="w-[14%]" />
            <col className="w-[4%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-gray-200 text-left text-[13px] text-gray-500">
              <th className="px-1 pb-2 font-medium">메모</th>
              <th className="px-1 pb-2 font-medium">기준일</th>
              <th className="px-1 pb-2 font-medium">통화</th>
              <th className="px-1 pb-2 text-right font-medium">외화 금액</th>
              <th className="px-1 pb-2 text-right font-medium">적용 환율</th>
              <th className="px-1 pb-2 text-right font-medium">원화 금액</th>
              <th className="print:hidden">
                <span className="sr-only">지우기</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map(({ r, rate, unit, krw, state, bad }, i) => (
              <tr key={r.id} className="border-b border-gray-100 align-top">
                <td className="px-1 py-2">
                  <input aria-label={`${i + 1}번째 줄 메모`} placeholder="예: 취득" maxLength={60} className={cellBox} value={r.memo} onChange={(e) => edit(r.id, { memo: e.target.value })} />
                </td>
                <td className="px-1 py-2">
                  <DateInput ariaLabel={`${i + 1}번째 줄 기준일`} value={r.date} onChange={(v) => edit(r.id, { date: v, manual: "" })} />
                </td>
                <td className="px-1 py-2">
                  <Select ariaLabel={`${i + 1}번째 줄 통화`} value={r.cur} onChange={(v) => edit(r.id, { cur: v, manual: "" })} options={CUR_OPTIONS} />
                </td>
                <td className="px-1 py-2">
                  <input inputMode="decimal" aria-label={`${i + 1}번째 줄 외화 금액`} placeholder="0" className={`${cellBox} text-right`} value={commaNum(r.amount)} onChange={(e) => edit(r.id, { amount: typeNum(e.target.value, 6) })} />
                </td>
                <td className="px-1 py-2">
                  <input
                    inputMode="decimal"
                    aria-label={`${i + 1}번째 줄 적용 환율`}
                    placeholder="자동"
                    className={`${cellBox} text-right`}
                    value={commaNum(r.manual || rate || "")}
                    onChange={(e) => edit(r.id, { manual: typeNum(e.target.value, 6) })}
                  />
                  {(state || unit !== 1) && (
                    <p className={`mt-1 break-keep text-right text-xs ${bad ? "text-amber-700" : "text-gray-400"}`}>{[unit === 1 ? "" : `${unit}${r.cur}당`, state].filter(Boolean).join(" · ")}</p>
                  )}
                </td>
                <td className="break-all px-1 py-5 text-right font-semibold tabular-nums text-gray-900">{krw === null ? "" : krw.toLocaleString("ko-KR")}</td>
                <td className="py-2 text-center print:hidden">
                  <button
                    type="button"
                    aria-label={`${i + 1}번째 줄 지우기`}
                    onClick={() => set({ rows: s.rows.length > 1 ? s.rows.filter((x) => x.id !== r.id) : [blank(1)] })}
                    className="h-11 w-8 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="text-[15px]">
              <td colSpan={5} className="px-1 pt-3 text-gray-600">
                합계 <span className="text-[13px] text-gray-400">계산된 {done.length}줄{pending > 0 ? `, 계산 안 된 ${pending}줄은 빠짐` : ""}</span>
              </td>
              <td className="break-all px-1 pt-3 text-right font-bold tabular-nums text-gray-900">{total.toLocaleString("ko-KR")}</td>
              <td className="print:hidden" />
            </tr>
          </tfoot>
        </table>
        <button
          type="button"
          disabled={s.rows.length >= MAX_ROWS}
          onClick={() => set({ rows: [...s.rows, blank(nextId(s.rows), s.rows.at(-1)?.cur)] })}
          className="mt-3 min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm text-gray-600 hover:bg-gray-50 disabled:text-gray-300 print:hidden"
        >
          + 줄 추가
        </button>
      </Card>
      <Basis items={[...use.basis, ...FX_COMMON_BASIS]} notes={FX_NOTES} />
    </>
  );
}
