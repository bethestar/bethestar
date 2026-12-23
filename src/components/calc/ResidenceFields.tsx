"use client";

/** 거주기간 여러 번 넣기. 양도소득세 계산기와 양도소득세 시점별 비교계산기가 같이 쓴다 */
import { residenceOf, ymdText, type ResPeriod } from "@/lib/calc/capitalGains";
import { DateInput, Field } from "./CalcKit";

/** 거주기간 한 줄. 가장 늦게 시작한 기간의 to를 비우면 양도일까지 거주 */
export type Period = { from: string; to: string };
/** 첫 번째 기간은 resFrom·resTo, 두 번째부터 resMore */
type Value = { resFrom: string; resTo: string; resMore: Period[] };

const dot = (d: string) => d.replaceAll("-", ".");
const periodsOf = (v: Value): Period[] => [{ from: v.resFrom, to: v.resTo }, ...v.resMore];
const lastFromOf = (ps: Period[]) => ps.reduce((m, p) => (p.from > m ? p.from : m), "");

/** 계산에 넣는 기간. 끝난 날이 비면 양도일까지로 본다. 단, 뒤에 다시 들어와 산 기간이 있으면 그 전에 나간 날이 있어야 하므로 빼고 안내한다 */
export function usedPeriods(v: Value): ResPeriod[] {
  const ps = periodsOf(v);
  const lastFrom = lastFromOf(ps);
  return ps.filter((p) => p.from && (p.to || p.from === lastFrom)).map((p) => ({ from: p.from, to: p.to || null }));
}

export function ResidenceFields({ value, set, acq, sale }: { value: Value; set: (v: Value) => void; acq: string; sale: string }) {
  const periods = periodsOf(value);
  const lastFrom = lastFromOf(periods);
  const setPeriods = ([a, ...more]: Period[]) => set({ resFrom: a.from, resTo: a.to, resMore: more });
  const patchPeriod = (k: number, p: Partial<Period>) => setPeriods(periods.map((o, n) => (n === k ? { ...o, ...p } : o)));
  const needsEnd = (p: Period) => !p.to && p.from !== "" && p.from < lastFrom;
  const used = usedPeriods(value);
  const live = used.length && acq && sale ? residenceOf(used, acq, sale) : null;
  return (
    <>
      <div className="space-y-1">
        {periods.map((p, k) => {
          const nth = periods.length > 1 ? `${k + 1}번째 ` : "";
          return (
            <div key={k}>
              <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2">
                <Field label={`${nth}거주 시작일`}>
                  <DateInput ariaLabel={`${nth}거주 시작일`} value={p.from} onChange={(v) => patchPeriod(k, { from: v })} />
                </Field>
                <Field label="거주 끝난 날">
                  <DateInput ariaLabel={`${nth}거주 끝난 날`} value={p.to} onChange={(v) => patchPeriod(k, { to: v })} emptyDate={p.from === lastFrom ? sale : undefined} />
                </Field>
              </div>
              {periods.length > 1 && (
                <div className="flex justify-end text-xs print:hidden">
                  <button type="button" aria-label={`${nth}거주기간 빼기`} onClick={() => setPeriods(periods.filter((_, n) => n !== k))} className="py-1.5 text-gray-500 hover:text-gray-900 hover:underline">
                    빼기
                  </button>
                </div>
              )}
              {needsEnd(p) && <p className="text-xs text-amber-700">뒤에 다시 산 기간이 있어요. 이 기간에서 나간 날을 넣어야 합계에 들어갑니다.</p>}
              {p.from && p.to && p.to < p.from && <p className="text-xs text-amber-700">끝난 날이 시작일보다 앞섭니다.</p>}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => setPeriods([...periods, { from: "", to: "" }])}
        className="min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm font-medium text-gray-600 hover:border-gray-400 print:hidden"
      >
        + 거주기간 추가
      </button>
      {live && periods.length > 1 && (
        <p className="rounded-xl bg-gray-50 px-3 py-2 text-[13px] text-gray-600">
          거주 합계 <b className="tabular-nums text-gray-900">{ymdText(live)}</b> <span className="text-xs text-gray-400">({dot(sale)} 양도 기준)</span>
        </p>
      )}
      <p className="text-xs leading-relaxed text-gray-400">끝난 날을 비우면 양도일까지 산 것으로 봅니다. 여러 번 나눠 살았으면 기간을 추가하세요. 취득 전·양도 후 기간은 빼고, 겹친 날은 한 번만 셉니다.</p>
    </>
  );
}
