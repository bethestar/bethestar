/**
 * 양도소득세 계산 엔진 1단계 — 토지·건물·주택 1건 (화면은 LtcgCalc.tsx)
 *
 * 다루는 것: 매매로 취득한 자산의 실지거래가액·매매사례가액·감정가액·환산취득가액, 필요경비, 공동소유(지분),
 *   장기보유특별공제(2028년부터 장기거주·장기보유 소득공제), 상속 자산의 단기 보유 판정, 단기 보유 세율, 미등기, 신축·증축 건물 가산세, 지방소득세.
 *   1세대 1주택(보유 2년·거주 2년 요건은 oneHouse.ts 로 판정, 못 갖추면 과세): 기준금액까지 비과세, 넘으면 고가주택 계산·표 2·기본공제 2,500만원.
 * 다루지 않는 것(결과 cautions 에 알림): 1세대인지와 주택 수·일시적 2주택 등 특례 판정, 분양권·조합원입주권, 다주택 중과·비사업용 토지,
 *   증여의 부당행위계산(제101조②), 감면, 같은 해 여러 건 합산, 토지와 건물의 취득일이 다른 경우, 신고·납부 가산세.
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
 * - 지방세법 제103조의3①(국세 세율의 1/10), 제103조의9②(건물분 0.5%). 2023년 세율은 2023.1.1. 이후분부터(제19230호 부칙 제11조).
 */
import { deductionRate, HOUSE_CAP, man, regimeOf, residenceOf, ymdText, type ResPeriod } from "./capitalGains.ts";
import { highPriceThresholdOn, ltdTable2ResidenceYearsOn } from "../../data/tax-tables/residenceExemption.ts";
import { ltdPeriodOn, ltdRateOn } from "../../data/tax-tables/longTermDeduction.ts";
import { generalTransferBracketsOn, shortTermRateOn, unregisteredRateOn } from "../../data/tax-tables/transferTaxRates.ts";
import { judgeOneHouse, WAIVERS, type OneHouseFacts, type OneHouseVerdict } from "./oneHouse.ts";
import { holdYears, sameDayAfter } from "./period.ts";
export { holdFullDate, holdYears } from "./period.ts";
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
  };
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
  /** 비교한 세율. 큰 세액이 산출세액 */
  candidates: RateCandidate[];
  rateLabel: string;
  tax: number;
  /** 제114조의2 가산세 */
  penalty: number;
  localTax: number;
  localPenalty: number;
  total: number;
  steps: string[];
  cautions: string[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function validDate(d: string): boolean {
  if (!DATE.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

/** a × b ÷ c, 원 미만 버림(큰 금액도 정확하게) */
function mulDiv(a: number, b: number, c: number): number {
  return Number((BigInt(a) * BigInt(b)) / BigInt(c));
}
const won = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("ko-KR")}원`;

/** 누진세액 × 100. 국세는 100, 지방소득세(세율 1/10)는 1,000 으로 나눠 버린다 */
function progressive100(brackets: Bracket[], base: number): { value: bigint; rate: number } {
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
    else if (validDate(i.acqDate) && i.inheritAcq > i.acqDate) e.push("돌아가신 분의 취득일이 상속개시일보다 늦어요.");
    if (i.cost.kind !== "actual") e.push("상속받은 자산은 상속 때 평가한 금액을 취득가액으로 넣어 주세요.");
  }
  if (i.gift && carryOf(i).carry) {
    const g = i.gift;
    if (!validDate(g.acqDate)) e.push("증여한 분의 취득일을 넣어 주세요.");
    else if (g.acqDate < DEEMED_ACQ) e.push("증여한 분이 1985.1.1. 전에 취득한 자산은 아직 계산하지 않아요.");
    else if (validDate(i.acqDate) && g.acqDate > i.acqDate) e.push("증여한 분의 취득일이 증여일보다 늦어요.");
    if (g.cost.kind === "converted") {
      amount(g.cost.stdAcq, "증여한 분의 취득 당시 기준시가", 1);
      amount(g.cost.stdSale, "양도 당시 기준시가", 1);
    } else amount(g.cost.amount, "증여한 분의 취득가액");
    amount(g.capex, "증여한 분의 자본적지출액");
    amount(g.tax, "증여세");
  }
  if (i.gift && i.cost.kind !== "actual") e.push("증여받은 자산은 증여 때 평가한 금액을 취득가액으로 넣어 주세요.");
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
export function carryOf(i: OneInput & { gift?: Gift }): { carry: boolean; why: string } {
  if (!i.gift) return { carry: false, why: "" };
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

/** 제114조의2 가산세 대상 여부와 경계일 안내 */
function newBuildingPenalty(i: LtcgInput): { applies: boolean; caution?: string } {
  const b = i.newBuilding;
  if (!b || i.asset === "land" || i.saleDate < "2018-01-01") return { applies: false };
  if (i.cost.kind !== "converted" && i.cost.kind !== "appraisal") return { applies: false };
  const old = i.saleDate < "2020-01-01" || Boolean(b.contractBefore2020);
  if (old && (b.kind === "extension" || i.cost.kind === "appraisal")) return { applies: false };
  if (b.kind === "extension" && !b.over85) return { applies: false };
  const five = sameDayAfter(b.date, 5);
  const last = five.date ?? five.monthEnd;
  if (i.saleDate > last) return { applies: false };
  // 5년째 같은 날에 팔면 초일을 넣는지에 따라 갈린다. 민법 제157조(초일 불산입)로 보아 5년 안으로 처리
  return i.saleDate === last
    ? { applies: true, caution: "신축·증축한 날부터 딱 5년째 되는 날의 양도예요. 가산세 대상으로 계산했어요. 첫날을 기간에 넣는지에 따라 달라지니 신고 전에 확인해 주세요." }
    : { applies: true };
}

/** 양도세 1건 계산. 입력이 잘못되면 validateLtcg 의 문구로 예외 */
export function calcLtcg(i: LtcgInput): LtcgResult {
  const errors = validateLtcg(i);
  if (errors.length) throw new Error(errors.join(" "));
  const extra = valuationCautions(i);
  const g = i.gift;
  const plain = calcOne(i);
  if (!g) return { ...plain, cautions: [...extra, ...plain.cautions] };
  const n = carryYears(i.acqDate);
  const c = carryOf(i);
  if (!c.carry) {
    const near = c.why.endsWith("지남");
    if (!near && !plain.exempt) plain.steps.unshift(`이월과세 적용 안 함: ${c.why}${g.from === "other" ? "" : ` (소득세법 제97조의2 제${g.dead ? 1 : 2}항)`}`);
    // 그 밖의 특수관계인, 이월과세를 받지 않는 배우자·직계존비속은 부당행위계산 대상이 될 수 있다. 기간 경과규정도 같다(제19196호 부칙 제18조)
    const end = sameDayAfter(i.acqDate, n);
    if (!near && i.saleDate <= (end.date ?? end.monthEnd)) extra.push(`특수관계인에게 증여받고 ${n}년 안에 팔아, 증여한 분이 직접 판 것으로 보고 과세될 수 있어요. 판 돈이 실제로 내 것이면 제외돼요(소득세법 제101조 제2항).`);
    return { ...plain, cautions: [...extra, ...plain.cautions] };
  }
  // 제95조④·제104조②2호: 보유기간은 증여자의 취득일부터
  const capex = i.capex + (i.saleDate >= "2024-01-01" ? g.capex : 0);
  const moved = calcOne({ ...i, acqDate: g.acqDate, cost: g.cost, capex }, g.tax, oneHouseOf(i, g));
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

/** 자산 1건을 한 가지 취득가액으로 계산. giftTaxPaid 는 이월과세로 계산할 때의 증여세 */
function calcOne(i: LtcgInput, giftTaxPaid = 0, verdict = oneHouseOf(i)): LtcgResult {
  const steps: string[] = [];
  const cautions: string[] = [];
  const mine = (n: number) => mulDiv(n, i.share.num, i.share.den);
  const shared = i.share.num !== i.share.den;
  if (shared) steps.push(`공동소유: 전체 금액에 지분 ${i.share.num}/${i.share.den}을 곱해 각자 계산`);

  // 양도가액·필요경비
  const sale = mine(i.salePrice);
  const actualExpense = mine(i.capex) + mine(i.sellingCost);
  const c = i.cost;
  let gross: number;
  let otherExpense = actualExpense;
  if (c.kind === "actual") gross = c.amount;
  else if (c.kind === "converted") {
    gross = mulDiv(i.salePrice, c.stdAcq, c.stdSale);
    steps.push(`환산취득가액 = 양도가액 ${won(i.salePrice)} × 취득 당시 기준시가 ${won(c.stdAcq)} ÷ 양도 당시 기준시가 ${won(c.stdSale)} = ${won(gross)} (소득세법 시행령 제176조의2 제2항 제2호)`);
    if (c.stdAcq === c.stdSale) cautions.push("취득 당시와 양도 당시 기준시가가 같으면 양도 당시 기준시가를 따로 계산하는 규정이 있어요(소득세법 시행령 제164조 제8항). 그 계산은 하지 않았어요.");
  } else gross = c.amount;
  let acquisition = Math.max(0, mine(gross) - mine(i.depreciation));
  if (i.depreciation > 0) steps.push(`취득가액에서 감가상각비 ${won(mine(i.depreciation))}을 뺌 (소득세법 제97조 제3항)`);
  let usedActualExpense = false;
  if (c.kind !== "actual") {
    const perMille = i.unregistered ? 3 : 30;
    const lump = mine(mulDiv(c.stdAcq, perMille, 1000));
    steps.push(`개산공제 = 취득 당시 기준시가 ${won(c.stdAcq)} × ${perMille / 10}%${shared ? " × 지분" : ""} = ${won(lump)} (소득세법 시행령 제163조 제6항)`);
    otherExpense = lump;
    if (c.kind === "converted" && acquisition + lump < actualExpense) {
      steps.push(`자본적지출액과 양도비 ${won(actualExpense)}이 환산취득가액 + 개산공제 ${won(acquisition + lump)}보다 커서 이 금액을 필요경비로 함 (소득세법 제97조 제2항 제2호 단서)`);
      acquisition = 0;
      otherExpense = actualExpense;
      usedActualExpense = true;
    } else if (actualExpense > 0) {
      cautions.push("실지거래가액이 아닌 취득가액에는 개산공제만 더해요. 넣은 자본적지출액과 양도비는 필요경비에 들어가지 않았어요.");
    }
  }
  // 증여세 상당액은 다른 필요경비를 뺀 잔액까지만(시행령 제163조의2②)
  const giftTax = Math.min(giftTaxPaid, Math.max(0, sale - acquisition - otherExpense));
  if (giftTaxPaid > giftTax) steps.push(`증여세 ${won(giftTaxPaid)} 가운데 필요경비를 뺀 잔액 ${won(giftTax)}까지만 뺌 (소득세법 시행령 제163조의2 제2항)`);
  const gain = sale - acquisition - otherExpense - giftTax;
  steps.push(`양도차익 = ${won(sale)} − ${won(acquisition)} − ${won(otherExpense)}${giftTax ? ` − 증여세 ${won(giftTax)}` : ""} = ${won(gain)} (소득세법 제95조 제1항·제97조)`);

  // 1세대 1주택: 기준금액 이하는 비과세, 넘으면 넘는 비율만 과세. 미등기는 비과세 없음(제91조①)
  const isHouse = i.asset === "house";
  // claimed 는 1세대 1주택으로 고른 집, one 은 그 가운데 보유·거주 요건을 갖춰 비과세되는 집
  const claimed = verdict !== null;
  const one = verdict?.ok === true;
  if (verdict) steps.push(oneHouseStep(verdict, i));
  if (isHouse && i.oneHouse && i.unregistered) cautions.push("미등기 양도는 1세대 1주택이어도 비과세를 받지 못해요(소득세법 제91조 제1항).");
  const limit = highPriceThresholdOn(i.saleDate)!;
  const exempt = one && i.salePrice <= limit;
  const over = (n: number) => mulDiv(n, i.salePrice - limit, i.salePrice);
  const highGain = one && !exempt ? over(gain) : null;
  if (exempt) steps.push(`양도가액 ${won(i.salePrice)}이 ${man(limit)} 이하라 비과세 (소득세법 제89조 제1항 제3호)`);
  if (highGain !== null && gain > 0) steps.push(`고가주택 과세 양도차익 = ${won(gain)} × (${won(i.salePrice)} − ${man(limit)}) ÷ ${won(i.salePrice)} = ${won(highGain)} (소득세법 시행령 제160조 제1항 제1호)`);
  const taxedGain = exempt ? 0 : (highGain ?? gain);

  // 장기보유특별공제, 2028년부터 장기거주(주택)·장기보유(그 밖) 소득공제
  const years = holdYears(i.acqDate, i.saleDate);
  const regime = regimeOf(i.saleDate)!;
  // 거주기간은 주택 공제율·장기거주주택 기본공제에만 쓴다
  const needLive = isHouse && !i.unregistered && !exempt && (regime !== "now" || (claimed && ltdTable2ResidenceYearsOn(i.saleDate)! > 0));
  const res = needLive ? residenceOf(i.residences ?? [], i.acqDate, i.saleDate) : null;
  const liveYears = res && res.years;
  if (res && res.spans.length > 1) {
    steps.push(`거주기간 합계 = ${res.spans.map(ymdText).join(" + ")} = ${ymdText(res)}`);
    if (res.altYears !== null) cautions.push(`나눠 산 기간을 연·월·일로 더하면 ${res.years}년, 2월 29일을 뺀 총일수를 365로 나누면 ${res.altYears}년이에요. 연·월·일로 더한 ${res.years}년으로 계산했어요. 연수에 따라 공제율이 달라지니 신고 전에 확인해 주세요.`);
  }
  // 표 2: 2020.1.1. 이후 양도는 거주 2년 이상일 때만(시행령 제159조의4). 비과세 요건과는 따로 본다. 상생임대주택은 거주 제한 없음(제155조의3①)
  const winwin = verdict !== null && i.oneFacts?.waiver === "winwin" && i.saleDate >= "2022-08-02" && i.saleDate <= "2029-12-31";
  const table2 = claimed && !exempt && (winwin || Math.max(verdict.tableLive, liveYears ?? 0) >= ltdTable2ResidenceYearsOn(i.saleDate)!);
  let ltdName = "장기보유특별공제";
  let ltdBasis = `보유 ${years}년`;
  let ltdRate = 0;
  let law = "제95조 제2항 표 1";
  let cap: number | null = null;
  if (regime !== "now") {
    if (isHouse) cap = mine(HOUSE_CAP[regime]);
    ltdName = isHouse ? "장기거주 소득공제" : "장기보유 소득공제";
    law = isHouse ? `제95조 제2항 표 ${table2 ? 2 : 1}, 법률 제22151호` : "제95조 제3항, 법률 제22151호";
    const parts = deductionRate(table2 ? "house1" : isHouse ? "house" : "land", regime, years, liveYears ?? 0, table2).parts;
    ltdRate = parts.reduce((s, x) => s + x.pct, 0);
    ltdBasis = ltdRate || !isHouse ? parts.map((x) => x.label).join("·") : `보유 ${years}년, 거주 ${liveYears}년`;
  } else {
    const rate = ltdRateOn(i.saleDate, { holdYears: years, oneHouse: table2, liveYears: liveYears ?? 0 });
    if (rate === null) throw new Error("양도일의 장기보유특별공제율이 표에 없음");
    ltdRate = rate;
    if (table2) law = "제95조 제2항 표 2";
    if (table2 && ltdPeriodOn(i.saleDate)!.oneHouseLive) ltdBasis += `·거주 ${liveYears}년`;
  }
  if (i.unregistered || exempt) ltdRate = 0;
  const ltdAll = gain > 0 ? mulDiv(gain, ltdRate, 100) : 0;
  // 고가주택은 공제액에도 같은 비율(시행령 제160조①2호), 한도는 그 뒤(재정경제부 사례)
  const ltdRaw = highGain !== null ? over(ltdAll) : ltdAll;
  const ltdCapped = cap !== null && ltdRaw > cap ? cap : null;
  const ltd = ltdCapped ?? ltdRaw;
  if (!exempt) steps.push(
    i.unregistered
      ? `${ltdName} 없음: 미등기 양도 (소득세법 ${regime === "now" ? "제95조 제2항" : "제95조 제4항, 법률 제22151호"})`
      : `${ltdName} = ${ltdBasis} ${ltdRate}% = ${won(ltdAll)} (소득세법 ${law})`,
  );
  if (highGain !== null && ltdAll > 0) steps.push(`고가주택 공제액 = ${won(ltdAll)} × 같은 비율 = ${won(ltdRaw)} (소득세법 시행령 제160조 제1항 제2호)`);
  if (ltdCapped !== null) steps.push(`공제 한도 ${won(HOUSE_CAP[regime as keyof typeof HOUSE_CAP])}${shared ? " × 지분" : ""} 적용 = ${won(ltd)} (소득세법 제95조 제5항, 법률 제22151호)`);
  const income = taxedGain - ltd;

  // 기본공제·과세표준
  const longLive = one && !exempt && i.saleDate >= "2027-01-01" && (liveYears ?? 0) >= 10 && i.salePrice <= LONG_LIVE_PRICE && !i.relatedBuyer;
  const split = shared && !i.spouseCo;
  const basicLimit = longLive ? (split ? Math.max(BASIC_DEDUCTION, mine(LONG_LIVE_BASIC)) : LONG_LIVE_BASIC) : BASIC_DEDUCTION;
  if (longLive) steps.push(`장기거주주택(거주 10년 이상, 30억원 이하) 기본공제 ${split ? `2,500만원 × 지분 = ${won(basicLimit)}` : "2,500만원"} (소득세법 제103조 제1항 단서${split ? "·제4항" : ""}, 법률 제22151호)`);
  const basic = i.unregistered ? 0 : Math.max(0, Math.min(basicLimit - i.basicUsed, income));
  const taxBase = Math.max(0, income - basic);
  steps.push(`과세표준 = 양도소득금액 ${won(income)} − 기본공제 ${won(basic)}${i.unregistered ? "(미등기는 없음)" : ""} = ${won(taxBase)} (소득세법 제103조)`);

  // 세율: 해당하는 것 가운데 큰 세액
  const all: { label: string; value: bigint }[] = [];
  const flat = (rate: number, label: string) => all.push({ label, value: BigInt(taxBase) * BigInt(rate) });
  const prog = progressive100(generalTransferBracketsOn(i.saleDate)!, taxBase);
  all.push({ label: `기본세율 ${prog.rate}% 구간`, value: prog.value });
  // 상속이면 단기 보유 여부는 피상속인 취득일부터(제104조②1호)
  const rateYears = i.inheritAcq ? holdYears(i.inheritAcq, i.saleDate) : years;
  const short = shortTermRateOn(i.saleDate, { holdYears: rateYears, housing: isHouse });
  if (short && !exempt) flat(short, `보유 ${rateYears < 1 ? "1년" : "2년"} 미만 ${short}%`);
  if (i.unregistered) {
    const r = unregisteredRateOn(i.saleDate)!;
    flat(r, `미등기 ${r}%`);
  }
  const best = all.reduce((a, b) => (b.value >= a.value && b.value > BigInt(0) ? b : a));
  const tax = Number(best.value / BigInt(100));
  const localTax = Number(best.value / BigInt(1000));
  steps.push(`산출세액 = ${won(tax)} (${best.label}${all.length > 1 ? ", 해당하는 세율 가운데 큰 세액" : ""}, 소득세법 제104조 제1항)`);

  // 신축·증축 건물 가산세
  const p = newBuildingPenalty(i);
  if (p.applies && exempt) cautions.push("전부 비과세되는 주택이라 신축·증축 가산세는 붙지 않는 것으로 계산했어요. 신고 전에 가산세 대상인지 확인해 주세요.");
  const penaltyBase = p.applies && !exempt ? mine(i.newBuilding!.value) : 0;
  const penalty = mulDiv(penaltyBase, 5, 100);
  const localPenalty = mulDiv(penaltyBase, 5, 1000);
  if (p.applies && !exempt) {
    steps.push(`${i.newBuilding!.kind === "new" ? "신축" : "증축"} 5년 안 양도 가산세 = 건물분 ${won(penaltyBase)} × 5% = ${won(penalty)} (소득세법 제114조의2), 지방소득세분 0.5% = ${won(localPenalty)} (지방세법 제103조의9 제2항)`);
    if (p.caution) cautions.push(p.caution);
    if (usedActualExpense) cautions.push("환산취득가액 대신 자본적지출액과 양도비를 필요경비로 골랐지만, 신축·증축 가산세는 붙는 것으로 계산했어요. 신고 전에 가산세 대상인지 확인해 주세요.");
  }
  steps.push(`지방소득세 = ${won(localTax)} (지방세법 제103조의3 제1항)`);

  if (gain < 0 && !exempt) cautions.push("양도차손이에요. 같은 해 다른 양도와의 통산은 계산하지 않았어요.");
  // 법률 제22151호 제104조⑧·부칙 제14조. 대상 주택은 시행령으로 정하는데 2026.12.22. 현재 시행령은 고쳐지지 않았다
  if (isHouse && !claimed && i.saleDate >= "2026-05-10" && i.saleDate <= "2026-12-31") {
    cautions.push("조정대상지역 다주택이면 2026.5.10.~12.31. 양도분을 2027.1.1. 이후 신고할 때 중과가 20·30%포인트에서 5·10%포인트로 낮아질 수 있어요(2026.12.22. 공포된 법 부칙 제14조 제2항). 대상 주택을 정할 시행령은 아직 개정되지 않았어요.");
  }
  if (highGain !== null && cap !== null && ltdAll > cap) cautions.push(`재정경제부 세제개편안 문답자료(2026.8.3.) 37쪽 계산 사례에 따라, ${man(limit)} 초과분 비율을 곱한 뒤의 공제액에 한도를 적용했어요. 개정 시행령이 공포되면 결과가 바뀔 수 있어요.`);
  if (one && !exempt && res && !table2) cautions.push(`거주 2년 미만이라 1세대 1주택 공제율 대신 일반 공제율로 계산했어요(소득세법 시행령 제159조의4).${regime === "now" ? "" : " 2028년 이후도 같은 거주 요건으로 계산했고, 개정 시행령이 공포되면 결과가 바뀔 수 있어요."}`);
  if (isHouse && !exempt && regime !== "now") {
    cautions.push(`공제 한도(${regime === "y2028" ? "2028년 20억원" : "2029년부터 10억원"})는 한 사람이 한 해에 받는 합계예요. 같은 해 다른 주택도 팔면 공제가 줄 수 있어요. 거주기간 등 세부 기준은 개정 시행령이 공포되면 바뀔 수 있어요.`);
  }
  const low = i.saleDate < "2027-01-01" ? "" : regime === "now" ? "(2027년 양도는 5·10%포인트로 완화, 대상은 시행령 개정 전)" : regime === "y2028" ? "(2028년 양도는 10·15%포인트로 완화, 대상은 시행령 개정 전)" : "";
  cautions.push(
    claimed
      ? "세대가 이 집 한 채만 가졌거나 일시적 2주택 등 특례에 해당하는 것으로 보고 계산했어요. 주택 수와 특례 요건은 판정하지 않았어요."
      : isHouse
      ? `과세되는 주택으로 보고 계산했어요. 다주택 중과${low}는 판정하지 않았어요.`
      : i.asset === "land"
        ? regime === "now"
          ? "사업용 토지로 보고 계산했어요. 비사업용 토지면 세율이 10%포인트 높아요."
          : "사업용 토지로 보고 계산했어요. 비사업용 토지면 장기보유 소득공제가 없고 세율이 20%포인트 높아요."
        : "건물과 딸린 토지의 취득일이 같다고 보고 계산했어요. 다르면 보유기간과 공제가 달라져요.",
  );
  if (verdict && !one) cautions.unshift(`1세대 1주택 비과세 요건을 못 갖춰(${verdict.fails.join(", ")}) 과세로 계산했어요(소득세법 시행령 제154조 제1항).`);
  if (one && verdict.needLive === null && verdict.live < 2) cautions.unshift("취득 때 조정대상지역이었으면 2년 이상 살아야 비과세예요. 조정대상지역이 아니었던 것으로 보고 계산했어요.");
  return {
    one: verdict, holdYears: years, liveYears, exempt, high: highGain === null ? null : { limit, gain: highGain }, sale, acquisition, otherExpense, usedActualExpense, giftTax, carry: null, gain, ltdName, ltdBasis, ltdRate, ltd, ltdCapped, income, basic, taxBase,
    candidates: all.map((x) => ({ label: x.label, tax: Number(x.value / BigInt(100)) })),
    rateLabel: best.label, tax, penalty, localTax, localPenalty, total: tax + penalty + localTax + localPenalty, steps, cautions,
  };
}
