/**
 * 양도소득세 계산 엔진 1단계 — 토지·건물·주택 1건 (화면은 LtcgCalc.tsx)
 *
 * 다루는 것: 매매로 취득한 자산의 실지거래가액·매매사례가액·감정가액·환산취득가액, 필요경비, 공동소유(지분),
 *   장기보유특별공제(2028년부터 장기거주·장기보유 소득공제), 상속·증여(이월과세), 단기 보유 세율, 미등기, 신축·증축 건물 가산세, 지방소득세.
 *   1세대 1주택(보유 2년·거주 2년 요건은 oneHouse.ts 로 판정, 못 갖추면 과세): 기준금액까지 비과세, 넘으면 고가주택 계산·표 2·기본공제 2,500만원.
 *   다주택 중과(multiHomeSurcharge.ts), 비사업용 토지(nonBusinessLand.ts), 임대주택 공제·감면(rentalDeduction.ts),
 *   토지와 건물의 취득일이 다르거나 딸린 토지가 배율을 넘는 경우(split).
 * 다루지 않는 것(결과 cautions 에 알림): 1세대인지와 일시적 2주택 등 특례 판정, 분양권·조합원입주권, 겸용주택,
 *   증여의 부당행위계산(제101조②), 임대주택 말고 다른 감면, 같은 해 여러 건 합산, 신고·납부 가산세.
 *
 * 근거(2026-12-22 국가법령정보센터 연혁본·부칙, 법률 제22151호 공포본 확인. 양도일 2017.1.1.~)
 * - 소득세법 제97조①: 취득가액은 실지거래가액, 확인할 수 없을 때만 매매사례가액·감정가액·환산취득가액을 순서대로.
 * - 제97조②1호: 실지거래가액이면 + 자본적지출액 + 양도비.
 * - 제97조②2호: 그 밖에는 + 개산공제(시행령 제163조⑥). 단서: 환산취득가액일 때 (환산취득가액 + 개산공제)가
 *   (자본적지출액 + 양도비)보다 적으면 뒤의 금액을 필요경비로 할 수 있다.
 *   집행기준 97-163-2는 매매사례가액·감정가액도 같다고 적었지만 법 단서는 환산취득가액만 적고 있어 법 문언을 따른다.
 * - 제97조③: 사업소득 필요경비에 넣은 감가상각비는 취득가액에서 뺀다(집행기준 97-163-1: 환산가액 등도 같음).
 * - 시행령 제163조⑥: 토지·건물·주택 취득 당시 기준시가 × 3%(미등기 0.3%).
 * - 시행령 제176조의2②2호: 환산취득가액 = 양도 당시 실지거래가액 × 취득 당시 기준시가 ÷ 양도 당시 기준시가.
 * - 2028.1.1. 이후 양도(법률 제22151호, 2026.12.22. 공포, 부칙 제1조·제11조): 주택은 제95조② 장기거주 소득공제(표 1)와
 *   ⑤ 한도(2028년 20억, 2029년부터 10억, 공동소유는 지분만큼), 주택 외 토지·건물은 ③ 장기보유 소득공제(한도 없음).
 *   공제율·한도는 capitalGains.ts 한 곳에 두고 불러 쓴다. 거주기간도 초일 산입: 서면4팀-82(2006.1.19.).
 * - 1세대 1주택: 법 제89조①3호·시행령 제156조(기준금액 9억, 2021.12.8. 이후 양도 12억. 공동소유도 주택 전체 금액으로 판단),
 *   시행령 제160조①(양도차익·공제액 각각 × (양도가액 − 기준금액) ÷ 양도가액), 제159조의4(표 2는 2020.1.1. 이후 양도부터 거주 2년),
 *   2028년~ 한도는 비율을 곱한 뒤 적용(재정경제부 문답자료 2026.8.3. 37쪽 사례를 따름, 개정 시행령이 공포되면 다시 대조),
 *   제103조①단서·④(2027.1.1.~, 거주 10년·30억 이하 2,500만원). 미등기는 비과세 없음(제91조①).
 * - 상속: 상속개시일 현재 상증법 평가액이 취득 당시 실지거래가액(시행령 제163조⑨), 단기 보유 세율은 피상속인 취득일부터(제104조②1호).
 *   신고·결정가액이 있으면 그 가액이라는 괄호는 2020.2.11. 이후 양도분부터(대통령령 제30395호 부칙 제2조②).
 * - 증여: 증여일 현재 상증법 평가액(시행령 제163조⑨). 배우자·직계존비속에게 받고 10년 안에 팔면 이월과세(제97조의2):
 *   증여자의 취득가액·취득일(제95조④, 제104조②2호), 증여세 상당액(시행령 제163조의2②, 양도차익 한도).
 *   2022.12.31.까지 증여분은 5년(법률 제19196호 부칙 제18조), 증여자의 자본적지출액은 2024.1.1. 이후 양도분(제19933호 부칙 제8조),
 *   직계존비속 사망 제외는 2026.1.1. 이후 양도분(제21221호 부칙 제7조). 사별한 배우자는 처음부터 제외.
 *   수용(②1호), 적용하면 1세대 1주택 양도가 되는 경우(②2호), 세액이 더 적어지는 경우(②3호)는 적용하지 않는다.
 *   ②2호는 이월과세를 해야만 비과세 요건이 채워질 때만: 이월과세 없이도 1세대 1주택 고가주택이면 이월과세를 비교한다
 *   (사전-2025-법규재산-1006 2025.11.19., 사전-2016-법령해석재산-0374 2016.11.15.). 1세대 1주택을 배우자에게 받은 경우도 ②2호를
 *   쓰지 않는다(서면-2022-부동산-0068 2022.11.2., 기획재정부 재산세제과-333).
 * - 제95조②·④, 제103조①(연 250만원, 미등기 제외), 제104조①(둘 이상이면 큰 세액)·③.
 * - 보유기간은 취득일을 넣어(초일 산입) 센다: 재산46014-205(2002.12.18., 제95조·제104조 보유기간),
 *   서면4팀-2482(2006.7.27., 장기보유특별공제), 국심1994경6005(1995.7.7.: 1990.1.10. 취득 → 1년 만료일 1991.1.9.).
 * - 제114조의2: 신축·증축(바닥면적 합계 85㎡ 초과) 건물을 5년 안에 팔고 감정가액·환산취득가액을 쓰면 건물분의 5%.
 *   2018.1.1. 이후 양도분은 신축·환산가액만(법률 제15225호), 2020.1.1. 이후 양도분부터 증축·감정가액도(제16834호).
 *   2020.1.1. 전에 계약하고 계약금을 받았으면 종전 규정(제16834호 부칙 제20조). 산출세액이 없어도 붙는다(②).
 * - 토지·건물 나누기: 제100조②·③(기준시가 비율, 30% 이상 차이), 시행령 제166조⑥, 집행기준 100-166-12.
 *   주택에 딸린 토지의 단기세율은 주택부수토지로 보유한 기간으로(사전-2023-법규재산-0389 2023.6.27.), 헌 집에 딸렸던 기간은 더한다
 *   (사전-2023-법규재산-0097 2023.6.15.). 공제율은 토지 보유기간의 표 1과 주택부수토지 기간의 표 2 중 큰 율(부동산거래관리과-696 2010.5.18.).
 * - 세율이 다른 부분이 섞이면 제104조⑤: 모두 더해 기본세율로 계산한 세액과 호별 세액의 합계 가운데 큰 것. 같은 호에 세율이 둘이면
 *   과세표준을 합쳐 큰 세액(제2호 단서, 2019.1.1. 시행 법률 제16104호. 지방소득세는 2020.1.1. 시행 법률 제16855호).
 * - 지방세법 제103조의3①(국세 세율의 1/10), 제103조의9②(건물분 0.5%, 증축은 2020년·감정가액은 2021년부터). 2023년 세율은 2023.1.1. 이후분부터(제19230호 부칙 제11조).
 */
import { deductionRate, HOUSE_CAP, man, regimeOf, residenceOf, ymdText, type ResPeriod } from "./capitalGains.ts";
import { highPriceThresholdOn, ltdTable2ResidenceYearsOn } from "../../data/tax-tables/residenceExemption.ts";
import { ltdPeriodOn, ltdRateOn } from "../../data/tax-tables/longTermDeduction.ts";
import { generalTransferBracketsOn, shortTermRateOn, unregisteredRateOn } from "../../data/tax-tables/transferTaxRates.ts";
import { judgeOneHouse, WAIVERS, type OneHouseFacts, type OneHouseVerdict } from "./oneHouse.ts";
import { holdYears, sameDayAfter } from "./period.ts";
export { holdFullDate, holdYears } from "./period.ts";
import { judgeMultiHome, type MultiHomeInput, type MultiHomeResult } from "./multiHomeSurcharge.ts";
import { judgeNonBiz, nonBizPlus, type NonBizInput, type NonBizVerdict } from "./nonBusinessLand.ts";
import { deduct973, deduct974, exemptIncome975, relief975, type StdPrices } from "./rentalDeduction.ts";
import { CRISIS_ACQUISITION } from "../../data/tax-tables/multiHomeRules.ts";
import type { Bracket } from "../../data/tax-tables/incomeTaxRates.ts";

export const SALE_FROM = "2017-01-01";
export const SALE_TO = "2099-12-31";
/** 이날부터 주택 공제는 거주기간으로 정한다(법률 제22151호 제95조②) */
export const RESIDENCE_FROM = "2028-01-01";
/** 의제취득일. 이 날 전 취득은 제97조②1호나목·시행령 제176조의2④ 계산이 따로 있어 아직 받지 않는다 */
export const DEEMED_ACQ = "1985-01-01";
export const BASIC_DEDUCTION = 2_500_000;
/** 장기거주주택 기본공제(2027.1.1. 이후 양도, 제103조①단서) */
const LONG_LIVE_BASIC = 25_000_000;
const LONG_LIVE_PRICE = 3_000_000_000;

export type AssetKind = "land" | "building" | "house";
export type Cost =
  | { kind: "actual"; amount: number }
  /** 매매사례가액·감정가액. stdAcq 는 취득 당시 기준시가(개산공제용) */
  | { kind: "comparable" | "appraisal"; amount: number; stdAcq: number }
  | { kind: "converted"; stdAcq: number; stdSale: number };

export interface LtcgInput {
  /** building 은 주택이 아닌 건물(딸린 토지 포함), house 는 과세되는 주택(딸린 토지 포함) */
  asset: AssetKind;
  acqDate: string;
  saleDate: string;
  /** 자산 전체 금액(지분을 나누기 전) */
  salePrice: number;
  cost: Cost;
  /** 자본적지출액 */
  capex: number;
  /** 양도비 */
  sellingCost: number;
  /** 사업소득 필요경비에 넣은(넣을) 감가상각비 */
  depreciation: number;
  /** 내 지분. 단독이면 { num: 1, den: 1 } */
  share: { num: number; den: number };
  unregistered: boolean;
  /** 1세대 1주택으로 골랐는지(house 일 때만). 보유·거주 요건은 oneFacts 와 날짜로 판정한다 */
  oneHouse?: boolean;
  /** 1세대 1주택 요건 판정에 쓰는 사실. 비우면 취득 당시 조정대상지역인지 모르는 것으로 본다 */
  oneFacts?: OneHouseFacts;
  /** 거주기간(주택, 여러 번 가능) */
  residences?: ResPeriod[];
  /** 배우자와만 공동소유: 장기거주주택 기본공제를 지분으로 나누지 않는다(제103조④) */
  spouseCo?: boolean;
  /** 특수관계인에게 양도: 장기거주주택 기본공제 제외(제103조①단서) */
  relatedBuyer?: boolean;
  /** 상속받은 자산이면 피상속인의 취득일. acqDate 는 상속개시일, 취득가액은 상속 때 평가액 */
  inheritAcq?: string;
  /** 증여받은 자산이면. acqDate 는 증여일, cost 는 증여 때 평가액 */
  gift?: Gift;
  /** 상속·증여 취득가액을 무엇으로 넣었는지(안내용) */
  valuation?: Valuation;
  /** 같은 해 다른 양도에서 이미 쓴 기본공제 */
  basicUsed: number;
  /** 5년 안에 신축·증축한 건물이 있으면 */
  newBuilding?: {
    kind: "new" | "extension";
    /** 신축 건물의 취득일 또는 증축일 */
    date: string;
    /** 감정가액·환산취득가액 가운데 그 건물분(증축은 증축분) */
    value: number;
    /** 증축한 바닥면적 합계가 85㎡를 넘는지 */
    over85?: boolean;
    /** 2020.1.1. 전에 매매계약을 하고 계약금을 받았는지 */
    contractBefore2020?: boolean;
    /** 2021.1.1. 전에 매매계약을 하고 계약금을 받았는지. 지방소득세 가산세만 달라진다 */
    contractBefore2021?: boolean;
  };
  /** 토지와 건물을 나눠 계산. 위의 취득일·취득가액·자본적지출액·감가상각비는 건물 것이 된다 */
  split?: SplitInput;
  /** 과세되는 주택이고 세대에 다른 주택·입주권·분양권이 있으면. 취득일은 위의 값을 쓴다 */
  multi?: Omit<MultiHomeInput, "sold" | "home"> & { home: Omit<MultiHomeInput["home"], "kind" | "acquired" | "rateFrom" | "giftedOn"> };
  /** 토지의 비사업용 판정. area 는 일부 면적만 비사업용일 때 */
  nonBiz?: NonBizInput & { area?: { total: number; non: number } };
  /** 임대주택 특례. rate 는 제97조의3 공제율, 제97조의4 추가공제율 */
  rental?: { kind: "973" | "974" | "975"; rate: number; std: StdPrices };
  /** 화면 입력이 아니다. 해석이 갈리는 곳을 다른 쪽으로 다시 계산할 때만 calcLtcg 가 넣는다 */
  other?: "liveByDays" | "noCrisis";
}

export interface SplitInput {
  /** 계약서에 나눠 적은 토지 가액. 없으면 saleStd 비율로 나눈다 */
  landPrice?: number;
  /** 양도 때 기준시가(나누는 비율, 30% 차이 확인) */
  saleStd?: { land: number; building: number };
  /** 토지를 따로 취득했으면 */
  land?: { acqDate: string; cost: Cost; capex: number };
  /** 함께 취득했으면 취득 때 기준시가 비율로 취득가액을 나눈다 */
  acqStd?: { land: number; building: number };
  /** 상속·증여(inheritAcq·gift)가 어느 쪽 것인지. 따로 취득했을 때만 쓴다 */
  given?: "land" | "building";
  /** 헌 집을 헐고 새로 지은 집: 헌 집에 딸린 토지로 가졌던 기간 */
  prior?: { from: string; to: string };
  /** 딸린 토지가 넓을 때: 토지 면적, 건물 바닥면적, 배율(㎡) */
  excess?: { total: number; footprint: number; times: number };
}

export type Valuation = "filed" | "std" | "appraisal" | "sale" | "similar" | "taken";
export interface Gift {
  /** 준 사람: 배우자, 직계존비속, 그 밖 */
  from: "spouse" | "lineal" | "other";
  /** 준 사람이 양도 전에 사망 */
  dead: boolean;
  /** 사업인정고시일 2년 전에 증여받아 협의매수·수용됨(제97조의2②1호) */
  taken: boolean;
  /** 준 사람의 취득일·취득가액·자본적지출액(자산 전체 금액) */
  acqDate: string;
  cost: Cost;
  capex: number;
  /** 이 자산에 대해 내가 낸(낼) 증여세 산출세액 */
  tax: number;
}

export interface RateCandidate {
  label: string;
  tax: number;
}
export interface LtcgResult {
  holdYears: number;
  /** 거주 햇수. 공제에 쓰지 않으면 null */
  liveYears: number | null;
  /** 1세대 1주택으로 골랐으면 보유·거주 요건 판정 */
  one: OneHouseVerdict | null;
  /** 1세대 1주택 기준금액 이하라 전부 비과세 */
  exempt: boolean;
  /** 고가주택이면 기준금액(9억·12억)과 과세되는 양도차익, 아니면 null */
  high: { limit: number; gain: number } | null;
  sale: number;
  /** 취득가액(감가상각비를 뺀 뒤, 내 지분) */
  acquisition: number;
  /** 개산공제 또는 자본적지출액 + 양도비 */
  otherExpense: number;
  /** 제97조②2호 단서로 자본적지출액 + 양도비만 필요경비로 했는지 */
  usedActualExpense: boolean;
  /** 이월과세로 필요경비에 넣은 증여세 상당액 */
  giftTax: number;
  /** 배우자·직계존비속 증여로 이월과세를 비교했으면 두 산출세액과 고른 쪽 */
  carry: { applied: boolean; withCarry: number; without: number } | null;
  gain: number;
  /** 과세되는 양도차익 */
  taxedGain: number;
  ltdName: string;
  /** 공제율의 근거 기간: "보유 10년"·"거주 5년" */
  ltdBasis: string;
  ltdRate: number;
  ltd: number;
  /** 한도에 걸렸으면 그 한도(내 지분), 아니면 null */
  ltdCapped: number | null;
  income: number;
  basic: number;
  taxBase: number;
  /** 나눠 계산한 부분들. 나누지 않았으면 하나 */
  parts: PartResult[];
  /** 다주택 중과 판정. verdict 가 check(빈칸)이거나 disputes(해석이 갈림)가 있으면 중과한 세액이 기본값이고 without 이 중과하지 않을 때의 합계 */
  multi: { verdict: MultiHomeResult["verdict"]; plus: number; item: MultiHomeResult["item"]; ltdExcluded: boolean; checks: number; disputes: number; reason: string; without: number | null; filed2027: number | null; plusIfFiled2027: number | null } | null;
  nonBiz: NonBizVerdict | null;
  /** 임대주택 특례. special 은 특례로 더 공제한 금액(제97조의5는 감면소득) */
  rental: { kind: "973" | "974" | "975"; used: boolean; special: number; reduced: number; ruralTax: number; localReduced: number } | null;
  /** 비교한 세율. 큰 세액이 산출세액 */
  candidates: RateCandidate[];
  rateLabel: string;
  tax: number;
  /** 제114조의2 가산세 */
  penalty: number;
  localTax: number;
  localPenalty: number;
  total: number;
  /** 같은 호의 다른 세율을 합치지 않고 따로 계산한 양도소득세와 지방소득세 합계. 합친 것이 없거나 같으면 null */
  apart: number | null;
  /** 해석이 갈려 반대쪽 세액도 보일 곳. calcLtcg 가 다시 계산해 cautions 에 금액을 적는다 */
  forks: { other: NonNullable<LtcgInput["other"]>; text: string }[];
  steps: string[];
  cautions: string[];
}

/** 2009.3.16.~2012.12.31. 취득(법률 제9270호 부칙 제14조) */
const inCrisis = (d: string) => CRISIS_ACQUISITION.from <= d && d <= CRISIS_ACQUISITION.to;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function validDate(d: string): boolean {
  if (!DATE.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

/** a × b ÷ c, 원 미만 버림(큰 금액도 정확하게) */
export function mulDiv(a: number, b: number, c: number): number {
  return Number((BigInt(a) * BigInt(b)) / BigInt(c));
}
export const won = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("ko-KR")}원`;

/** 누진세액 × 100. 국세는 100, 지방소득세(세율 1/10)는 1,000 으로 나눠 버린다 */
export function progressive100(brackets: Bracket[], base: number): { value: bigint; rate: number } {
  let lower = 0;
  for (const b of brackets) {
    if (b.upTo === null || base <= b.upTo) return { value: BigInt(b.base) * BigInt(100) + BigInt(base - lower) * BigInt(b.rate), rate: b.rate };
    lower = b.upTo;
  }
  throw new Error("세율표 끝 구간이 없음");
}

export function validateLtcg(i: LtcgInput): string[] {
  const e: string[] = [];
  const amount = (n: number, name: string, min = 0) => {
    if (!Number.isSafeInteger(n) || n < min) e.push(`${name}을(를) ${min ? "0보다 큰" : "0 이상"} 원 단위 정수로 넣어 주세요.`);
  };
  if (!validDate(i.acqDate)) e.push("취득일을 넣어 주세요.");
  else if (i.acqDate < DEEMED_ACQ) e.push("1985.1.1. 전에 취득한 자산은 의제취득일 계산이 따로 있어 아직 계산하지 않아요.");
  if (!validDate(i.saleDate)) e.push("양도일을 넣어 주세요.");
  else if (i.saleDate < SALE_FROM) e.push("2017.1.1. 전 양도는 계산하지 않아요.");
  else if (i.saleDate > SALE_TO) e.push("양도일을 확인해 주세요.");
  if (validDate(i.acqDate) && validDate(i.saleDate) && i.saleDate < i.acqDate) e.push("양도일이 취득일보다 앞서요.");
  amount(i.salePrice, "양도가액", 1);
  amount(i.capex, "자본적지출액");
  amount(i.sellingCost, "양도비");
  amount(i.depreciation, "감가상각비");
  amount(i.basicUsed, "이미 쓴 기본공제");
  if (i.cost.kind === "converted") {
    amount(i.cost.stdAcq, "취득 당시 기준시가", 1);
    amount(i.cost.stdSale, "양도 당시 기준시가", 1);
  } else {
    amount(i.cost.amount, "취득가액");
    if (i.cost.kind !== "actual") amount(i.cost.stdAcq, "취득 당시 기준시가", 1);
  }
  const { num, den } = i.share;
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || num <= 0 || den <= 0 || num > den) e.push("지분은 0보다 크고 1 이하인 분수로 넣어 주세요.");
  if (i.asset === "house") {
    for (const { from, to } of i.residences ?? []) {
      if (!validDate(from) || (to !== null && !validDate(to))) e.push("거주기간을 넣어 주세요.");
      else if (from > (to ?? i.saleDate)) e.push("거주 시작일이 끝난 날보다 늦어요.");
    }
  }
  if (i.inheritAcq !== undefined) {
    if (!validDate(i.inheritAcq)) e.push("돌아가신 분의 취득일을 넣어 주세요.");
    else if (i.inheritAcq > (i.split?.land && i.split.given === "land" ? i.split.land.acqDate : i.acqDate)) e.push("돌아가신 분의 취득일이 상속개시일보다 늦어요.");
    if (i.cost.kind !== "actual" && !(i.split?.land && i.split.given === "land")) e.push("상속받은 자산은 상속 때 평가한 금액을 취득가액으로 넣어 주세요.");
  }
  if (i.gift && carryOf(i).carry) {
    const g = i.gift;
    if (!validDate(g.acqDate)) e.push("증여한 분의 취득일을 넣어 주세요.");
    else if (g.acqDate < DEEMED_ACQ) e.push("증여한 분이 1985.1.1. 전에 취득한 자산은 아직 계산하지 않아요.");
    else if (g.acqDate > (i.split?.land && i.split.given === "land" ? i.split.land.acqDate : i.acqDate)) e.push("증여한 분의 취득일이 증여일보다 늦어요.");
    if (g.cost.kind === "converted") {
      amount(g.cost.stdAcq, "증여한 분의 취득 당시 기준시가", 1);
      amount(g.cost.stdSale, "양도 당시 기준시가", 1);
    } else amount(g.cost.amount, "증여한 분의 취득가액");
    amount(g.capex, "증여한 분의 자본적지출액");
    amount(g.tax, "증여세");
  }
  if (i.gift && !(i.split?.land && i.split.given === "land") && i.cost.kind !== "actual") e.push("증여받은 자산은 증여 때 평가한 금액을 취득가액으로 넣어 주세요.");
  if (i.split) {
    const { landPrice, saleStd, land, acqStd, prior, excess } = i.split;
    const given = land !== undefined && i.split.given === "land";
    if (i.asset === "land") e.push("토지만 팔 때는 토지·건물을 나누지 않아요.");
    if (landPrice === undefined && !saleStd) e.push("양도가액을 나눌 토지·건물 기준시가를 넣어 주세요.");
    if (landPrice !== undefined && !(Number.isSafeInteger(landPrice) && landPrice > 0 && landPrice < i.salePrice)) e.push("토지 가액은 양도가액보다 작아야 해요.");
    for (const [std, when] of [[saleStd, "양도"], [land ? undefined : acqStd, "취득"]] as const) {
      if (!std) continue;
      amount(std.land, `${when} 때 토지 기준시가`, 1);
      amount(std.building, `${when} 때 건물 기준시가`, 1);
    }
    if (land) {
      if (!validDate(land.acqDate)) e.push("토지 취득일을 넣어 주세요.");
      else if (land.acqDate < DEEMED_ACQ) e.push("1985.1.1. 전에 취득한 토지는 의제취득일 계산이 따로 있어 아직 계산하지 않아요.");
      else if (validDate(i.saleDate) && i.saleDate < land.acqDate) e.push("양도일이 토지 취득일보다 앞서요.");
      if (land.cost.kind === "converted") {
        amount(land.cost.stdAcq, "취득 당시 토지 기준시가", 1);
        amount(land.cost.stdSale, "양도 당시 토지 기준시가", 1);
      } else {
        amount(land.cost.amount, "토지 취득가액");
        if (land.cost.kind !== "actual") amount(land.cost.stdAcq, "취득 당시 토지 기준시가", 1);
      }
      amount(land.capex, "토지 자본적지출액");
      if ((i.inheritAcq !== undefined || i.gift) && given && land.cost.kind !== "actual") e.push("상속·증여받은 토지는 그때 평가한 금액을 취득가액으로 넣어 주세요.");
    } else {
      if (!acqStd) e.push("취득가액을 나눌 취득 때 토지·건물 기준시가를 넣어 주세요.");
      if (i.gift && carryOf(i).carry) e.push("이월과세 대상인 증여는 딸린 토지를 나눠 계산하지 못해요.");
    }
    if (prior && !(validDate(prior.from) && validDate(prior.to) && prior.from <= prior.to && prior.to <= i.acqDate)) e.push("헌 집을 가졌던 기간을 확인해 주세요. 새 집 취득일보다 앞서야 해요.");
    if (excess && !(excess.total > 0 && excess.footprint > 0 && excess.times > 0)) e.push("토지 면적과 건물 바닥면적을 넣어 주세요.");
  }
  if (i.nonBiz) {
    if (i.asset !== "land") e.push("비사업용 토지는 토지만 판정해요.");
    const { area, spans, exempt, judgedOn } = i.nonBiz;
    if (area && !(area.total > 0 && area.non > 0 && area.non <= area.total)) e.push("비사업용 면적은 전체 면적보다 클 수 없어요.");
    for (const x of i.nonBiz.mode === "spans" ? (spans ?? []) : []) {
      if (!validDate(x.from) || (x.to !== null && !validDate(x.to))) e.push("사업에 쓴 기간을 넣어 주세요.");
      else if (x.to !== null && x.from > x.to) e.push("사업에 쓴 기간의 시작일이 끝난 날보다 늦어요.");
    }
    if (exempt?.type === "taken" && !validDate(exempt.noticeOn)) e.push("사업인정고시일을 넣어 주세요.");
    if (judgedOn && (!validDate(judgedOn) || judgedOn < i.acqDate)) e.push("최초 경매기일·공매일을 확인해 주세요.");
  }
  if (i.multi && i.asset !== "house") e.push("다주택 중과는 주택만 계산해요.");
  if (i.rental) {
    if (i.asset !== "house") e.push("임대주택 특례는 주택만 계산해요.");
    if (i.split) e.push("임대주택 특례는 토지·건물을 나눠 계산하지 못해요.");
    if (i.gift && carryOf(i).carry) e.push("이월과세 대상인 증여는 임대주택 특례를 함께 계산하지 못해요.");
    for (const [k, name] of [["acquired", "취득 때"], ["rentStart", "임대 시작 때"], ["rentEnd", "임대 끝 때"], ["sale", "양도 때"]] as const) {
      if (i.rental.kind === "974" || (k === "rentStart" && i.rental.kind !== "973")) continue;
      amount(i.rental.std[k], `${name} 기준시가`, 1);
    }
  }
  if (i.newBuilding) {
    amount(i.newBuilding.value, "건물분 가액");
    if (!validDate(i.newBuilding.date)) e.push("신축·증축일을 넣어 주세요.");
    else if (validDate(i.saleDate) && i.newBuilding.date > i.saleDate) e.push("신축·증축일이 양도일보다 늦어요.");
  }
  return e;
}

type OneInput = Pick<LtcgInput, "asset" | "oneHouse" | "unregistered" | "acqDate" | "saleDate" | "residences" | "oneFacts">;
/** 1세대 1주택으로 고른 집의 요건 판정. 고르지 않았거나 미등기(제91조①)면 null. giver 를 넣으면 이월과세로 계산할 때의 판정 */
export function oneHouseOf(i: OneInput, giver?: Pick<Gift, "from" | "acqDate">): OneHouseVerdict | null {
  if (i.asset !== "house" || !i.oneHouse || i.unregistered) return null;
  return judgeOneHouse(i, i.oneFacts ?? { adjusted: null }, giver && { acqDate: giver.acqDate, spouse: giver.from === "spouse" });
}

/** 이 증여에 이월과세를 비교해야 하는지. ②2호: 이월과세를 해야만 1세대 1주택 비과세가 되면 적용하지 않는다 */
export function carryOf(i: OneInput & { gift?: Gift; split?: Pick<SplitInput, "land" | "given"> }): { carry: boolean; why: string } {
  if (!i.gift) return { carry: false, why: "" };
  // 토지만 증여받았으면 집의 비과세 요건은 이월과세와 상관없다
  if (i.split?.land && i.split.given === "land") return giftCarry(i.gift, i.split.land.acqDate, i.saleDate);
  const c = giftCarry(i.gift, i.acqDate, i.saleDate);
  if (!c.carry || i.gift.from === "spouse" || !validDate(i.gift.acqDate) || !validDate(i.acqDate) || !validDate(i.saleDate)) return c;
  if (oneHouseOf(i)?.ok === false && oneHouseOf(i, i.gift)!.ok) return { carry: false, why: "이월과세를 해야만 1세대 1주택 요건이 채워짐" };
  return c;
}

/** 이월과세 기간(년). 2022.12.31.까지 증여받은 것은 5년(법률 제19196호 부칙 제18조) */
export const carryYears = (giftDate: string) => (giftDate < "2023-01-01" ? 5 : 10);

/**
 * 상속·증여 재산을 시가로 평가하는 기간(상증법 시행령 제49조①): 상속은 전후 6개월, 증여는 전 6개월~후 3개월.
 * 2019.2.11.까지 증여는 전후 3개월(대통령령 제29533호 개정 전). 2018.4.1. 시행본부터 확인해, 그 전 날짜면 null
 */
export function valuationPeriod(kind: "inherit" | "gift", date: string): { from: string; to: string } | null {
  if (!validDate(date) || date < "2018-04-01") return null;
  const old = kind === "gift" && date < "2019-02-12";
  return { from: addMonths(date, old ? -3 : -6), to: addMonths(date, kind === "gift" ? 3 : 6) };
}
function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** 증여한 분·기간·수용으로 본 이월과세(제97조의2①) 대상인지와 아니면 그 까닭. 1세대 1주택(②2호)은 carryOf, 세액 비교(②3호)는 calcLtcg */
export function giftCarry(g: Pick<Gift, "from" | "dead" | "taken">, giftDate: string, saleDate: string): { carry: boolean; why: string } {
  if (g.from === "other") return { carry: false, why: "배우자·직계존비속의 증여가 아님" };
  if (!validDate(giftDate) || !validDate(saleDate)) return { carry: true, why: "" };
  const n = carryYears(giftDate);
  const end = sameDayAfter(giftDate, n);
  if (saleDate > (end.date ?? end.monthEnd)) return { carry: false, why: `증여받고 ${n}년이 지남` };
  if (g.dead && g.from === "spouse") return { carry: false, why: "증여한 배우자와 사별함" };
  if (g.dead && saleDate >= "2026-01-01") return { carry: false, why: "증여한 직계존비속이 양도 전에 사망함" };
  if (g.taken) return { carry: false, why: "사업인정고시 2년 전에 증여받아 수용됨" };
  return { carry: true, why: "" };
}

/**
 * 신축·증축 가산세 대상 여부와 경계일 안내. 소득세(제114조의2)와 지방소득세(지방세법 제103조의9②)는 바뀐 해가 다르다.
 * 소득세: 2018년 신축·환산취득가액, 2020년 85㎡ 초과 증축과 감정가액. 지방소득세: 2020년에는 증축(면적 기준 없음)·환산취득가액만, 2021년부터 소득세와 같다.
 * 바뀌기 전에 계약하고 계약금을 받았으면 종전 규정(제16834호 부칙 제20조, 지방세법 제16855호 부칙 제16조·제17769호 부칙 제15조).
 */
function newBuildingPenalty(i: LtcgInput): { national: boolean; local: boolean; caution?: string } {
  const none = { national: false, local: false };
  const b = i.newBuilding;
  if (!b || i.asset === "land" || i.saleDate < "2018-01-01") return none;
  if (i.cost.kind !== "converted" && i.cost.kind !== "appraisal") return none;
  const five = sameDayAfter(b.date, 5);
  const last = five.date ?? five.monthEnd;
  if (i.saleDate > last) return none;
  const converted = i.cost.kind === "converted";
  const first = converted && b.kind === "new";
  const now = b.kind === "new" || Boolean(b.over85);
  const before2020 = i.saleDate < "2020-01-01" || Boolean(b.contractBefore2020);
  const before2021 = i.saleDate < "2021-01-01" || Boolean(b.contractBefore2021);
  const national = before2020 ? first : now;
  const local = before2020 ? first : before2021 ? converted : now;
  if (!national && !local) return none;
  // 5년째 같은 날에 팔면 초일을 넣는지에 따라 갈린다. 민법 제157조(초일 불산입)로 보아 5년 안으로 처리
  return i.saleDate === last
    ? { national, local, caution: "신축·증축한 날부터 딱 5년째 되는 날의 양도라 가산세 대상이에요. 5년은 첫날을 빼고 세요(국세기본법 제4조, 민법 제157조). 하루 뒤에 팔면 가산세가 없어요." }
    : { national, local };
}

/** 양도세 1건 계산. 입력이 잘못되면 validateLtcg 의 문구로 예외 */
export function calcLtcg(i: LtcgInput): LtcgResult {
  const r = calcCarry(i);
  // 중과인지 갈리거나 신고 시기에 따라 세율이 달라지면 그 세액도 함께 돌려준다
  if (r.multi && (r.multi.verdict === "check" || r.multi.disputes > 0) && r.multi.item !== null) r.multi.without = calcCarry({ ...i, multi: undefined }).total;
  for (const f of i.other ? [] : r.forks) {
    const total = calcCarry({ ...i, other: f.other }).total;
    r.cautions.push(`${f.text} ${total === r.total ? "어느 쪽이든 세액은 같아요." : `그렇게 계산하면 양도소득세와 지방소득세 합계가 ${won(total)}이에요.`}`);
  }
  if (r.multi && r.multi.plusIfFiled2027 !== null) r.multi.filed2027 = calcCarry({ ...i, multi: { ...i.multi!, filed: "2027-01-01" } }).total;
  return r;
}
function calcCarry(i: LtcgInput): LtcgResult {
  const errors = validateLtcg(i);
  if (errors.length) throw new Error(errors.join(" "));
  const extra = valuationCautions(i);
  const g = i.gift;
  const plain = calcOne(i);
  if (!g) return { ...plain, cautions: [...extra, ...plain.cautions] };
  const onLand = i.split?.land !== undefined && i.split.given === "land";
  const giftDate = onLand ? i.split!.land!.acqDate : i.acqDate;
  const n = carryYears(giftDate);
  const c = carryOf(i);
  if (!c.carry) {
    const near = c.why.endsWith("지남");
    if (!near && !plain.exempt) plain.steps.unshift(`이월과세 적용 안 함: ${c.why}${g.from === "other" ? "" : ` (소득세법 제97조의2 제${g.dead ? 1 : 2}항)`}`);
    // 그 밖의 특수관계인, 이월과세를 받지 않는 배우자·직계존비속은 부당행위계산 대상이 될 수 있다. 기간 경과규정도 같다(제19196호 부칙 제18조)
    const end = sameDayAfter(giftDate, n);
    if (!near && i.saleDate <= (end.date ?? end.monthEnd)) extra.push(`특수관계인에게 증여받고 ${n}년 안에 팔아, 증여한 분이 직접 판 것으로 보고 과세될 수 있어요. 판 돈이 실제로 내 것이면 제외돼요(소득세법 제101조 제2항).`);
    return { ...plain, cautions: [...extra, ...plain.cautions] };
  }
  // 제95조④·제104조②2호: 보유기간은 증여자의 취득일부터
  const more = i.saleDate >= "2024-01-01" ? g.capex : 0;
  const moved = onLand
    ? calcOne({ ...i, split: { ...i.split!, land: { acqDate: g.acqDate, cost: g.cost, capex: i.split!.land!.capex + more } } }, { giftTax: g.tax })
    : calcOne({ ...i, acqDate: g.acqDate, cost: g.cost, capex: i.capex + more }, { giftTax: g.tax, verdict: oneHouseOf(i, g), giftedOn: i.acqDate });
  const applied = moved.tax >= plain.tax;
  const pick = applied ? moved : plain;
  if (g.from === "spouse" && plain.one?.ok === false && moved.one?.ok && applied) extra.push("증여받을 때 1세대 1주택이던 집을 배우자에게 받은 것으로 보고 이월과세를 비교했어요(서면-2022-부동산-0068).");
  pick.steps.unshift(
    `이월과세 비교: 증여한 분의 취득가액으로 계산한 산출세액 ${won(moved.tax)}, 증여 때 평가액으로 계산한 산출세액 ${won(plain.tax)}. ${applied ? "이월과세를 적용" : "이월과세 세액이 더 적어 적용하지 않음"} (소득세법 제97조의2 제1항·제2항 제3호)`,
  );
  if (g.capex > 0 && i.saleDate < "2024-01-01") extra.push("증여한 분이 쓴 자본적지출액은 2024.1.1. 이후 양도분부터 필요경비에 들어가요. 넣은 금액은 빼고 계산했어요.");
  if (applied && i.asset === "house" && i.saleDate >= RESIDENCE_FROM && (i.residences ?? []).some((x) => x.from < i.acqDate))
    extra.push("증여받기 전에 산 기간도 증여한 분의 보유기간 안이면 거주기간에 넣었어요. 개정 시행령이 공포되면 결과가 바뀔 수 있어요.");
  return { ...pick, carry: { applied, withCarry: moved.tax, without: plain.tax }, cautions: [...extra, ...pick.cautions] };
}

/** 상속·증여 취득가액으로 고른 가격에 따른 안내 */
function valuationCautions(i: LtcgInput): string[] {
  if (!i.valuation || i.valuation === "filed" || (oneHouseOf(i)?.ok && i.salePrice <= highPriceThresholdOn(i.saleDate)!)) return [];
  const when = i.gift ? "증여" : "상속";
  const out: string[] = [];
  if (i.saleDate >= "2020-02-11") out.push(`${when}세를 결정받은 가액이 있으면 그 가액을 써요(소득세법 시행령 제163조 제9항).`);
  if (i.valuation === "std") out.push(`공시가격은 시가를 알기 어려울 때 써요. 임대했거나 담보·전세권이 있던 재산은 임대료 환산액·채권액과 비교해 큰 금액이에요(상증법 제60조·제61조·제66조).`);
  if (i.valuation === "appraisal")
    out.push("평가기간이 지나 소급해 감정한 가액은 다툼이 있을 수 있어요. 대법원 2022두67357(2026.8.12.)은 상속세 0원 결정 사안에서 인정했고, 조심 2025인1629(2025.11.25.)는 인정하지 않았어요.");
  return out;
}

/** 계산 과정에 적는 요건 판정 한 줄 */
function oneHouseStep(v: OneHouseVerdict, i: LtcgInput): string {
  const w = v.waived ? WAIVERS.find((x) => x.key === i.oneFacts?.waiver) : undefined;
  const live = v.needLive === null ? `거주 요건은 취득 당시 조정대상지역이면 2년(거주 ${v.live}년)` : v.needLive ? `거주 ${v.live}년(2년 필요)` : "거주 요건 없음";
  const start = v.holdFrom === i.acqDate ? "" : `, ${v.holdFrom.replaceAll("-", ".")}.부터`;
  return `1세대 1주택 요건: 보유 ${v.hold}년(2년 필요${start}), ${live}${w ? `, 예외: ${w.label} (${w.law})` : ""}. ${v.ok ? "갖춤" : "못 갖춰 과세"} (소득세법 시행령 제154조 제1항)`;
}

/** 나눠 계산하는 한 부분: 전체, 토지, 건물, 배율을 넘는 토지, 비사업용 면적 */
type PartKind = "all" | "land" | "building" | "excess" | "nonBiz";
const PART_NAME: Record<PartKind, string> = { all: "", land: "토지", building: "건물", excess: "배율 초과 토지", nonBiz: "비사업용 토지" };
export interface PartResult {
  kind: PartKind;
  name: string;
  sale: number;
  /** 취득가액 + 그 밖의 필요경비 + 증여세 */
  expense: number;
  /** 과세되는 양도차익(비과세·고가주택 계산 뒤) */
  gain: number;
  ltdBasis: string;
  ltdRate: number;
  ltd: number;
  income: number;
  rateLabel: string;
}
interface Amounts {
  sale: number;
  acquisition: number;
  otherExpense: number;
  giftTax: number;
}

/** 세율이 같은 자산끼리 묶은 한 묶음(제104조⑤2호) */
export interface RateGroup {
  name: string;
  /** 기본세율(가산 포함)이 정해진 항·호: 제1항 제1호 "1", 제8호 "8", 제7항 각 호 "7-1" 등 */
  ho: string;
  /** 기본세율에 더하는 %p, 지방소득세는 따로(천분율의 %p 값) */
  plus: number;
  localPlus: number;
  plusName: string;
  /** 단일세율. ho 는 제1항의 호(2·3·10) */
  flats: { rate: number; label: string; ho: string }[];
  income: number;
}
export const groupKey = (g: RateGroup) => `${g.plus}|${g.localPlus}|${g.flats.map((x) => x.rate)}`;
export const plusBrackets = (date: string, plus: number): Bracket[] => {
  let lower = 0;
  let base = 0;
  return generalTransferBracketsOn(date)!.map((b) => {
    const row = { ...b, base, rate: b.rate + plus };
    if (b.upTo !== null) {
      base += Math.round(((b.upTo - lower) * row.rate) / 100);
      lower = b.upTo;
    }
    return row;
  });
};
export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((n, x) => n + f(x), 0);
/** 세액을 매기는 한 묶음. value 는 국세 × 100 또는 지방소득세 × 1000 */
export interface Piece {
  ho: string;
  kind: string;
  label: string;
  rate: number | null;
  /** 기본세율에 더한 가산율과 그 이름 */
  plus: number;
  plusName: string;
  ids: string[];
  base: number;
  exempt: number;
  value: bigint;
}
/** 제104조⑤2호 단서(같은 호의 다른 세율 합산)가 생긴 양도일: 소득세 법률 제16104호, 지방소득세 법률 제16855호 */
export const MERGE_FROM = { national: "2019-01-01", local: "2020-01-01" };
export const MERGED = " (같은 호 합산)";
const pieceLabel = (p: Pick<Piece, "plus" | "plusName">, rate: number) => (p.plus ? `${p.plusName} ${rate}% 구간` : `기본세율 ${rate}% 구간`);

/** 세액은 호마다 따로 매긴다. 2021.5.31.까지 주택 1년 미만 40%(제3호)와 그 밖의 2년 미만 40%(제2호), 비사업용 토지 10%p(제1항 제8호)와 2주택 10%p(제7항 제1호)는 율이 같아도 호가 달라 손실만 같은 세율로 통산한다 */
export const taxKey = (g: RateGroup) => `${groupKey(g)}|${g.ho}|${g.flats.map((f) => f.ho)}`;

/** 세율 묶음마다 큰 세율을 고르고, 고른 세율의 호가 같은 묶음끼리 합쳐 다시 계산한다 */
export function pieces<U extends { id: string; g: RateGroup }>(date: string, units: U[], local: boolean, base: Map<U, { base: number; exempt: number }>): Piece[] {
  const plusOf = (g: RateGroup) => (local ? g.localPlus : g.plus);
  const byKey = new Map<string, U[]>();
  for (const u of units) if (base.get(u)!.base > 0) byKey.set(taxKey(u.g), [...(byKey.get(taxKey(u.g)) ?? []), u]);
  const picked = new Map<string, Piece>();
  for (const us of byKey.values()) {
    const g = us[0].g;
    const b = sum(us, (u) => base.get(u)!.base);
    const ex = sum(us, (u) => base.get(u)!.exempt);
    const ids = [...new Set(us.map((u) => u.id))];
    const prog = progressive100(plusBrackets(date, plusOf(g)), b);
    const own = { plus: plusOf(g), plusName: g.plusName };
    // 한시 완화(제104조⑧, 7r)는 국세에만 있어 지방소득세는 완화가 없는 집과 같은 호
    let top: Piece = { ...own, ho: local ? g.ho.replace("r", "") : g.ho, kind: `p${plusOf(g)}`, label: "", rate: null, ids, base: b, exempt: ex, value: prog.value };
    for (const f of g.flats) {
      const value = BigInt(b) * BigInt(f.rate);
      if (value >= top.value) top = { ...own, ho: f.ho, kind: `f${f.rate}`, label: f.label, rate: f.rate, ids, base: b, exempt: ex, value };
    }
    const k = `${top.ho}|${top.kind}`;
    const same = picked.get(k);
    if (!same) picked.set(k, top);
    else {
      same.base += b;
      same.exempt += ex;
      same.ids = [...new Set([...same.ids, ...ids])];
      same.value = same.rate === null ? progressive100(plusBrackets(date, same.plus), same.base).value : BigInt(same.base) * BigInt(same.rate);
    }
  }
  return [...picked.values()].map((p) => (p.rate !== null ? p : { ...p, label: pieceLabel(p, progressive100(plusBrackets(date, p.plus), p.base).rate) }));
}
/** 같은 호에 세율이 둘 이상이면 과세표준을 합쳐 큰 세액으로(제104조⑤2호 단서). 단기세율과, 2021.6.1. 전후로 가산율이 다른 다주택 중과가 해당 */
export function mergeHo(date: string, ps: Piece[]): Piece[] {
  return [...new Set(ps.map((p) => p.ho))].flatMap((ho) => {
    const same = ps.filter((p) => p.ho === ho);
    if (same.length < 2) return same;
    const all = { ids: [...new Set(same.flatMap((p) => p.ids))], base: sum(same, (p) => p.base), exempt: sum(same, (p) => p.exempt) };
    const tries = same.map((p): Piece => {
      if (p.rate !== null) return { ...p, ...all, label: `${p.label}${MERGED}`, value: BigInt(all.base) * BigInt(p.rate) };
      const t = progressive100(plusBrackets(date, p.plus), all.base);
      return { ...p, ...all, label: `${pieceLabel(p, t.rate)}${MERGED}`, value: t.value };
    });
    return [tries.reduce((x, y) => (y.value > x.value ? y : x))];
  });
}

/** 한 묶음의 세액 후보. value 는 국세 × 100, local 은 지방소득세 × 1000 */
function groupTax(date: string, g: RateGroup, base: number): { label: string; value: bigint; local: bigint }[] {
  const n = progressive100(plusBrackets(date, g.plus), base);
  const l = progressive100(plusBrackets(date, g.localPlus), base);
  const out = [{ label: g.plus ? `${g.plusName} ${n.rate}% 구간` : `기본세율 ${n.rate}% 구간`, value: n.value, local: l.value }];
  for (const f of g.flats) out.push({ label: f.label, value: BigInt(base) * BigInt(f.rate), local: BigInt(base) * BigInt(f.rate) });
  return out;
}
const biggest = <T extends { value: bigint }>(all: T[]) => all.reduce((a, b) => (b.value >= a.value && b.value > BigInt(0) ? b : a));
const maxLocal = (all: { local: bigint }[]) => all.reduce((a, b) => (b.local > a ? b.local : a), BigInt(0));

/** 앞 값부터 비교: 양도소득세가 같으면 지방소득세가 적은 쪽 */
export const cheaper = (a: bigint[], b: bigint[]) => {
  const k = a.findIndex((x, i) => x !== b[i]);
  return k >= 0 && a[k] < b[k];
};
interface TaxStage {
  basic: number;
  taxBase: number;
  candidates: RateCandidate[];
  rateLabel: string;
  tax: number;
  localTax: number;
  /** 부분마다 고른 세율(나눠 계산할 때) */
  labels: Map<RateGroup, string>;
  /** 같은 호의 다른 세율을 합치지 않고 따로 본 세액 합계. 합친 것이 없거나 같으면 null */
  apart: number | null;
  steps: string[];
}
/**
 * 양도소득금액에서 산출세액까지. 둘 이상이면 손실을 통산하고(제102조②, 시행령 제167조의2) 제104조⑤의 두 세액을 비교한다.
 * 손실은 세율이 같은 부분에서 먼저 빼고, 세액은 호마다 매긴다(같은 호의 다른 세율은 합쳐 큰 세액, 합산 계산과 같은 규칙).
 * 장기거주주택 기본공제에서 250만원을 넘는 몫(room.long)은 그 집의 소득(room.live)에서만 뺀다(제103조①단서).
 * 기본공제는 먼저 판 자산부터인데(제103조②) 토지와 건물은 같은 날 팔아 순서가 없으므로 납세자에게 유리하게 뺀다(재일46014-1685).
 */
function taxStage(date: string, list: RateGroup[], room: { basic: number; long: number; live: Set<RateGroup> }): TaxStage {
  const steps: string[] = [];
  const units = list.map((g) => ({ id: g.name, g, left: g.income }));
  const spread = (us: typeof units, cut: number) => {
    const all = sum(us, (u) => u.left);
    let rest = cut;
    us.forEach((u, k) => {
      const part = k === us.length - 1 ? rest : mulDiv(cut, u.left, all);
      u.left -= part;
      rest -= part;
    });
  };
  const income = sum(units, (u) => u.left);
  // 같은 세율끼리 먼저 통산한 뒤, 남은 손실은 다른 세율 소득에 비례해 뺀다
  let loss = 0;
  for (const key of new Set(list.map(groupKey))) {
    const mine = units.filter((u) => groupKey(u.g) === key);
    const minus = -sum(mine, (u) => Math.min(u.left, 0));
    const plus = mine.filter((u) => u.left > 0);
    const cut = Math.min(minus, sum(plus, (u) => u.left));
    if (cut > 0) spread(plus, cut);
    loss += minus - cut;
  }
  let gains = units.filter((u) => u.left > 0);
  if (loss > 0 && gains.length) {
    spread(gains, Math.min(loss, sum(gains, (u) => u.left)));
    steps.push(`양도차손 ${won(loss)}을 다른 부분의 소득에서 뺌 (소득세법 제102조 제2항, 시행령 제167조의2)`);
    gains = gains.filter((u) => u.left > 0);
  }
  /** 순서대로 250만원을 빼고, 남은 집 소득에서 넘는 몫을 뺀 부분별 과세표준 */
  const allot = (order: typeof units) => {
    const base = new Map(order.map((u) => [u, { base: u.left, exempt: 0 }]));
    const take = (us: typeof units, left: number) => {
      for (const u of us) {
        const b = base.get(u)!;
        const cut = Math.min(left, b.base);
        b.base -= cut;
        left -= cut;
      }
    };
    take(order, room.basic);
    take(order.filter((u) => room.live.has(u.g)), room.long);
    return base;
  };
  const bases = permutations(gains).map(allot);
  const baseSum = (b: ReturnType<typeof allot>) => sum(gains, (u) => b.get(u)!.base);
  const keys = [...new Set(gains.map((u) => taxKey(u.g)))];
  const labels = new Map<RateGroup, string>();
  const least = Math.min(...bases.map(baseSum));
  if (keys.length <= 1 || least === 0) {
    const taxBase = least;
    const g = (gains[0] ?? units[0]).g;
    const all = groupTax(date, g, taxBase);
    const top = biggest(all);
    for (const u of units) labels.set(u.g, keys.length <= 1 ? top.label : biggest(groupTax(date, u.g, 0)).label);
    return {
      basic: Math.max(0, income) - taxBase, taxBase, candidates: all.map((x) => ({ label: x.label, tax: Number(x.value / BigInt(100)) })), rateLabel: top.label,
      tax: Number(top.value / BigInt(100)), localTax: Number(maxLocal(all) / BigInt(1000)), labels, apart: null, steps,
    };
  }
  const total = (ps: Piece[]) => ps.reduce((n, p) => n + p.value, BigInt(0));
  const general = generalTransferBracketsOn(date)!;
  const cheapest = (merge: boolean) => {
    let best: { by: Piece[]; cost: bigint[]; taxBase: number; whole: ReturnType<typeof progressive100> } | null = null;
    for (const base of bases) {
      const taxBase = baseSum(base);
      const whole = progressive100(general, taxBase);
      const side = (local: boolean) => {
        const ps = pieces(date, gains, local, base);
        return merge && date >= MERGE_FROM[local ? "local" : "national"] ? mergeHo(date, ps) : ps;
      };
      const max = (v: bigint) => (v > whole.value ? v : whole.value);
      const by = side(false);
      const cost = [max(total(by)), max(total(side(true))), total(by)];
      if (!best || cheaper(cost, best.cost)) best = { by, cost, taxBase, whole };
    }
    return { ...best!, tax: Number(best!.cost[0] / BigInt(100)), localTax: Number(best!.cost[1] / BigInt(1000)) };
  };
  const { by, tax, localTax, taxBase, whole } = cheapest(true);
  const alone = cheapest(false);
  const apart = date >= MERGE_FROM.national && alone.tax + alone.localTax !== tax + localTax ? alone.tax + alone.localTax : null;
  for (const u of gains) labels.set(u.g, by.find((p) => p.ids.includes(u.id))?.label ?? "");
  for (const p of by) steps.push(`${p.ids.join("·")}: 과세표준 ${won(p.base)}, ${p.label} = ${won(Number(p.value / BigInt(100)))}`);
  if (by.some((p) => p.label.endsWith(MERGED))) steps.push("같은 호에 세율이 둘 이상이라 과세표준을 합쳐 큰 세액을 적용 (소득세법 제104조 제5항 제2호 단서)");
  const byTax = Number(total(by) / BigInt(100));
  const separate = total(by) >= whole.value;
  const byName = by.length > 1 ? "세율별로 나눈 합계" : by[0].label;
  const wholeName = `모두 더해 기본세율 ${whole.rate}% 구간`;
  steps.push(`둘 중 큰 세액: 모두 더해 기본세율 ${won(Number(whole.value / BigInt(100)))}, ${by.length > 1 ? "세율별로 나눠 더한 세액" : "같은 호로 합친 세액"} ${won(byTax)} (소득세법 제104조 제5항)`);
  return {
    basic: income - taxBase, taxBase,
    candidates: [{ label: wholeName, tax: Number(whole.value / BigInt(100)) }, { label: byName, tax: byTax }],
    rateLabel: separate ? byName : wholeName, tax, localTax, labels, apart, steps,
  };
}
export const permutations = <T,>(a: T[]): T[][] => (a.length <= 1 ? [a] : a.flatMap((x, k) => permutations([...a.slice(0, k), ...a.slice(k + 1)]).map((r) => [x, ...r])));

/** 토지와 건물의 양도가액(자산 전체, 지분 전). 제100조②·③, 시행령 제166조⑥ */
function splitSale(i: LtcgInput): { land: number; building: number; step: string; caution?: string } {
  const { landPrice, saleStd } = i.split!;
  const by = saleStd && mulDiv(i.salePrice, saleStd.land, saleStd.land + saleStd.building);
  const ratio = saleStd && `양도 때 기준시가 토지 ${won(saleStd.land)}, 건물 ${won(saleStd.building)} 비율`;
  if (landPrice === undefined) return { land: by!, building: i.salePrice - by!, step: `양도가액을 ${ratio}로 나눔: 토지 ${won(by!)}, 건물 ${won(i.salePrice - by!)} (소득세법 제100조 제2항)` };
  const bld = i.salePrice - landPrice;
  if (by !== undefined) {
    const far = (x: number, y: number) => BigInt(Math.abs(x - y)) * BigInt(100) >= BigInt(y) * BigInt(30);
    if (far(landPrice, by) || far(bld, i.salePrice - by))
      return {
        land: by, building: i.salePrice - by,
        step: `계약서의 토지 ${won(landPrice)}, 건물 ${won(bld)}이 기준시가로 나눈 금액과 30% 이상 차이 나서, ${ratio}로 나눔: 토지 ${won(by)}, 건물 ${won(i.salePrice - by)} (소득세법 제100조 제3항)`,
        caution: "계약서에 나눠 적은 금액이 기준시가로 나눈 금액과 30% 이상 달라 기준시가 비율로 계산했어요. 다른 법령에 따라 나눈 가액 등은 그대로 인정돼요(소득세법 제100조 제3항).",
      };
  }
  return { land: landPrice, building: bld, step: `양도가액은 계약서대로 토지 ${won(landPrice)}, 건물 ${won(bld)}` };
}

/** 배율을 넘지 않는 토지 면적 */
const siteArea = (x: { total: number; footprint: number; times: number }) => Math.min(x.total, x.footprint * x.times);
/** 면적(㎡, 소수 가능)을 정수 비율로 */
const area = (n: number) => Math.round(n * 10_000);

interface OneOptions {
  /** 이월과세로 계산할 때의 증여세 */
  giftTax?: number;
  verdict?: OneHouseVerdict | null;
  /** 이월과세로 계산하면 증여받은 날(다주택 중과의 취득시기 판정용) */
  giftedOn?: string;
}

/** 자산 1건을 한 가지 취득가액으로 계산. 토지·건물을 나누면 부분마다 양도차익·공제를 구해 세액에서 합친다 */
function calcOne(i: LtcgInput, opt: OneOptions = {}): LtcgResult {
  const verdict = opt.verdict === undefined ? oneHouseOf(i) : opt.verdict;
  const steps: string[] = [];
  const cautions: string[] = [];
  const forks: LtcgResult["forks"] = [];
  const mine = (n: number) => mulDiv(n, i.share.num, i.share.den);
  const shared = i.share.num !== i.share.den;
  if (shared) steps.push(`공동소유: 전체 금액에 지분 ${i.share.num}/${i.share.den}을 곱해 각자 계산`);
  const isHouse = i.asset === "house";
  const sp = i.split;

  // 양도가액·필요경비
  let usedActualExpense = false;
  /** salePrice·selling 은 그 부분의 전체 금액(지분 전) */
  const amounts = (name: string, salePrice: number, c: Cost, capex: number, selling: number, depreciation: number, giftTaxPaid: number): Amounts => {
    const at = name && `${name} `;
    const sale = mine(salePrice);
    const actualExpense = mine(capex) + mine(selling);
    let gross: number;
    let otherExpense = actualExpense;
    if (c.kind === "converted") {
      gross = mulDiv(salePrice, c.stdAcq, c.stdSale);
      steps.push(`${at}환산취득가액 = 양도가액 ${won(salePrice)} × 취득 당시 기준시가 ${won(c.stdAcq)} ÷ 양도 당시 기준시가 ${won(c.stdSale)} = ${won(gross)} (소득세법 시행령 제176조의2 제2항 제2호)`);
      if (c.stdAcq === c.stdSale) cautions.push("취득 당시와 양도 당시 기준시가가 같으면 양도 당시 기준시가를 따로 계산하는 규정이 있어요(소득세법 시행령 제164조 제8항). 그 계산은 하지 않았어요.");
    } else gross = c.amount;
    let acquisition = Math.max(0, mine(gross) - mine(depreciation));
    if (depreciation > 0) steps.push(`${at}취득가액에서 감가상각비 ${won(mine(depreciation))}을 뺌 (소득세법 제97조 제3항)`);
    if (c.kind !== "actual") {
      const perMille = i.unregistered ? 3 : 30;
      const lump = mine(mulDiv(c.stdAcq, perMille, 1000));
      steps.push(`${at}개산공제 = 취득 당시 기준시가 ${won(c.stdAcq)} × ${perMille / 10}%${shared ? " × 지분" : ""} = ${won(lump)} (소득세법 시행령 제163조 제6항)`);
      otherExpense = lump;
      if (c.kind === "converted" && acquisition + lump < actualExpense) {
        steps.push(`${at}자본적지출액과 양도비 ${won(actualExpense)}이 환산취득가액 + 개산공제 ${won(acquisition + lump)}보다 커서 이 금액을 필요경비로 함 (소득세법 제97조 제2항 제2호 단서)`);
        acquisition = 0;
        otherExpense = actualExpense;
        if (name !== "토지") usedActualExpense = true;
      } else if (actualExpense > 0) {
        const text = "실지거래가액이 아닌 취득가액에는 개산공제만 더해요. 넣은 자본적지출액과 양도비는 필요경비에 들어가지 않았어요.";
        if (!cautions.includes(text)) cautions.push(text);
      }
    }
    // 증여세 상당액은 다른 필요경비를 뺀 잔액까지만(시행령 제163조의2②)
    const giftTax = Math.min(giftTaxPaid, Math.max(0, sale - acquisition - otherExpense));
    if (giftTaxPaid > giftTax) steps.push(`증여세 ${won(giftTaxPaid)} 가운데 필요경비를 뺀 잔액 ${won(giftTax)}까지만 뺌 (소득세법 시행령 제163조의2 제2항)`);
    steps.push(`${at}양도차익 = ${won(sale)} − ${won(acquisition)} − ${won(otherExpense)}${giftTax ? ` − 증여세 ${won(giftTax)}` : ""} = ${won(sale - acquisition - otherExpense - giftTax)} (소득세법 제95조 제1항·제97조)`);
    return { sale, acquisition, otherExpense, giftTax };
  };
  /** 토지 한 필지를 면적으로 나눈다. 뒤쪽이 num/den, 나머지 원 단위는 앞쪽에 둔다 */
  const carve = (a: Amounts, num: number, den: number): [Amounts, Amounts] => {
    const cut = (n: number) => mulDiv(n, num, den);
    const b = { sale: cut(a.sale), acquisition: cut(a.acquisition), otherExpense: cut(a.otherExpense), giftTax: cut(a.giftTax) };
    return [{ sale: a.sale - b.sale, acquisition: a.acquisition - b.acquisition, otherExpense: a.otherExpense - b.otherExpense, giftTax: a.giftTax - b.giftTax }, b];
  };

  const parts: { kind: PartKind; acqDate: string; inheritAcq?: string; a: Amounts }[] = [];
  /** 고가주택인지 보는 집값: 배율을 넘는 토지는 뺀다 */
  let housePrice = i.salePrice;
  if (sp) {
    const v = splitSale(i);
    steps.push(v.step);
    if (v.caution) cautions.push(v.caution);
    const onLand = sp.given === "land";
    let landCost: Cost, bldCost: Cost;
    if (sp.land) [landCost, bldCost] = [sp.land.cost, i.cost];
    else {
      const j = sp.acqStd!;
      const rate = (n: number) => mulDiv(n, j.land, j.land + j.building);
      steps.push(`함께 취득해 취득가액도 취득 때 기준시가 토지 ${won(j.land)}, 건물 ${won(j.building)} 비율로 나눔 (소득세법 제100조 제2항)`);
      const c = i.cost;
      if (c.kind === "actual") [landCost, bldCost] = [{ ...c, amount: rate(c.amount) }, { ...c, amount: c.amount - rate(c.amount) }];
      else if (c.kind === "converted") {
        // 전체로 환산한 금액을 나눈 것과 같게, 각 부분의 양도가액에 전체 환산 비율을 쓴 뒤 취득 때 비율로 다시 나눈다
        const gross = mulDiv(i.salePrice, c.stdAcq, c.stdSale);
        steps.push(`환산취득가액 = 양도가액 ${won(i.salePrice)} × ${won(c.stdAcq)} ÷ ${won(c.stdSale)} = ${won(gross)} (소득세법 시행령 제176조의2 제2항 제2호)`);
        landCost = { kind: "comparable", amount: rate(gross), stdAcq: rate(c.stdAcq) };
        bldCost = { kind: "comparable", amount: gross - rate(gross), stdAcq: c.stdAcq - rate(c.stdAcq) };
      } else [landCost, bldCost] = [{ ...c, amount: rate(c.amount), stdAcq: rate(c.stdAcq) }, { ...c, amount: c.amount - rate(c.amount), stdAcq: c.stdAcq - rate(c.stdAcq) }];
    }
    const landSelling = mulDiv(i.sellingCost, v.land, i.salePrice);
    const land = amounts("토지", v.land, landCost, sp.land?.capex ?? 0, landSelling, 0, onLand ? (opt.giftTax ?? 0) : 0);
    const bld = amounts("건물", v.building, bldCost, i.capex, i.sellingCost - landSelling, i.depreciation, onLand ? 0 : (opt.giftTax ?? 0));
    const landDates = { acqDate: sp.land?.acqDate ?? i.acqDate, inheritAcq: !sp.land || onLand ? i.inheritAcq : undefined };
    let site = land;
    const x = sp.excess;
    if (x && siteArea(x) < x.total) {
      const over = area(x.total) - area(siteArea(x));
      const [inside, outside] = carve(land, over, area(x.total));
      site = inside;
      housePrice -= mulDiv(v.land, over, area(x.total));
      steps.push(`딸린 토지 ${x.total.toLocaleString("ko-KR")}㎡ 가운데 바닥면적 ${x.footprint.toLocaleString("ko-KR")}㎡의 ${x.times}배를 넘는 ${(over / 10_000).toLocaleString("ko-KR")}㎡는 따로 계산 (${isHouse ? "소득세법 시행령 제154조 제7항·제168조의12" : "소득세법 제104조의3 제1항 제4호, 지방세법 시행령 제101조"})`);
      parts.push({ kind: "excess", ...landDates, a: outside });
    }
    parts.unshift({ kind: "land", ...landDates, a: site }, { kind: "building", acqDate: i.acqDate, inheritAcq: sp.land && onLand ? undefined : i.inheritAcq, a: bld });
  } else {
    const a = amounts("", i.salePrice, i.cost, i.capex, i.sellingCost, i.depreciation, opt.giftTax ?? 0);
    const own = { acqDate: i.acqDate, inheritAcq: i.inheritAcq };
    const nb = i.nonBiz?.area;
    if (nb && nb.non < nb.total) {
      const [biz, non] = carve(a, area(nb.non), area(nb.total));
      steps.push(`비사업용 ${nb.non.toLocaleString("ko-KR")}㎡와 나머지 ${(nb.total - nb.non).toLocaleString("ko-KR")}㎡를 별개 자산으로 나눔 (소득세법 제104조 제5항 후단)`);
      parts.push({ kind: "land", ...own, a: biz }, { kind: "nonBiz", ...own, a: non });
    } else parts.push({ kind: i.nonBiz ? "nonBiz" : "all", ...own, a });
  }
  const many = parts.length > 1;
  const label = (k: PartKind) => (many ? `${PART_NAME[k]} ` : "");
  const sum = (f: (a: Amounts) => number) => parts.reduce((n, p) => n + f(p.a), 0);
  const gainOf = (a: Amounts) => a.sale - a.acquisition - a.otherExpense - a.giftTax;

  // 비사업용 토지: 넣은 기간이나 배율 초과로 판정
  const nbVerdict = i.nonBiz && i.asset === "land" ? judgeNonBiz(i.nonBiz, { acqDate: i.acqDate, saleDate: i.saleDate, inheritAcq: i.inheritAcq, inherited: i.inheritAcq !== undefined }) : null;
  if (nbVerdict) {
    if (nbVerdict.tests.length) steps.push(`비사업용으로 쓴 날: ${nbVerdict.tests.map((t) => `${t.label}(${Math.floor(t.limit).toLocaleString("ko-KR")}일) 가운데 ${t.days.toLocaleString("ko-KR")}일`).join(", ")}`);
    steps.push(`${nbVerdict.nonBiz ? "비사업용 토지" : "비사업용 토지 아님"}: ${nbVerdict.why} (${nbVerdict.ref})`);
    if (nbVerdict.close) {
      // 기준을 모두 넘어야 비사업용이므로, 가장 적게 넘은(또는 가장 많이 모자란) 기준이 판정을 가른다
      const t = nbVerdict.tests.reduce((a, b) => (b.days - b.limit < a.days - a.limit ? b : a));
      const by = Math.abs(t.days - Math.floor(t.limit));
      cautions.push(`비사업용 토지인지가 며칠 차이로 갈렸어요. '${t.label}' 기준 ${Math.floor(t.limit).toLocaleString("ko-KR")}일${by ? `보다 ${by}일 ${t.days > t.limit ? "많아" : "적어"}` : "과 같아"} ${nbVerdict.nonBiz ? "비사업용이에요" : "비사업용이 아니에요"}. 사고판 날은 잔금일(등기가 더 빠르면 등기접수일), 상속은 상속개시일, 증여는 받은 날로 세요(소득세법 시행령 제162조 제1항).`);
    }
  }
  const nameOf = (k: PartKind) => (k === "nonBiz" && !nbVerdict?.nonBiz ? "나머지 토지" : PART_NAME[k]);
  const isNonBiz = (k: PartKind) => k === "excess" || (k === "nonBiz" && nbVerdict?.nonBiz === true);

  // 1세대 1주택: 기준금액 이하는 비과세, 넘으면 넘는 비율만 과세. 미등기는 비과세 없음(제91조①)
  // claimed 는 1세대 1주택으로 고른 집, one 은 그 가운데 보유·거주 요건을 갖춰 비과세되는 집
  const claimed = verdict !== null;
  const one = verdict?.ok === true;
  if (verdict) steps.push(oneHouseStep(verdict, i));
  if (isHouse && i.oneHouse && i.unregistered) cautions.push("미등기 양도는 1세대 1주택이어도 비과세를 받지 못해요(소득세법 제91조 제1항).");
  const limit = highPriceThresholdOn(i.saleDate)!;
  // 토지를 집보다 늦게 샀거나 새로 지어, 주택에 딸린 토지로 보유한 기간. 헌 집에 딸렸던 기간을 더한다
  const landPart = sp && parts[0];
  const siteFrom = landPart && landPart.acqDate > i.acqDate ? landPart.acqDate : i.acqDate;
  const siteYears = landPart
    ? residenceOf([...(sp.prior ? [sp.prior] : []), { from: i.acqDate, to: i.saleDate }], landPart.inheritAcq ?? landPart.acqDate, i.saleDate).years
    : 0;
  const waiveHold = Boolean(verdict?.waived && WAIVERS.find((x) => x.key === i.oneFacts?.waiver)?.hold);
  /** 비과세가 미치는 부분인지. 주택에 딸린 토지로 2년이 안 된 토지는 과세(부동산거래관리과-102, 서면4팀-1055) */
  const freed = (k: PartKind) => one && (k === "all" || k === "building" || (k === "land" && (siteYears >= 2 || waiveHold)));
  const landTaxed = one && landPart !== undefined && !freed("land");
  if (landTaxed) cautions.push("딸린 토지를 주택에 딸린 토지로 가진 기간이 2년이 안 돼, 토지는 비과세에서 빼고 계산했어요(서면4팀-1055 2007.3.30.).");
  const low = one && housePrice <= limit;
  const exempt = low && parts.every((p) => freed(p.kind));
  const over = (n: number) => mulDiv(n, housePrice - limit, housePrice);
  if (low) steps.push(`${housePrice === i.salePrice ? "양도가액" : "집과 배율 안 토지의 양도가액"} ${won(housePrice)}이 ${man(limit)} 이하라 비과세${exempt ? "" : `(${parts.filter((p) => freed(p.kind)).map((p) => PART_NAME[p.kind]).join("·")})`} (소득세법 제89조 제1항 제3호)`);

  // 장기보유특별공제, 2028년부터 장기거주(주택)·장기보유(그 밖) 소득공제
  const years = holdYears(i.acqDate, i.saleDate);
  const regime = regimeOf(i.saleDate)!;
  // 거주기간은 주택 공제율·장기거주주택 기본공제에만 쓴다
  const needLive = isHouse && !i.unregistered && !exempt && (regime !== "now" || (claimed && ltdTable2ResidenceYearsOn(i.saleDate)! > 0));
  const res = needLive ? residenceOf(i.residences ?? [], i.acqDate, i.saleDate) : null;
  const liveYears = res && (i.other === "liveByDays" ? (res.altYears ?? res.years) : res.years);
  if (res && res.spans.length > 1) {
    steps.push(`거주기간 합계 = ${res.spans.map(ymdText).join(" + ")} = ${ymdText(res)}`);
    if (res.altYears !== null) forks.push({ other: "liveByDays", text: `나눠 산 기간은 연·월·일로 더한 ${res.years}년으로 계산했어요. 2월 29일을 뺀 총일수를 365로 나누면 ${res.altYears}년이에요.` });
  }

  // 다주택 중과. 비과세되는 1세대 1주택에는 넣지 않는다(화면에서도 묻지 않음)
  const judge = (acquired: string, rateFrom?: string) =>
    judgeMultiHome({ ...i.multi!, sold: i.saleDate, home: { ...i.multi!.home, kind: "house", acquired, rateFrom, giftedOn: opt.giftedOn } });
  const multi = isHouse && i.multi && !one && !i.unregistered ? judge(i.acqDate, i.inheritAcq) : null;
  const surcharged = multi !== null && (multi.verdict === "apply" || multi.verdict === "check") && multi.item !== null;
  if (multi) for (const g of multi.grounds) steps.push(`다주택 중과: ${g.text} (${g.ref.startsWith("제") ? `소득세법 시행령 ${g.ref}` : g.ref})`);
  const ltdExcluded = surcharged && multi.ltdExcluded;
  /** 토지를 다른 때 샀으면 2009.3.16.~2012.12.31. 취득 특례는 토지의 취득일로 따로 본다. 2018.3.31.까지의 지정지역 중과에는 특례를 넣지 않는다 */
  const plusOf = (p: { kind: PartKind; acqDate: string }): { plus: number; localPlus: number } => {
    const m = multi!;
    const era = i.saleDate >= "2018-04-01";
    if (era && inCrisis(p.kind === "land" ? p.acqDate : i.acqDate)) return { plus: 0, localPlus: 0 };
    // 집만 특례 기간에 취득했으면 토지에는 특례가 없을 때의 가산율(한시 완화는 집의 보유기간으로)을 쓴다
    const plus = era && m.crisis ? judge("2013-01-01").plus || m.basePlus : m.plus;
    // 완화(제104조⑧)는 국세에만 있다. 지방소득세는 2%·3%p 그대로(지방세법 제103조의3⑩)
    return { plus, localPlus: m.basePlus };
  };

  // 표 2: 2020.1.1. 이후 양도는 거주 2년 이상일 때만(시행령 제159조의4). 비과세 요건과는 따로 본다. 상생임대주택은 거주 제한 없음(제155조의3①)
  const winwin = verdict !== null && i.oneFacts?.waiver === "winwin" && i.saleDate >= "2022-08-02" && i.saleDate <= "2029-12-31";
  const table2 = claimed && !exempt && (winwin || Math.max(verdict.tableLive, liveYears ?? 0) >= ltdTable2ResidenceYearsOn(i.saleDate)!);
  const ltdName = regime === "now" ? "장기보유특별공제" : isHouse ? "장기거주 소득공제" : "장기보유 소득공제";
  let capLeft = regime !== "now" && isHouse ? mine(HOUSE_CAP[regime]) : null;
  const cap = capLeft;
  let ltdCapped: number | null = null;
  let ltdHighCut = false;
  let rental: LtcgResult["rental"] = null;
  /** 한 표의 공제율 */
  const rateOf = (house: boolean, t2: boolean, y: number, live: number): { rate: number; basis: string; law: string } => {
    if (regime !== "now") {
      const p = deductionRate(t2 ? "house1" : house ? "house" : "land", regime, y, live, t2).parts;
      const rate = p.reduce((s, x) => s + x.pct, 0);
      return { rate, basis: rate || !house ? p.map((x) => x.label).join("·") : `보유 ${y}년, 거주 ${live}년`, law: house ? `제95조 제2항 표 ${t2 ? 2 : 1}, 법률 제22151호` : "제95조 제3항, 법률 제22151호" };
    }
    const rate = ltdRateOn(i.saleDate, { holdYears: y, oneHouse: t2, liveYears: live });
    if (rate === null) throw new Error("양도일의 장기보유특별공제율이 표에 없음");
    return { rate, basis: `보유 ${y}년${t2 && ltdPeriodOn(i.saleDate)!.oneHouseLive ? `·거주 ${live}년` : ""}`, law: `제95조 제2항 표 ${t2 ? 2 : 1}` };
  };

  const done = parts.map((p) => {
    const at = label(p.kind);
    const gain = gainOf(p.a);
    const housing = isHouse && p.kind !== "excess";
    const free = freed(p.kind);
    const partExempt = low && free;
    const high = free && !low;
    const highGain = high ? over(gain) : null;
    if (highGain !== null && gain > 0) steps.push(`${at}고가주택 과세 양도차익 = ${won(gain)} × (${won(housePrice)} − ${man(limit)}) ÷ ${won(housePrice)} = ${won(highGain)} (소득세법 시행령 제160조 제1항 제1호)`);
    const taxedGain = partExempt ? 0 : (highGain ?? gain);
    const y = holdYears(p.acqDate, i.saleDate);
    let r = rateOf(housing, table2 && housing && p.kind !== "land", y, liveYears ?? 0);
    if (p.kind === "land" && housing && table2) {
      // 토지는 보유기간 전체의 표 1과 주택에 딸린 토지로 보유한 기간의 표 2 가운데 큰 율(부동산거래관리과-696)
      const t2 = rateOf(true, true, holdYears(siteFrom, i.saleDate), liveYears ?? 0);
      if (t2.rate >= r.rate) r = t2;
    }
    const none = i.unregistered || partExempt || (housing && ltdExcluded) || (regime !== "now" && isNonBiz(p.kind));
    const rate = none ? 0 : r.rate;
    const ltdAll = gain > 0 ? mulDiv(gain, rate, 100) : 0;
    // 고가주택은 공제액에도 같은 비율(시행령 제160조①2호), 한도는 그 뒤(재정경제부 사례)
    const ltdRaw = highGain !== null ? over(ltdAll) : ltdAll;
    let ltd = ltdRaw;
    const rent = i.rental && !partExempt && !i.unregistered && i.rental.kind !== "975" ? i.rental : null;
    if (rent) {
      const common = { gain: taxedGain, generalRate: r.rate, ltdExcluded, cap: capLeft };
      const d = rent.kind === "973" ? deduct973({ ...common, rate: rent.rate, std: rent.std }) : deduct974({ ...common, add: rent.rate, table2 });
      const used = d.total >= d.without;
      ltd = used ? d.total : d.without;
      if (used && d.capped) ltdCapped = capLeft;
      cautions.push(...d.checks);
      if (!used) cautions.push("임대주택 공제 특례를 쓰면 공제가 더 적어, 쓰지 않은 것으로 계산했어요.");
      else if (rent.kind === "973") steps.push(`임대기간 양도차익 ${won(d.rent!.amount)} × ${rent.rate}% = ${won(d.special)}, 나머지 ${won(Math.max(0, taxedGain) - d.rent!.amount)} × ${ltdExcluded ? 0 : r.rate}% = ${won(d.general)} (조세특례제한법 제97조의3, 시행령 제97조의3 제5항)`);
      else steps.push(`${ltdName} = 양도차익 ${won(Math.max(0, taxedGain))} × (${r.basis} ${r.rate}%${d.special ? ` + 추가 ${rent.rate}%` : ""}) = ${won(d.total)} (조세특례제한법 제97조의4)`);
      rental = { kind: rent.kind, used, special: used ? d.special : 0, reduced: 0, ruralTax: 0, localReduced: 0 };
    } else if (capLeft !== null && housing && ltdRaw > capLeft) {
      ltd = capLeft;
      ltdCapped = cap;
    }
    if (capLeft !== null && housing) {
      if (highGain !== null && ltdAll > capLeft) ltdHighCut = true;
      capLeft -= Math.min(capLeft, ltd);
    }
    if (!partExempt && !rent) steps.push(
      i.unregistered
        ? `${at}${ltdName} 없음: 미등기 양도 (소득세법 ${regime === "now" ? "제95조 제2항" : "제95조 제4항, 법률 제22151호"})`
        : housing && ltdExcluded
          ? `${at}${ltdName} 없음: 다주택 중과 (소득세법 ${regime === "now" ? "제95조 제2항" : "제95조 제4항, 법률 제22151호"})`
          : none
            ? `${at}장기보유 소득공제 없음: 비사업용 토지 (소득세법 제95조 제4항 제3호, 법률 제22151호)`
            : `${at}${housing || regime === "now" ? ltdName : "장기보유 소득공제"} = ${r.basis} ${rate}% = ${won(ltdAll)} (소득세법 ${r.law})`,
    );
    if (highGain !== null && ltdAll > 0 && !rent) steps.push(`${at}고가주택 공제액 = ${won(ltdAll)} × 같은 비율 = ${won(ltdRaw)} (소득세법 시행령 제160조 제1항 제2호)`);
    if (ltd < ltdRaw && !rent) steps.push(`공제 한도 ${won(HOUSE_CAP[regime as keyof typeof HOUSE_CAP])}${shared ? " × 지분" : ""} 적용 = ${won(ltd)} (소득세법 제95조 제5항, 법률 제22151호)`);

    // 세율: 상속이면 단기 보유 여부는 피상속인 취득일부터(제104조②1호)
    let rateYears = p.inheritAcq ? holdYears(p.inheritAcq, i.saleDate) : y;
    if (p.kind === "land" && housing) {
      // 주택에 딸린 토지의 단기세율은 주택부수토지로 보유한 기간으로(사전-2023-법규재산-0389·0097)
      if (siteYears < 2 && rateYears >= 2 && !partExempt && shortTermRateOn(i.saleDate, { holdYears: siteYears, housing: true }))
        cautions.push(`토지를 산 지는 2년이 넘었지만 주택에 딸린 토지로 가진 기간이 ${siteYears < 1 ? "1년" : "2년"} 미만이라 주택 단기세율로 계산했어요(사전-2023-법규재산-0389 2023.6.27.). 세율의 보유기간은 토지 취득일부터라는 법 문언(소득세법 제104조 제2항)을 근거로 다툴 여지는 있어요.`);
      rateYears = siteYears;
    }
    const short = partExempt ? null : shortTermRateOn(i.saleDate, { holdYears: rateYears, housing });
    const flats: RateGroup["flats"] = [];
    if (short) flats.push({ rate: short, label: `보유 ${rateYears < 1 ? "1년" : "2년"} 미만 ${short}%`, ho: rateYears < 1 ? "3" : "2" });
    if (i.unregistered) flats.push({ rate: unregisteredRateOn(i.saleDate)!, label: `미등기 ${unregisteredRateOn(i.saleDate)!}%`, ho: "10" });
    let plus = 0, localPlus = 0, plusName = "", ho = "1";
    if (isNonBiz(p.kind)) {
      const n = nonBizPlus(p.acqDate, i.saleDate, i.other === "noCrisis");
      [plus, localPlus, plusName] = [n.plus, n.localPlus, "비사업용 토지"];
      if (!n.crisis) ho = "8";
      steps.push(n.crisis ? `${at}비사업용 토지지만 2009.3.16.~2012.12.31.에 취득해 기본세율 (법률 제9270호 부칙 제14조, 기획재정부 재산세제과-854)` : `${at}비사업용 토지 세율: 기본세율 + ${plus}%p (소득세법 제104조 제1항 제8호)`);
      if (n.crisis && regime !== "now" && !forks.some((f) => f.other === "noCrisis"))
        forks.push({ other: "noCrisis", text: "2009.3.16.~2012.12.31.에 취득한 땅의 기본세율 특례(법률 제9270호 부칙 제14조)는 끝나는 양도 시기가 없어 2028년 이후 양도에도 적용했어요. 특례를 빼고 비사업용 토지 세율로 볼 수도 있어요." });
    } else if (surcharged && housing) {
      ({ plus, localPlus } = plusOf(p));
      plusName = "다주택 중과";
      // 한시 완화 세율은 제8항·부칙에 따른 것이라 제7항 각 호와 "동일한 호"가 아니다(제104조⑤2호 단서). 지방소득세에는 완화가 없다
      if (plus || localPlus) ho = `${i.saleDate < "2018-04-01" ? 4 : 7}${plus < localPlus ? "r" : ""}-${multi.item}`;
    }
    return { p, gain, taxedGain, highGain, ltd, ltdRate: rate, ltdBasis: rent && rental?.used ? "임대주택 특례" : r.basis, income: taxedGain - ltd, partExempt, group: { name: nameOf(p.kind), ho, plus, localPlus, plusName, flats, income: taxedGain - ltd } satisfies RateGroup };
  });

  const income = done.reduce((n, d) => n + d.income, 0);
  // 기본공제·과세표준
  const longLive = one && !low && i.saleDate >= "2027-01-01" && (liveYears ?? 0) >= 10 && housePrice <= LONG_LIVE_PRICE && !i.relatedBuyer;
  const split = shared && !i.spouseCo;
  const basicLimit = longLive ? (split ? Math.max(BASIC_DEDUCTION, mine(LONG_LIVE_BASIC)) : LONG_LIVE_BASIC) : BASIC_DEDUCTION;
  if (longLive) steps.push(`장기거주주택(거주 10년 이상, 30억원 이하) 기본공제 ${split ? `2,500만원 × 지분 = ${won(basicLimit)}` : "2,500만원"} (소득세법 제103조 제1항 단서${split ? "·제4항" : ""}, 법률 제22151호)`);
  const taxedParts = done.filter((d) => !d.partExempt);
  const t = taxStage(i.saleDate, (taxedParts.length ? taxedParts : done).map((d) => d.group), {
    basic: i.unregistered ? 0 : Math.max(0, BASIC_DEDUCTION - i.basicUsed),
    long: Math.max(0, basicLimit - Math.max(BASIC_DEDUCTION, i.basicUsed)),
    live: new Set(longLive ? done.filter((d) => freed(d.p.kind)).map((d) => d.group) : []),
  });
  const { basic, taxBase, tax, localTax } = t;
  steps.push(`과세표준 = 양도소득금액 ${won(income)} − 기본공제 ${won(basic)}${i.unregistered ? "(미등기는 없음)" : ""} = ${won(taxBase)} (소득세법 제103조)`);
  steps.push(...t.steps);
  steps.push(`산출세액 = ${won(tax)} (${t.rateLabel}${t.candidates.length > 1 && !many ? ", 해당하는 세율 가운데 큰 세액" : ""}, 소득세법 제104조 ${surcharged && multi.plus ? `제${i.saleDate < "2018-04-01" ? 4 : 7}항` : many && t.candidates.length > 1 ? "제5항" : "제1항"})`);

  if (t.apart !== null) cautions.push(`같은 호인데 세율이 다른 부분이 있어, 과세표준을 합쳐 큰 세액으로 계산했어요(소득세법 제104조 제5항 제2호 단서). 세율별로 따로 계산하면 양도소득세와 지방소득세 합계가 ${won(t.apart)}이에요.`);

  // 임대주택 감면(제97조의5)
  if (i.rental?.kind === "975" && !exempt && !i.unregistered) {
    const e = exemptIncome975(income, i.rental.std);
    const f = relief975({ tax, taxBase, income, exempt: e.amount, basic });
    cautions.push(...e.checks);
    rental = { kind: "975", used: f.reduced > 0, special: e.amount, reduced: f.reduced, ruralTax: f.ruralTax, localReduced: f.reduced ? Number(BigInt(localTax) * BigInt(f.reduced) / BigInt(tax)) : 0 };
    steps.push(`감면소득 ${won(e.amount)}, 감면세액 ${won(f.reduced)} (조세특례제한법 제97조의5, 시행령 제97조의5 제2항). 농어촌특별세 = 감면세액 × 20% = ${won(f.ruralTax)} (농어촌특별세법 제5조 제1항 제1호)`);
  }

  // 신축·증축 건물 가산세
  const p = newBuildingPenalty(i);
  const penalized = p.national || p.local;
  if (penalized && exempt)
    cautions.push(`양도소득세를 매기지 않는 비과세 주택이라(소득세법 제89조 제1항 제3호) 신축·증축 가산세 없이 계산했어요. 가산세를 매긴 국세청 회신은 ${man(limit)}을 넘는 고가주택 사안이에요(서면-2022-부동산-3466, 2022.9.7.). 산출세액이 없어도 가산세를 매기는 조항(소득세법 제114조의2 제2항)을 비과세 주택에도 적용하면 ${won((p.national ? mulDiv(mine(i.newBuilding!.value), 5, 100) : 0) + (p.local ? mulDiv(mine(i.newBuilding!.value), 5, 1000) : 0))}이에요.`);
  const penaltyBase = penalized && !exempt ? mine(i.newBuilding!.value) : 0;
  const penalty = p.national ? mulDiv(penaltyBase, 5, 100) : 0;
  const localPenalty = p.local ? mulDiv(penaltyBase, 5, 1000) : 0;
  if (penalized && !exempt) {
    const head = `${i.newBuilding!.kind === "new" ? "신축" : "증축"} 5년 안 양도 가산세 = 건물분 ${won(penaltyBase)}`;
    const localLaw = "지방세법 제103조의9 제2항";
    steps.push(p.national
      ? `${head} × 5% = ${won(penalty)} (소득세법 제114조의2), ${p.local ? `지방소득세분 0.5% = ${won(localPenalty)} (${localLaw})` : `감정가액의 지방소득세분은 2021년부터라 없음 (${localLaw}, 법률 제17769호)`}`
      : `${head} × 0.5% = ${won(localPenalty)}, 지방소득세만 (${localLaw}, 법률 제16855호. 소득세법 제114조의2는 85㎡ 초과 증축만)`);
    if (p.caution) cautions.push(p.caution);
    if (usedActualExpense) cautions.push("환산취득가액보다 많은 자본적지출액과 양도비를 필요경비로 했지만 가산세는 그대로 붙어요. 취득가액을 환산취득가액으로 한 경우에만 고를 수 있는 방법이어서예요(소득세법 제97조 제2항 제2호 단서, 제114조의2 제1항).");
  }
  steps.push(`지방소득세 = ${won(localTax)} (지방세법 제103조의3 제${surcharged && multi.basePlus && i.saleDate >= "2018-04-01" ? 10 : 1}항)`);

  if (income < 0 && !exempt) cautions.push("양도차손이에요. 같은 해 다른 양도와의 통산은 계산하지 않았어요.");
  if (multi) {
    if (multi.verdict === "old") cautions.push("2017.1.1. 전 양도의 다주택 중과는 계산하지 않아요.");
    cautions.push(...multi.checks, ...multi.disputes, ...multi.notes);
    if (surcharged && multi.basePlus !== multi.plus && multi.relief) cautions.push(`한시 완화는 소득세법에만 있어, 지방소득세는 지방세법대로 ${multi.basePlus / 10}%포인트를 더했어요(지방세법 제103조의3 제10항). 지방세법이 고쳐지면 결과가 바뀔 수 있어요.`);
  } else if (isHouse && !claimed && i.saleDate >= "2026-05-10" && i.saleDate <= "2026-12-31") {
    // 법률 제22151호 제104조⑧·부칙 제14조. 대상 주택은 시행령으로 정하는데 2026.12.22. 현재 시행령은 고쳐지지 않았다
    cautions.push("조정대상지역 다주택이면 2026.5.10.~12.31. 양도분을 2027.1.1. 이후 신고할 때 중과가 20·30%포인트에서 5·10%포인트로 낮아질 수 있어요(2026.12.22. 공포된 법 부칙 제14조 제2항). 대상 주택을 정할 시행령은 아직 개정되지 않았어요.");
  }
  if (ltdHighCut) cautions.push(`재정경제부 세제개편안 문답자료(2026.8.3.) 37쪽 계산 사례에 따라, ${man(limit)} 초과분 비율을 곱한 뒤의 공제액에 한도를 적용했어요. 개정 시행령이 공포되면 결과가 바뀔 수 있어요.`);
  if (one && !exempt && res && !table2) cautions.push(`거주 2년 미만이라 1세대 1주택 공제율 대신 일반 공제율로 계산했어요(소득세법 시행령 제159조의4).${regime === "now" ? "" : " 2028년 이후도 같은 거주 요건으로 계산했고, 개정 시행령이 공포되면 결과가 바뀔 수 있어요."}`);
  if (isHouse && !exempt && regime !== "now" && !ltdExcluded) {
    cautions.push(`공제 한도(${regime === "y2028" ? "2028년 20억원" : "2029년부터 10억원"})는 한 사람이 한 해에 받는 합계예요. 같은 해 다른 주택도 팔면 공제가 줄 수 있어요. 거주기간 등 세부 기준은 개정 시행령이 공포되면 바뀔 수 있어요.`);
  }
  if (parts.some((x) => x.kind === "excess") && !i.unregistered) cautions.push("배율을 넘는 토지는 가진 동안 내내 비사업용이었던 것으로 계산했어요. 사업에 쓴 기간이 있으면 결과가 달라져요(소득세법 시행령 제168조의6).");
  if (parts.some((x) => isNonBiz(x.kind)) && regime !== "now") cautions.push("지방소득세의 비사업용 토지 세율은 지방세법이 고쳐지지 않아 1.6~5.5%로 계산했어요. 지방세법이 고쳐지면 결과가 바뀔 수 있어요.");
  const eased = i.saleDate < "2027-01-01" ? "" : regime === "now" ? "(2027년 양도는 5·10%포인트로 완화, 대상은 시행령 개정 전)" : regime === "y2028" ? "(2028년 양도는 10·15%포인트로 완화, 대상은 시행령 개정 전)" : "";
  if (claimed) cautions.push("세대가 이 집 한 채만 가졌거나 일시적 2주택 등 특례에 해당하는 것으로 보고 계산했어요. 주택 수와 특례 요건은 판정하지 않았어요.");
  else if (isHouse && !i.multi) cautions.push(`과세되는 주택으로 보고 계산했어요. 다주택 중과${eased}는 넣지 않았어요. 다른 집이 있으면 '다른 집도 있음'을 누르세요.`);
  else if (i.asset === "land" && !i.nonBiz)
    cautions.push(regime === "now" ? "사업용 토지로 보고 계산했어요. 비사업용 토지면 세율이 10%포인트 높아요." : "사업용 토지로 보고 계산했어요. 비사업용 토지면 장기보유 소득공제가 없고 세율이 20%포인트 높아요.");
  else if (i.asset === "building" && !sp) cautions.push("건물과 딸린 토지의 취득일이 같다고 보고 계산했어요. 다르면 '토지·건물 따로 취득'을 누르세요.");
  if (verdict && !one) cautions.unshift(`1세대 1주택 비과세 요건을 못 갖춰(${verdict.fails.join(", ")}) 과세로 계산했어요(소득세법 시행령 제154조 제1항).`);
  if (one && verdict.needLive === null && verdict.live < 2) cautions.unshift("취득 때 조정대상지역이었으면 2년 이상 살아야 비과세예요. 조정대상지역이 아니었던 것으로 보고 계산했어요.");
  const highs = done.filter((d) => d.highGain !== null);
  const first = done[0];
  const ltd = done.reduce((n, d) => n + d.ltd, 0);
  const cut = rental as LtcgResult["rental"];
  return {
    one: verdict, holdYears: years, liveYears, exempt, high: highs.length ? { limit, gain: highs.reduce((n, d) => n + d.highGain!, 0) } : null,
    sale: sum((a) => a.sale), acquisition: sum((a) => a.acquisition), otherExpense: sum((a) => a.otherExpense), usedActualExpense, giftTax: sum((a) => a.giftTax), carry: null,
    gain: sum(gainOf), taxedGain: done.reduce((n, d) => n + d.taxedGain, 0), ltdName, ltdBasis: many ? "" : first.ltdBasis, ltdRate: many ? 0 : first.ltdRate, ltd, ltdCapped, income, basic, taxBase,
    parts: done.map((d) => ({
      kind: d.p.kind, name: nameOf(d.p.kind), sale: d.p.a.sale, expense: d.p.a.sale - d.gain, gain: d.taxedGain, ltdBasis: d.ltdBasis, ltdRate: d.ltdRate, ltd: d.ltd, income: d.income,
      rateLabel: d.partExempt ? "비과세" : (t.labels.get(d.group) ?? ""),
    })),
    multi: multi && { verdict: multi.verdict, plus: multi.plus, item: multi.item, ltdExcluded, checks: multi.checks.length, disputes: multi.disputes.length, reason: multi.grounds[0]?.text ?? "", without: null, filed2027: null, plusIfFiled2027: multi.plusIfFiled2027 },
    nonBiz: nbVerdict, rental: cut,
    candidates: t.candidates, rateLabel: t.rateLabel, apart: t.apart, tax, penalty, localTax, localPenalty,
    total: tax + penalty + localTax + localPenalty - (cut ? cut.reduced + cut.localReduced - cut.ruralTax : 0), forks, steps, cautions,
  };
}
