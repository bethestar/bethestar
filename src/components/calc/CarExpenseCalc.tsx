"use client";

import { useMemo, useState } from "react";
import { calcCar, depCapPerYear, METHOD_LABEL, type Biz, type CarKind, type Method, type Plate, type Since } from "@/lib/calc/carExpense";
import { Basis, CalcPage, Card, Chip, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, Select, Steps, lawUrl, useSavedState, won } from "./CalcKit";

const INITIAL = {
  biz: "corp" as Biz,
  car: "passenger" as CarKind,
  special: false,
  // 오픈(2027.1.1.) 기준에 맞춰 새로 사는 차를 처음 값으로 둔다. 이미 있던 차는 "2026년까지"를 고른다.
  since: "y2027" as Since,
  ev: false,
  months: 12 as number | null,
  insured: "yes" as "yes" | "no",
  nth: "1" as "1" | "2",
  plate: "na" as Plate,
  log: "no" as "yes" | "no",
  logPct: 90 as number | null,
  use: { buy: true, lease: true, rent: true } as Record<Method, boolean>,
  buyCost: 60_000_000 as number | null,
  buyUpkeep: 6_000_000 as number | null,
  leaseMonthly: 1_200_000 as number | null,
  leaseInsTax: 2_500_000 as number | null,
  leaseRepair: null as number | null,
  leaseUpkeep: 3_000_000 as number | null,
  rentMonthly: 1_300_000 as number | null,
  rentUpkeep: 3_000_000 as number | null,
};

const n = (v: number | null) => v ?? 0;

export default function CarExpenseCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-car-v1", INITIAL);
  const [stepTab, setStepTab] = useState<Method>("buy");

  const r = useMemo(
    () =>
      calcCar({
        biz: s.biz,
        car: s.car,
        special: s.special,
        since: s.since,
        ev: s.ev,
        months: n(s.months) || 12,
        insured: s.insured === "yes",
        nth: s.nth === "2" ? 2 : 1,
        plate: s.plate,
        logPct: s.log === "yes" ? n(s.logPct) : null,
        buy: s.use.buy && s.buyCost !== null ? { cost: s.buyCost, upkeep: n(s.buyUpkeep) } : null,
        lease: s.use.lease && s.leaseMonthly !== null ? { monthly: s.leaseMonthly, insTax: n(s.leaseInsTax), repair: s.leaseRepair, upkeep: n(s.leaseUpkeep) } : null,
        rent: s.use.rent && s.rentMonthly !== null ? { monthly: s.rentMonthly, upkeep: n(s.rentUpkeep) } : null,
      }),
    [s],
  );

  const months = Math.min(12, Math.max(1, Math.ceil(n(s.months) || 12)));
  const best = r.results.length > 1 ? Math.max(...r.results.map((x) => x.allowed)) : null;
  const shownTab = r.results.find((x) => x.method === stepTab) ? stepTab : r.results[0]?.method;
  const shown = r.results.find((x) => x.method === shownTab);
  const corp = s.biz === "corp";
  const depCapYear = depCapPerYear(s);
  const ruleOff = s.car !== "passenger" || s.biz === "simple";

  const copyText = () => {
    const head = ["구분(원)", ...r.results.map((x) => METHOD_LABEL[x.method])];
    const rows: [string, (x: (typeof r.results)[number]) => number][] = [
      ["관련비용", (x) => x.total],
      ["업무사용금액", (x) => x.use],
      ["업무외 사용(불인정)", (x) => x.deny],
      ["다음 해 이월", (x) => x.carry],
      ["올해 경비 인정액", (x) => x.allowed],
    ];
    return [`업무용승용차 비용 비교 (${months}개월${r.limited ? `, 감가상각비 한도 ${won(r.depCap)}원` : ""})`, head.join("\t"), ...rows.map(([l, f]) => [l, ...r.results.map((x) => String(f(x)))].join("\t"))].join("\n");
  };

  const inputs = (
    <>
      <Card title="1. 사업자와 차량">
        <div className="space-y-3">
          <Field label="사업자">
            <Segmented
              ariaLabel="사업자"
              value={s.biz}
              onChange={(v) => set({ biz: v })}
              options={[
                { value: "corp", label: "법인" },
                { value: "double", label: "복식부기 개인" },
                { value: "simple", label: "간편장부 개인" },
              ]}
            />
          </Field>
          <Field label="차량">
            <Select
              ariaLabel="차량"
              value={s.car}
              onChange={(v) => set({ car: v })}
              options={[
                { value: "passenger", label: "승용차(8인승 이하, 경차 아님)" },
                { value: "excluded", label: "경차 · 9인승 이상 · 화물차 · 영업용 · 운구용" },
              ]}
            />
          </Field>
          {!ruleOff && (
            <Field label="취득일(리스·렌트는 임차 시작일)" hint={`감가상각비 한도 연 ${won(depCapYear / 10_000)}만원. 2026년 귀속 신고라면 "2026년까지"를 고르세요.`}>
              <Segmented
                ariaLabel="취득일"
                value={s.since}
                onChange={(v) => set({ since: v })}
                options={[
                  { value: "y2026", label: "2026년까지" },
                  { value: "y2027", label: "2027년부터" },
                ]}
              />
            </Field>
          )}
          {!ruleOff && s.since === "y2027" && !(corp && s.special) && (
            <Field label="차종" hint="하이브리드는 '그 밖의 차'">
              <Segmented
                ariaLabel="차종"
                value={s.ev ? "y" : "n"}
                onChange={(v) => set({ ev: v === "y" })}
                options={[
                  { value: "n", label: "그 밖의 차" },
                  { value: "y", label: "전기·수소차" },
                ]}
              />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="올해 보유·이용 기간">
              <NumberInput ariaLabel="보유 개월 수" value={s.months} onChange={(v) => set({ months: v })} unit="개월" min={1} max={12} />
            </Field>
            {corp && (
              <Field label="특정법인" hint="부동산임대업 주업 등">
                <Segmented
                  ariaLabel="특정법인"
                  value={s.special ? "y" : "n"}
                  onChange={(v) => set({ special: v === "y" })}
                  options={[
                    { value: "n", label: "아님" },
                    { value: "y", label: "해당" },
                  ]}
                />
              </Field>
            )}
          </div>
        </div>
      </Card>

      <Card title="2. 업무 사용 요건" aside={ruleOff ? <span className="text-xs text-gray-400">이 경우 제한 없음</span> : undefined}>
        <div className={`space-y-3 ${ruleOff ? "opacity-40" : ""}`}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="업무전용자동차보험">
              <Segmented
                ariaLabel="업무전용자동차보험"
                value={s.insured}
                onChange={(v) => set({ insured: v })}
                options={[
                  { value: "yes", label: "가입" },
                  { value: "no", label: "미가입" },
                ]}
              />
            </Field>
            <Field label="운행기록부">
              <Segmented
                ariaLabel="운행기록부"
                value={s.log}
                onChange={(v) => set({ log: v })}
                options={[
                  { value: "no", label: "안 씀" },
                  { value: "yes", label: "작성" },
                ]}
              />
            </Field>
          </div>
          {s.log === "yes" && (
            <Field label="운행기록상 업무사용비율" hint="업무용 주행거리 ÷ 총 주행거리">
              <NumberInput ariaLabel="업무사용비율" value={s.logPct} onChange={(v) => set({ logPct: v })} unit="%" min={0} max={100} step={0.1} />
            </Field>
          )}
          {!corp && s.insured === "no" && (
            <Field label="이 차는 몇 번째 업무용승용차인가요">
              <Segmented
                ariaLabel="몇 번째 차"
                value={s.nth}
                onChange={(v) => set({ nth: v })}
                options={[
                  { value: "1", label: "1대째" },
                  { value: "2", label: "2대째 이후" },
                ]}
              />
            </Field>
          )}
          {corp && (
            <Field label="법인 전용번호판(연두색)" hint="취득가액 8,000만원 이상 법인 차량. 렌트는 대여기간 1년 이상. 2024.1.1. 이후 등록·대여분.">
              <Select
                ariaLabel="전용번호판"
                value={s.plate}
                onChange={(v) => set({ plate: v })}
                options={[
                  { value: "na", label: "부착 대상 아님" },
                  { value: "yes", label: "대상 · 부착함" },
                  { value: "no", label: "대상 · 부착 안 함" },
                ]}
              />
            </Field>
          )}
        </div>
      </Card>

      <Card title="3. 방식별 금액">
        <div className="mb-4 flex flex-wrap gap-2">
          {(["buy", "lease", "rent"] as Method[]).map((m) => (
            <Chip key={m} on={s.use[m]} onClick={() => set({ use: { ...s.use, [m]: !s.use[m] } })}>
              {METHOD_LABEL[m]}
            </Chip>
          ))}
        </div>
        <div className="space-y-5">
          {s.use.buy && (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-semibold text-gray-800">매입</legend>
              <div className="grid grid-cols-2 gap-3">
                <Field label="취득가액(부가세 포함)">
                  <MoneyInput ariaLabel="취득가액" value={s.buyCost} onChange={(v) => set({ buyCost: v })} />
                </Field>
                <Field label="유지비(기간 합계)">
                  <MoneyInput ariaLabel="매입 유지비" value={s.buyUpkeep} onChange={(v) => set({ buyUpkeep: v })} />
                </Field>
              </div>
            </fieldset>
          )}
          {s.use.lease && (
            <fieldset className="space-y-3 border-t border-gray-100 pt-4 first:border-0 first:pt-0">
              <legend className="mb-2 text-sm font-semibold text-gray-800">리스 <span className="font-normal text-gray-400">· 시설대여업자</span></legend>
              <div className="grid grid-cols-2 gap-3">
                <Field label="월 리스료">
                  <MoneyInput ariaLabel="월 리스료" value={s.leaseMonthly} onChange={(v) => set({ leaseMonthly: v })} />
                </Field>
                <Field label="리스료 속 보험료·자동차세(기간)">
                  <MoneyInput ariaLabel="리스료 속 보험료 자동차세" value={s.leaseInsTax} onChange={(v) => set({ leaseInsTax: v })} />
                </Field>
                <Field label="리스료 속 수선유지비(기간)" hint="모르면 비워 두세요. 7%로 계산합니다.">
                  <MoneyInput ariaLabel="리스료 속 수선유지비" placeholder="비우면 7%" value={s.leaseRepair} onChange={(v) => set({ leaseRepair: v })} />
                </Field>
                <Field label="리스료 외 유지비(기간)">
                  <MoneyInput ariaLabel="리스 유지비" value={s.leaseUpkeep} onChange={(v) => set({ leaseUpkeep: v })} />
                </Field>
              </div>
            </fieldset>
          )}
          {s.use.rent && (
            <fieldset className="space-y-3 border-t border-gray-100 pt-4">
              <legend className="mb-2 text-sm font-semibold text-gray-800">렌트 <span className="font-normal text-gray-400">· 자동차대여사업자</span></legend>
              <div className="grid grid-cols-2 gap-3">
                <Field label="월 렌트료">
                  <MoneyInput ariaLabel="월 렌트료" value={s.rentMonthly} onChange={(v) => set({ rentMonthly: v })} />
                </Field>
                <Field label="렌트료 외 유지비(기간)">
                  <MoneyInput ariaLabel="렌트 유지비" value={s.rentUpkeep} onChange={(v) => set({ rentUpkeep: v })} />
                </Field>
              </div>
            </fieldset>
          )}
          <p className="text-xs leading-relaxed text-gray-400">유지비 = 유류비·통행료·수리비·자동차세·보험료·차량 대출이자 등. 처음 값은 예시입니다.</p>
        </div>
      </Card>
    </>
  );

  const result = (
    <>
      <Card title="올해 경비로 인정되는 금액">
        {r.results.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">비교할 방식을 고르고 금액을 넣어 주세요.</p>
        ) : (
          <>
            <div className="space-y-4">
              {r.results.map((x) => {
                const t = x.total || 1;
                const w = (v: number) => `${(Math.max(0, v) / t) * 100}%`;
                const top = best !== null && x.allowed === best && best > 0;
                return (
                  <div key={x.method}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-gray-800">
                        {METHOD_LABEL[x.method]}
                        {top && <span className="ml-1.5 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">가장 많이 인정</span>}
                      </span>
                      <span className={`text-[26px] font-bold leading-none tracking-tight tabular-nums sm:text-[30px] ${top ? "text-brand-700" : "text-gray-900"}`}>
                        {won(x.allowed)}
                        <span className="ml-0.5 text-sm font-medium text-gray-400">원</span>
                      </span>
                    </div>
                    <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`인정 ${won(x.allowed)}, 이월 ${won(x.carry)}, 불인정 ${won(x.deny)}원`}>
                      <span className="h-full bg-gray-900" style={{ width: w(x.allowed) }} />
                      <span className="h-full bg-gray-400" style={{ width: w(x.carry) }} />
                      <span className="h-full bg-[repeating-linear-gradient(135deg,#e5e7eb_0_5px,transparent_5px_9px)]" style={{ width: w(x.deny) }} />
                    </div>
                    <p className="mt-1 text-xs text-gray-500 tabular-nums">
                      관련비용 {won(x.total)} 중 이월 {won(x.carry)} · 불인정 {won(x.deny)}
                    </p>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-gray-500">
              <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-gray-900" />올해 인정</span>
              <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-gray-400" />다음 해로 이월</span>
              <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm border border-gray-300 bg-[repeating-linear-gradient(135deg,#e5e7eb_0_3px,transparent_3px_5px)]" />업무외 사용 불인정</span>
            </div>
            {r.zeroReason && <div className="mt-3"><Notice tone="warn">{r.zeroReason}</Notice></div>}
            {!r.limited && (
              <div className="mt-3">
                <Notice>{s.biz === "simple" ? "간편장부대상자는 업무용승용차 비용 제한(소득세법 제33조의2)을 받지 않아 전액을 인정액으로 보았습니다. 업무와 관련 없는 지출은 원래대로 경비가 아닙니다." : "고른 차량은 업무용승용차가 아니어서 관련비용·감가상각비 한도 없이 전액을 인정액으로 보았습니다."}</Notice>
              </div>
            )}
            <div className="mt-4 border-t border-gray-100 pt-4">
              <ResultTools copyText={copyText} onReset={reset} />
            </div>
          </>
        )}
      </Card>

      {r.results.length > 0 && (
        <Card title="명세">
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[360px] text-[13.5px] tabular-nums">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="px-1 py-2 text-left font-medium">원</th>
                  {r.results.map((x) => (
                    <th key={x.method} className="px-1 py-2 text-right font-medium">{METHOD_LABEL[x.method]}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-gray-800">
                {(
                  [
                    ["관련비용", (x) => x.total, ""],
                    [r.limited ? "업무사용비율" : "", (x) => x.ratio, "pct"],
                    ["업무사용금액", (x) => x.use, ""],
                    ["감가상각비(상당액) 업무분", (x) => x.depUse, "sub"],
                    [`${won(r.depCap)}원 초과 → 이월`, (x) => x.carry, "sub"],
                    ["올해 경비 인정액", (x) => x.allowed, "sum"],
                  ] as [string, (x: (typeof r.results)[number]) => number, string][]
                )
                  .filter(([l]) => l)
                  .map(([l, f, k]) => (
                    <tr key={l} className={k === "sum" ? "border-t-2 border-gray-900 font-bold" : "border-b border-gray-100"}>
                      <td className={`px-1 py-2 text-left ${k === "sub" ? "text-gray-500" : ""}`}>{l}</td>
                      {r.results.map((x) => (
                        <td key={x.method} className={`px-1 py-2 text-right ${k === "sub" ? "text-gray-500" : ""}`}>
                          {k === "pct" ? `${(Math.round(f(x) * 10000) / 100).toLocaleString("ko-KR")}%` : won(f(x))}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {shown && (
        <Card
          title="계산 과정"
          aside={
            r.results.length > 1 ? (
              <div className="flex gap-1">
                {r.results.map((x) => (
                  <button key={x.method} type="button" aria-pressed={x.method === shownTab} onClick={() => setStepTab(x.method)} className={`rounded-lg px-2.5 py-1 text-xs ${x.method === shownTab ? "bg-gray-900 font-medium text-white" : "text-gray-500 hover:bg-gray-100"}`}>
                    {METHOD_LABEL[x.method]}
                  </button>
                ))}
              </div>
            ) : undefined
          }
        >
          <Steps items={shown.steps} />
        </Card>
      )}

      <Basis
        items={[
          { text: "대상 차량·손금불산입 — 법인세법 제27조의2, 소득세법 제33조의2", href: lawUrl("법인세법", "제27조의2") },
          { text: "감가상각비 한도: 2026년까지 취득·임차 800만원, 2027년부터 전기·수소차 1,000만원·그 밖 700만원 — 법인세법 제27조의2③·부칙(법률 제22148호, 2026.12.22. 공포) 제7조", href: lawUrl("법인세법", "제27조의2") },
          { text: "개인사업자의 같은 한도 — 소득세법 제33조의2②·부칙(법률 제22151호, 2026.12.22. 공포) 제19조", href: lawUrl("소득세법", "제33조의2") },
          { text: "업무사용금액·보험·번호판·운행기록 없을 때 1,500만원·특정법인 — 법인세법 시행령 제50조의2", href: lawUrl("법인세법시행령", "제50조의2") },
          { text: "개인 복식부기의무자(보험 미가입 1대·2대째) — 소득세법 시행령 제78조의3", href: lawUrl("소득세법시행령", "제78조의3") },
          { text: "리스 감가상각비 상당액(7% 수선유지비)·렌트 70% — 법인세법 시행규칙 제27조의2⑥, 소득세법 시행규칙 제42조⑥", href: lawUrl("법인세법시행규칙", "제27조의2") },
          { text: "특정법인 요건 — 법인세법 시행령 제42조②", href: lawUrl("법인세법시행령", "제42조") },
          { text: "전용번호판 대상(취득가액 8,000만원 이상) — 국토교통부 「자동차 등록번호판 등의 기준에 관한 고시」 제1조의2제5호", href: "https://www.law.go.kr/admRulInfoP.do?admRulSeq=2100000268520" },
        ]}
        notes={[
          "2027년 한도는 2027.1.1. 시행하는 개정 법률의 금액입니다. 이월액을 다음 해에 넣는 방법은 시행령이 개정·공포되면 달라질 수 있습니다.",
          "사업연도는 12개월로 보고, 보유·이용 기간이 12개월보다 짧으면 관련비용 기준 1,500만원과 감가상각비 한도를 월수 비례로 줄였습니다(1개월 미만은 1개월).",
          "반영하지 않은 것: 보험 일부 기간 가입, 처분손실, 전년도 이월액, 사업연도 1년 미만 법인. 실제 신고 금액은 장부와 계약서로 확정하세요.",
        ]}
      />
    </>
  );

  const bestRow = r.results.length ? r.results.reduce((a, b) => (b.allowed > a.allowed ? b : a)) : null;
  return (
    <CalcPage
      title="업무용승용차 비용 비교 계산기"
      lead="같은 차를 사느냐, 리스하느냐, 렌트하느냐에 따라 올해 경비로 인정되는 금액을 나란히 비교합니다."
      asOf="2026년 12월 25일 기준 · 2027년 시행 개정 법인세법·소득세법 반영"
      inputs={inputs}
      result={result}
      mobileBar={
        bestRow ? (
          <p className="truncate text-sm text-gray-600">
            {r.results.length > 1 ? "가장 많이 인정 " : "인정액 "}
            <b className="text-gray-900">{METHOD_LABEL[bestRow.method]}</b> <b className="text-lg tabular-nums text-brand-700">{won(bestRow.allowed)}</b>원
          </p>
        ) : (
          <p className="text-sm text-gray-500">방식을 골라 주세요</p>
        )
      }
    />
  );
}
