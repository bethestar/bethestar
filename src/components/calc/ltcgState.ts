/**
 * 양도소득세 계산기(LtcgCalc)의 화면 상태와 계산 입력 변환. 저장한 계산을 여는 화면(LtcgSaved)도 같은 변환을 쓴다.
 */
import { carryOf, oneHouseOf, RESIDENCE_FROM, type AssetKind, type Cost, type Gift, type LtcgInput, type Valuation } from "@/lib/calc/ltcg";
import { highPriceThresholdOn, holdingRestartOn, ltdTable2ResidenceYearsOn } from "@/data/tax-tables/residenceExemption";
import { adjustmentAreaForResidence } from "@/lib/realty/regions";
import { requirementDate, type OneHouseFacts, type OneHouseWaiver } from "@/lib/calc/oneHouse";
import type { StdPlace } from "@/lib/realty/stdAt";
import { NO_STD, stdValue, type StdEntry } from "./StdPriceField";
import { keepMulti, MULTI_INITIAL, NONBIZ_INITIAL, readMulti, readNonBiz, readRental, readSplit, RENTAL_INITIAL, SPLIT_INITIAL } from "./LtcgExtraFields";
import { usedPeriods, type Period } from "./ResidenceFields";

export type Extra = "multi" | "rental" | "nonBiz" | "split" | "related" | "inherit" | "gift" | "expense" | "share" | "newBuilding" | "depreciation" | "basicUsed" | "unregistered";
export const INITIAL = {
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
  /** 계정에 저장한 계산을 열었으면 그 번호·의뢰인과 저장할 때의 날짜. 주소는 저장하지 않아 찾은 값만 남아 있다 */
  saved: null as { id: string; client: number; acq: string; sale: string } | null,
};
export type State = typeof INITIAL;
export const STATE_KEY = "semuin-calc-ltcg-v2";

export const free = (s: State) => s.on.inherit || s.on.gift;
/** 토지와 건물을 나눠 계산. separate 이면 위의 취득일·취득가액은 건물 것이다 */
export const splitOn = (s: State) => s.on.split && s.asset !== "land";
export const separate = (s: State) => splitOn(s) && s.split.how === "separate";
/** 상속·증여가 토지 것이면 위 칸은 건물을 사거나 지은 값이다 */
export const landGiven = (s: State) => free(s) && separate(s) && s.split.given === "land";
export const freeMain = (s: State) => free(s) && !landGiven(s);
/** 상속·증여는 그때 평가액이 취득가액이라 환산 등을 고르지 않는다(시행령 제163조⑨) */
export const known = (s: State) => s.known || freeMain(s);
/** 건물만의 기준시가는 주소 자료(토지 포함 가격)로 채우지 않는다 */
export const costPlace = (s: State) => (separate(s) ? null : placeOf(s));
/** 자산을 바꾸면 그 자산의 주소만 쓴다 */
export const placeOf = (s: State) => (s.place && { apt: "house", house: "house", commercial: "building", landOnly: "building", land: "land" }[s.place.kind] === s.asset ? s.place : null);
/** 고른 종류의 상속·증여 취득가액 */
export const valueOf = (s: State) => (s.valuation === "std" ? stdValue(s.stdVal, placeOf(s), s.acq, false) : s.val[s.valuation]);
export const giftOf = (s: State) => ({ from: s.giver, dead: s.giverDead, taken: s.giftTaken });
/** 증여한 분의 취득가액을 물어야 하는지(이월과세를 비교하는 증여) */
export const giverCarry = (s: State) => carryOf({ ...oneInput(s), ...(separate(s) && { split: { given: s.split.given, land: { acqDate: s.split.landAcq, cost: { kind: "actual", amount: 0 }, capex: 0 } } }), gift: { ...giftOf(s), acqDate: s.giverAcq, cost: { kind: "actual", amount: 0 }, capex: 0, tax: 0 } });
export const askGiver = (s: State) => s.on.gift && giverCarry(s).carry;
/** 상속·증여한 분의 취득일 */
export const givenAcq = (s: State) => (s.on.inherit ? s.inheritAcq : s.on.gift ? s.giverAcq : "");
export function factsOf(s: State): OneHouseFacts {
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
export const regionAt = (s: State, date: string) => (placeOf(s) && date ? adjustmentAreaForResidence(placeOf(s)!.ldName, date).verdict : "unknown");
export const oneInput = (s: State) => ({ asset: s.asset, oneHouse: s.oneHouse, unregistered: s.on.unregistered, acqDate: s.acq, saleDate: s.sale, residences: s.lived ? usedPeriods(s) : [], oneFacts: factsOf(s) });
/** 1세대 1주택 요건 판정. 날짜가 다 들어오기 전에는 null */
export const verdictOf = (s: State) => (s.acq && s.sale && s.acq <= s.sale ? oneHouseOf(oneInput(s)) : null);
export const isOne = (s: State) => s.asset === "house" && s.oneHouse && !s.on.unregistered;
/** 고가주택 기준금액(9억, 2021.12.8. 양도부터 12억). 양도일을 넣기 전에는 지금 기준 */
export const limitOf = (s: State) => highPriceThresholdOn(s.sale || "2026-12-22") ?? 0;
/** 1세대 1주택이고 양도가액이 기준금액 이하라 취득가액 없이도 비과세로 끝나는지 */
export const exemptOf = (s: State) => isOne(s) && !splitOn(s) && verdictOf(s)?.ok !== false && s.sale !== "" && s.price !== null && s.price > 0 && s.price <= limitOf(s);
/** 거주기간이 공제를 바꾸는 양도인지: 2028년~ 모든 주택(법률 제22151호 제95조②), 1세대 1주택은 2020년~(시행령 제159조의4) */
/** 다주택 중과를 물을 집: 과세되는 주택 */
export const multiCan = (s: State) => s.asset === "house" && !s.on.unregistered && (!s.oneHouse || verdictOf(s)?.ok === false);
export const rentalCan = (s: State) => s.asset === "house" && !s.on.unregistered && !exemptOf(s) && !splitOn(s);
export const askLive = (s: State) =>
  s.asset === "house" && !s.on.unregistered && (Boolean(verdictOf(s)?.needLive) || !exemptOf(s)) && (Boolean(verdictOf(s)?.needLive) || s.waiver === "hardship" || s.sale >= RESIDENCE_FROM || (isOne(s) && (ltdTable2ResidenceYearsOn(s.sale) ?? 0) > 0));
/** 장기거주주택 기본공제 2,500만원이 있는 양도인지(제103조①단서) */
export const longLiveEra = (s: State) => isOne(s) && s.sale >= "2027-01-01" && !exemptOf(s);

/** 신축·증축 가산세 칸을 볼 필요가 있는지: 건물이 있고 감정가액·환산취득가액을 쓸 때만(소득세법 제114조의2) */
export const penaltyPossible = (s: State) => s.asset !== "land" && !known(s) && s.substitute !== "comparable";

export const multiCtx = (s: State) => ({ place: placeOf(s), sale: s.sale, std: placeOf(s) && s.sale ? stdValue(s.stdSale, placeOf(s), s.sale) : null });

export function read(s: State): { missing: string[]; input: LtcgInput } {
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

/**
 * 계정에 저장할 값. 주소(place)를 빼고, 주소로 찾은 공시가격은 금액으로, 조정대상지역·지방 여부는 고른 답으로 바꾼다.
 * 다시 열면 read() 가 저장하기 전과 같은 계산 입력을 만들어야 한다.
 */
export function keepState(s: State): Omit<State, "place" | "saved"> {
  const at = placeOf(s);
  const std = (e: StdEntry, date: string, place: StdPlace | null, purchase = true): StdEntry => (place ? { ...NO_STD, v: stdValue(e, place, date, purchase) } : e);
  const region = at && s.acq ? regionAt(s, requirementDate(s.acq, factsOf(s))) : "unknown";
  const { place: _place, saved: _saved, ...rest } = s;
  void _place;
  void _saved;
  return {
    ...rest,
    adjusted: region === "yes" ? "yes" : region === "no" || region === "na" ? "no" : s.adjusted,
    stdAcq: std(s.stdAcq, s.acq, costPlace(s)),
    stdSale: std(s.stdSale, s.sale, at),
    stdVal: std(s.stdVal, s.acq, at, false),
    giverStd: std(s.giverStd, s.giverAcq, costPlace(s)),
    multi: keepMulti(s.multi, multiCtx(s)),
    rental: {
      ...s.rental,
      stdAcq: std(s.rental.stdAcq, s.acq, at), stdStart: std(s.rental.stdStart, s.rental.start, at),
      stdEnd: std(s.rental.stdEnd, s.rental.end || s.sale, at), stdSale: std(s.rental.stdSale, s.sale, at),
    },
  };
}

/** 저장한 값을 지금 화면 상태로. 나중에 생긴 칸은 처음 값으로 채운다 */
export function openState(kept: unknown): State {
  const fill = <T,>(base: T, v: unknown): T => {
    if (v === undefined) return base;
    if (base === null || typeof base !== "object" || Array.isArray(base) || v === null || typeof v !== "object") return v as T;
    return { ...base, ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill((base as Record<string, unknown>)[k], x)])) } as T;
  };
  return { ...fill(INITIAL, kept), place: null, saved: null };
}

/** 저장한 계산의 이름: 자산 · 양도일 · 양도가액 */
export function saveTitle(s: State): string {
  const n = s.price ?? 0;
  const eok = Math.floor(n / 100_000_000);
  const man = Math.floor((n % 100_000_000) / 10_000);
  const price = [eok ? `${eok.toLocaleString("ko-KR")}억` : "", man ? `${man.toLocaleString("ko-KR")}만` : ""].filter(Boolean).join(" ");
  return [{ house: "주택", building: "상가·건물", land: "토지" }[s.asset], s.sale ? `${s.sale.split("-").map(Number).join(".")}. 양도` : "", price ? `${price}원` : `${n.toLocaleString("ko-KR")}원`].filter(Boolean).join(" · ");
}
