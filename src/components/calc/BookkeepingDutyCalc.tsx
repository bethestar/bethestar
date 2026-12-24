"use client";

import Link from "next/link";
import { useMemo } from "react";
import { GROUP_LABEL, GROUP_LIMIT, INDUSTRIES, industryGroup, industryLabel, judgeDuty, type Always } from "@/lib/calc/bookkeepingDuty";
import { Basis, CalcPage, Card, Field, MoneyInput, Notice, ResultTools, Segmented, Select, Steps, lawUrl, useSavedState, won } from "./CalcKit";

const THIS_YEAR = 2026;

const INITIAL = {
  year: String(THIS_YEAR + 1),
  isNew: "no" as "no" | "yes",
  always: "none" as Always,
  rows: [
    { industry: "food", amount: 120_000_000 as number | null },
    { industry: "trade", amount: 60_000_000 as number | null },
  ],
};

const INDUSTRY_OPTIONS = INDUSTRIES.map((x) => ({ value: x.value, label: `${x.label} · ${GROUP_LABEL[x.group]}` }));

export default function BookkeepingDutyCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-bookkeeping-v1", INITIAL);
  const year = Number(s.year);
  const r = useMemo(
    () => judgeDuty({ year, isNew: s.isNew === "yes", always: s.always, rows: s.rows.map((x) => ({ industry: x.industry, amount: x.amount ?? 0 })) }),
    [s, year],
  );
  const simple = r.duty === "simple";
  const needRows = s.isNew === "no" && s.always === "none";
  const setRow = (k: number, p: Partial<(typeof s.rows)[number]>) => set({ rows: s.rows.map((x, i) => (i === k ? { ...x, ...p } : x)) });

  const copyText = () =>
    [
      `장부 의무 판정 ${year}년 귀속`,
      ["결과", simple ? "간편장부대상자" : "복식부기의무자"].join("\t"),
      ["이유", r.reason].join("\t"),
      ...(needRows ? [["업종", `${year - 1}년 수입금액`, "기준금액"].join("\t"), ...s.rows.map((x) => [industryLabel(x.industry), x.amount ?? 0, GROUP_LIMIT[industryGroup(x.industry)]].join("\t"))] : []),
      ...(r.converted !== null && r.limit !== null ? [["환산 수입금액", Math.floor(r.converted), r.limit].join("\t")] : []),
    ].join("\n");

  const inputs = (
    <>
      <Card title="1. 판정할 해">
        <div className="grid grid-cols-2 gap-3">
          <Field label="귀속 연도" hint={`${year}년 장부 의무 = ${year - 1}년 수입금액으로 판정`}>
            <Select
              ariaLabel="귀속 연도"
              value={s.year}
              onChange={(v) => set({ year: v })}
              options={[THIS_YEAR - 1, THIS_YEAR, THIS_YEAR + 1].map((y) => ({ value: String(y), label: `${y}년` }))}
            />
          </Field>
          <Field label={`${year}년에 사업을 새로 시작`}>
            <Segmented
              ariaLabel="신규 개시"
              value={s.isNew}
              onChange={(v) => set({ isNew: v })}
              options={[
                { value: "no", label: "아니요" },
                { value: "yes", label: "예" },
              ]}
            />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="업종 특례">
            <Select
              ariaLabel="업종 특례"
              value={s.always}
              onChange={(v) => set({ always: v })}
              options={[
                { value: "none", label: "해당 없음" },
                { value: "medical", label: "의료업·수의업·약국" },
                { value: "pro", label: "변호사·세무사·회계사 등 전문직" },
              ]}
            />
          </Field>
        </div>
      </Card>

      {needRows && (
        <Card title={`2. ${year - 1}년 업종별 수입금액`} aside={<span className="text-xs text-gray-400">겸영·사업장 여럿이면 줄 추가</span>}>
          <div className="space-y-3">
            {s.rows.map((row, k) => (
              <div key={k} className="rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                  <Field label={`업종 ${k + 1}`}>
                    <Select ariaLabel={`업종 ${k + 1}`} value={row.industry} onChange={(v) => setRow(k, { industry: v })} options={INDUSTRY_OPTIONS} />
                  </Field>
                  {s.rows.length > 1 && (
                    <button
                      type="button"
                      aria-label={`업종 ${k + 1} 지우기`}
                      onClick={() => set({ rows: s.rows.filter((_, i) => i !== k) })}
                      className="mb-1 h-10 w-10 rounded-lg text-gray-400 hover:bg-white hover:text-gray-700"
                    >
                      ✕
                    </button>
                  )}
                </div>
                <div className="mt-2">
                  <MoneyInput ariaLabel={`업종 ${k + 1} 수입금액`} value={row.amount} onChange={(v) => setRow(k, { amount: v })} />
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => set({ rows: [...s.rows, { industry: "etc-a", amount: null }] })}
            className="mt-3 min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm text-gray-600 hover:border-gray-400 hover:bg-gray-50"
          >
            + 업종 추가
          </button>
          <p className="mt-3 text-xs leading-relaxed text-gray-400">
            결정·경정으로 늘어난 수입금액은 넣고, 사업용 유형자산(차량·기계 등)을 판 금액은 빼세요(영 제208조⑤2호). 처음 값은 예시입니다.
          </p>
        </Card>
      )}
    </>
  );

  const result = (
    <>
      <Card title={`${year}년 장부 의무`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={`text-[34px] font-bold leading-none tracking-tight sm:text-[40px] ${simple ? "text-teal-700" : "text-brand-700"}`}>{simple ? "간편장부대상자" : "복식부기의무자"}</span>
        </div>
        <p className="mt-2 text-sm text-gray-600">{r.reason}</p>

        {r.converted !== null && r.limit !== null && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-gray-500">
              <span>환산 수입금액 {won(r.converted)}원</span>
              <span>기준금액 {won(r.limit)}원</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
              <div className={`h-full rounded-full ${simple ? "bg-teal-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (r.converted / r.limit) * 100)}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-gray-500">
              {simple ? `기준금액까지 ${won(r.limit - r.converted)}원 남음` : r.converted === r.limit ? "기준금액과 같음 — 미달이 아니라 복식부기의무자" : `기준금액보다 ${won(r.converted - r.limit)}원 많음`}
            </p>
          </div>
        )}

        <div className="mt-4 space-y-2">
          {!simple && (
            <Notice>
              복식부기의무자는 업무용승용차 비용 특례(소득세법 제33조의2)가 적용돼요.{" "}
              <Link href="/calculator/car-expense" className="font-medium text-brand-700 underline underline-offset-2">
                업무용승용차 계산기
              </Link>
            </Notice>
          )}
          {!simple && s.always === "none" && (
            <Notice>
              같은 수입금액 기준으로 전전년도 복식부기의무자에 해당하면 간이과세가 배제돼요(부가가치세법 시행령 제109조②10호).{" "}
              <Link href="/calculator/simple-vat" className="font-medium text-brand-700 underline underline-offset-2">
                간이과세 판정
              </Link>
            </Notice>
          )}
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>

      <Card title="판정 과정">
        <Steps items={r.steps} />
      </Card>

      <Basis
        items={[
          { text: "복식부기 장부 의무, 간편장부대상자·복식부기의무자 구분 — 소득세법 제160조①~③", href: lawUrl("소득세법", "제160조") },
          { text: "간편장부대상자: 신규 개시자, 직전 연도 수입금액 3억·1억5천만·7천500만원 미달 — 소득세법 시행령 제208조⑤", href: lawUrl("소득세법시행령", "제208조") },
          { text: "겸영·사업장 2 이상 환산식 — 같은 영 제208조⑦", href: lawUrl("소득세법시행령", "제208조") },
          { text: "제외: 의료업·수의업·약국(영 제147조의2), 전문직 사업자(부가가치세법 시행령 제109조②7호)", href: lawUrl("소득세법시행령", "제147조의2") },
          { text: "욕탕업 1억5천만원 — 소득세법 시행규칙 제95조의2", href: lawUrl("소득세법시행규칙", "제95조의2") },
        ]}
        notes={[
          "2026년 12월 14일 국가법령정보센터 현행 조문으로 확인했습니다.",
          "업종은 영 제208조⑤ 각 목의 업종명으로 고릅니다. 업종의 범위는 이 법에 특별한 규정이 있는 경우를 빼고 한국표준산업분류를 따릅니다(소득세법 제19조③).",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="장부 의무 판정"
      lead="간편장부대상자인지 복식부기의무자인지, 업종별 수입금액만 넣으면 바로 판정합니다. 겸영도 환산식으로 계산해요."
      asOf="2026년 12월 14일 현행 법령 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          {year}년 <b className={`text-lg ${simple ? "text-teal-700" : "text-brand-700"}`}>{simple ? "간편장부대상자" : "복식부기의무자"}</b>
        </p>
      }
    />
  );
}
