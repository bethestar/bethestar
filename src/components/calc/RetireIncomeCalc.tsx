"use client";

import { useMemo } from "react";
import Link from "next/link";
import { addDays, calcRetireIncome, dot, execWindows, monthsOf, type Prior, type RetireInput, type Window } from "@/lib/calc/retireIncome";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, Steps, lawUrl, useSavedState, won } from "./CalcKit";

type PriorForm = { from: string; to: string; amount: number | null; tax: number | null; deferred: boolean; withheld: number | null };
const EMPTY_PRIOR: PriorForm = { from: "", to: "", amount: null, tax: null, deferred: false, withheld: null };

const INITIAL = {
  who: "staff" as RetireInput["who"],
  start: "2018-01-01",
  // 2027.1.1. 오픈에 맞춘 처음 값. 2026년은 퇴직 연도에서 고른다
  retire: "2027-12-31",
  pay: "",
  amount: 50_000_000 as number | null,
  nontax: null as number | null,
  excluded: null as number | null,
  more: false,
  priors: [] as PriorForm[],
  irp: "direct" as RetireInput["irp"],
  irpPart: false,
  irpAmount: null as number | null,
  pensionYears: 10 as number | null,
  execStart: "",
  rule: "yes" as "yes" | "no",
  ruleAmount: null as number | null,
  pay1y: null as number | null,
  pay2019: null as number | null,
  pay3y: null as number | null,
  use2011: false,
  rule2011: null as number | null,
};

const span = (w: Window) => `${dot(w.from)}~${dot(w.to)}`;

export default function RetireIncomeCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-retire-income-v1", INITIAL);
  const exec = s.who === "exec";
  const year = /^\d{4}/.exec(s.retire)?.[0] ?? "";
  const w = useMemo(() => (exec && s.start && s.retire && s.start <= s.retire ? execWindows(s) : null), [exec, s]);
  const r = useMemo(() => {
    const priors: Prior[] = s.priors.map((p) => ({ from: p.from, to: p.to, amount: p.amount ?? 0, tax: p.tax ?? 0, withheld: p.deferred ? (p.withheld ?? 0) : null }));
    if (exec && s.rule === "yes" && s.ruleAmount === null) return { ok: false as const, message: "정관이나 규정에 따른 퇴직금을 넣으면 계산합니다." };
    return calcRetireIncome({
      who: s.who,
      start: s.start,
      retire: s.retire,
      pay: s.pay,
      amount: s.amount ?? 0,
      nontax: s.nontax ?? 0,
      excluded: s.excluded ?? 0,
      priors,
      irp: s.irp,
      irpAmount: s.irpPart ? (s.irpAmount ?? 0) : null,
      pensionYears: s.pensionYears ?? 10,
      execStart: s.execStart,
      ruleAmount: s.rule === "yes" ? s.ruleAmount : null,
      pay1y: s.pay1y ?? 0,
      pay2019: s.pay2019 ?? 0,
      pay3y: s.pay3y ?? 0,
      rule2011: s.use2011 ? (s.rule2011 ?? 0) : null,
    });
  }, [s, exec]);
  const setPrior = (n: number, p: Partial<PriorForm>) => set({ priors: s.priors.map((x, k) => (k === n ? { ...x, ...p } : x)) });

  const L = r.ok ? (r.chosen === "all" && r.all ? r.all.line : (r.separate?.line ?? r.line)) : null;
  const total = r.ok ? r.tax + r.local : 0;
  const isRefund = r.ok && r.refund > 0;

  /** 영수증 칸 순서대로 */
  const rows: [string, number, string?][] =
    r.ok && L
      ? [
          [r.chosen === "none" || L === r.line ? "퇴직소득" : "퇴직소득(합산)", L.income],
          [`근속연수공제(${L.years}년)`, L.yearsDed],
          ["환산급여", L.converted],
          ["환산급여공제", L.payDed],
          ["과세표준", L.base],
          [`환산산출세액(${L.ratePct}%)`, L.convertedTax],
          ["산출세액", L.tax],
          ...(L !== r.line ? ([["이미 지급된 퇴직소득 세액", (r.chosen === "all" && r.all ? r.all : r.separate!).priorTax]] as [string, number][]) : []),
          ...(r.deferred > 0 ? ([["이연퇴직소득세", r.deferred]] as [string, number][]) : []),
        ]
      : [];

  const copyText = () =>
    !r.ok
      ? ""
      : [
          `퇴직소득세 퇴직 ${s.retire} · ${exec ? "임원" : "직원"}`,
          ...(r.exec ? [`근로소득으로 넘어가는 금액\t${r.wage}`] : []),
          ...rows.map(([a, b]) => `${a}\t${b}`),
          `떼는 소득세\t${r.tax}`,
          `떼는 지방소득세\t${r.local}`,
          ...(r.refund ? [`돌려받는 소득세\t${r.refund}`, `돌려받는 지방소득세\t${r.refundLocal}`] : []),
          `연금계좌 입금액\t${r.irpAmount}`,
          `통장으로 받는 금액\t${r.cash}`,
        ].join("\n");

  const money = (label: string, key: "amount" | "nontax" | "ruleAmount" | "pay1y" | "pay2019" | "pay3y" | "rule2011" | "irpAmount", hint?: string) => (
    <Field label={label} hint={hint}>
      <MoneyInput ariaLabel={label} value={s[key]} onChange={(v) => set({ [key]: v } as Partial<typeof s>)} />
    </Field>
  );

  const inputs = (
    <>
      <Card title="1. 퇴직">
        <Segmented
          ariaLabel="직원·임원"
          value={s.who}
          onChange={(v) => set({ who: v })}
          options={[
            { value: "staff", label: "직원" },
            { value: "exec", label: "법인 임원" },
          ]}
        />
        <div className="mt-3">
          <Field label="퇴직 연도">
            <Segmented
              ariaLabel="퇴직 연도"
              value={year}
              onChange={(v) => set({ retire: `${v}${/^\d{4}(-\d{2}-\d{2})$/.exec(s.retire)?.[1] ?? "-12-31"}`, pay: "" })}
              options={[
                { value: "2027", label: "2027년" },
                { value: "2026", label: "2026년" },
              ]}
            />
          </Field>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="입사일" hint="중간정산했으면 정산일 다음 날">
            <DateInput ariaLabel="입사일" value={s.start} onChange={(v) => set({ start: v })} />
          </Field>
          <Field label="퇴직일" hint="마지막 근무일">
            <DateInput ariaLabel="퇴직일" value={s.retire} onChange={(v) => set({ retire: v })} />
          </Field>
          {money("퇴직급여", "amount", "위로금·해고예고수당 포함")}
          <Field label="지급일" hint="비우면 퇴직일">
            <DateInput ariaLabel="지급일" value={s.pay} emptyDate={s.retire || undefined} onChange={(v) => set({ pay: v })} />
          </Field>
        </div>
        <div className="mt-3">
          <Chip on={s.more} onClick={() => set(s.more ? { more: false, nontax: null, excluded: null } : { more: true })}>
            비과세·근속에서 뺄 기간 있음
          </Chip>
        </div>
        {s.more && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            {money("비과세 퇴직급여", "nontax")}
            <Field label="뺄 기간" hint="퇴직금 계산에 넣지 않은 휴직 등">
              <NumberInput ariaLabel="뺄 기간" value={s.excluded} onChange={(v) => set({ excluded: v === null ? null : Math.max(0, Math.floor(v)) })} unit="개월" min={0} max={600} />
            </Field>
          </div>
        )}
      </Card>

      {exec && (
        <Card title="2. 임원 한도">
          <div className="space-y-3">
            <Field label="임원 선임일" hint="입사할 때부터 임원이면 비워 두세요">
              <DateInput ariaLabel="임원 선임일" value={s.execStart} emptyDate={s.start || undefined} onChange={(v) => set({ execStart: v })} />
            </Field>
            <Field label="정관이나 정관에서 위임한 퇴직금 규정">
              <Segmented
                ariaLabel="퇴직금 규정"
                value={s.rule}
                onChange={(v) => set({ rule: v })}
                options={[
                  { value: "yes", label: "있음" },
                  { value: "no", label: "없음" },
                ]}
              />
            </Field>
            {s.rule === "yes"
              ? money("규정대로 계산한 퇴직금", "ruleAmount", "넘게 주면 손금이 안 되고 근로소득이 됩니다")
              : money("퇴직 전 1년 총급여", "pay1y", w?.last1y ? `${span(w.last1y)} · 비과세와 손금 안 되는 상여 제외` : undefined)}
            {w?.avg3y && money(`최근 ${w.avg3y.months === 36 ? "3년" : `${w.avg3y.months}개월`} 총급여 합계`, "pay3y", `${span(w.avg3y)} · 비과세 제외`)}
            {w?.avg2019 && money(`2019년까지 ${w.avg2019.months === 36 ? "3년" : `${w.avg2019.months}개월`} 총급여 합계`, "pay2019", `${span(w.avg2019)} · 비과세 제외`)}
            {w?.before2012 && (
              <>
                <Field label="2011년까지의 몫(한도에서 빼는 금액)">
                  <Segmented
                    ariaLabel="2011년까지의 몫"
                    value={s.use2011 ? "rule" : "ratio"}
                    onChange={(v) => set({ use2011: v === "rule" })}
                    options={[
                      { value: "ratio", label: "근무기간 비율" },
                      { value: "rule", label: "당시 규정 금액" },
                    ]}
                  />
                </Field>
                {s.use2011 && money("2011.12.31. 퇴직했다면 받을 금액", "rule2011", "2011.12.31. 당시 정관·규정으로 계산한 금액")}
              </>
            )}
          </div>
        </Card>
      )}

      <Card title={`${exec ? 3 : 2}. 받는 방법`}>
        <Segmented
          ariaLabel="받는 방법"
          value={s.irp}
          onChange={(v) => set({ irp: v })}
          options={[
            { value: "direct", label: "IRP로 바로" },
            { value: "after", label: "받고 IRP에" },
            { value: "none", label: "통장" },
          ]}
        />
        {s.irp === "after" && <p className="mt-2 text-xs leading-relaxed text-gray-400">세금을 뗀 퇴직금을 받은 뒤 60일 안에 연금계좌에 넣는 경우입니다.</p>}
        {s.irp !== "none" && (
          <div className="mt-3 space-y-3">
            <Chip on={s.irpPart} onClick={() => set({ irpPart: !s.irpPart })}>
              일부만 넣음
            </Chip>
            <div className="grid grid-cols-2 gap-3">
              {s.irpPart && money("연금계좌에 넣는 금액", "irpAmount")}
              <Field label="연금으로 받을 기간" hint="10년부터 40년까지">
                <NumberInput ariaLabel="연금으로 받을 기간" value={s.pensionYears} onChange={(v) => set({ pensionYears: v })} unit="년" min={10} max={40} />
              </Field>
            </div>
          </div>
        )}
      </Card>

      <Card title={`${exec ? 4 : 3}. 이미 받은 퇴직금`}>
        <p className="text-[13px] leading-relaxed text-gray-500">같은 해에 다른 곳에서 받은 퇴직금, 이 회사의 중간정산금이 있으면 넣으세요. 합산이 유리한지 견줍니다.</p>
        {s.priors.map((p, n) => (
          <div key={n} className="mt-4 border-t border-gray-200 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-gray-700">{n + 1}번째</span>
              <button type="button" className="text-xs text-gray-400 underline underline-offset-2 hover:text-gray-700 print:hidden" onClick={() => set({ priors: s.priors.filter((_, k) => k !== n) })}>
                지우기
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="기산일">
                <DateInput ariaLabel="기산일" value={p.from} onChange={(v) => setPrior(n, { from: v })} />
              </Field>
              <Field label="퇴직일·정산일">
                <DateInput ariaLabel="퇴직일 또는 정산일" value={p.to} onChange={(v) => setPrior(n, { to: v })} />
              </Field>
              <Field label="퇴직급여(영수증 17번)">
                <MoneyInput ariaLabel="이미 받은 퇴직급여" value={p.amount} onChange={(v) => setPrior(n, { amount: v })} />
              </Field>
              <Field label="신고대상세액(37번)">
                <MoneyInput ariaLabel="신고대상세액" value={p.tax} onChange={(v) => setPrior(n, { tax: v })} />
              </Field>
            </div>
            <div className="mt-3">
              <Chip on={p.deferred} onClick={() => setPrior(n, { deferred: !p.deferred })}>
                연금계좌에 넣어 세금을 미룸
              </Chip>
            </div>
            {p.deferred && (
              <div className="mt-3">
                <Field label="지금까지 실제로 뗀 소득세" hint="연금계좌에서 찾을 때 뗀 세액 포함">
                  <MoneyInput ariaLabel="실제로 뗀 소득세" value={p.withheld} onChange={(v) => setPrior(n, { withheld: v })} />
                </Field>
              </div>
            )}
          </div>
        ))}
        {s.priors.length < 3 && (
          <button type="button" onClick={() => set({ priors: [...s.priors, EMPTY_PRIOR] })} className="mt-3 min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm text-gray-600 hover:border-gray-400 print:hidden">
            + 이미 받은 퇴직금 넣기
          </button>
        )}
      </Card>
    </>
  );

  const big = !r.ok ? 0 : isRefund ? r.refund + r.refundLocal : total;
  const result = (
    <>
      <Card title={isRefund ? "돌려받는 세금(소득세 + 지방소득세)" : "이번에 떼는 세금(소득세 + 지방소득세)"}>
        {!r.ok || !L ? (
          <p className="py-6 text-center text-sm text-gray-400">{r.ok ? "" : r.message}</p>
        ) : (
          <>
            <p className={`text-[38px] font-bold leading-none tracking-tight tabular-nums sm:text-[44px] ${isRefund ? "text-teal-700" : "text-gray-900"}`}>
              {won(big)}
              <span className="ml-1 text-base font-medium text-gray-400">원</span>
            </p>
            {r.deferred > 0 && !isRefund && (
              <p className="mt-2 text-[13px] text-gray-500">
                {total === 0 ? "모두 연금계좌에 넣어 지금은 떼지 않습니다. " : ""}미룬 세금 <b className="tabular-nums text-gray-800">{won(r.pension?.lump ?? 0)}</b>원
              </p>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-2 text-[13px]">
              {(
                [
                  [isRefund ? "소득세 환급" : "소득세", isRefund ? r.refund : r.tax],
                  [isRefund ? "지방소득세 환급" : "지방소득세", isRefund ? r.refundLocal : r.local],
                  ["통장으로 받는 돈", r.cash],
                  ["연금계좌에 들어가는 돈", r.irpAmount + (r.first ? r.first.backTax + r.first.backLocal : 0)],
                ] as [string, number][]
              ).map(([k, v]) => (
                <div key={k} className="rounded-xl bg-gray-50 px-3 py-2">
                  <dt className="text-xs text-gray-500">{k}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-gray-900">{won(v)}원</dd>
                </div>
              ))}
            </dl>
            {r.first && r.irpAmount > 0 && (
              <p className="mt-2 text-xs leading-relaxed text-gray-500">
                처음에 {won(r.first.tax + r.first.local)}원을 떼고, 연금계좌에 넣으면 {won(r.first.backTax + r.first.backLocal)}원이 그 계좌로 환급됩니다.
              </p>
            )}
            {r.exec && r.wage > 0 && (
              <div className="mt-3">
                <Notice tone="warn">
                  한도를 넘는 <b className="tabular-nums">{won(r.wage)}원</b>은 퇴직소득이 아니라 근로소득입니다. 위 금액에 들어 있지 않으며, {year}년 급여와 합쳐 연말정산합니다.
                </Notice>
              </div>
            )}
            {r.warnings.map((x, n) => (
              <div key={n} className="mt-3">
                <Notice tone="warn">{x}</Notice>
              </div>
            ))}
            {r.deferredCut > 0 && (
              <div className="mt-3">
                <Notice>합산해 줄어든 세액 가운데 {won(r.deferredCut)}원은 연금계좌에 남은 이연퇴직소득세에서 줄입니다(시행령 제203조⑤).</Notice>
              </div>
            )}
            <table className="mt-4 w-full text-[13.5px] tabular-nums">
              <tbody className="text-gray-800">
                {rows.map(([a, b]) => (
                  <tr key={a} className={`border-b border-gray-100 ${a === "산출세액" || a === "과세표준" ? "font-semibold" : ""}`}>
                    <td className="py-2 pr-2 text-left">{a}</td>
                    <td className="py-2 text-right">{won(b)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 border-t border-gray-100 pt-4">
              <ResultTools copyText={copyText} onReset={reset} />
            </div>
          </>
        )}
      </Card>

      {r.ok && r.exec && (
        <Card title="임원 한도">
          <table className="w-full text-[13.5px] tabular-nums">
            <tbody className="text-gray-800">
              {(
                [
                  ["퇴직급여(비과세 제외)", r.exec.within + r.exec.corpExcess],
                  ["법인 손금 한도", r.exec.corpLimit],
                  ["① 손금 한도를 넘는 금액", r.exec.corpExcess],
                  ...(r.exec.windows.before2012 ? [["2011년까지의 몫", r.exec.before2012]] : []),
                  ...(r.exec.windows.term2019 ? [["2012~2019년 한도(3배)", r.exec.limit2019]] : []),
                  ["2020년부터 한도(2배)", r.exec.limit2020],
                  ["소득세 한도", r.exec.limit],
                  ["② 소득세 한도를 넘는 금액", r.exec.incomeExcess],
                  ["근로소득(① + ②)", r.wage],
                  ["퇴직소득", r.income],
                ] as [string, number][]
              ).map(([a, b]) => (
                <tr key={a} className={`border-b border-gray-100 ${a.startsWith("근로") || a === "퇴직소득" ? "font-semibold" : ""}`}>
                  <td className="py-2 pr-2 text-left">{a}</td>
                  <td className="py-2 text-right">{won(b)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {r.exec.limitWithStaff !== null && (
            <p className="mt-3 text-xs leading-relaxed text-gray-500">
              한도는 임원으로 일한 {monthsOf(r.exec.windows.exec, s.retire)}개월로 셌습니다(국세청 서면-2024-원천-1030). 직원으로 일한 기간도 넣어 세면 한도는 {won(r.exec.limitWithStaff)}원이지만, 이 회신과 다릅니다.
            </p>
          )}
        </Card>
      )}

      {r.ok && r.separate && (r.all || r.mustCombine) && (
        <Card title="이미 받은 퇴직금과 합산">
          {r.all ? (
            <>
              <table className="w-full text-[13.5px] tabular-nums">
                <thead>
                  <tr className="border-b border-gray-200 text-xs text-gray-500">
                    <th className="py-2 text-left font-medium">이번에 낼 소득세(이연 전)</th>
                    <th className="py-2 text-right font-medium">원</th>
                  </tr>
                </thead>
                <tbody className="text-gray-800">
                  {(
                    [
                      [r.mustCombine ? "같은 해 퇴직금만 합산" : "합산하지 않음", r.separate.due, r.chosen === "separate"],
                      ["모두 합산", r.all.due, r.chosen === "all"],
                    ] as [string, number, boolean][]
                  ).map(([a, b, on]) => (
                    <tr key={a} className={`border-b border-gray-100 ${on ? "font-semibold" : "text-gray-500"}`}>
                      <td className="py-2 text-left">
                        {a}
                        {on && <span className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-800">적용</span>}
                      </td>
                      <td className="py-2 text-right">{b < 0 ? `−${won(-b)}` : won(b)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs leading-relaxed text-gray-500">
                {r.chosen === "all"
                  ? `합산하면 ${won(r.separate.due - r.all.due)}원 줄어듭니다. 이전 원천징수영수증을 회사에 내면 합산합니다(소득세법 제148조①).`
                  : "합산하지 않는 쪽이 유리하거나 같습니다. 이전 해의 중간정산금은 원천징수영수증을 낼 때만 합산합니다(소득세법 제148조①)."}
              </p>
            </>
          ) : (
            <p className="text-[13px] leading-relaxed text-gray-600">
              같은 해에 받은 퇴직금은 합산합니다. 이전 원천징수영수증을 회사에 내면 회사가 합산해 떼고, 내지 않으면 다음 해 5월에 본인이 확정신고합니다(소득세법 제148조①, 제73조②).
            </p>
          )}
        </Card>
      )}

      {r.ok && r.pension && (
        <Card title={`연금으로 ${r.pension.years}년 나눠 받으면`}>
          <div className="grid grid-cols-3 gap-2 text-center text-[13px]">
            {(
              [
                ["한 번에 찾으면", r.pension.lump, "text-gray-900"],
                ["연금이면", r.pension.tax, "text-gray-900"],
                ["줄어듦", r.pension.saved, "text-teal-700"],
              ] as [string, number, string][]
            ).map(([k, v, c]) => (
              <div key={k} className="rounded-xl bg-gray-50 px-1.5 py-2.5">
                <p className="text-xs text-gray-500">{k}</p>
                <p className={`mt-0.5 font-semibold tabular-nums ${c}`}>{won(v)}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            해마다 한 번 이상, 같은 금액({won(r.pension.perYear)}원)씩 {r.pension.years}년 받는다고 보고 계산했습니다. 운용수익은 넣지 않았습니다. 실제로 받은 햇수가 10년까지는 70%, 20년까지는 60%, 그 뒤는 50%만 뗍니다. 55세부터 받을 수 있습니다.
          </p>
        </Card>
      )}

      {r.ok && (
        <Card title="기한">
          <table className="w-full text-[13.5px]">
            <tbody className="text-gray-800">
              {(
                [
                  ["소득세·지방소득세 납부", r.dates.withhold, "반기별 납부 승인을 받았으면 반기 다음 달 10일"],
                  ...(s.irp === "after" ? [["연금계좌 입금", r.dates.rollover, "받은 날부터 60일"]] : []),
                  ["원천징수영수증 발급", r.dates.receipt, "지급한 달의 다음 달 말일"],
                  ["지급명세서 제출", r.dates.statement, "퇴직한 다음 해 3월 10일"],
                ] as [string, string, string][]
              ).map(([a, d, n]) => (
                <tr key={a} className="border-b border-gray-100">
                  <td className="py-2 pr-2">
                    {a}
                    <span className="block text-xs text-gray-400">{n}</span>
                  </td>
                  <td className="whitespace-nowrap py-2 text-right font-semibold tabular-nums">{dot(d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!exec && (
            <p className="mt-3 text-xs leading-relaxed text-gray-500">
              퇴직금은 퇴직일부터 14일 안({dot(addDays(s.retire, 14))}까지)에 IRP로 주어야 합니다. 55세 이후 퇴직, 고용노동부 고시 금액 이하, 사망, 외국인 근로자의 출국 등은 통장으로 줄 수 있습니다(근로자퇴직급여 보장법 제9조, 같은 법 시행령 제3조의2).
            </p>
          )}
          <Link href="/calculator/retire-settle" className="mt-3 inline-flex min-h-10 items-center text-sm font-medium text-brand-700 hover:underline print:hidden">
            4대보험 퇴직정산도 계산하기 →
          </Link>
        </Card>
      )}

      {r.ok && (
        <Card title="계산 과정">
          <Steps items={r.steps} />
        </Card>
      )}

      <Basis
        items={[
          { text: "근속연수공제·환산급여공제 — 소득세법 제48조①②", href: lawUrl("소득세법", "제48조") },
          { text: "퇴직소득 산출세액 = 과세표준 × 기본세율 ÷ 12 × 근속연수 — 소득세법 제55조②", href: lawUrl("소득세법", "제55조") },
          { text: "근속연수: 입사일 또는 중간지급일 다음 날부터 퇴직일까지 — 소득세법 시행령 제105조①", href: lawUrl("소득세법시행령", "제105조") },
          { text: "임원 퇴직소득 한도, 넘으면 근로소득 — 소득세법 제22조③④", href: lawUrl("소득세법", "제22조") },
          { text: "임원의 범위, 2011년까지의 몫 — 소득세법 시행령 제42조의2⑤⑥", href: lawUrl("소득세법시행령", "제42조의2") },
          { text: "임원 퇴직급여 손금 한도 — 법인세법 시행령 제44조④⑤", href: lawUrl("법인세법시행령", "제44조") },
          { text: "손금 한도의 근속연수: 역년으로 세고 1개월 미만은 버림 — 법인세법 시행규칙 제22조⑤", href: lawUrl("법인세법시행규칙", "제22조") },
          { text: "손금에 넣지 않은 임원 퇴직급여는 근로소득 — 소득세법 시행령 제38조①13호", href: lawUrl("소득세법시행령", "제38조") },
          { text: "이미 지급된 퇴직소득과 정산 — 소득세법 제148조", href: lawUrl("소득세법", "제148조") },
          { text: "정산하는 세액·환급·합산 근속연수 — 소득세법 시행령 제203조", href: lawUrl("소득세법시행령", "제203조") },
          { text: "연금계좌에 60일 안에 넣으면 원천징수하지 않거나 환급 — 소득세법 제146조②", href: lawUrl("소득세법", "제146조") },
          { text: "이연퇴직소득세 계산 — 소득세법 시행령 제202조의2①", href: lawUrl("소득세법시행령", "제202조의2") },
          { text: "연금으로 받을 때 70%·60%·50% — 소득세법 제129조①5호의3", href: lawUrl("소득세법", "제129조") },
          { text: "연금수령 요건(55세)과 한도 — 소득세법 시행령 제40조의2③", href: lawUrl("소득세법시행령", "제40조의2") },
          { text: "늦게 주면 12월 31일(12월 퇴직은 다음 해 2월 말일)에 준 것으로 봄 — 소득세법 제147조", href: lawUrl("소득세법", "제147조") },
          { text: "원천징수세액 다음 달 10일 납부 — 소득세법 제128조", href: lawUrl("소득세법", "제128조") },
          { text: "지급명세서 다음 해 3월 10일 제출 — 소득세법 제164조①", href: lawUrl("소득세법", "제164조") },
          { text: "개인지방소득세 = 원천징수하는 소득세의 10% — 지방세법 제103조의13①", href: lawUrl("지방세법", "제103조의13") },
        ]}
        notes={[
          "2023년부터 2027년까지의 퇴직을 계산합니다. 2027년 시행 소득세법(제22151호)도 공제·세율·정산 규정이 2026년과 같습니다.",
          "임원 한도의 근무기간은 임원으로 실제 일한 기간이고(서면-2024-원천-1030), 보수 없이 일한 기간도 넣습니다(서면-2022-법규소득-1615).",
          "합산할 때도 연금계좌에 넣는 비율은 이번 퇴직소득을 분모로 계산합니다. 이번 퇴직금을 모두 넣으면 이번에 낼 세액이 모두 미뤄집니다.",
          "금액은 단계마다 1원 미만을 버리고, 떼는 세액은 10원 미만을 버립니다(국고금 관리법 제47조).",
          "넣지 않은 것: 국민연금·공무원연금 등의 일시금, 건설근로자 퇴직공제금, 외국납부세액공제, 비거주자, 한도를 넘는 금액의 근로소득세.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="퇴직소득세 계산기"
      lead="퇴직금에서 뗄 세금과 IRP로 미루는 세금, 임원 퇴직금 한도까지 한 번에 계산합니다."
      asOf="2026년 12월 25일 기준 · 2023년~2027년 퇴직분"
      inputs={inputs}
      result={result}
      mobileBar={
        r.ok ? (
          <p className="truncate text-sm text-gray-600">
            {isRefund ? "환급" : "떼는 세금"} <b className={`text-lg tabular-nums ${isRefund ? "text-teal-700" : "text-gray-900"}`}>{won(big)}</b>원
            {r.deferred > 0 && !isRefund && <span className="ml-1 text-xs text-gray-400">미룬 세금 {won(r.pension?.lump ?? 0)}</span>}
          </p>
        ) : (
          <p className="truncate text-sm text-gray-500">{r.message}</p>
        )
      }
    />
  );
}
