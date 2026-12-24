"use client";

/**
 * 양도소득세 1건(2017.1.1. 이후 양도, 2028년부터 바뀌는 공제·한도 포함). 계산은 src/lib/calc/ltcg.ts.
 * 기본 칸만 보이고, 해당하는 항목을 누르면 그 칸이 열린다(사용자 선택 B안, 2026-12-22).
 * 누르지 않은 항목은 넣어 둔 값이 있어도 계산에 넣지 않는다.
 */
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { man } from "@/lib/calc/capitalGains";
import { highPriceThresholdOn, holdingRestartOn, HOLDING_RESTART, ltdTable2ResidenceYearsOn } from "@/data/tax-tables/residenceExemption";
import { calcLtcg, carryOf, oneHouseOf, RESIDENCE_FROM, validateLtcg, valuationPeriod, type AssetKind, type Cost, type Gift, type LtcgInput, type LtcgResult, type Valuation } from "@/lib/calc/ltcg";
import { adjustmentArea, adjustmentAreaForResidence } from "@/lib/realty/regions";
import { requirementDate, WAIVERS, type OneHouseFacts, type OneHouseVerdict, type OneHouseWaiver } from "@/lib/calc/oneHouse";
import type { StdPlace } from "@/lib/realty/stdAt";
import { NO_STD, StdPriceField, stdValue, type StdEntry } from "./StdPriceField";
import StdPriceFinder from "./StdPriceFinder";
import { MULTI_INITIAL, MultiFields, multiLine, NONBIZ_INITIAL, NonBizFields, readMulti, readNonBiz, readRental, readSplit, RENTAL_INITIAL, RentalFields, SPLIT_INITIAL, SplitFields } from "./LtcgExtraFields";
import { ResidenceFields, usedPeriods, type Period } from "./ResidenceFields";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, Select, signed, Steps, useSavedState, won } from "./CalcKit";

type Extra = "multi" | "rental" | "nonBiz" | "split" | "related" | "inherit" | "gift" | "expense" | "share" | "newBuilding" | "depreciation" | "basicUsed" | "unregistered";
const INITIAL = {
  asset: "house" as AssetKind,
  /** 1세대 1주택으로 고름. 보유·거주 요건은 oneHouse.ts 가 판정 */
  oneHouse: true,
  /** 취득 때 조정대상지역이었는지. 주소로 알면 쓰지 않는다 */
  adjusted: "unknown" as "unknown" | "no" | "yes",
  /** 보유·거주 요건의 예외 */
  waiver: "none" as OneHouseWaiver | "none",
  /** 다른 집을 팔아 1주택이 된 날(2021.1.1.~2022.5.9. 양도) */
  lastSold: "",
  /** 상속·증여한 분과 같은 세대였는지, 같은 세대로 보유하기 시작한 날 */
  family: false,
  familyFrom: "",
  acq: "",
  sale: "",
  price: null as number | null,
  known: true,
  /** 산 금액을 모를 때 대신 쓸 금액 */
  substitute: "converted" as Exclude<Cost["kind"], "actual">,
  actual: null as number | null,
  estimated: null as number | null,
  /** 주소로 찾은 해마다의 기준시가 */
  place: null as StdPlace | null,
  stdAcq: NO_STD,
  stdSale: NO_STD,
  /** 상속·증여 취득가액: 고른 가격 종류와 종류마다 넣은 금액 */
  valuation: "filed" as Valuation,
  val: { filed: null, appraisal: null, sale: null, similar: null, taken: null } as Record<Exclude<Valuation, "std">, number | null>,
  stdVal: NO_STD,
  /** 증여 이월과세 */
  giver: "lineal" as Gift["from"],
  giverDead: false,
  giftTaken: false,
  giverAcq: "",
  giverKnown: true,
  giverActual: null as number | null,
  giverStd: NO_STD,
  giverCapex: null as number | null,
  giftTax: null as number | null,
  multi: MULTI_INITIAL,
  rental: RENTAL_INITIAL,
  nonBiz: NONBIZ_INITIAL,
  split: SPLIT_INITIAL,
  on: { multi: false, rental: false, nonBiz: false, split: false, related: false, inherit: false, gift: false, expense: false, share: false, newBuilding: false, depreciation: false, basicUsed: false, unregistered: false } as Record<Extra, boolean>,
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
  nbContract2020: false,
  depreciation: null as number | null,
  basicUsed: null as number | null,
};
type State = typeof INITIAL;

const LAW = "/tax/income-tax/law";
const DECREE = "/tax/income-tax/enforcement-decree";
const COMPARE = "/calculator/capital-gains-calc";
const two = "grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3";

const free = (s: State) => s.on.inherit || s.on.gift;
/** 토지와 건물을 나눠 계산. separate 이면 위의 취득일·취득가액은 건물 것이다 */
const splitOn = (s: State) => s.on.split && s.asset !== "land";
const separate = (s: State) => splitOn(s) && s.split.how === "separate";
/** 상속·증여가 토지 것이면 위 칸은 건물을 사거나 지은 값이다 */
const landGiven = (s: State) => free(s) && separate(s) && s.split.given === "land";
const freeMain = (s: State) => free(s) && !landGiven(s);
/** 상속·증여는 그때 평가액이 취득가액이라 환산 등을 고르지 않는다(시행령 제163조⑨) */
const known = (s: State) => s.known || freeMain(s);
/** 건물만의 기준시가는 주소 자료(토지 포함 가격)로 채우지 않는다 */
const costPlace = (s: State) => (separate(s) ? null : placeOf(s));
/** 자산을 바꾸면 그 자산의 주소만 쓴다 */
const placeOf = (s: State) => (s.place && { apt: "house", house: "house", commercial: "building", landOnly: "building", land: "land" }[s.place.kind] === s.asset ? s.place : null);
/** 고른 종류의 상속·증여 취득가액 */
const valueOf = (s: State) => (s.valuation === "std" ? stdValue(s.stdVal, placeOf(s), s.acq, false) : s.val[s.valuation]);
const giftOf = (s: State) => ({ from: s.giver, dead: s.giverDead, taken: s.giftTaken });
/** 증여한 분의 취득가액을 물어야 하는지(이월과세를 비교하는 증여) */
const giverCarry = (s: State) => carryOf({ ...oneInput(s), ...(separate(s) && { split: { given: s.split.given, land: { acqDate: s.split.landAcq, cost: { kind: "actual", amount: 0 }, capex: 0 } } }), gift: { ...giftOf(s), acqDate: s.giverAcq, cost: { kind: "actual", amount: 0 }, capex: 0, tax: 0 } });
const askGiver = (s: State) => s.on.gift && giverCarry(s).carry;
/** 상속·증여한 분의 취득일 */
const givenAcq = (s: State) => (s.on.inherit ? s.inheritAcq : s.on.gift ? s.giverAcq : "");
function factsOf(s: State): OneHouseFacts {
  const family = freeMain(s) && s.family && givenAcq(s) ? { acqDate: givenAcq(s), from: s.familyFrom || undefined } : undefined;
  const v = regionAt(s, requirementDate(s.acq, { family }));
  return {
    adjusted: v === "yes" ? true : v === "no" || v === "na" ? false : s.adjusted === "unknown" ? null : s.adjusted === "yes",
    waiver: s.waiver === "none" ? null : s.waiver,
    family,
    lastSold: holdingRestartOn(s.sale) && s.lastSold ? s.lastSold : undefined,
  };
}
/** 주소로 본 취득 때 조정대상지역. 주소가 없거나 일부만 지정된 곳이면 직접 고른다 */
const regionAt = (s: State, date: string) => (placeOf(s) && date ? adjustmentAreaForResidence(placeOf(s)!.ldName, date).verdict : "unknown");
const oneInput = (s: State) => ({ asset: s.asset, oneHouse: s.oneHouse, unregistered: s.on.unregistered, acqDate: s.acq, saleDate: s.sale, residences: s.lived ? usedPeriods(s) : [], oneFacts: factsOf(s) });
/** 1세대 1주택 요건 판정. 날짜가 다 들어오기 전에는 null */
const verdictOf = (s: State) => (s.acq && s.sale && s.acq <= s.sale ? oneHouseOf(oneInput(s)) : null);
const isOne = (s: State) => s.asset === "house" && s.oneHouse && !s.on.unregistered;
/** 고가주택 기준금액(9억, 2021.12.8. 양도부터 12억). 양도일을 넣기 전에는 지금 기준 */
const limitOf = (s: State) => highPriceThresholdOn(s.sale || "2026-12-22") ?? 0;
/** 1세대 1주택이고 양도가액이 기준금액 이하라 취득가액 없이도 비과세로 끝나는지 */
const exemptOf = (s: State) => isOne(s) && !splitOn(s) && verdictOf(s)?.ok !== false && s.sale !== "" && s.price !== null && s.price > 0 && s.price <= limitOf(s);
/** 거주기간이 공제를 바꾸는 양도인지: 2028년~ 모든 주택(법률 제22151호 제95조②), 1세대 1주택은 2020년~(시행령 제159조의4) */
/** 다주택 중과를 물을 집: 과세되는 주택 */
const multiCan = (s: State) => s.asset === "house" && !s.on.unregistered && (!s.oneHouse || verdictOf(s)?.ok === false);
const rentalCan = (s: State) => s.asset === "house" && !s.on.unregistered && !exemptOf(s) && !splitOn(s);
const askLive = (s: State) =>
  s.asset === "house" && !s.on.unregistered && (Boolean(verdictOf(s)?.needLive) || !exemptOf(s)) && (Boolean(verdictOf(s)?.needLive) || s.waiver === "hardship" || s.sale >= RESIDENCE_FROM || (isOne(s) && (ltdTable2ResidenceYearsOn(s.sale) ?? 0) > 0));
/** 장기거주주택 기본공제 2,500만원이 있는 양도인지(제103조①단서) */
const longLiveEra = (s: State) => isOne(s) && s.sale >= "2027-01-01" && !exemptOf(s);

/** 신축·증축 가산세 칸을 볼 필요가 있는지: 건물이 있고 감정가액·환산취득가액을 쓸 때만(소득세법 제114조의2) */
const VALUATIONS: { value: Valuation; label: string }[] = [
  { value: "filed", label: "신고·결정가액" },
  { value: "std", label: "공시가격" },
  { value: "appraisal", label: "감정가액" },
  { value: "sale", label: "그 재산의 매매가" },
  { value: "similar", label: "유사매매사례가액" },
  { value: "taken", label: "수용·경매·공매가" },
];
const day = (d: string) => `${d.replaceAll("-", ".")}.`;
function valuationHint(s: State): string {
  const tax = s.on.gift ? "증여세" : "상속세";
  if (s.valuation === "filed") return `${tax}를 신고하거나 결정받은 평가액. 있으면 이 금액을 쓰세요`;
  if (s.valuation === "std") return `${s.on.gift ? "증여일" : "상속개시일"} 현재 공시가격`;
  const p = valuationPeriod(s.on.gift ? "gift" : "inherit", s.acq);
  const when = p ? `${day(p.from)}~${day(p.to)}` : "평가기간";
  if (s.valuation === "appraisal") return `${when} 안에 감정한 2곳 이상의 평균. 기준시가 10억원 이하는 1곳도 됨`;
  if (s.valuation === "sale") return `${when} 안에 이 재산을 사고판 계약 금액`;
  if (s.valuation === "similar") return `${when} 안에 면적·위치·용도·기준시가가 비슷한 재산을 사고판 금액`;
  return `${when} 안에 정해진 보상가·경매가·공매가`;
}
/** 다주택 중과를 확인할 곳인지 주소로 아는 참고 한 줄. 1세대 1주택은 요건 칸(OneHouseCheck)에서 보인다 */
function regionNote(s: State): string {
  const at = placeOf(s);
  if (!at || s.asset !== "house" || !s.sale || isOne(s)) return "";
  const v = adjustmentArea(at.ldName, s.sale).verdict;
  return v === "yes" ? "양도일 기준 조정대상지역. 다른 집을 넣으면 다주택 중과까지 계산해요." : v === "check" ? "일부만 조정대상지역인 곳. 다른 집을 넣으면 지정 여부를 골라 다주택 중과까지 계산해요." : "";
}

const penaltyPossible = (s: State) => s.asset !== "land" && !known(s) && s.substitute !== "comparable";

const multiCtx = (s: State) => ({ place: placeOf(s), sale: s.sale, std: placeOf(s) && s.sale ? stdValue(s.stdSale, placeOf(s), s.sale) : null });

function read(s: State): { missing: string[]; input: LtcgInput } {
  const missing: string[] = [];
  const need = (n: number | null, name: string) => {
    if (n === null) missing.push(name);
    return n ?? 0;
  };
  if (!s.acq) missing.push("취득일");
  if (!s.sale) missing.push("양도일");
  const salePrice = need(s.price || null, "양도가액");
  const at = placeOf(s);
  const put = <T,>(v: T | null | "", name: string, empty: T): T => {
    if (v === null || v === "") {
      if (!missing.includes(name)) missing.push(name);
      return empty;
    }
    return v;
  };
  const stdAcq = () => need(stdValue(s.stdAcq, costPlace(s), s.acq) || null, separate(s) ? "건물 취득 때 기준시가" : "취득 때 기준시가");
  const stdSale = () => (separate(s) ? put(s.split.saleBld, "양도 때 건물 기준시가", 0) : need(stdValue(s.stdSale, at, s.sale) || null, "양도 때 기준시가"));
  const split = splitOn(s) ? readSplit(s.split, { house: s.asset === "house", sale: s.sale, free: free(s), converted: !known(s) && s.substitute === "converted" }, put) : undefined;
  let cost: Cost;
  if (exemptOf(s)) cost = { kind: "actual", amount: 0 };
  else if (known(s)) cost = { kind: "actual", amount: need(freeMain(s) ? valueOf(s) : s.actual, separate(s) ? "건물 취득가액" : "취득가액") };
  else if (s.substitute === "converted") cost = { kind: "converted", stdAcq: stdAcq(), stdSale: stdSale() };
  else cost = { kind: s.substitute, amount: need(s.estimated, s.substitute === "appraisal" ? "감정가액" : "매매사례가액"), stdAcq: stdAcq() };
  const live = askLive(s) && s.lived;
  if (live && !s.resFrom) missing.push("거주 시작일");
  const inherit = s.on.inherit && !exemptOf(s);
  if (s.family && free(s) && isOne(s) && !givenAcq(s) && exemptOf(s)) missing.push(s.on.inherit ? "돌아가신 분의 취득일" : "증여한 분의 취득일");
  if (inherit && !s.inheritAcq) missing.push("돌아가신 분의 취득일");
  const giver = askGiver(s) && !exemptOf(s);
  if (giver && !s.giverAcq) missing.push("증여한 분의 취득일");
  const giverCost: Cost = !giver
    ? { kind: "actual", amount: 0 }
    : s.giverKnown
      ? { kind: "actual", amount: need(s.giverActual, "증여한 분의 취득가액") }
      : { kind: "converted", stdAcq: need(stdValue(s.giverStd, costPlace(s), s.giverAcq) || null, "증여한 분의 취득 때 기준시가"), stdSale: landGiven(s) ? put(s.split.saleLand, "양도 때 토지 기준시가", 0) : stdSale() };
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
      ...(isOne(s) && { oneFacts: factsOf(s) }),
      ...(live && { residences: usedPeriods(s) }),
      spouseCo: s.on.share && s.spouseCo && longLiveEra(s),
      relatedBuyer: s.on.related && longLiveEra(s),
      ...(inherit && { inheritAcq: s.inheritAcq }),
      ...(s.on.gift && !exemptOf(s) && { gift: { ...giftOf(s), acqDate: s.giverAcq, cost: giverCost, capex: s.giverCapex ?? 0, tax: s.giftTax ?? 0 } }),
      ...(freeMain(s) && !exemptOf(s) && { valuation: s.valuation }),
      basicUsed: s.on.basicUsed ? (s.basicUsed ?? 0) : 0,
      ...(split && { split }),
      ...(s.on.multi && multiCan(s) && { multi: readMulti(s.multi, multiCtx(s), put) }),
      ...(s.on.nonBiz && s.asset === "land" && !s.on.unregistered && { nonBiz: readNonBiz(s.nonBiz, s.sale, put) }),
      ...(s.on.rental && rentalCan(s) && { rental: readRental(s.rental, { place: at, acq: s.acq, sale: s.sale }, put) }),
      ...(nb && { newBuilding: { kind: s.nbKind, date: s.nbDate, value: nbValue, over85: s.nbOver85, contractBefore2020: s.nbOldContract, contractBefore2021: s.nbContract2020 } }),
    },
  };
}

/** 빼는 금액. 0이 "-0"으로 찍히지 않게 */
const minus = (n: number) => (n ? -n : 0);
type Row = { label: string; sub?: string; value: number; strong?: boolean };
function rowsOf(r: LtcgResult, i: LtcgInput): Row[] {
  const cost = r.carry?.applied && i.gift ? i.gift.cost : i.cost;
  const basis = { actual: "", converted: "환산", appraisal: "감정가액", comparable: "매매사례가액" }[cost.kind];
  if (r.exempt) return [{ label: "양도가액", sub: `${man(highPriceThresholdOn(i.saleDate)!)} 이하`, value: i.salePrice }];
  const many = r.parts.length > 1;
  const names = r.parts.map((p) => p.name).join("·");
  const noLtd = r.multi?.ltdExcluded && !r.rental?.used ? "다주택 중과는 없음" : i.saleDate >= RESIDENCE_FROM && r.nonBiz?.nonBiz && !many ? "비사업용 토지는 없음" : "";
  const lump = cost.kind !== "actual" && !r.usedActualExpense;
  return [
    { label: "양도가액", sub: i.share.num !== i.share.den ? `지분 ${i.share.num}/${i.share.den}` : "", value: r.sale },
    { label: "취득가액", sub: many ? names : r.usedActualExpense ? "실제 경비가 더 커서 뺌" : [r.carry?.applied && "증여한 분", basis].filter(Boolean).join(" · "), value: minus(r.acquisition) },
    { label: lump && !many ? "개산공제" : "필요경비", sub: lump && !many ? `기준시가 ${i.unregistered ? "0.3" : "3"}%` : "", value: minus(r.otherExpense) },
    ...(r.giftTax ? [{ label: "증여세", sub: "이월과세 필요경비", value: minus(r.giftTax) }] : []),
    { label: "양도차익", value: r.gain, strong: true },
    ...(r.high || r.taxedGain !== r.gain ? [{ label: "과세 양도차익", sub: r.high ? `${man(r.high.limit)} 초과분` : "비과세 뺀 금액", value: r.taxedGain, strong: true }] : []),
    { label: r.ltdName, sub: i.unregistered ? "미등기는 없음" : noLtd ? noLtd : many ? "아래 부분별 합계" : r.rental?.used && r.rental.kind !== "975" ? "임대주택 특례 적용" : `${r.ltdBasis} · ${r.ltdRate}%${r.ltdCapped === null ? "" : ` · 한도 ${man(r.ltdCapped)}`}`, value: minus(r.ltd) },
    { label: "기본공제", value: minus(r.basic) },
    { label: "과세표준", value: r.taxBase, strong: true },
    { label: "양도소득세", sub: r.taxBase > 0 ? r.rateLabel : "", value: r.tax },
    ...(r.rental?.reduced ? [
      { label: "임대주택 감면", sub: "조특법 제97조의5", value: minus(r.rental.reduced) },
      { label: "농어촌특별세", sub: "감면세액의 20%", value: r.rental.ruralTax },
    ] : []),
    ...(r.penalty > 0 ? [{ label: "신축·증축 가산세", sub: "건물분 5%", value: r.penalty }] : []),
    { label: "지방소득세", sub: r.localPenalty > 0 ? "가산세 0.5% 포함" : r.rental?.localReduced ? "감면 뒤" : "", value: r.localTax - (r.rental?.localReduced ?? 0) + r.localPenalty },
  ];
}

/** 1세대 1주택 비과세의 보유·거주 요건 판정과, 이용자가 고르는 예외 */
function OneHouseCheck({ s, set, v }: { s: State; set: (p: Partial<State>) => void; v: OneHouseVerdict }) {
  const region = regionAt(s, requirementDate(s.acq, factsOf(s)));
  const askRegion = region === "unknown" || region === "check";
  // 예외 없이 본 결과: 거주 요건이 걸릴 수 있을 때만 지역을 묻는다
  const regionMatters = askRegion && (v.needLive !== false || s.adjusted === "no") && oneHouseOf({ ...oneInput(s), oneFacts: { ...factsOf(s), adjusted: null } })?.needLive === null;
  const raw = oneHouseOf({ ...oneInput(s), oneFacts: { ...factsOf(s), waiver: null } })!;
  const options = WAIVERS.filter((w) => (w.hold || raw.holdOk) && (!w.from || s.sale >= w.from) && (!w.to || s.sale <= w.to));
  const picked = options.find((w) => w.key === s.waiver);
  const line = (label: string, ok: boolean | null, text: string) => (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-gray-600">{label}</dt>
      <dd className={`text-right ${ok === false ? "font-semibold text-amber-700" : ok === null ? "text-gray-500" : "font-medium text-gray-900"}`}>{text}</dd>
    </div>
  );
  return (
    <div data-one={v.ok ? "ok" : "no"} className={`space-y-3 rounded-xl border px-3 py-3 ${v.ok ? "border-gray-200" : "border-amber-200 bg-amber-50/50"}`}>
      <p className="text-[13px] font-semibold text-gray-800">비과세 요건 {v.ok ? (v.needLive === null && v.live < 2 ? "보유 충족, 거주는 지역에 따라" : v.waived ? "예외로 충족" : "충족") : "부족, 과세로 계산"}</p>
      <dl className="space-y-1 text-[13px] leading-relaxed">
        {line("보유 2년", raw.holdOk, `${v.hold}년${v.holdFrom === s.acq ? "" : ` (${day(v.holdFrom)}부터)`}${raw.holdOk ? "" : v.holdOk ? ", 예외" : ", 부족"}`)}
        {v.needLive === false
          ? line("거주 2년", true, `요건 없음${region === "no" ? ", 취득 때 조정대상지역 아님" : ""}`)
          : v.needLive === null
            ? line("거주 2년", v.live >= 2 ? true : null, v.live >= 2 ? `${v.live}년` : "조정대상지역이었으면 필요")
            : line("거주 2년", raw.liveOk, `${v.live}년${raw.liveOk ? "" : v.liveOk ? ", 예외" : ", 부족"}`)}
      </dl>
      {regionMatters && (
        <div>
          <p className="mb-1 text-[13px] font-medium text-gray-600">{region === "check" ? "일부만 지정된 곳이에요. 취득 때 조정대상지역이었나요" : "취득 때 조정대상지역이었나요"}</p>
          <Segmented
            ariaLabel="취득 때 조정대상지역"
            value={s.adjusted}
            onChange={(adjusted) => set({ adjusted })}
            options={[
              { value: "unknown", label: "몰라요" },
              { value: "no", label: "아니요" },
              { value: "yes", label: "맞아요" },
            ]}
          />
          {s.adjusted === "unknown" && region === "unknown" && <p className="mt-1 text-xs leading-relaxed text-gray-400">위에서 주소를 찾으면 자동으로 확인해요.</p>}
        </div>
      )}
      {holdingRestartOn(s.sale) && (
        <Field label="다른 집을 팔아 한 채가 된 날" hint={`${day(HOLDING_RESTART.from)}~${day(HOLDING_RESTART.to)} 양도는 이 날부터 보유·거주를 다시 세요. 비과세로 판 집이면 비워 두세요`}>
          <DateInput ariaLabel="다른 집을 팔아 한 채가 된 날" value={s.lastSold} onChange={(lastSold) => set({ lastSold })} />
        </Field>
      )}
      {(!raw.ok || picked) && (
        <Field label="예외에 해당하면 고르세요" hint={picked && `${picked.hint}${picked.key === "hardship" && !v.waived && !v.ok ? ". 산 기간을 넣어야 적용돼요" : ""}`}>
          <span className="relative block">
            <Select ariaLabel="비과세 요건 예외" value={picked?.key ?? "none"} onChange={(waiver) => set({ waiver })} options={[{ value: "none", label: "해당 없음" }, ...options.map((w) => ({ value: w.key, label: w.label }))]} />
            <span aria-hidden className="pointer-events-none absolute right-3 top-2 text-gray-400">⌄</span>
          </span>
        </Field>
      )}
      {picked?.key === "winwin" && <Link href="/calculator/win-win-rental" className="inline-block text-xs font-medium text-brand-700 hover:underline print:hidden">상생임대주택 요건 확인</Link>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} data-extra className="border-t border-gray-100 pt-3">
      <h3 className="mb-2 text-sm font-semibold text-gray-900">{title}</h3>
      {children}
    </section>
  );
}

export default function LtcgCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-ltcg-v2", INITIAL);
  const { missing, input } = useMemo(() => read(s), [s]);
  // 빈칸이 남아 있으면 금액 오류 대신 날짜 오류만 먼저 알린다
  const errors = useMemo(() => {
    const all = validateLtcg(input);
    return missing.length ? all.filter((e) => /전에 취득|전 양도|양도일을 확인|앞서요|늦어요/.test(e)) : all;
  }, [input, missing]);
  const r = useMemo(() => (missing.length || errors.length ? null : calcLtcg(input)), [input, missing, errors]);
  const rows = r ? rowsOf(r, input) : [];
  const [finding, setFinding] = useState(false);
  const at = placeOf(s);
  const region = regionNote(s);
  const verdict = verdictOf(s);
  // 상속·증여는 하나만. 주소를 찾아 뒀고 신고·결정가액을 안 넣었으면 공시가격부터 보인다
  const toStd = (place: StdPlace | null) => place && s.valuation === "filed" && s.val.filed === null && { valuation: "std" as const };
  const flip = (k: Extra) =>
    set({
      on: { ...s.on, ...(k === "inherit" && { gift: false }), ...(k === "gift" && { inherit: false }), [k]: !s.on[k] },
      ...((k === "inherit" || k === "gift") && { family: k === "gift" && s.giver === "spouse", familyFrom: "" }),
      ...((k === "inherit" || k === "gift") && !s.on[k] && toStd(at)),
    });
  // 다른 집을 찾으면 앞 집에 맞춰 넣은 기준시가를 지운다
  const setPlace = (place: StdPlace | null) => {
    setFinding(false);
    set({ place, stdAcq: NO_STD, stdSale: NO_STD, stdVal: NO_STD, giverStd: NO_STD, ...(free(s) && toStd(place)) });
  };
  const std = (k: "stdAcq" | "stdSale" | "stdVal" | "giverStd", label: string, date: string) => (
    <StdPriceField label={label} value={s[k]} onChange={(v: StdEntry) => set({ [k]: v })} place={k === "stdVal" ? at : costPlace(s)} date={date} purchase={k !== "stdVal"} />
  );
  const money = (k: "price" | "actual" | "estimated" | "giverActual" | "giverCapex" | "giftTax" | "capex" | "selling" | "nbValue" | "depreciation" | "basicUsed", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <MoneyInput ariaLabel={label} value={s[k]} onChange={(v) => set({ [k]: v })} />
    </Field>
  );
  const familyFields = isOne(s) && freeMain(s) && (
    <div className="space-y-3">
      <div>
        <Chip on={s.family} onClick={() => set({ family: !s.family })}>{s.on.inherit ? "상속 때 같은 세대" : "증여 때부터 팔 때까지 같은 세대"}</Chip>
        <p className="mt-1 text-xs leading-relaxed text-gray-400">같은 세대로 보유하고 산 기간을 비과세 요건에 더해요.</p>
      </div>
      {s.family && givenAcq(s) !== "" && (
        <Field label="같은 세대로 보유하기 시작한 날" hint="그분이 산 뒤에 세대를 합쳤을 때만 넣으세요">
          <DateInput ariaLabel="같은 세대로 보유하기 시작한 날" value={s.familyFrom} onChange={(v) => set({ familyFrom: v })} emptyDate={givenAcq(s)} />
        </Field>
      )}
    </div>
  );
  const askPenalty = penaltyPossible(s);
  const askOldContract = s.sale >= "2020-01-01" && (s.nbKind === "extension" || s.substitute === "appraisal");
  // 2020년에 계약했으면 지방소득세 가산세만 달라진다: 감정가액은 없고, 85㎡ 이하 증축은 환산취득가액이면 있음(지방세법 제103조의9②)
  const askContract2020 = s.sale >= "2021-01-01" && !s.nbOldContract && (s.substitute === "appraisal" ? s.nbKind === "new" || s.nbOver85 : s.nbKind === "extension" && !s.nbOver85);

  const copyText = () =>
    r
      ? [
          "양도소득세",
          ["취득일", s.acq].join("\t"),
          ["양도일", s.sale].join("\t"),
          ...rows.map((x) => [x.label, x.value, x.sub ?? ""].join("\t")),
          ...(r.parts.length > 1 ? r.parts.map((p) => [`${p.name} 소득`, p.income, p.rateLabel].join("\t")) : []),
          ...(r.multi ? [["다주택 중과", multiLine(r.multi)].join("\t")] : []),
          ...(r.multi && r.multi.without !== null ? [["중과가 아니면 합계", r.multi.without].join("\t")] : []),
          ...(r.carry ? [["이월과세", r.carry.applied ? "적용" : "적용 안 함"].join("\t")] : []),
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
              {verdict?.ok === false ? (
                <p className="mt-1 text-xs font-medium leading-relaxed text-amber-700">1세대 1주택이지만 {verdict.fails.join(", ")}이라 과세로 계산해요. 예외에 해당하면 아래 비과세 요건 칸에서 고르세요.</p>
              ) : (
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  {s.oneHouse ? `한 채만 있거나 일시적 2주택·상속·혼인 등 특례인 집, ${man(limitOf(s))}까지 비과세` : "비과세가 안 되는 주택"}
                </p>
              )}
              {s.oneHouse && s.sale >= "2026-10-01" && (
                <p className="mt-1 text-xs leading-relaxed text-gray-400">
                  일시적 2주택은 새 집을 산 날부터 3년 안에 팔아야 함. 두 집 다 조정대상지역이면 2년(새 집을 2026.8.3.까지 샀거나 계약했으면 3년).
                </p>
              )}
            </div>
          )}
          <div className={two}>
            <Field label={freeMain(s) ? (s.on.inherit ? "상속개시일" : "증여일") : separate(s) ? (s.asset === "house" ? "집 취득일" : "건물 취득일") : "취득일"}>
              <DateInput ariaLabel="취득일" value={s.acq} onChange={(v) => set({ acq: v })} />
            </Field>
            <Field label="양도일">
              <DateInput ariaLabel="양도일" value={s.sale} onChange={(v) => set({ sale: v })} />
            </Field>
          </div>
          {at && !finding ? (
            <div className="rounded-xl bg-gray-50 px-3 py-2.5 text-[13px] leading-relaxed text-gray-700">
              <p>
                {at.label}{" "}
                <button type="button" onClick={() => setFinding(true)} className="font-medium text-brand-700 hover:underline print:hidden">바꾸기</button>{" "}
                <button type="button" onClick={() => setPlace(null)} className="font-medium text-gray-500 hover:underline print:hidden">지우기</button>
              </p>
              {region && <p className="mt-0.5 text-xs text-gray-500">{region}</p>}
            </div>
          ) : finding ? (
            <StdPriceFinder key={s.asset} asset={s.asset} onFound={setPlace} />
          ) : (
            <div>
              <button type="button" onClick={() => setFinding(true)} className="min-h-11 w-full rounded-xl border border-dashed border-gray-300 px-3 text-sm text-gray-600 hover:border-gray-400 hover:text-gray-900 print:hidden">
                주소로 {s.asset === "house" ? "공시가격·조정대상지역" : "기준시가"} 찾기
              </button>
              <p className="mt-1 text-xs leading-relaxed text-gray-400 print:hidden">필요한 칸이 있으면 자동으로 채워져요.</p>
            </div>
          )}
          {money("price", "양도가액", s.on.share ? "지분을 나누기 전 전체 금액" : undefined)}
          {askLive(s) && (
            <div className="space-y-3">
              <Chip on={s.lived} onClick={() => set({ lived: !s.lived })}>이 집에 살았어요</Chip>
              {s.lived ? (
                <ResidenceFields value={s} set={set} acq={s.acq} sale={s.sale} />
              ) : (
                <p className="text-xs leading-relaxed text-gray-400">{verdict?.needLive && !verdict.liveOk ? "2년 이상 살았어야 비과세예요. 살았으면 누르고 기간을 넣으세요." : isOne(s) ? "2년 이상 살았으면 공제율이 훨씬 높아져요." : "2028년부터 주택 공제는 산 기간으로 정해져요."}</p>
              )}
            </div>
          )}
          {verdict && <OneHouseCheck s={s} set={set} v={verdict} />}
          <p className="text-xs leading-relaxed text-gray-400">
            파는 시기를 고르는 중이면{" "}
            <Link href={COMPARE} className="font-medium text-brand-700 hover:underline">
              양도소득세 시점별 비교계산기
            </Link>
            를 쓰세요.
          </p>
        </div>
      </Card>

      {!exemptOf(s) && <Card title={freeMain(s) ? "2. 얼마로 평가했나요" : separate(s) ? (s.asset === "house" ? "2. 집은 얼마에 짓거나 샀나요" : "2. 건물은 얼마에 짓거나 샀나요") : "2. 얼마에 샀나요"}>
        <div className="space-y-3">
          {!freeMain(s) && (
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
          {freeMain(s) ? (
            <>
              <Field label={s.on.gift ? "증여 때 가액" : "상속 때 가액"} hint={valuationHint(s)}>
                <span className="relative block">
                  <Select ariaLabel="평가 방법" value={s.valuation} onChange={(v) => set({ valuation: v })} options={VALUATIONS} />
                  <span aria-hidden className="pointer-events-none absolute right-3 top-2 text-gray-400">⌄</span>
                </span>
              </Field>
              {s.valuation === "std" ? (
                <div className="grid gap-3">{std("stdVal", s.on.gift ? "증여 때 공시가격" : "상속 때 공시가격", s.acq)}</div>
              ) : (
                <Field label="취득가액">
                  <MoneyInput ariaLabel="취득가액" value={s.val[s.valuation]} onChange={(v) => set({ val: { ...s.val, [s.valuation]: v } })} />
                </Field>
              )}
            </>
          ) : s.known ? (
            money("actual", "취득가액", separate(s) ? "토지값을 뺀 금액. 지었으면 공사비·설계비·취득세 등" : "산 금액에 취득세·법무사 비용 등을 더한 금액")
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
                {std("stdAcq", separate(s) ? "건물 취득 때 기준시가" : "취득 때 기준시가", s.acq)}
                {s.substitute === "converted" && !separate(s) && std("stdSale", "양도 때 기준시가", s.sale)}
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
              {multiCan(s) && <Chip on={s.on.multi} onClick={() => flip("multi")}>다른 집도 있음</Chip>}
              {s.asset === "land" && !s.on.unregistered && <Chip on={s.on.nonBiz} onClick={() => flip("nonBiz")}>비사업용 토지</Chip>}
              {rentalCan(s) && <Chip on={s.on.rental} onClick={() => flip("rental")}>임대등록한 집</Chip>}
              <Chip on={s.on.inherit} onClick={() => flip("inherit")}>상속받음</Chip>
              <Chip on={s.on.gift} onClick={() => flip("gift")}>증여받음</Chip>
              <Chip on={s.on.expense} onClick={() => flip("expense")}>수리비·중개수수료</Chip>
              <Chip on={s.on.share} onClick={() => flip("share")}>공동소유</Chip>
              {askPenalty && <Chip on={s.on.newBuilding} onClick={() => flip("newBuilding")}>5년 안에 신축·증축</Chip>}
              <Chip on={s.on.depreciation} onClick={() => flip("depreciation")}>감가상각비</Chip>
              <Chip on={s.on.basicUsed} onClick={() => flip("basicUsed")}>기본공제 이미 씀</Chip>
              {longLiveEra(s) && <Chip on={s.on.related} onClick={() => flip("related")}>특수관계인에게 팜</Chip>}
            </>
          )}
          {exemptOf(s) && s.on.inherit && <Chip on onClick={() => flip("inherit")}>상속받음</Chip>}
          {exemptOf(s) && s.on.gift && <Chip on onClick={() => flip("gift")}>증여받음</Chip>}
          {s.asset !== "land" && <Chip on={s.on.split} onClick={() => flip("split")}>토지·건물 따로 취득</Chip>}
          <Chip on={s.on.unregistered} onClick={() => flip("unregistered")}>미등기</Chip>
        </div>
        {/* 전부 비과세여도 같은 세대 기간을 더해서 비과세된 것이면 그 칸을 남긴다 */}
        {exemptOf(s) && free(s) && s.family && (
          <div className="mt-4 space-y-3">
            <Field label={s.on.inherit ? "돌아가신 분의 취득일" : "증여한 분의 취득일"}>
              <DateInput ariaLabel={s.on.inherit ? "돌아가신 분의 취득일" : "증여한 분의 취득일"} value={givenAcq(s)} onChange={(v) => set(s.on.inherit ? { inheritAcq: v } : { giverAcq: v })} />
            </Field>
            {familyFields}
          </div>
        )}
        {!exemptOf(s) && <div className="space-y-3 *:first:mt-4">
          {splitOn(s) && (
            <Section title="토지·건물 나눠 계산">
              <SplitFields s={s.split} set={(p) => set({ split: { ...s.split, ...p } })} ctx={{ house: s.asset === "house", sale: s.sale, free: free(s), converted: !known(s) && s.substitute === "converted" }} />
            </Section>
          )}
          {s.on.multi && multiCan(s) && (
            <Section title="다른 집도 있음">
              <MultiFields s={s.multi} set={(p) => set({ multi: { ...s.multi, ...p } })} ctx={multiCtx(s)} result={r?.multi ?? null} />
            </Section>
          )}
          {s.on.nonBiz && s.asset === "land" && !s.on.unregistered && (
            <Section title="비사업용 토지">
              <NonBizFields s={s.nonBiz} set={(p) => set({ nonBiz: { ...s.nonBiz, ...p } })} sale={s.sale} result={r?.nonBiz ?? null} />
            </Section>
          )}
          {s.on.rental && rentalCan(s) && (
            <Section title="임대등록한 집">
              <RentalFields s={s.rental} set={(p) => set({ rental: { ...s.rental, ...p } })} ctx={{ place: at, acq: s.acq, sale: s.sale }} />
            </Section>
          )}
          {s.on.inherit && (
            <div className="space-y-3">
              <Field label="돌아가신 분의 취득일" hint="2년 안에 팔 때 세율은 이 날부터 세요">
                <DateInput ariaLabel="돌아가신 분의 취득일" value={s.inheritAcq} onChange={(v) => set({ inheritAcq: v })} />
              </Field>
              {familyFields}
            </div>
          )}
          {s.on.gift && (
            <div className="space-y-3">
              <Segmented
                ariaLabel="증여한 분"
                value={s.giver}
                onChange={(v) => set({ giver: v, family: v === "spouse" })}
                options={[
                  { value: "lineal", label: "부모·자녀 등" },
                  { value: "spouse", label: "배우자" },
                  { value: "other", label: "그 밖" },
                ]}
              />
              {s.giver !== "other" && (
                <div className="flex flex-wrap gap-2">
                  {(s.giver === "spouse" || s.sale >= "2026-01-01") && <Chip on={s.giverDead} onClick={() => set({ giverDead: !s.giverDead })}>팔기 전 사망</Chip>}
                  <Chip on={s.giftTaken} onClick={() => set({ giftTaken: !s.giftTaken })}>사업인정고시 2년 전 증여, 수용됨</Chip>
                </div>
              )}
              {familyFields}
              {(askGiver(s) || s.giverAcq !== "" || (isOne(s) && s.family)) && (
                <Field label="증여한 분의 취득일">
                  <DateInput ariaLabel="증여한 분의 취득일" value={s.giverAcq} onChange={(v) => set({ giverAcq: v })} />
                </Field>
              )}
              {askGiver(s) ? (
                <>
                  <p className="text-xs leading-relaxed text-gray-400">증여한 분의 취득가액으로 다시 계산해 세금이 더 많은 쪽을 적용해요(이월과세).</p>
                  <Segmented
                    ariaLabel="증여한 분이 산 금액"
                    value={s.giverKnown ? "known" : "unknown"}
                    onChange={(v) => set({ giverKnown: v === "known" })}
                    options={[
                      { value: "known", label: "산 금액을 알아요" },
                      { value: "unknown", label: "몰라요(환산)" },
                    ]}
                  />
                  <div className={two}>
                    {s.giverKnown ? (
                      money("giverActual", "증여한 분의 취득가액")
                    ) : (
                      <>
                        {std("giverStd", "증여한 분 취득 때 기준시가", s.giverAcq)}
                        {!separate(s) && std("stdSale", "양도 때 기준시가", s.sale)}
                      </>
                    )}
                  </div>
                  <div className={two}>
                    {money("giftTax", "증여세 산출세액", "이 자산 몫, 공제 전 금액")}
                    {s.sale >= "2024-01-01" && money("giverCapex", "증여한 분의 큰 수리비", "자본적지출액")}
                  </div>
                </>
              ) : (
                <p className="text-xs leading-relaxed text-gray-400">이월과세 없음: {giverCarry(s).why}</p>
              )}
            </div>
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
                {askOldContract && <Chip on={s.nbOldContract} onClick={() => set({ nbOldContract: !s.nbOldContract, nbContract2020: false })}>2019년까지 계약금 받음</Chip>}
                {askContract2020 && <Chip on={s.nbContract2020} onClick={() => set({ nbContract2020: !s.nbContract2020 })}>2020년에 계약금 받음</Chip>}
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
            {r.parts.length > 1 && (
              <div data-parts className="mt-4 space-y-2">
                {r.parts.map((p) => (
                  <div key={p.kind} data-part={p.kind} className="rounded-xl bg-gray-50 px-3 py-2 text-[13px] leading-relaxed text-gray-600">
                    <p className="flex justify-between gap-3 font-medium text-gray-900">
                      <span>{p.name}</span>
                      <span className="tabular-nums">{p.rateLabel === "비과세" ? "비과세" : `소득 ${won(p.income)}원`}</span>
                    </p>
                    <p className="tabular-nums">양도 {won(p.sale)}원, 취득·경비 {won(p.expense)}원</p>
                    {p.rateLabel !== "비과세" && <p>{p.ltd > 0 ? `공제 ${p.ltdBasis} ${p.ltdRate}%` : "공제 없음"}{p.rateLabel ? ` · ${p.rateLabel}` : ""}</p>}
                  </div>
                ))}
              </div>
            )}
            {r.multi && r.multi.verdict !== "old" && <p data-multi-result className="mt-3 text-[13px] leading-relaxed text-gray-600">{multiLine(r.multi)}</p>}
            {r.multi && r.multi.without !== null && <p data-without className="mt-1 text-[13px] leading-relaxed text-gray-600">중과가 아니면 합계 <b className="tabular-nums text-gray-900">{won(r.multi.without)}원</b></p>}
            {r.multi && r.multi.filed2027 !== null && <p className="mt-1 text-[13px] leading-relaxed text-gray-600">2027.1.1. 이후 신고하면 합계 <b className="tabular-nums text-gray-900">{won(r.multi.filed2027)}원</b></p>}
            {r.carry && (
              <p data-carry className="mt-3 text-[13px] leading-relaxed text-gray-600">
                {r.carry.applied ? "이월과세를 적용했어요." : "이월과세로 계산하면 세금이 더 적어 적용하지 않아요."} 양도소득세는 이월과세 {won(r.carry.withCarry)}원, 증여 때 가액 {won(r.carry.without)}원이에요.
              </p>
            )}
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
          { text: "보유 2년·거주 2년 요건과 예외, 같은 세대 상속의 기간 통산 — 같은 법 시행령 제154조", href: `${DECREE}#a154` },
          { text: "상생임대주택의 거주기간 특례 — 같은 영 제155조의3", href: `${DECREE}#a155-3` },
          { text: "증여받은 집의 거주 요건은 증여일 기준 — 사전-2026-법규재산-0353(2026.3.26.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=200000000000020265" },
          { text: "같은 세대에게 상속받은 집의 거주 요건 — 서면-2024-부동산-2580(2024.7.17.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=200000000000006567" },
          { text: "1세대 1주택 고가주택의 이월과세 — 사전-2025-법규재산-1006(2025.11.19.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=200000000000019359" },
          { text: "고가주택 양도차익·공제액 — 같은 법 시행령 제160조 제1항", href: `${DECREE}#a160` },
          { text: "1세대 1주택 공제율의 거주 2년 요건 — 같은 영 제159조의4", href: `${DECREE}#a159-4` },
          { text: "2027년 양도분부터 장기거주주택 기본공제 2,500만원 — 소득세법 법률 제22151호 제103조 제1항 단서·제4항", href: "https://www.law.go.kr/법령/소득세법/(20270101,22151,20261222)/제103조" },
          { text: "취득가액·필요경비·감가상각비 — 같은 법 제97조", href: `${LAW}#a97` },
          { text: "기본공제 250만원 — 같은 법 제103조", href: `${LAW}#a103` },
          { text: "세율(기본·단기 보유·미등기), 상속 자산의 보유기간 — 같은 법 제104조", href: `${LAW}#a104` },
          { text: "다주택 중과·한시 완화 — 같은 법 제104조 제7항, 법률 제22151호 제104조 제8항", href: `${LAW}#a104` },
          { text: "중과에서 빠지는 주택 — 같은 법 시행령 제167조의3(3주택 이상), 제167조의10(2주택)", href: `${DECREE}#a167-3` },
          { text: "비사업용 토지 — 같은 법 제104조의3", href: `${LAW}#a104-3` },
          { text: "비사업용 토지의 기간기준 — 같은 법 시행령 제168조의6", href: `${DECREE}#a168-6` },
          { text: "비사업용으로 보지 않는 토지 — 같은 영 제168조의14", href: `${DECREE}#a168-14` },
          { text: "이월과세 때 비사업용 판정의 취득일 — 부동산거래관리과-1112(2010.8.31.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000140733" },
          { text: "토지·건물 가액 나누기 — 소득세법 제100조 제2·3항", href: `${LAW}#a100` },
          { text: "딸린 토지 배율: 주택 — 같은 법 시행령 제154조 제7항, 제168조의12", href: `${DECREE}#a168-12` },
          { text: "딸린 토지 배율: 그 밖의 건물 — 지방세법 시행령 제101조 제2항", href: "/tax/local-tax/enforcement-decree#a101" },
          { text: "주택보다 먼저 산 토지의 공제율 — 부동산거래관리과-696(2010.5.18.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000139737" },
          { text: "새로 지은 집에 딸린 토지의 단기세율 — 사전-2023-법규재산-0389(2023.6.27.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000585089" },
          { text: "헌 집에 딸렸던 기간을 더하는 단기세율 — 사전-2023-법규재산-0097(2023.6.15.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000584962" },
          { text: "여러 자산의 세액 비교 — 소득세법 제104조 제5항", href: `${LAW}#a104` },
          { text: "임대주택 공제·감면 — 조세특례제한법 제97조의3·제97조의4·제97조의5", href: "/tax/tax-incentive/law#a97-3" },
          { text: "신축·증축 건물 가산세 — 같은 법 제114조의2", href: `${LAW}#a114-2` },
          { text: "개산공제, 상속 자산의 취득가액 — 같은 법 시행령 제163조 제6·9항", href: `${DECREE}#a163` },
          { text: "증여 이월과세 — 소득세법 제97조의2, 증여세 상당액 — 같은 법 시행령 제163조의2", href: `${LAW}#a97-2` },
          { text: "증여 뒤 양도의 부당행위계산 — 같은 법 제101조 제2항", href: `${LAW}#a101` },
          { text: "취득·양도 때 기준시가(공시 전 취득 포함) — 같은 법 시행령 제164조", href: `${DECREE}#a164` },
          { text: "상속·증여 재산의 평가기간·감정가액·유사매매사례 — 상속세 및 증여세법 시행령 제49조", href: "/tax/inheritance-gift-tax/enforcement-decree#a49" },
          { text: "소급감정가액을 인정한 판결 — 대법원 2022두67357(2026.8.12.)" },
          { text: "환산취득가액 — 같은 영 제176조의2 제2항", href: `${DECREE}#a176-2` },
          { text: "지방소득세 세율·가산세 — 지방세법 제103조의3, 제103조의9" },
          { text: "보유기간은 취득일을 첫날로 넣어 계산 — 재산46014-205(2002.12.18.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000017528" },
          { text: "여러 번 나눠 산 거주기간은 모두 더해 계산 — 재산세과-646(2009.2.24.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000077506" },
          { text: "거주기간도 전입일을 첫날로 넣어 계산 — 서면4팀-82(2006.1.19.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000027245" },
        ]}
        notes={[
          "세율과 공제율은 양도일에 시행 중이던 규정으로 계산합니다. 조문 링크는 따로 적은 것 말고는 현행 조문입니다.",
          "1세대 1주택은 보유·거주 기간만 판정합니다. 1세대인지, 주택 수, 일시적 2주택·상속·혼인 등 특례 요건, 고른 예외의 세부 요건은 판정하지 않습니다.",
          "재건축한 집, 상가를 주택으로 바꾼 집, 비거주자였다가 거주자가 된 경우(보유 3년)는 보유·거주 기간을 다르게 셉니다. 이 계산기는 넣은 취득일부터 셉니다.",
          "상가가 섞인 겸용주택은 나눠 계산하지 않습니다.",
          "다주택 중과는 넣은 집과 고른 사유로 판정합니다. 장기임대주택 등 고른 사유의 세부 요건은 판정하지 않습니다.",
          "비사업용 토지는 넣은 기간으로 판정합니다. 재촌자경, 재산세 과세 구분 등 그 기간에 사업용이었는지는 판정하지 않습니다.",
          "함께 계산하지 못하는 것: 임대주택 특례와 토지·건물 나누기, 임대주택 특례와 이월과세, 함께 취득한 넓은 땅과 이월과세.",
          "헐고 새로 지은 집은 비과세 보유·거주 기간을 새 집 취득일부터 셉니다. 헌 집 기간을 더할 수 있으면 결과가 달라집니다(서면-2021-부동산-2690).",
          "배율을 넘는 땅은 내내 비사업용으로 보고, 건물 가액이 토지의 2%가 안 되는 땅은 따로 가리지 않습니다.",
          "계산하지 않는 것: 분양권·입주권, 부담부증여, 증여의 부당행위계산, 임대주택·어린이집·재건축 공사기간의 거주기간 특례, 주택을 상가 등으로 바꾼 건물, 8년 자경농지·공익사업 수용 등 임대주택 말고 다른 감면, 같은 해 여러 건 합산, 1985년 전에 취득한 자산.",
          "공시가격은 국토교통부(브이월드)와 국세청 자료이며 면적은 현재 토지대장 기준입니다. 분할·합병된 토지, 이의신청으로 조정된 가격은 다를 수 있습니다.",
          "증여한 분이 신축·증축한 지 5년 안에 판 건물을 환산할 때의 가산세(소득세법 제114조의2)는 계산하지 않습니다.",
          "기준시가가 고시되기 전에 상속·증여받은 자산은 취득가액을 따로 비교합니다(시행령 제163조 제9항 단서). 비교한 금액을 넣어 주세요.",
          "세액은 원 미만을 버린 산출세액입니다.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="양도소득세 계산기"
      lead="주택·상가·토지 한 건을 판 세금을 계산합니다. 1세대 1주택 비과세(12억원), 다주택 중과, 비사업용 토지, 2028년부터 바뀌는 공제·한도를 반영했습니다."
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
