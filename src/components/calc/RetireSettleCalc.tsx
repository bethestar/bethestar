"use client";

import { useMemo } from "react";
import { calcSettle, defaultWorkMonths, RETIRE_YEAR } from "@/lib/calc/retireSettle";
import { Basis, CalcPage, Card, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Steps, lawUrl, signed, useSavedState, won } from "./CalcKit";

const INITIAL = {
  hire: "",
  retire: "2026-11-30",
  total: 61_601_234 as number | null,
  /** null 이면 입사·퇴사일로 자동 */
  workMonths: null as number | null,
  paidHealth: 2_200_060 as number | null,
  paidLtc: 289_070 as number | null,
  paidEmp: 559_660 as number | null,
};

export default function RetireSettleCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-retire-v1", INITIAL);
  const autoMonths = defaultWorkMonths(s.hire, s.retire);
  const workMonths = s.workMonths ?? autoMonths ?? 0;
  const r = useMemo(
    () => calcSettle({ hire: s.hire, retire: s.retire, total: s.total ?? 0, workMonths, paidHealth: s.paidHealth ?? 0, paidLtc: s.paidLtc ?? 0, paidEmp: s.paidEmp ?? 0 }),
    [s, workMonths],
  );

  const copyText = () => {
    if (!r.ok) return "";
    return [
      `4대보험 퇴직정산(근로자분) 퇴사 ${s.retire} · 부과월수 ${r.chargeMonths} · 보수월액 ${r.monthlyPay}`,
      ["구분", "월 보험료", "내야 할 금액", "낸 금액", "정산액"].join("\t"),
      ...r.rows.map((x) => [x.label, x.monthly, x.due, x.paid, x.diff].join("\t")),
      ["합계", "", r.rows.reduce((a, x) => a + x.due, 0), r.rows.reduce((a, x) => a + x.paid, 0), r.total].join("\t"),
    ].join("\n");
  };

  const inputs = (
    <>
      <Card title="1. 기간">
        <div className="grid grid-cols-2 gap-3">
          <Field label="입사일" hint={`${RETIRE_YEAR}년 전 입사면 비워 두세요`}>
            <DateInput ariaLabel="입사일" value={s.hire} onChange={(v) => set({ hire: v })} />
          </Field>
          <Field label="퇴사일(마지막 근무일)" hint="다음 날이 자격 상실일">
            <DateInput ariaLabel="퇴사일" value={s.retire} onChange={(v) => set({ retire: v })} />
          </Field>
        </div>
      </Card>

      <Card title="2. 보수">
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${RETIRE_YEAR}년 보수총액`} hint="비과세 소득 제외">
            <MoneyInput ariaLabel="보수총액" value={s.total} onChange={(v) => set({ total: v })} />
          </Field>
          <Field
            label="근무월수"
            hint={
              s.workMonths === null ? (
                "입사·퇴사 달을 넣어 센 값. 자격상실신고서와 다르면 고치세요."
              ) : (
                <button type="button" className="text-brand-700 underline underline-offset-2" onClick={() => set({ workMonths: null })}>
                  자동 계산({autoMonths ?? "-"}개월)으로 되돌리기
                </button>
              )
            }
          >
            <NumberInput ariaLabel="근무월수" value={workMonths || null} onChange={(v) => set({ workMonths: v })} unit="개월" min={1} max={12} />
          </Field>
        </div>
      </Card>

      <Card title="3. 올해 이미 낸 보험료(근로자분)">
        <div className="grid grid-cols-2 gap-3">
          <Field label="건강보험">
            <MoneyInput ariaLabel="낸 건강보험료" value={s.paidHealth} onChange={(v) => set({ paidHealth: v })} />
          </Field>
          <Field label="장기요양">
            <MoneyInput ariaLabel="낸 장기요양보험료" value={s.paidLtc} onChange={(v) => set({ paidLtc: v })} />
          </Field>
          <Field label="고용보험">
            <MoneyInput ariaLabel="낸 고용보험료" value={s.paidEmp} onChange={(v) => set({ paidEmp: v })} />
          </Field>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-gray-400">급여에서 공제한 금액의 올해 합계. 연말·연초 정산분은 빼고 넣으세요. 처음 값은 예시입니다.</p>
      </Card>
    </>
  );

  const result = (
    <>
      <Card title="정산 합계(근로자분)">
        {!r.ok ? (
          <p className="py-6 text-center text-sm text-gray-400">{r.message}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className={`text-[38px] font-bold leading-none tracking-tight tabular-nums sm:text-[44px] ${r.total > 0 ? "text-red-600" : r.total < 0 ? "text-teal-700" : "text-gray-900"}`}>
                {signed(r.total)}
                <span className="ml-1 text-base font-medium text-gray-400">원</span>
              </span>
              {r.total !== 0 && (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.total > 0 ? "bg-red-50 text-red-700" : "bg-teal-50 text-teal-800"}`}>
                  {r.total > 0 ? "더 걷을 금액(추가징수)" : "돌려줄 금액(환급)"}
                </span>
              )}
            </div>
            <div className="mt-4 -mx-1 overflow-x-auto">
              <table className="w-full text-[12.5px] sm:text-[13.5px] tabular-nums">
                <thead>
                  <tr className="border-b border-gray-200 text-xs text-gray-500">
                    <th className="px-1 py-2 text-left font-medium">원</th>
                    <th className="px-1 py-2 text-right font-medium">월 보험료</th>
                    <th className="px-1 py-2 text-right font-medium">내야 할</th>
                    <th className="px-1 py-2 text-right font-medium">낸</th>
                    <th className="px-1 py-2 text-right font-medium">정산</th>
                  </tr>
                </thead>
                <tbody className="text-gray-800">
                  {r.rows.map((x) => (
                    <tr key={x.key} className="border-b border-gray-100">
                      <td className="px-1 py-2 text-left">{x.label}</td>
                      <td className="px-1 py-2 text-right text-gray-500">{won(x.monthly)}</td>
                      <td className="px-1 py-2 text-right">{won(x.due)}</td>
                      <td className="px-1 py-2 text-right">{won(x.paid)}</td>
                      <td className={`px-1 py-2 text-right font-semibold ${x.diff > 0 ? "text-red-600" : x.diff < 0 ? "text-teal-700" : ""}`}>{signed(x.diff)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-gray-900 font-bold">
                    <td className="px-1 py-2 text-left">합계</td>
                    <td />
                    <td className="px-1 py-2 text-right">{won(r.rows.reduce((a, x) => a + x.due, 0))}</td>
                    <td className="px-1 py-2 text-right">{won(r.rows.reduce((a, x) => a + x.paid, 0))}</td>
                    <td className={`px-1 py-2 text-right ${r.total > 0 ? "text-red-600" : r.total < 0 ? "text-teal-700" : ""}`}>{signed(r.total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-gray-500">건강·장기요양은 사업주도 같은 금액을 정산합니다. 고용보험 월 보험료는 참고값입니다(정산은 보수총액 기준).</p>
            {r.warnings.map((w, i) => (
              <div key={i} className="mt-3">
                <Notice tone="warn">{w}</Notice>
              </div>
            ))}
            <div className="mt-4 border-t border-gray-100 pt-4">
              <ResultTools copyText={copyText} onReset={reset} />
            </div>
          </>
        )}
      </Card>

      {r.ok && (
        <Card title="계산 과정">
          <Steps items={r.steps} />
        </Card>
      )}

      <Basis
        items={[
          { text: "퇴직 시 보수월액보험료 다시 산정·정산 — 국민건강보험법 시행령 제39조②", href: lawUrl("국민건강보험법시행령", "제39조") },
          { text: "보수월액 = 보수총액 ÷ 종사한 개월수 — 같은 영 제36조①", href: lawUrl("국민건강보험법시행령", "제36조") },
          { text: "부과 기간(취득 다음 달~상실일 전날이 속한 달, 1일 취득은 그 달부터) — 국민건강보험법 제69조②", href: lawUrl("국민건강보험법", "제69조") },
          { text: "건강보험료율 1만분의 719 — 같은 법 시행령 제44조①, 근로자·사업주 50%씩 — 같은 법 제76조①", href: lawUrl("국민건강보험법시행령", "제44조") },
          { text: "보험료 상한 9,183,480원·하한 20,160원(합계) — 「월별 건강보험료액의 상한과 하한에 관한 고시」 제2025-222호", href: "https://www.law.go.kr/admRulInfoP.do?admRulSeq=2100000270472" },
          { text: "장기요양보험료 = 건강보험료 × (장기요양보험료율 ÷ 건강보험료율) — 노인장기요양보험법 제9조①, 요율 100만분의 9,448 — 같은 법 시행령 제4조", href: lawUrl("노인장기요양보험법", "제9조") },
          { text: "고용보험 근로자분 = 보수총액 × 실업급여 보험료율 1.8%의 1/2 — 고용산재보험료징수법 제13조②, 시행령 제12조①2호, 정산 제16조의9", href: lawUrl("고용보험및산업재해보상보험의보험료징수등에관한법률", "제13조") },
        ]}
        notes={[
          "10원 미만 버림은 4대사회보험 정보연계센터 「4대사회보험료 모의계산」(2026년)과 같은 방식입니다. 끝수 처리를 정한 조문은 찾지 못했습니다(확실하지 않음).",
          "2026년 퇴사분만 계산합니다. 2027.1.1. 시행 징수법 개정(법률 제21472호)으로 고용보험 산정 기준이 바뀝니다.",
          "반영하지 않은 것: 휴직·육아휴직 경감, 보험료 감면, 65세 이후 새로 고용된 사람(실업급여 보험료 면제), 국민연금(퇴직정산 없음), 산재보험(사업주 부담).",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="4대보험 퇴직정산 계산기"
      lead="퇴사하는 직원의 건강보험·장기요양·고용보험을 다시 계산해, 더 걷을지 돌려줄지 바로 보여 줍니다."
      asOf={`${RETIRE_YEAR}년 요율·상하한 기준 (2026년 12월 14일 확인)`}
      inputs={inputs}
      result={result}
      mobileBar={
        r.ok ? (
          <p className="truncate text-sm text-gray-600">
            정산 합계 <b className={`text-lg tabular-nums ${r.total > 0 ? "text-red-600" : r.total < 0 ? "text-teal-700" : "text-gray-900"}`}>{signed(r.total)}</b>원
            <span className="ml-1 text-xs text-gray-400">{r.total > 0 ? "추가징수" : r.total < 0 ? "환급" : ""}</span>
          </p>
        ) : (
          <p className="truncate text-sm text-gray-500">{r.message}</p>
        )
      }
    />
  );
}
