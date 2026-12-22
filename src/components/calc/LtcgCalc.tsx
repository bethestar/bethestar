"use client";

/**
 * 양도소득세 1건(2017.1.1. 이후 양도, 2028년부터 바뀌는 공제·한도 포함). 계산은 src/lib/calc/ltcg.ts.
 * 기본 칸만 보이고, 해당하는 항목을 누르면 그 칸이 열린다(사용자 선택 B안, 2026-12-22).
 * 누르지 않은 항목은 넣어 둔 값이 있어도 계산에 넣지 않는다.
 */
import Link from "next/link";
import { useMemo } from "react";
import { man } from "@/lib/calc/capitalGains";
import { readyCalculators } from "@/lib/menuData";
import { highPriceThresholdOn, ltdTable2ResidenceYearsOn } from "@/data/tax-tables/residenceExemption";
import { calcLtcg, RESIDENCE_FROM, validateLtcg, type AssetKind, type Cost, type LtcgInput, type LtcgResult } from "@/lib/calc/ltcg";
import { ResidenceFields, usedPeriods, type Period } from "./ResidenceFields";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, signed, Steps, useSavedState, won } from "./CalcKit";

/** 임대주택 유형 찾기 화면이 메뉴에 올라온 뒤에만 링크를 보인다(그 전에는 없는 주소) */
const rentalTypeReady = readyCalculators.some((c) => c.id === "rental-type");

type Extra = "related" | "inherit" | "expense" | "share" | "newBuilding" | "depreciation" | "basicUsed" | "unregistered";
const INITIAL = {
  asset: "house" as AssetKind,
  /** 비과세 요건을 갖춘 1세대 1주택 */
  oneHouse: true,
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
  on: { related: false, inherit: false, expense: false, share: false, newBuilding: false, depreciation: false, basicUsed: false, unregistered: false } as Record<Extra, boolean>,
  lived: false,
  resFrom: "",
  resTo: "",
  resMore: [] as Period[],
  spouseCo: true,
  inheritAcq: "",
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

/** 상속은 상속 때 평가액이 취득가액이라 환산 등을 고르지 않는다(시행령 제163조⑨) */
const known = (s: State) => s.known || s.on.inherit;
const isOne = (s: State) => s.asset === "house" && s.oneHouse && !s.on.unregistered;
/** 고가주택 기준금액(9억, 2021.12.8. 양도부터 12억). 양도일을 넣기 전에는 지금 기준 */
const limitOf = (s: State) => highPriceThresholdOn(s.sale || "2026-12-22") ?? 0;
/** 1세대 1주택이고 양도가액이 기준금액 이하라 취득가액 없이도 비과세로 끝나는지 */
const exemptOf = (s: State) => isOne(s) && s.sale !== "" && s.price !== null && s.price > 0 && s.price <= limitOf(s);
/** 거주기간이 공제를 바꾸는 양도인지: 2028년~ 모든 주택(법률 제22151호 제95조②), 1세대 1주택은 2020년~(시행령 제159조의4) */
const askLive = (s: State) =>
  s.asset === "house" && !s.on.unregistered && !exemptOf(s) && (s.sale >= RESIDENCE_FROM || (isOne(s) && (ltdTable2ResidenceYearsOn(s.sale) ?? 0) > 0));
/** 장기거주주택 기본공제 2,500만원이 있는 양도인지(제103조①단서) */
const longLiveEra = (s: State) => isOne(s) && s.sale >= "2027-01-01" && !exemptOf(s);

/** 신축·증축 가산세 칸을 볼 필요가 있는지: 건물이 있고 감정가액·환산취득가액을 쓸 때만(소득세법 제114조의2) */
const penaltyPossible = (s: State) => s.asset !== "land" && !known(s) && s.substitute !== "comparable";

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
  if (exemptOf(s)) cost = { kind: "actual", amount: 0 };
  else if (known(s)) cost = { kind: "actual", amount: need(s.actual, "취득가액") };
  else if (s.substitute === "converted") cost = { kind: "converted", stdAcq: need(s.stdAcq || null, "취득 때 기준시가"), stdSale: need(s.stdSale || null, "양도 때 기준시가") };
  else cost = { kind: s.substitute, amount: need(s.estimated, s.substitute === "appraisal" ? "감정가액" : "매매사례가액"), stdAcq: need(s.stdAcq || null, "취득 때 기준시가") };
  const live = askLive(s) && s.lived;
  if (live && !s.resFrom) missing.push("거주 시작일");
  const inherit = s.on.inherit && !exemptOf(s);
  if (inherit && !s.inheritAcq) missing.push("돌아가신 분의 취득일");
  const nb = s.on.newBuilding && penaltyPossible(s) && !exemptOf(s);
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
      share: s.on.share && !exemptOf(s) ? { num: s.shareNum ?? 0, den: s.shareDen ?? 0 } : { num: 1, den: 1 },
      unregistered: s.on.unregistered,
      oneHouse: s.asset === "house" && s.oneHouse,
      ...(live && { residences: usedPeriods(s) }),
      spouseCo: s.on.share && s.spouseCo && longLiveEra(s),
      relatedBuyer: s.on.related && longLiveEra(s),
      ...(inherit && { inheritAcq: s.inheritAcq }),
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
  if (r.exempt) return [{ label: "양도가액", sub: `${man(highPriceThresholdOn(i.saleDate)!)} 이하`, value: i.salePrice }];
  const lump = i.cost.kind !== "actual" && !r.usedActualExpense;
  return [
    { label: "양도가액", sub: i.share.num !== i.share.den ? `지분 ${i.share.num}/${i.share.den}` : "", value: r.sale },
    { label: "취득가액", sub: r.usedActualExpense ? "실제 경비가 더 커서 뺌" : basis, value: minus(r.acquisition) },
    { label: lump ? "개산공제" : "필요경비", sub: lump ? `기준시가 ${i.unregistered ? "0.3" : "3"}%` : "", value: minus(r.otherExpense) },
    { label: "양도차익", value: r.gain, strong: true },
    ...(r.high ? [{ label: "과세 양도차익", sub: `${man(r.high.limit)} 초과분`, value: r.high.gain, strong: true }] : []),
    { label: r.ltdName, sub: i.unregistered ? "미등기는 없음" : `${r.ltdBasis} · ${r.ltdRate}%${r.ltdCapped === null ? "" : ` · 한도 ${man(r.ltdCapped)}`}`, value: minus(r.ltd) },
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
  // 빈칸이 남아 있으면 금액 오류 대신 날짜 오류만 먼저 알린다
  const errors = useMemo(() => {
    const all = validateLtcg(input);
    return missing.length ? all.filter((e) => /전에 취득|전 양도|양도일을 확인|앞서요|늦어요/.test(e)) : all;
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
          ["합계", r.exempt ? "비과세" : r.total].join("\t"),
          ...r.cautions,
        ].join("\n")
      : "";

  const inputs = (
    <>
      <Card title="1. 무엇을 언제 파나요">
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
          {s.asset === "house" && (
            <div>
              <Segmented
                ariaLabel="주택 종류"
                value={s.oneHouse ? "one" : "other"}
                onChange={(v) => set({ oneHouse: v === "one" })}
                options={[
                  { value: "one", label: "1세대 1주택" },
                  { value: "other", label: "그 밖의 주택" },
                ]}
              />
              <p className="mt-1 text-xs leading-relaxed text-gray-400">
                {s.oneHouse ? `2년 보유 등 비과세 요건을 갖춘 주택, ${man(limitOf(s))}까지 비과세` : "비과세가 안 되는 주택"}
              </p>
            </div>
          )}
          <div className={two}>
            <Field label={s.on.inherit ? "상속개시일" : "취득일"}>
              <DateInput ariaLabel="취득일" value={s.acq} onChange={(v) => set({ acq: v })} />
            </Field>
            <Field label="양도일">
              <DateInput ariaLabel="양도일" value={s.sale} onChange={(v) => set({ sale: v })} />
            </Field>
          </div>
          {money("price", "양도가액", s.on.share ? "지분을 나누기 전 전체 금액" : undefined)}
          {askLive(s) && (
            <div className="space-y-3">
              <Chip on={s.lived} onClick={() => set({ lived: !s.lived })}>이 집에 살았어요</Chip>
              {s.lived ? (
                <ResidenceFields value={s} set={set} acq={s.acq} sale={s.sale} />
              ) : (
                <p className="text-xs leading-relaxed text-gray-400">{isOne(s) ? "2년 이상 살았으면 공제율이 훨씬 높아져요." : "2028년부터 주택 공제는 산 기간으로 정해져요."}</p>
              )}
            </div>
          )}
          <p className="text-xs leading-relaxed text-gray-400">
            파는 시기를 고르는 중이면{" "}
            <Link href={COMPARE} className="font-medium text-brand-700 hover:underline">
              양도 시점 비교
            </Link>
            를 쓰세요.
          </p>
        </div>
      </Card>

      {!exemptOf(s) && <Card title="2. 얼마에 샀나요">
        <div className="space-y-3">
          {!s.on.inherit && (
            <Segmented
              ariaLabel="산 금액"
              value={s.known ? "known" : "unknown"}
              onChange={(v) => set({ known: v === "known" })}
              options={[
                { value: "known", label: "산 금액을 알아요" },
                { value: "unknown", label: "금액을 몰라요" },
              ]}
            />
          )}
          {s.on.inherit ? (
            money("actual", "취득가액", "상속세를 신고하거나 결정받은 평가액")
          ) : s.known ? (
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
      </Card>}

      <Card title={exemptOf(s) ? "2. 해당하는 것만 누르세요" : "3. 해당하는 것만 누르세요"}>
        <div className="flex flex-wrap gap-2">
          {/* 전부 비과세면 세액을 바꾸는 것은 미등기뿐 */}
          {!exemptOf(s) && (
            <>
              <Chip on={s.on.inherit} onClick={() => flip("inherit")}>상속받음</Chip>
              <Chip on={s.on.expense} onClick={() => flip("expense")}>수리비·중개수수료</Chip>
              <Chip on={s.on.share} onClick={() => flip("share")}>공동소유</Chip>
              {askPenalty && <Chip on={s.on.newBuilding} onClick={() => flip("newBuilding")}>5년 안에 신축·증축</Chip>}
              <Chip on={s.on.depreciation} onClick={() => flip("depreciation")}>감가상각비</Chip>
              <Chip on={s.on.basicUsed} onClick={() => flip("basicUsed")}>기본공제 이미 씀</Chip>
              {longLiveEra(s) && <Chip on={s.on.related} onClick={() => flip("related")}>특수관계인에게 팜</Chip>}
            </>
          )}
          <Chip on={s.on.unregistered} onClick={() => flip("unregistered")}>미등기</Chip>
        </div>
        {rentalTypeReady && s.asset === "house" && (
          <p className="mt-3 text-xs leading-relaxed text-gray-500 print:hidden">
            임대등록한 집인가요?{" "}
            <Link href="/calculator/rental-type" className="inline-block font-medium text-brand-700 hover:underline">유형과 혜택 확인</Link>
            <span className="block text-gray-400">세액에는 아직 반영 안 돼요.</span>
          </p>
        )}
        {!exemptOf(s) && <div className="space-y-3 *:first:mt-4">
          {s.on.inherit && (
            <Field label="돌아가신 분의 취득일" hint="2년 안에 팔 때 세율은 이 날부터 세요">
              <DateInput ariaLabel="돌아가신 분의 취득일" value={s.inheritAcq} onChange={(v) => set({ inheritAcq: v })} />
            </Field>
          )}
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
              {longLiveEra(s) && (
                <div className="col-span-full">
                  <Chip on={s.spouseCo} onClick={() => set({ spouseCo: !s.spouseCo })}>배우자와 공동소유</Chip>
                  <p className="mt-1 text-xs leading-relaxed text-gray-400">10년 이상 산 30억원 이하 주택의 기본공제 2,500만원을 부부는 각각 받고, 그 밖에는 지분으로 나눠요.</p>
                </div>
              )}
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
        </div>}
      </Card>
    </>
  );

  const result = (
    <>
      <Card title="낼 세금">
        {r ? (
          <>
            <p className="text-[34px] font-bold leading-none tracking-tight text-gray-900 tabular-nums sm:text-[40px]">
              {r.exempt ? "비과세" : won(r.total)}
              {!r.exempt && <span className="ml-1 text-xl font-semibold">원</span>}
            </p>
            <p className="mt-2 text-sm text-gray-500">
              {r.exempt ? "1세대 1주택이라 낼 양도세가 없어요." : `양도소득세와 지방소득세를 더한 금액이에요${s.on.share ? "(내 지분)" : ""}.`}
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
            {missing.length > 0 && <p className="mt-2.5 text-sm text-gray-500">남은 칸: {missing.join(", ")}</p>}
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
          { text: "2028년 양도분부터 장기거주·장기보유 소득공제, 주택 공제 한도 — 소득세법 법률 제22151호(2026.12.22. 공포) 제95조 제2·3·5항", href: "https://www.law.go.kr/법령/소득세법/(20280101,22151,20261222)/제95조" },
          { text: "1세대 1주택 비과세·고가주택 기준금액 — 같은 법 제89조 제1항 제3호", href: `${LAW}#a89` },
          { text: "고가주택 양도차익·공제액 — 같은 법 시행령 제160조 제1항", href: `${DECREE}#a160` },
          { text: "1세대 1주택 공제율의 거주 2년 요건 — 같은 영 제159조의4", href: `${DECREE}#a159-4` },
          { text: "2027년 양도분부터 장기거주주택 기본공제 2,500만원 — 소득세법 법률 제22151호 제103조 제1항 단서·제4항", href: "https://www.law.go.kr/법령/소득세법/(20270101,22151,20261222)/제103조" },
          { text: "취득가액·필요경비·감가상각비 — 같은 법 제97조", href: `${LAW}#a97` },
          { text: "기본공제 250만원 — 같은 법 제103조", href: `${LAW}#a103` },
          { text: "세율(기본·단기 보유·미등기), 상속 자산의 보유기간 — 같은 법 제104조", href: `${LAW}#a104` },
          { text: "신축·증축 건물 가산세 — 같은 법 제114조의2", href: `${LAW}#a114-2` },
          { text: "개산공제, 상속 자산의 취득가액 — 같은 법 시행령 제163조 제6·9항", href: `${DECREE}#a163` },
          { text: "환산취득가액 — 같은 영 제176조의2 제2항", href: `${DECREE}#a176-2` },
          { text: "지방소득세 세율·가산세 — 지방세법 제103조의3, 제103조의9" },
          { text: "보유기간은 취득일을 첫날로 넣어 계산 — 재산46014-205(2002.12.18.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000017528" },
          { text: "여러 번 나눠 산 거주기간은 모두 더해 계산 — 재산세과-646(2009.2.24.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000077506" },
          { text: "거주기간도 전입일을 첫날로 넣어 계산 — 서면4팀-82(2006.1.19.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000027245" },
        ]}
        notes={[
          "세율과 공제율은 양도일에 시행 중이던 규정으로 계산합니다. 조문 링크는 따로 적은 것 말고는 현행 조문입니다.",
          "1세대 1주택은 비과세 요건을 갖춘 것으로 보고 계산하며, 요건은 판정하지 않습니다. 상가가 섞인 겸용주택과 한도를 넘는 딸린 토지는 나눠 계산하지 않습니다.",
          "계산하지 않는 것: 다주택 중과, 비사업용 토지, 분양권·입주권, 증여 이월과세, 임대주택·어린이집·재건축 공사기간의 거주기간 특례, 주택을 상가 등으로 바꾼 건물, 감면, 같은 해 여러 건 합산, 1985년 전에 취득한 자산.",
          "기준시가가 고시되기 전에 상속받은 자산은 취득가액을 따로 비교합니다(시행령 제163조 제9항 단서). 비교한 금액을 넣어 주세요.",
          "세액은 원 미만을 버린 산출세액입니다.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="양도소득세 계산기"
      lead="주택·상가·토지 한 건을 판 세금을 계산합니다. 1세대 1주택 비과세(12억원)와 2028년부터 바뀌는 공제·한도를 반영했습니다."
      asOf="2026년 12월 22일 공포된 개정법(법률 제22151호)까지 반영, 2017년 이후 양도"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          {r ? <b className="text-lg text-gray-900 tabular-nums">{r.exempt ? "비과세" : `${won(r.total)}원`}</b> : <b className="text-lg text-gray-400">{errors.length ? "확인해 주세요" : "입력해 주세요"}</b>}
        </p>
      }
    />
  );
}
