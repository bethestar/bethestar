"use client";

import { useMemo, useState } from "react";
import { calcNetPay, type PayYear } from "@/lib/calc/netPay";
import { Basis, CalcPage, Card, Chip, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, Steps, lawUrl, useSavedState, won } from "./CalcKit";

const INITIAL = {
  year: "2027" as "2026" | "2027",
  gross: 3_000_000 as number | null,
  nonTax: 200_000 as number | null,
  family: 1 as number | null,
  kids: 0 as number | null,
  ratio: "100" as "80" | "100" | "120",
  insBase: null as number | null,
  noPension: false,
  noEmp: false,
};

const COLOR: Record<string, string> = {
  pension: "bg-sky-500",
  health: "bg-teal-500",
  ltc: "bg-teal-300",
  emp: "bg-indigo-400",
  tax: "bg-orange-500",
  local: "bg-orange-300",
};

export default function NetPayCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-netpay-v1", INITIAL);
  const [more, setMore] = useState(false);
  const r = useMemo(
    () =>
      calcNetPay({
        year: Number(s.year) as PayYear,
        gross: s.gross ?? 0,
        nonTax: s.nonTax ?? 0,
        family: s.family ?? 1,
        kids: s.kids ?? 0,
        ratio: Number(s.ratio) as 80 | 100 | 120,
        insBase: s.insBase,
        noPension: s.noPension,
        noEmp: s.noEmp,
      }),
    [s],
  );

  const copyText = () => {
    if (!r.ok) return "";
    return [
      `월급 실수령액(${s.year}년) 세전 ${s.gross} · 비과세 ${s.nonTax} · 가족 ${s.family}명`,
      ...r.lines.map((x) => [x.label, x.amount].join("\t")),
      ["공제 합계", r.deductions].join("\t"),
      ["실수령액", r.net].join("\t"),
    ].join("\n");
  };

  const inputs = (
    <>
      <Card title="1. 급여">
        <div className="space-y-3">
          <Field label="지급 연도">
            <Segmented
              ariaLabel="지급 연도"
              value={s.year}
              onChange={(v) => set({ year: v })}
              options={[
                { value: "2026", label: "2026년" },
                { value: "2027", label: "2027년" },
              ]}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="세전 월 급여" hint="비과세 포함 지급 총액">
              <MoneyInput ariaLabel="세전 월 급여" value={s.gross} onChange={(v) => set({ gross: v })} />
            </Field>
            <Field label="비과세" hint="식대 등">
              <MoneyInput ariaLabel="비과세 금액" value={s.nonTax} onChange={(v) => set({ nonTax: v })} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={s.nonTax === 200_000} onClick={() => set({ nonTax: s.nonTax === 200_000 ? 0 : 200_000 })}>
              식대 20만원
            </Chip>
            <Chip on={s.nonTax === 0} onClick={() => set({ nonTax: 0 })}>
              비과세 없음
            </Chip>
          </div>
        </div>
      </Card>

      <Card title="2. 소득세">
        <div className="grid grid-cols-2 gap-3">
          <Field label="공제대상가족" hint="본인·배우자 포함">
            <NumberInput ariaLabel="공제대상가족 수" value={s.family} onChange={(v) => set({ family: v })} unit="명" min={1} max={20} />
          </Field>
          <Field label="8~20세 자녀" hint="가족 수에 포함된 인원">
            <NumberInput ariaLabel="8세 이상 20세 이하 자녀 수" value={s.kids} onChange={(v) => set({ kids: v })} unit="명" min={0} max={10} />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="원천징수 비율" hint="근로자가 신청한 경우만 80%·120%">
            <Segmented
              ariaLabel="원천징수 비율"
              value={s.ratio}
              onChange={(v) => set({ ratio: v })}
              options={[
                { value: "80", label: "80%" },
                { value: "100", label: "100%" },
                { value: "120", label: "120%" },
              ]}
            />
          </Field>
        </div>
      </Card>

      <Card
        title="3. 4대보험"
        aside={
          <button type="button" onClick={() => setMore(!more)} className="text-xs text-gray-500 underline underline-offset-2 print:hidden">
            {more ? "접기" : "자세히"}
          </button>
        }
      >
        <p className="text-sm text-gray-600">과세 급여({r.ok ? won(r.taxable) : "-"}원)를 보수로 봅니다.</p>
        {more && (
          <div className="mt-3 space-y-3">
            <Field label="신고한 보수월액(다를 때만)" hint="비워 두면 과세 급여">
              <MoneyInput ariaLabel="신고한 보수월액" value={s.insBase} onChange={(v) => set({ insBase: v })} />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              <Chip on={s.noPension} onClick={() => set({ noPension: !s.noPension })}>
                국민연금 안 냄(60세 이상 등)
              </Chip>
              <Chip on={s.noEmp} onClick={() => set({ noEmp: !s.noEmp })}>
                고용보험 안 냄(65세 이후 새로 고용 등)
              </Chip>
            </div>
          </div>
        )}
      </Card>
    </>
  );

  const result = (
    <>
      <Card title="실수령액">
        {!r.ok ? (
          <p className="py-6 text-center text-sm text-gray-400">{r.message}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[38px] font-bold leading-none tracking-tight tabular-nums text-gray-900 sm:text-[44px]">
                {won(r.net)}
                <span className="ml-1 text-base font-medium text-gray-400">원</span>
              </span>
              <span className="text-sm text-gray-500">
                공제 {won(r.deductions)}원 ({((r.deductions / (s.gross || 1)) * 100).toFixed(1)}%)
              </span>
            </div>
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
              <div className="bg-gray-800" style={{ width: `${(r.net / (s.gross || 1)) * 100}%` }} />
              {r.lines.map((x) => (
                <div key={x.key} className={COLOR[x.key]} style={{ width: `${(x.amount / (s.gross || 1)) * 100}%` }} />
              ))}
            </div>
            <table className="mt-4 w-full text-[13.5px] tabular-nums">
              <tbody className="text-gray-800">
                {r.lines.map((x) => (
                  <tr key={x.key} className="border-b border-gray-100">
                    <td className="py-2 pr-2">
                      <span className={`mr-2 inline-block h-2 w-2 rounded-full ${COLOR[x.key]}`} />
                      {x.label}
                      <span className="ml-2 hidden text-xs text-gray-400 sm:inline">{x.note}</span>
                    </td>
                    <td className="py-2 text-right">{won(x.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-900 font-bold">
                  <td className="py-2">공제 합계</td>
                  <td className="py-2 text-right">{won(r.deductions)}</td>
                </tr>
              </tbody>
            </table>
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
          { text: "국민연금 기여금 2026년 4.75%·2027년 5% — 국민연금법 부칙(법률 제20903호) 제4조①, 제88조③", href: lawUrl("국민연금법", "제88조") },
          { text: "기준소득월액 천원 미만 버림·상한 659만원·하한 41만원(2026.7.~2027.6.) — 국민연금법 시행령 제5조, 보건복지부고시 제2026-31호", href: lawUrl("국민연금법시행령", "제5조") },
          { text: "건강보험료율 1만분의 719(근로자·사업주 절반씩) — 국민건강보험법 시행령 제44조①, 법 제76조①", href: lawUrl("국민건강보험법시행령", "제44조") },
          { text: "장기요양보험료 = 건강보험료 × (장기요양보험료율 ÷ 건강보험료율) — 노인장기요양보험법 제9조①, 2026년 요율 시행령 제4조", href: lawUrl("노인장기요양보험법", "제9조") },
          { text: "고용보험 근로자분 = 실업급여 보험료율 1.8%의 1/2 — 고용산재보험료징수법 제13조②, 시행령 제12조①2호", href: lawUrl("고용보험및산업재해보상보험의보험료징수등에관한법률시행령", "제12조") },
          { text: "근로소득 간이세액표·80%·120% 선택 — 소득세법 시행령 제194조①, 별표 2(2026.2.27. 개정)", href: lawUrl("소득세법시행령", "제194조") },
          { text: "소득세가 1천원 미만이면 떼지 않음 — 소득세법 제86조 1호", href: lawUrl("소득세법", "제86조") },
          { text: "지방소득세 = 원천징수 소득세의 10% — 지방세법 제103조의13①", href: lawUrl("지방세법", "제103조의13") },
          { text: "식사대 월 20만원 이하 비과세 — 소득세법 제12조제3호러목", href: lawUrl("소득세법", "제12조") },
          { text: "세금 10원 미만 끝수 버림 — 국고금 관리법 제47조①", href: lawUrl("국고금관리법", "제47조") },
        ]}
        notes={[
          "4대보험 10원 미만 버림은 4대사회보험 정보연계센터 「4대사회보험료 모의계산」(2026년) 기준입니다. 건강보험료는 국민건강보험법 제107조에도 근거가 있습니다.",
          "2027년 건강보험료율은 동결(7.19%), 장기요양보험료율은 0.9994%로 의결됐다는 보도 기준입니다. 장기요양 시행령은 아직 개정 전입니다.",
          "반영하지 않은 것: 두루누리 등 보험료 지원, 연말정산·중도정산, 학자금, 종된 근무지, 일용근로자.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="월급 실수령액 계산기"
      lead="세전 월급에서 4대보험과 소득세를 빼고 통장에 들어오는 돈을 바로 보여 줍니다."
      asOf="2026·2027년 요율, 2026.2.27. 개정 간이세액표 기준 (2026년 12월 25일 확인)"
      inputs={inputs}
      result={result}
      mobileBar={
        r.ok ? (
          <p className="truncate text-sm text-gray-600">
            실수령액 <b className="text-lg tabular-nums text-gray-900">{won(r.net)}</b>원
            <span className="ml-1 text-xs text-gray-400">공제 {won(r.deductions)}원</span>
          </p>
        ) : (
          <p className="truncate text-sm text-gray-500">{r.message}</p>
        )
      }
    />
  );
}
