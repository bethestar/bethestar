"use client";

import Link from "next/link";
import { useMemo } from "react";
import { KIND_HINT, KIND_LABEL, RATE_2PCT_FROM, calcWithholding, type Deadline, type Kind } from "@/lib/calc/withholding";
import { Basis, CalcPage, Card, DateInput, Field, MoneyInput, Notice, ResultTools, Select, Steps, lawUrl, useSavedState, won } from "./CalcKit";

/** 소득세법 법률 제22151호(2026.12.22. 공포, 2027.1.1. 시행) 판 — 국가법령정보센터 (시행일,공포번호,공포일)/조문 주소 */
const LAW_22151_129 = "https://www.law.go.kr/법령/소득세법/(20270101,22151,20261222)/제129조";

const INITIAL = {
  kind: "biz" as Kind,
  payDate: "2027-01-25",
  amount: 1_000_000 as number | null,
  half: false,
  actualCost: null as number | null,
  filedDate: "",
};

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const fmt = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}.${m}.${d}(${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
};

function DueRow({ label, due, basis }: { label: string; due: Deadline; basis: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="break-keep text-sm text-gray-700">{label}</p>
        <p className="text-xs text-gray-400">{basis}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[15px] font-semibold tabular-nums text-gray-900">{fmt(due.date)}</p>
        {due.reasons.length > 0 && (
          <p className="text-xs text-gray-400">
            <span className="block sm:inline">{fmt(due.raw)}</span> {due.reasons.join("·")} → 다음 날
          </p>
        )}
      </div>
    </div>
  );
}

export default function WithholdingCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-withholding-v1", INITIAL);
  const r = useMemo(
    () =>
      calcWithholding({
        kind: s.kind,
        payDate: s.payDate,
        amount: s.amount ?? 0,
        half: s.half,
        actualCost: s.actualCost ?? 0,
        filedDate: s.filedDate,
      }),
    [s],
  );
  const wage = s.kind === "wage";
  const total = r.incomeTax + r.localTax;
  const rateLabel = r.ratePct === null ? "" : `${r.ratePct}% (지방세 포함 ${(r.ratePct * 1.1).toFixed(1)}%)`;

  const copyText = () =>
    [
      `원천징수 (${KIND_LABEL[s.kind]}, 지급일 ${s.payDate})`,
      ...(wage
        ? []
        : [
            ["지급액", s.amount ?? 0].join("\t"),
            ["세율", rateLabel].join("\t"),
            ["소득세", r.incomeTax].join("\t"),
            ["지방소득세", r.localTax].join("\t"),
            ["실지급액", r.net].join("\t"),
          ]),
      ...(r.pay ? [["원천세 납부기한", r.pay.date].join("\t")] : []),
      ...(r.slip ? [["간이지급명세서 기한", r.slip.date].join("\t")] : []),
      ...(r.penalty ? [["가산세", r.penalty.amount].join("\t")] : []),
    ].join("\n");

  const inputs = (
    <>
      <Card title="1. 무엇을 지급했나요">
        <div className="space-y-3">
          <Field label="소득 종류" hint={KIND_HINT[s.kind]}>
            <Select ariaLabel="소득 종류" value={s.kind} onChange={(v) => set({ kind: v })} options={(Object.keys(KIND_LABEL) as Kind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="지급일" hint="일한 달이 아니라 돈을 준 날">
              <DateInput ariaLabel="지급일" value={s.payDate} onChange={(v) => set({ payDate: v })} />
            </Field>
            <Field label={wage ? "급여(가산세 계산용)" : "지급액(세전)"}>
              <MoneyInput ariaLabel="지급액" value={s.amount} onChange={(v) => set({ amount: v })} />
            </Field>
          </div>
          {s.kind === "other" && (
            <Field label="실제 필요경비" hint="받은 금액의 60%보다 클 때만 입력">
              <MoneyInput ariaLabel="실제 필요경비" value={s.actualCost} onChange={(v) => set({ actualCost: v })} />
            </Field>
          )}
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-gray-900" checked={s.half} onChange={(e) => set({ half: e.target.checked })} />
            <span>
              원천세 반기납부 승인을 받았어요
              <span className="block text-xs text-gray-400">납부기한이 1.10·7.10으로 바뀌어요(소득세법 제128조②)</span>
            </span>
          </label>
        </div>
      </Card>

      <Card title="2. 간이지급명세서 제출일 (선택)">
        <Field label="제출했거나 낼 날짜" hint="넣으면 늦었을 때 가산세를 계산해요">
          <DateInput ariaLabel="간이지급명세서 제출일" value={s.filedDate} onChange={(v) => set({ filedDate: v })} />
        </Field>
      </Card>
    </>
  );

  const result = !r.ok ? (
    <Card title="결과">
      <p className="text-sm text-gray-500">지급일을 넣으면 세액과 기한을 보여 드려요.</p>
    </Card>
  ) : (
    <>
      <Card title={wage ? "제출·납부 기한" : "원천징수 세액"} aside={!wage && <span className="text-xs text-gray-500">{rateLabel}</span>}>
        {!wage && (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-[34px] font-bold leading-none tracking-tight text-gray-900 sm:text-[40px]">{won(total)}</span>
              <span className="text-sm text-gray-500">원 떼고</span>
            </div>
            <p className="mt-2 text-sm text-gray-600">
              실지급액 <b className="text-gray-900">{won(r.net)}원</b>
              <span className="ml-2 text-xs text-gray-400">
                소득세 {won(r.incomeTax)} · 지방소득세 {won(r.localTax)}
              </span>
            </p>
            {r.oldTotal !== null && (
              <p className="mt-2 text-[13px] text-teal-700">
                2026년까지의 3%였다면 {won(r.oldTotal)}원 → {won(r.oldTotal - total)}원 덜 떼요
              </p>
            )}
            <div className="mt-3 space-y-2">
              {s.kind === "biz" && s.payDate < RATE_2PCT_FROM && <Notice>{RATE_2PCT_FROM.slice(0, 4)}년 1월 1일 이후에 지급하면 2%가 적용돼요. 지급일 기준이라 12월에 일한 대가도 1월에 주면 2%예요.</Notice>}
              {r.belowThreshold && <Notice>기타소득금액이 5만원 이하라 원천징수할 세금이 없어요(소득세법 제84조 3호). 간이지급명세서는 세금이 없어도 아래 기한까지 내야 해요(제164조의3①3호).</Notice>}
              {r.minor === "waived" && <Notice>소득세가 1천원 미만이라 떼지 않아요(소득세법 제86조 1호). 지방소득세도 없어요.</Notice>}
              {r.minor === "withheld" && <Notice>소득세가 1천원 미만이어도 떼요. 계속·반복해서 하는 인적용역은 소액이라도 원천징수해요(소득세법 제86조 1호, 시행령 제149조의3).</Notice>}
            </div>
          </>
        )}
        {wage && (
          <Notice>
            상용 근로소득 세액은 간이세액표로 정해져요.{" "}
            <Link href="/calculator/net-pay" className="text-brand-700 underline underline-offset-2">
              실수령액 계산기
            </Link>
            에서 계산하세요.
          </Notice>
        )}
        <div className={`${wage ? "mt-3" : "mt-4 border-t border-gray-100 pt-1"} divide-y divide-gray-100`}>
          {r.pay && <DueRow label="원천세·지방소득세 납부" due={r.pay} basis={s.half ? "소득세법 제128조② · 지방세법 제103조의13②" : "소득세법 제128조① · 지방세법 제103조의13②"} />}
          {r.slip && <DueRow label={`간이지급명세서 제출${r.slipHalfWage ? " (반기)" : ""}`} due={r.slip} basis={r.slipBasis} />}
        </div>
        {wage && !r.slipHalfWage && s.payDate.slice(0, 4) <= (s.half ? "2028" : "2027") && (
          <p className="mt-2 text-xs text-gray-500">
            {s.payDate.slice(0, 4)}년 지급분은 반기 기한까지 내도 가산세가 없어요(제81조의11③1호).
          </p>
        )}
        {r.penalty && (
          <div className={`mt-3 rounded-xl px-3.5 py-2.5 text-[13px] ${r.penalty.amount > 0 ? "bg-brand-50 text-brand-900" : "bg-teal-50 text-teal-900"}`}>
            {r.penalty.amount > 0 ? <b>가산세 {won(r.penalty.amount)}원 · </b> : null}
            {r.penalty.note}
          </div>
        )}
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>

      <Card title="계산 과정">
        <Steps items={r.steps} />
      </Card>

      <Basis
        items={[
          { text: "원천징수세율(사업소득 2026년까지 3%, 기타소득 20%) — 소득세법 제129조①", href: lawUrl("소득세법", "제129조") },
          { text: "2027년 사업소득 2%·3% 예외 — 소득세법 법률 제22151호(2026.12.22. 공포, 2027.1.1. 시행) 제129조①3호, 부칙 제16조", href: LAW_22151_129 },
          { text: "인적용역 기타소득 필요경비 60% — 소득세법 시행령 제87조", href: lawUrl("소득세법시행령", "제87조") },
          { text: "기타소득 과세최저한(건별 5만원) — 소득세법 제84조", href: lawUrl("소득세법", "제84조") },
          { text: "소액 부징수(1천원 미만) — 소득세법 제86조", href: lawUrl("소득세법", "제86조") },
          { text: "원천세 납부기한·반기납부 — 소득세법 제128조", href: lawUrl("소득세법", "제128조") },
          { text: "개인지방소득세 특별징수 10% — 지방세법 제103조의13", href: lawUrl("지방세법", "제103조의13") },
          { text: "간이지급명세서 제출 — 소득세법 제164조의3", href: lawUrl("소득세법", "제164조의3") },
          { text: "간이지급명세서 가산세·2027년 근로소득 면제 — 소득세법 제81조의11", href: lawUrl("소득세법", "제81조의11") },
          { text: "10원 미만 끝수 버림 — 국고금 관리법 제47조", href: lawUrl("국고금관리법", "제47조") },
        ]}
        notes={[
          "2026년 12월 18일 국가법령정보센터 현행 조문과 2026년 12월 22일 공포된 소득세법(법률 제22151호)으로 확인했습니다.",
          "사업소득 2%(2027.1.1 이후 지급분)와 3%로 남는 소득(보험모집·방문판매·음료배달, 의료보건 용역)은 2026.12.22. 공포된 소득세법(법률 제22151호, 2027.1.1. 시행) 기준입니다. 의료보건 용역의 범위는 시행령으로 정하며, 개정 시행령이 공포되면 3%가 적용되는 범위가 달라질 수 있습니다.",
          "상용 근로소득 간이지급명세서 매월 제출은 법률 제19196호 부칙 제6조 기준이고, 2026.12.22. 공포된 개정법에서도 바뀌지 않았습니다. 반기 제출을 유지하는 개정안이 국회에 계류 중이라는 보도가 있어 바뀔 수 있습니다.",
          "기한이 토·일요일·공휴일이면 다음 날로 미룹니다(국세기본법 제5조①).",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="원천징수 세액·간이지급명세서 기한"
      lead="지급일과 금액을 넣으면 뗄 세금, 납부·제출 기한, 늦었을 때 가산세를 보여 줍니다. 2027년 바뀌는 세율·매월 제출까지 반영했어요."
      asOf="2026년 12월 18일 현행 법령 + 2026년 12월 22일 공포 소득세법(2027년 시행) 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          {wage ? (
            <b className="text-lg text-gray-900">{r.slip ? fmt(r.slip.date) : "—"}</b>
          ) : (
            <>
              <b className="text-lg text-gray-900">{won(total)}원</b>
              <span className="ml-1.5 text-xs text-gray-400">{rateLabel}</span>
            </>
          )}
        </p>
      }
    />
  );
}
