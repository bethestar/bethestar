"use client";

/**
 * 양도소득세 1건(2017.1.1.~2026.12.31. 양도). 계산은 src/lib/calc/ltcg.ts.
 * 기본 칸만 보이고, 해당하는 항목을 누르면 그 칸이 열린다(사용자 선택 B안, 2026-12-22).
 * 누르지 않은 항목은 넣어 둔 값이 있어도 계산에 넣지 않는다.
 */
import Link from "next/link";
import { useMemo } from "react";
import { calcLtcg, SALE_TO, validateLtcg, type AssetKind, type Cost, type LtcgInput, type LtcgResult } from "@/lib/calc/ltcg";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, signed, Steps, useSavedState, won } from "./CalcKit";

type Extra = "expense" | "share" | "newBuilding" | "depreciation" | "basicUsed" | "unregistered";
const INITIAL = {
  asset: "house" as AssetKind,
  acq: "",
  sale: "",
  price: null as number | null,
  known: true,
  /** 산 금액을 모를 때 대신 쓸 금액 */
  substitute: "converted" as Exclude<Cost["kind"], "actual">,
  actual: null as number | null,
  estimated: null as number | null,
  stdAcq: null as number | null,
  stdSale: null as number | null,
  on: { expense: false, share: false, newBuilding: false, depreciation: false, basicUsed: false, unregistered: false } as Record<Extra, boolean>,
  capex: null as number | null,
  selling: null as number | null,
  shareNum: 1 as number | null,
  shareDen: 2 as number | null,
  nbKind: "new" as "new" | "extension",
  nbDate: "",
  nbValue: null as number | null,
  nbOver85: false,
  nbOldContract: false,
  depreciation: null as number | null,
  basicUsed: null as number | null,
};
type State = typeof INITIAL;

const LAW = "/tax/income-tax/law";
const DECREE = "/tax/income-tax/enforcement-decree";
const COMPARE = "/calculator/capital-gains-calc";
const two = "grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3";

/** 신축·증축 가산세 칸을 볼 필요가 있는지: 건물이 있고 감정가액·환산취득가액을 쓸 때만(소득세법 제114조의2) */
const penaltyPossible = (s: State) => s.asset !== "land" && !s.known && s.substitute !== "comparable";

function read(s: State): { missing: string[]; input: LtcgInput } {
  const missing: string[] = [];
  const need = (n: number | null, name: string) => {
    if (n === null) missing.push(name);
    return n ?? 0;
  };
  if (!s.acq) missing.push("취득일");
  if (!s.sale) missing.push("양도일");
  const salePrice = need(s.price || null, "양도가액");
  let cost: Cost;
  if (s.known) cost = { kind: "actual", amount: need(s.actual, "취득가액") };
  else if (s.substitute === "converted") cost = { kind: "converted", stdAcq: need(s.stdAcq || null, "취득 때 기준시가"), stdSale: need(s.stdSale || null, "양도 때 기준시가") };
  else cost = { kind: s.substitute, amount: need(s.estimated, s.substitute === "appraisal" ? "감정가액" : "매매사례가액"), stdAcq: need(s.stdAcq || null, "취득 때 기준시가") };
  const nb = s.on.newBuilding && penaltyPossible(s);
  if (nb && !s.nbDate) missing.push(s.nbKind === "new" ? "신축 건물 취득일" : "증축일");
  const nbValue = nb ? need(s.nbValue, s.nbKind === "new" ? "건물분 가액" : "증축분 가액") : 0;
  return {
    missing,
    input: {
      asset: s.asset,
      acqDate: s.acq,
      saleDate: s.sale,
      salePrice,
      cost,
      capex: s.on.expense ? (s.capex ?? 0) : 0,
      sellingCost: s.on.expense ? (s.selling ?? 0) : 0,
      depreciation: s.on.depreciation ? (s.depreciation ?? 0) : 0,
      share: s.on.share ? { num: s.shareNum ?? 0, den: s.shareDen ?? 0 } : { num: 1, den: 1 },
      unregistered: s.on.unregistered,
      basicUsed: s.on.basicUsed ? (s.basicUsed ?? 0) : 0,
      ...(nb && { newBuilding: { kind: s.nbKind, date: s.nbDate, value: nbValue, over85: s.nbOver85, contractBefore2020: s.nbOldContract } }),
    },
  };
}

/** 빼는 금액. 0이 "-0"으로 찍히지 않게 */
const minus = (n: number) => (n ? -n : 0);
type Row = { label: string; sub?: string; value: number; strong?: boolean };
function rowsOf(r: LtcgResult, i: LtcgInput): Row[] {
  const basis = { actual: "", converted: "환산", appraisal: "감정가액", comparable: "매매사례가액" }[i.cost.kind];
  const lump = i.cost.kind !== "actual" && !r.usedActualExpense;
  return [
    { label: "양도가액", sub: i.share.num !== i.share.den ? `지분 ${i.share.num}/${i.share.den}` : "", value: r.sale },
    { label: "취득가액", sub: r.usedActualExpense ? "실제 경비가 더 커서 뺌" : basis, value: minus(r.acquisition) },
    { label: lump ? "개산공제" : "필요경비", sub: lump ? `기준시가 ${i.unregistered ? "0.3" : "3"}%` : "", value: minus(r.otherExpense) },
    { label: "양도차익", value: r.gain, strong: true },
    { label: "장기보유특별공제", sub: i.unregistered ? "미등기는 없음" : `보유 ${r.holdYears}년 · ${r.ltdRate}%`, value: minus(r.ltd) },
    { label: "기본공제", value: minus(r.basic) },
    { label: "과세표준", value: r.taxBase, strong: true },
    { label: "양도소득세", sub: r.taxBase > 0 ? r.rateLabel : "", value: r.tax },
    ...(r.penalty > 0 ? [{ label: "신축·증축 가산세", sub: "건물분 5%", value: r.penalty }] : []),
    { label: "지방소득세", sub: r.localPenalty > 0 ? "가산세 0.5% 포함" : "", value: r.localTax + r.localPenalty },
  ];
}

export default function LtcgCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-ltcg-v1", INITIAL);
  const { missing, input } = useMemo(() => read(s), [s]);
  const late = s.sale > SALE_TO;
  // 빈칸이 남아 있으면 금액 오류 대신 날짜 오류만 먼저 알린다
  const errors = useMemo(() => {
    const all = validateLtcg(input);
    return missing.length ? all.filter((e) => /전에 취득|전 양도|2027년 이후|앞서요|늦어요/.test(e)) : all;
  }, [input, missing]);
  const r = useMemo(() => (missing.length || errors.length ? null : calcLtcg(input)), [input, missing, errors]);
  const rows = r ? rowsOf(r, input) : [];
  const flip = (k: Extra) => set({ on: { ...s.on, [k]: !s.on[k] } });
  const money = (k: "price" | "actual" | "estimated" | "stdAcq" | "stdSale" | "capex" | "selling" | "nbValue" | "depreciation" | "basicUsed", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <MoneyInput ariaLabel={label} value={s[k]} onChange={(v) => set({ [k]: v })} />
    </Field>
  );
  const askPenalty = penaltyPossible(s);
  const askOldContract = s.sale >= "2020-01-01" && (s.nbKind === "extension" || s.substitute === "appraisal");

  const copyText = () =>
    r
      ? [
          "양도소득세",
          ["취득일", s.acq].join("\t"),
          ["양도일", s.sale].join("\t"),
          ...rows.map((x) => [x.label, x.value, x.sub ?? ""].join("\t")),
          ["합계", r.total].join("\t"),
          ...r.cautions,
        ].join("\n")
      : "";

  const inputs = (
    <>
      <Card title="1. 무엇을 언제 팔았나요">
        <div className="space-y-3">
          <Segmented
            ariaLabel="자산"
            value={s.asset}
            onChange={(v) => set({ asset: v })}
            options={[
              { value: "house", label: "주택" },
              { value: "building", label: "상가·건물" },
              { value: "land", label: "토지" },
            ]}
          />
          <div className={two}>
            <Field label="취득일">
              <DateInput ariaLabel="취득일" value={s.acq} onChange={(v) => set({ acq: v })} />
            </Field>
            <Field label="양도일">
              <DateInput ariaLabel="양도일" value={s.sale} onChange={(v) => set({ sale: v })} />
            </Field>
          </div>
          {money("price", "양도가액", s.on.share ? "지분을 나누기 전 전체 금액" : undefined)}
        </div>
      </Card>

      <Card title="2. 얼마에 샀나요">
        <div className="space-y-3">
          <Segmented
            ariaLabel="산 금액"
            value={s.known ? "known" : "unknown"}
            onChange={(v) => set({ known: v === "known" })}
            options={[
              { value: "known", label: "산 금액을 알아요" },
              { value: "unknown", label: "금액을 몰라요" },
            ]}
          />
          {s.known ? (
            money("actual", "취득가액", "산 금액에 취득세·법무사 비용 등을 더한 금액")
          ) : (
            <>
              <div>
                <Segmented
                  ariaLabel="대신 쓸 금액"
                  value={s.substitute}
                  onChange={(v) => set({ substitute: v })}
                  options={[
                    { value: "comparable", label: "매매사례" },
                    { value: "appraisal", label: "감정가액" },
                    { value: "converted", label: "환산가액" },
                  ]}
                />
                <p className="mt-1 text-xs leading-relaxed text-gray-400">매매사례가액, 감정가액, 환산취득가액 순서로 써요</p>
              </div>
              <div className={two}>
                {s.substitute !== "converted" && money("estimated", s.substitute === "appraisal" ? "감정가액" : "매매사례가액")}
                {money("stdAcq", "취득 때 기준시가")}
                {s.substitute === "converted" && money("stdSale", "양도 때 기준시가")}
              </div>
            </>
          )}
        </div>
      </Card>

      <Card title="3. 해당하는 것만 누르세요">
        <div className="flex flex-wrap gap-2">
          <Chip on={s.on.expense} onClick={() => flip("expense")}>수리비·중개수수료</Chip>
          <Chip on={s.on.share} onClick={() => flip("share")}>공동소유</Chip>
          {askPenalty && <Chip on={s.on.newBuilding} onClick={() => flip("newBuilding")}>5년 안에 신축·증축</Chip>}
          <Chip on={s.on.depreciation} onClick={() => flip("depreciation")}>감가상각비</Chip>
          <Chip on={s.on.basicUsed} onClick={() => flip("basicUsed")}>기본공제 이미 씀</Chip>
          <Chip on={s.on.unregistered} onClick={() => flip("unregistered")}>미등기</Chip>
        </div>
        <div className="space-y-3 *:first:mt-4">
          {s.on.expense && (
            <div className={two}>
              {money("capex", "자본적지출액", "가치를 높인 큰 수리")}
              {money("selling", "양도비", "팔 때 중개수수료 등")}
            </div>
          )}
          {s.on.share && (
            <div className={two}>
              <Field label="내 지분" hint="예: 1/2이면 1">
                <NumberInput ariaLabel="내 지분" unit="" min={1} max={1_000_000} value={s.shareNum} onChange={(v) => set({ shareNum: v })} />
              </Field>
              <Field label="전체 지분" hint="예: 1/2이면 2">
                <NumberInput ariaLabel="전체 지분" unit="" min={1} max={1_000_000} value={s.shareDen} onChange={(v) => set({ shareDen: v })} />
              </Field>
            </div>
          )}
          {s.on.newBuilding && askPenalty && (
            <div className="space-y-3">
              <Segmented
                ariaLabel="신축·증축"
                value={s.nbKind}
                onChange={(v) => set({ nbKind: v })}
                options={[
                  { value: "new", label: "신축" },
                  { value: "extension", label: "증축" },
                ]}
              />
              <div className={two}>
                <Field label={s.nbKind === "new" ? "신축 건물 취득일" : "증축일"}>
                  <DateInput ariaLabel={s.nbKind === "new" ? "신축 건물 취득일" : "증축일"} value={s.nbDate} onChange={(v) => set({ nbDate: v })} />
                </Field>
                {money("nbValue", s.nbKind === "new" ? "건물분 가액" : "증축분 가액", s.substitute === "converted" ? "환산취득가액 중 그 부분" : "감정가액 중 그 부분")}
              </div>
              <div className="flex flex-wrap gap-2">
                {s.nbKind === "extension" && <Chip on={s.nbOver85} onClick={() => set({ nbOver85: !s.nbOver85 })}>증축 면적 85㎡ 초과</Chip>}
                {askOldContract && <Chip on={s.nbOldContract} onClick={() => set({ nbOldContract: !s.nbOldContract })}>2019년까지 계약금 받음</Chip>}
              </div>
            </div>
          )}
          {s.on.depreciation && money("depreciation", "감가상각비", "사업소득 경비로 넣은 금액")}
          {s.on.basicUsed && money("basicUsed", "이미 쓴 기본공제", "같은 해 다른 부동산을 팔 때 뺀 금액")}
        </div>
      </Card>
    </>
  );

  const result = (
    <>
      <Card title="낼 세금">
        {r ? (
          <>
            <p className="text-[34px] font-bold leading-none tracking-tight text-gray-900 tabular-nums sm:text-[40px]">
              {won(r.total)}
              <span className="ml-1 text-xl font-semibold">원</span>
            </p>
            <p className="mt-2 text-sm text-gray-500">
              양도소득세와 지방소득세를 더한 금액이에요{s.on.share ? "(내 지분)" : ""}.
            </p>
            <dl className="mt-4 divide-y divide-gray-100 border-y border-gray-100">
              {rows.map((x) => (
                <div key={x.label} data-row={x.label} className={`flex items-baseline justify-between gap-3 py-2 print:py-1 ${x.strong ? "font-semibold text-gray-900" : "text-gray-600"}`}>
                  <dt className="min-w-0 text-sm">
                    {x.label}
                    {x.sub && <span className="ml-1.5 inline-block text-xs font-normal text-gray-400">{x.sub}</span>}
                  </dt>
                  <dd className="shrink-0 text-[15px] tabular-nums">{x.value < 0 ? signed(x.value) : won(x.value)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <>
            <p className="text-[34px] font-bold leading-none tracking-tight text-gray-400 sm:text-[40px]">{errors.length ? "확인해 주세요" : "입력해 주세요"}</p>
            {errors.map((e) => (
              <p key={e} className="mt-2.5 text-sm text-brand-700">{e}</p>
            ))}
            {late ? (
              <Link href={COMPARE} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-brand-200 px-4 text-sm font-medium text-brand-700 hover:border-brand-400">
                양도 시점 비교 계산기 열기
              </Link>
            ) : (
              missing.length > 0 && <p className="mt-2.5 text-sm text-gray-500">남은 칸: {missing.join(", ")}</p>
            )}
          </>
        )}
        <div className="mt-4 space-y-2 print:mt-2 print:space-y-1">
          {r?.cautions.map((c) => <Notice key={c} tone="warn">{c}</Notice>)}
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>

      {r && (
        <details className="group rounded-2xl border border-gray-200 bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-gray-800 sm:px-5">
            계산 과정
            <span className="text-gray-400 transition group-open:rotate-180">⌄</span>
          </summary>
          <div className="border-t border-gray-100 px-4 py-4 sm:px-5">
            <Steps items={r.steps} />
          </div>
        </details>
      )}

      <Basis
        items={[
          { text: "양도차익·장기보유특별공제·보유기간 — 소득세법 제95조", href: `${LAW}#a95` },
          { text: "취득가액·필요경비·감가상각비 — 같은 법 제97조", href: `${LAW}#a97` },
          { text: "기본공제 250만원 — 같은 법 제103조", href: `${LAW}#a103` },
          { text: "세율(기본·단기 보유·미등기) — 같은 법 제104조", href: `${LAW}#a104` },
          { text: "신축·증축 건물 가산세 — 같은 법 제114조의2", href: `${LAW}#a114-2` },
          { text: "개산공제 — 같은 법 시행령 제163조 제6항", href: `${DECREE}#a163` },
          { text: "환산취득가액 — 같은 영 제176조의2 제2항", href: `${DECREE}#a176-2` },
          { text: "지방소득세 세율·가산세 — 지방세법 제103조의3, 제103조의9" },
          { text: "보유기간은 취득일을 첫날로 넣어 계산 — 재산46014-205(2002.12.18.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000017528" },
        ]}
        notes={[
          "세율과 공제율은 양도일에 시행 중이던 규정으로 계산합니다. 조문 링크는 현행 조문입니다.",
          "계산하지 않는 것: 1세대 1주택 비과세, 다주택 중과, 비사업용 토지, 분양권·입주권, 상속·증여로 받은 자산, 감면, 같은 해 여러 건 합산, 1985년 전에 취득한 자산.",
          "세액은 원 미만을 버린 산출세액입니다.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="양도소득세 계산기"
      lead="2017년부터 2026년까지 판 토지·건물·주택 한 건의 세금을 계산합니다."
      asOf="2026년 12월 22일 확인한 법령 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          {r ? <b className="text-lg text-gray-900 tabular-nums">{won(r.total)}원</b> : <b className="text-lg text-gray-400">{errors.length ? "확인해 주세요" : "입력해 주세요"}</b>}
        </p>
      }
    />
  );
}
