/**
 * 다주택 중과 판정 (소득세법 제104조 제7항·제8항, 시행령 제167조의3·제167조의4·제167조의10·제167조의11)
 *
 * 2017.1.1. 이후 양도를 판정해요. 2018.3.31.까지는 지정지역 3주택 이상(제104조 제4항 제1호·제2호), 그 뒤는 조정대상지역(제7항)이에요.
 * 배제 사유가 언제 양도분부터 있었는지는 multiHomeRules.ts 의 MULTI_HOME_PERIODS 에 있어요.
 * 파는 집 한 채와 세대가 가진 나머지 주택·입주권·분양권을 받아, 기본세율에 더할 %p 와 장기보유특별공제 배제 여부를 돌려줘요.
 * 화면과 무관한 순수 함수예요. 세액 계산은 하지 않아요.
 *
 * 부르는 쪽이 지킬 것
 * - 집 목록은 양도일 현재 세대 전체 것이에요. 같은 날 여러 채를 팔면 납세자가 고른 순서로 앞서 판 집을 빼고 넣어요(제167조의3 제6항).
 * - 다가구주택은 구획마다 한 채로 나눠 넣고, 통째로 팔며 한 채로 보기를 골랐으면 한 채로 넣어요(같은 조 제2항 제1호).
 * - 공동상속주택은 상속개시일 기준 최대지분자의 것이에요. 나머지 상속인은 minorShare 로 표시해요. 나중에 산 지분에는 쓰지 않아요
 *   (사전-2020-법규재산-0566). 한집에 사는 상속인끼리 나눴으면 세대 지분을 합쳐서 봐요(사전-2021-법규재산-1706).
 * - 부동산매매업자의 재고주택, 딸린 토지만 세대원이 가진 집도 넣어요(같은 조 제2항 제3호, 수원지법 2023구합60842).
 * - 생활숙박시설 분양권은 넣지 않아요(서면-2021-법규재산-5635). 분양권 취득일은 분양계약일이에요(대법원 2024두54560).
 * - 관리처분계획 등의 인가로 입주권이 된 집은 house 가 아니라 right 로 넣어요. 입주권·분양권을 파는 것은 중과 대상이 아니에요.
 * - 장기임대주택 요건은 longTermRental.ts 의 판정 결과를 met 로 넘겨요.
 */
import { CRISIS_ACQUISITION, EXCLUSION_GRACE as G, MULTI_HOME as M, MULTI_HOME_PERIODS as P, NEW_HOME, periodOn } from "../../data/tax-tables/multiHomeRules.ts";
import { ADJUSTED_AREA_PRESALE_RIGHT as PRESALE50, SURCHARGE_EXCLUSION, surchargeReliefOn, surchargeRuleOn } from "../../data/tax-tables/transferSurcharge.ts";
import { holdingPeriod } from "../realty/transferRates.ts";
import { addMonths, fmtDate } from "./winWinRental.ts";

/** 중과에서 빠지는 사유가 있는 집. met 는 기간(임대 5년 등) 요건까지 갖췄는지 */
export type HomeTag =
  /** 제167조의3 제1항 제2호 장기임대주택 */
  | { type: "rental"; met?: boolean }
  /** 제3호 조특법 제97조·제97조의2·제98조 감면 임대주택(5년 이상 임대한 국민주택) */
  | { type: "legacyRental"; met?: boolean }
  /** 제4호 종업원에게 10년 이상 무상 제공한 사원용 주택 */
  | { type: "employee"; met?: boolean }
  /** 제5호 조특법 제77조·제98조의2·제98조의3·제98조의5~제98조의8·제99조·제99조의2·제99조의3 감면주택(제77조의2 대토보상은 아님).
   * art 는 2021.2.16.까지 양도할 때만 필요해요: 77=제77조, 99=제99조·제99조의3, other=그 밖 */
  | { type: "reduced"; art?: "77" | "99" | "other" }
  /** 제6호 국가유산주택 */
  | { type: "heritage" }
  /** 제7호 제155조 제2항에 해당하는 상속주택. on 은 상속개시일 */
  | { type: "inherited"; on: string }
  /** 제8호 저당권 실행·채권변제로 취득한 주택. on 은 취득일 */
  | { type: "foreclosure"; on: string }
  /** 제8호의2 어린이집. ended 는 그만둔 날, family 는 가정어린이집인지(2022.2.14.까지 양도할 때만 필요) */
  | { type: "daycare"; met?: boolean; ended?: string; family?: boolean }
  /** 제167조의10 제1항 제3호 취학·근무·요양으로 산 3억원 이하 주택. met 는 1년 이상 거주, resolved 는 사유가 해소된 날 */
  | { type: "study"; met?: boolean; resolved?: string }
  /** 제167조의10 제1항 제4호 제155조 제8항의 수도권 밖 주택 */
  | { type: "outsideCapital" }
  /** 제167조의10 제1항 제7호 소유권 소송 중이거나 소송으로 취득한 주택. judged 는 확정판결일 */
  | { type: "lawsuit"; judged?: string };

export interface Holding {
  kind: "house" | "right" | "presale";
  /** 가액 3억원 이하이면 수에서 빼는 지역인지(multiHomeRules 의 isLocalZone) */
  local?: boolean;
  /** 양도 당시 기준시가. 입주권은 종전 주택 가격, 분양권은 공급계약서의 공급가격(선택품목 제외) */
  price?: number;
  acquired?: string;
  /** 배우자나 배우자 쪽 세대원 것(혼인 5년 규정) */
  spouse?: boolean;
  /** 동거봉양으로 합친 상대방 세대 것(2023.2.27.까지 양도할 때만 필요) */
  elder?: boolean;
  /** 공동상속 소수지분 */
  minorShare?: boolean;
  /** 제167조의3 제1항 제12호 새 주택(judgeNewHome 결과) */
  newHome?: boolean;
  /** 2005.12.31. 이전에 관리처분계획이 인가된 입주권을 그때 이미 가지고 있던 경우(법률 제7837호 부칙 제12조) */
  oldRight?: boolean;
  /** 자율주택정비·가로주택정비·소규모재개발사업의 입주권(2022.1.1. 이후 취득한 것부터 입주권으로 세요) */
  smallProjectRight?: boolean;
  tag?: HomeTag;
}

export interface MultiHomeInput {
  sold: string;
  /** 신고일(예정신고 또는 확정신고) */
  filed?: string;
  /** 양도일 현재 조정대상지역인지(2018.4.1. 이후 양도) */
  adjusted?: boolean;
  /** 양도일 현재 지정지역(투기지역, designatedAreas.ts)인지(2018.3.31.까지 양도) */
  designated?: boolean;
  /** 지금 지정의 공고일(주택법) */
  noticeOn?: string;
  /** 매매계약일과 계약금을 모두 받은 날 */
  contracted?: string;
  depositOn?: string;
  /** 토지거래허가 대상 여부, 허가 신청일, 허가를 받았는지 */
  permitArea?: boolean;
  permitApplied?: string;
  permitted?: boolean;
  /** 한시 배제 나목4) 표의 지역(multiHomeRules 의 isGraceListed) */
  graceListed?: boolean;
  /** 보유기간 기산일(제95조 제4항). 재건축·재개발 조합원의 새 집은 기존 집 취득일, 상속은 상속개시일, 이월과세는 증여자 취득일 */
  home: Holding & {
    acquired: string;
    /** 오피스텔 등을 나중에 주택으로 쓰기 시작한 날. 10년 보유는 이날부터 세요(사전-2020-법령해석재산-0434) */
    houseFrom?: string;
    /** 단기 세율용 기산일이 다르면(상속은 피상속인 취득일, 제104조 제2항) */
    rateFrom?: string;
    /** 이월과세(제97조의2)로 증여받은 날 */
    giftedOn?: string;
    /** 정비구역·소규모주택정비 사업시행구역 안(주거환경개선사업 시행자에게 팔면 false) */
    redevZone?: boolean;
    /** 2018.3.31.까지 양도: 시행규칙 제82조 제1항의 소형주택인지 */
    oldSmall?: boolean;
  };
  others: Holding[];
  /** 제155조·제156조의2·제156조의3·조특법으로 1세대 1주택이 되고 비과세 요건을 모두 갖춘 경우(고가주택 포함) */
  oneHome?: boolean;
  /**
   * oneHome 이 어느 특례 때문인지(2023.2.27.까지 양도할 때 필요). temp=일시적 2주택, elders=동거봉양, marriage=혼인,
   * inherited=상속주택, rental=장기임대+거주주택, right=입주권·분양권(제156조의2 제3항~제5항, 제156조의3 제2항·제3항), other=그 밖
   */
  oneHomeBy?: "temp" | "elders" | "marriage" | "inherited" | "rental" | "right" | "other";
  /** 새집을 산 지 3년이 지났지만 제155조 제18항의 사유(경매·공매·수용 등)에 해당하는지 */
  tempExtended?: boolean;
  /** 60세 이상 직계존속을 동거봉양하려고 세대를 합친 날 */
  eldersMergedOn?: string;
  marriedOn?: string;
  /** 혼인 뒤 처음 새로 취득한 날. 지금 안 가진 것도 넣어요 */
  boughtAfterMarriage?: string;
}

export interface Ground {
  ref: string;
  text: string;
}

export interface MultiHomeResult {
  /** apply=중과, none=중과 아님, check=입력이 모자라 중과로 계산(checks에 고를 칸), old=2017.1.1. 전 양도라 판정 안 함 */
  verdict: "apply" | "none" | "check" | "old";
  /** 제104조 제7항의 호. 2018.3.31.까지 양도는 제4항 제1호를 3, 제2호를 4로 나타내요 */
  item: 1 | 2 | 3 | 4 | null;
  /** 기본세율에 더할 %p(완화·취득시기 특례 반영). check 이면 모자란 입력이 불리할 때 값 */
  plus: number;
  /** 완화 전 %p */
  basePlus: number;
  /** 한시 완화를 적용했는지(제104조 제8항, 부칙 제14조). 대상 주택은 시행령 공포 전이라 정부안 기준 */
  relief: boolean;
  /** 2027.1.1. 이후 신고하면 달라지는 %p. 해당 없으면 null */
  plusIfFiled2027: number | null;
  /** 장기보유특별공제(2028년부터 장기거주 소득공제) 배제. 2018.4.1. 이후 양도만 */
  ltdExcluded: boolean;
  /** 보유 2년 미만(2021.5.31.까지 양도는 1년 미만)이라 단기 세율로 계산한 세액과 비교 */
  compareShortTerm: boolean;
  /** 2009.3.16.~2012.12.31. 취득이라 기본세율 */
  crisis: boolean;
  /** 중과 판정에 쓴 수 */
  count: { houses: number; rights: number };
  grounds: Ground[];
  /** 모자란 입력. 채우면 판정이 정해진다 */
  checks: string[];
  /** 해석이 갈리는 곳. 조문 문언이나 국세청 회신대로 중과로 판정하고 반대 견해를 적는다. 있으면 중과가 아닐 때 세액도 함께 보인다 */
  disputes: string[];
  notes: string[];
}

const addYears = (d: string, n: number) => addMonths(d, n * 12);
const by = (d: string, until: string) => d <= until;

/** 시행령에서 주택·입주권·분양권을 수에서 빼는 이유. 없으면 null */
function notCounted(h: Holding, sold: string): string | null {
  if (h.minorShare) return "공동상속 소수지분";
  if (h.kind === "presale" && (sold < M.presaleFrom || (h.acquired && h.acquired < M.presaleFrom))) return "2020년까지 취득한 분양권";
  if (h.kind === "right" && h.smallProjectRight && (sold < M.smallProjectRightFrom || (h.acquired && h.acquired < M.smallProjectRightFrom))) return "2021년까지 취득한 소규모 정비사업 입주권";
  if (h.kind === "right" && h.oldRight) return "2005년까지 인가된 입주권";
  if (isLocalCheap(h)) return "지방 3억원 이하";
  if (h.newHome && periodOn("newHome", sold)) return "주택 수에서 빼는 새 주택";
  return null;
}

const isLocalCheap = (h: Holding) => h.local === true && h.price !== undefined && h.price <= M.localPriceMax;

const TAG_TEXT: Record<HomeTag["type"], { no: string; text: string }> = {
  rental: { no: "2", text: "장기임대주택" },
  legacyRental: { no: "3", text: "감면대상 장기임대주택" },
  employee: { no: "4", text: "장기사원용주택" },
  reduced: { no: "5", text: "조특법 감면주택" },
  heritage: { no: "6", text: "국가유산주택" },
  inherited: { no: "7", text: "상속 5년 이내 주택" },
  foreclosure: { no: "8", text: "저당권 실행·대물변제 3년 이내 주택" },
  daycare: { no: "8의2", text: "장기어린이집" },
  study: { no: "3", text: "취학·근무·요양 주택" },
  outsideCapital: { no: "4", text: "수도권 밖 부득이한 사유 주택" },
  lawsuit: { no: "7", text: "소유권 소송 주택" },
};

/** 제167조의3 제1항 제2호~제8호의2(모든 조가 함께 쓴다)인지, 2주택 쪽에만 있는 사유인지 */
const isCommonTag = (t: HomeTag) => t.type !== "study" && t.type !== "outsideCapital" && t.type !== "lawsuit";

/**
 * 사유가 양도일에 살아 있는지. true·false, 모르면 null.
 * own=파는 집 자신. 다른 집이면 임대·무상제공·사용 기간을 채우기 전이라도 갖춘 것으로 본다(제167조의3 제4항).
 */
function tagOn(t: HomeTag, sold: string, own: boolean): boolean | null {
  const met = (v?: boolean) => (own ? (v ?? null) : true);
  switch (t.type) {
    case "rental":
    case "legacyRental":
    case "employee":
      return met(t.met);
    case "daycare":
      if (t.ended && !by(sold, addMonths(t.ended, M.daycareMonths))) return false;
      if (!periodOn("daycareAll", sold) && !t.family) return t.family === false || met(t.met) === false ? false : null;
      return met(t.met);
    case "reduced":
      if (periodOn("reduced77", sold) || t.art === "99") return true;
      return t.art === undefined ? null : t.art === "other" && periodOn("adjusted", sold);
    case "heritage":
    case "outsideCapital":
      return true;
    case "inherited":
      return by(sold, addYears(t.on, M.inheritYears));
    case "foreclosure":
      return by(sold, addYears(t.on, M.foreclosureYears));
    case "study":
      return t.resolved && !by(sold, addYears(t.resolved, M.studyYears)) ? false : (t.met ?? null);
    case "lawsuit":
      return t.judged ? by(sold, addYears(t.judged, M.lawsuitYears)) : true;
  }
}

/** 옛 양도일이라 태그만으로 정할 수 없을 때 물어볼 말 */
function tagAsk(t: HomeTag, sold: string): string | null {
  if (t.type === "reduced") return `${fmtDate(sold)}에 판 집은 어느 감면 조문인지에 따라 달라져요(조특법 제77조는 2021.2.17. 이후 양도분부터${periodOn("adjusted", sold) ? "" : ", 2018.3.31.까지는 제99조·제99조의3만"}).`;
  if (t.type === "daycare" && !periodOn("daycareAll", sold) && t.family === undefined) return "2022.2.14.까지 판 경우에는 가정어린이집만 인정해요. 가정어린이집인지 골라 주세요.";
  return null;
}

/** 제12호의2 한시 배제: 보유 2년 이상 + 가·나·다목 */
function graceGround(i: MultiHomeInput, holdYears: number): string | null {
  if (holdYears < SURCHARGE_EXCLUSION.minHoldYears || i.sold < SURCHARGE_EXCLUSION.from) return null;
  if (i.sold <= SURCHARGE_EXCLUSION.to) return `${fmtDate(SURCHARGE_EXCLUSION.to)}까지 판 집`;
  if (!i.contracted || !i.depositOn) return null;
  const until = addMonths(i.contracted, i.graceListed ? G.monthsListed : G.months);
  if (i.permitArea) {
    if (!i.permitApplied || i.permitApplied > G.by || !i.permitted) return null;
    const limit = i.contracted > G.by ? (i.graceListed ? G.lateContractUntilListed : G.lateContractUntil) : until;
    return by(i.sold, limit) ? `${fmtDate(G.by)}까지 토지거래허가를 신청하고 ${fmtDate(limit)}까지 판 집` : null;
  }
  if (i.permitArea === undefined || i.contracted > G.by || i.depositOn > G.by) return null;
  return by(i.sold, until) ? `${fmtDate(G.by)}까지 계약하고 ${fmtDate(until)}까지 판 집` : null;
}

const NO: Record<1 | 2 | 3 | 4, { art: string; common: string; notice: string; newHome: string; grace: string; hold10: string; oneHome: string; only: string | null; small: string | null; local: string }> = {
  1: { art: "제167조의10 제1항", common: "2", notice: "11", newHome: "12", grace: "12의2", hold10: "12", oneHome: "15", only: "10", small: "9", local: "1" },
  2: { art: "제167조의11 제1항", common: "2", notice: "10", newHome: "11", grace: "12", hold10: "11", oneHome: "13", only: null, small: "9", local: "3" },
  3: { art: "제167조의3 제1항", common: "", notice: "11", newHome: "12", grace: "12의2", hold10: "12", oneHome: "13", only: "10", small: null, local: "1" },
  4: { art: "제167조의4 제3항", common: "2", notice: "5", newHome: "6", grace: "6의2", hold10: "6", oneHome: "7", only: "4", small: null, local: "1" },
};
/** 2주택 쪽에만 있는 사유의 호 번호 */
const PAIR_NO = { study: { 1: "3", 2: "4" }, outsideCapital: { 1: "4", 2: "5" }, lawsuit: { 1: "7", 2: "8" } } as const;

/** 제15호(제167조의11은 제13호)로 합쳐지기 전, 특례마다 따로 있던 호. [2주택, 1주택+권리] */
const OLD_PAIR_NO = { temp: ["8", "1"], right: [null, "1"], elders: ["5", "6"], marriage: ["6", "7"], inherited: ["13", null], rental: ["14", null], other: [null, null] } as const;

/** 2023.2.27.까지 양도하는 2주택·1주택+권리의 합가·혼인·일시적 2주택. 호 번호, 확인할 말, 해당 없음 */
function oldPairGround(i: MultiHomeInput, item: 1 | 2, only: Holding | undefined): { no?: string; text?: string; check?: string; dispute?: string }[] {
  const { sold, home } = i;
  const out: { no?: string; text?: string; check?: string; dispute?: string }[] = [];
  // 수에서는 빠지지만 실제로 더 가진 집(2주택은 주택, 1주택+권리는 권리까지)
  const extra = i.others.some((h) => h !== only && (h.kind === "house" || (item === 2 && h.kind === "right")));
  const add = (by: keyof typeof OLD_PAIR_NO, text: string) => {
    const no = OLD_PAIR_NO[by][item - 1];
    if (!no) return;
    if (!extra) out.push({ no, text });
    else out.push({ dispute: `${text}. 다만 수에서 빠지는 집을 더 가지고 있어, 국세청 회신(서면-2018-부동산-1836)대로 중과로 계산했어요. 수원지방법원은 중과하지 않는다고 봤어요(2021구단14237).` });
  };
  const by1 = i.oneHome ? i.oneHomeBy : undefined;
  if (only && item === 1) {
    if (only.acquired && home.acquired < only.acquired && (by(sold, addYears(only.acquired, M.tempYears)) || i.tempExtended)) add("temp", "새집을 산 날부터 3년 안에 먼저 살던 집을 팔아요");
    else if (!only.acquired && by1 === "temp") add("temp", "일시적 2주택이에요");
    else if (!only.acquired && !by1) out.push({ check: "다른 집을 이 집보다 나중에 샀고 3년이 안 지났으면 중과하지 않아요. 다른 집의 취득일을 넣어 주세요." });
  }
  if (by1 === "right" || (by1 === "temp" && item === 2)) add("right", "입주권·분양권 특례로 1세대 1주택이 되는 집이에요");
  const joined = (what: "elders" | "marriage", on: string | undefined, theirs: boolean | undefined, years: number, text: string) => {
    if (!on) {
      if (by1 === what) add(what, text);
      return;
    }
    if (!only || !theirs || !by(sold, addYears(on, years)) || home.acquired > on) return;
    if (!only.acquired) out.push({ check: "합치기 전부터 가지고 있던 것이면 중과하지 않아요. 취득일을 넣어 주세요." });
    else if (only.acquired <= on) add(what, text);
  };
  joined("elders", i.eldersMergedOn, only?.elder, M.eldersYears, "동거봉양으로 합친 날부터 10년 안에 팔아요");
  joined("marriage", i.marriedOn, only?.spouse, M.marriageYears, "혼인한 날부터 5년 안에 팔아요");
  if (periodOn("oldPairHome", sold)) {
    if (by1 === "inherited") add("inherited", "상속주택과 함께 가진 일반주택이고 비과세 요건을 모두 갖췄어요");
    if (by1 === "rental") add("rental", "장기임대주택과 함께 가진 거주주택이고 비과세 요건을 모두 갖췄어요");
  }
  if (i.oneHome && !by1 && !out.length) out.push({ check: "2023.2.27.까지 판 2주택은 어느 특례로 1세대 1주택이 되는지에 따라 중과 여부가 달라져요. 특례를 골라 주세요." });
  return out;
}

export function judgeMultiHome(i: MultiHomeInput): MultiHomeResult {
  const { sold, home } = i;
  const all: Holding[] = [home, ...i.others];
  const grounds: Ground[] = [];
  const checks: string[] = [];
  const disputes: string[] = [];
  const notes: string[] = [];
  const result = (verdict: MultiHomeResult["verdict"], more: Partial<MultiHomeResult> = {}): MultiHomeResult => ({
    verdict, item: null, plus: 0, basePlus: 0, relief: false, plusIfFiled2027: null, ltdExcluded: false, compareShortTerm: false, crisis: false,
    count: { houses, rights }, grounds, checks, disputes, notes, ...more,
  });

  const counted = all.filter((h) => !notCounted(h, sold));
  let houses = counted.filter((h) => h.kind === "house").length;
  let rights = counted.length - houses;
  if (sold < P.first.from) return result("old");
  /** 2018.4.1. 이후 조정대상지역 중과(제7항). 그 전은 지정지역 3주택 이상(제4항) */
  const era = periodOn("adjusted", sold);
  const law = era ? "소득세법 제104조 제7항" : "소득세법 제104조 제4항";
  const area = era ? "조정대상지역" : "지정지역";
  const inArea = era ? i.adjusted : i.designated;

  if (home.kind !== "house") {
    grounds.push({ ref: law, text: `다주택 중과는 주택을 팔 때만 있어요. ${home.kind === "right" ? "입주권" : "분양권"}을 팔 때는 제1항의 세율로 계산해요` });
    if (home.kind === "presale" && PRESALE50.from <= sold && sold <= PRESALE50.to && i.adjusted !== false)
      notes.push(`조정대상지역 분양권은 ${fmtDate(PRESALE50.to)}까지 판 경우 ${PRESALE50.rate}% 세율이 따로 있어요(당시 제104조 제1항 제4호). 무주택 세대이거나 공고 전에 계약한 경우는 빠져요.`);
    return result("none");
  }
  if (inArea === false) {
    grounds.push({ ref: law, text: `파는 날 ${area}이 아니에요` });
    return result("none");
  }
  if (home.minorShare) {
    grounds.push({ ref: "제167조의3 제2항 제2호", text: "공동상속 소수지분은 내 주택으로 보지 않아요(사전-2020-법규재산-0566)" });
    return result("none");
  }

  // 파는 집이 수에서 빠지는 집이면 뒤에서 다시 배제 사유로 잡힌다. 어느 호인지 정하려고 파는 집은 넣고 센다
  const base = notCounted(home, sold) ? [home, ...counted] : counted;
  const classify = (hs: Holding[]): 1 | 2 | 3 | 4 | null => {
    const h = hs.filter((x) => x.kind === "house").length;
    const r = hs.length - h;
    if (r > 0 && h + r >= 3) return 4;
    if (h >= 3) return 3;
    return h === 2 ? 1 : r === 1 ? 2 : null;
  };
  let item = classify(base);
  if (!era && item && item < 3) {
    grounds.push({ ref: law, text: "2018.3.31.까지는 3주택 이상(주택과 입주권 합 3 이상)만 중과해요" });
    return result("none");
  }
  if (!item) {
    grounds.push({ ref: law, text: "중과에 넣는 주택·입주권·분양권이 이 집뿐이에요" });
    return result("none");
  }

  // 혼인 5년: 합이 3 이상일 때만 배우자 쪽 것을 뺀다(제167조의3 제9항, 제167조의4 제5항)
  let married = false;
  const spouses = base.filter((h) => h.spouse && h !== home);
  if (item >= 3 && i.marriedOn && spouses.length && by(sold, addYears(i.marriedOn, M.marriageYears))) {
    const bought = [i.boughtAfterMarriage, ...all.map((h) => h.acquired)].some((d) => d && d > i.marriedOn! && d <= sold);
    const ref = item === 3 ? "제167조의3 제9항" : "제167조의4 제5항";
    if (bought) notes.push("혼인한 뒤 새로 취득한 것이 있어 배우자 집을 빼는 규정은 쓸 수 없어요.");
    else {
      const left = base.filter((h) => !spouses.includes(h));
      const next = classify(left);
      if (!next) {
        grounds.push({ ref, text: "혼인한 날부터 5년 안이라 배우자와 배우자 세대원의 집을 빼고 세어요(기획재정부 재산세제과-1400)" });
        houses = left.filter((h) => h.kind === "house").length;
        rights = left.length - houses;
        return result("none");
      }
      if (next < 3) {
        married = true;
        if (!era) {
          grounds.push({ ref, text: "혼인한 날부터 5년 안이라 배우자와 배우자 세대원의 집을 빼면 3주택이 안 돼요" });
          houses = left.filter((h) => h.kind === "house").length;
          rights = left.length - houses;
          return result("none");
        }
        disputes.push(`혼인 5년 규정(시행령 ${ref})으로 배우자 집을 빼도 ${next === 1 ? "2채가" : "집 한 채와 권리 1개가"} 남아, ${next === 1 ? "2주택" : "1주택+권리"} 중과로 계산했어요. ${next === 1 ? "2주택을 정한 시행령 제167조의10 제2항" : "1주택+권리를 정한 시행령 제167조의11 제3항"}은 혼인 5년 규정을 끌어 쓰지 않아요. 이 규정이 중과 자체를 빼 주는 것으로 보면 중과하지 않아요.`);
      }
      item = next;
      houses = left.filter((h) => h.kind === "house").length;
      rights = left.length - houses;
    }
  }

  const no = NO[item];
  const pair = item <= 2;
  const put = (n: string, text: string) => grounds.push({ ref: `${no.art} 제${n}호`.replace(/제(\d+)의(\d+)호$/, "제$1호의$2"), text });
  const hold = holdingPeriod(home.acquired, sold)?.years ?? 0;
  const rateHold = home.rateFrom ? (holdingPeriod(home.rateFrom, sold)?.years ?? 0) : hold;

  // 1) 파는 집 자신의 배제 사유
  if (isLocalCheap(home)) put(no.local, "지방에 있는 기준시가 3억원 이하 주택이에요");
  else if (home.local && home.price === undefined) checks.push("파는 집의 기준시가가 3억원 이하이면 중과하지 않아요. 기준시가를 넣어 주세요.");
  if (home.newHome && periodOn("newHome", sold)) put(no.newHome, "주택 수에서 빼는 새 주택이에요");
  if (home.tag) {
    const t = home.tag;
    const common = isCommonTag(t);
    const on = common || pair ? tagOn(t, sold, true) : false;
    const n = common ? no.common || TAG_TEXT[t.type].no : PAIR_NO[t.type as keyof typeof PAIR_NO][item as 1 | 2];
    if (on) put(n, `${TAG_TEXT[t.type].text}이에요`);
    else if (on === null) checks.push(tagAsk(t, sold) ?? `${TAG_TEXT[t.type].text}의 기간 요건을 채웠는지에 따라 달라져요. 채웠으면 중과하지 않아요.`);
  }
  if (no.small && home.price !== undefined && home.price <= M.smallPriceMax) {
    if (home.redevZone === false) put(no.small, "기준시가 1억원 이하 주택이에요");
    else if (home.redevZone === undefined) checks.push("기준시가 1억원 이하라 정비구역·사업시행구역 밖이면 중과하지 않아요.");
  }

  if (!era) {
    const text = "2003년까지 취득한 대지 120㎡·연면적 60㎡·기준시가 4천만원 이하 소형주택이에요(시행규칙 제82조 제1항)";
    if (home.oldSmall) put(item === 3 ? "9" : "3", text);
    else if (home.oldSmall === undefined && home.acquired <= M.oldSmall.acquiredTo && (home.price === undefined || home.price <= M.oldSmall.price)) checks.push(`${text.replace("이에요", "이면 중과하지 않아요")}.`);
  }

  // 2) 계약·기한·비과세
  if (periodOn("notice", sold) && i.noticeOn && i.contracted && i.depositOn && i.contracted <= i.noticeOn && i.depositOn <= i.noticeOn) put(no.notice, "조정대상지역 공고일까지 계약하고 계약금을 받았어요");
  const grace = graceGround(i, hold);
  if (grace) put(no.grace, `2년 이상 보유하고 ${grace}이에요`);
  else if (hold >= 2 && i.sold > G.by && i.contracted && i.permitArea === undefined && i.sold <= G.lateContractUntilListed)
    checks.push("토지거래허가 대상인지에 따라 한시 배제 여부가 달라져요.");
  if (periodOn("hold10", sold)) {
    const from = home.houseFrom && home.houseFrom > home.acquired ? home.houseFrom : home.acquired;
    if ((holdingPeriod(from, sold)?.years ?? 0) >= M.hold10Years) put(no.hold10, "10년 이상 보유하고 2020.6.30.까지 판 집이에요");
  }
  // 제167조의4 제3항 제7호는 2021.2.17. 시행됐지만 부칙(제31442호 제10조 제2항)이 2021.1.1. 이후 양도분부터 적용한다고 정했다
  if (i.oneHome && (periodOn(pair ? "oneHomePair" : "oneHomeMany", sold) || (item === 4 && sold >= M.presaleFrom))) put(no.oneHome, "특례로 1세대 1주택이 되고 비과세 요건을 모두 갖췄어요");
  if (pair && periodOn("oldPair", sold)) {
    const others = base.filter((h) => h !== home && !(married && h.spouse));
    for (const g of oldPairGround(i, item as 1 | 2, others[0])) {
      if (g.no) put(g.no, g.text!);
      else if (g.dispute) disputes.push(g.dispute);
      else checks.push(g.check!);
    }
  }

  // 3) 빠지는 집을 빼면 이 집 한 채만 남는지
  if (no.only) {
    const mine = all.filter((h) => h.kind === "house" && !h.minorShare);
    const listed = (h: Holding) => isLocalCheap(h) || (!!h.tag && (isCommonTag(h.tag) || item === 1) && tagOn(h.tag, sold, false) === true);
    const rest = mine.filter((h) => h !== home && !listed(h));
    if (!rest.length) {
      put(no.only, item === 4 ? "빠지는 집을 빼면 주택은 이 집 한 채예요" : "빠지는 집을 빼면 이 집 한 채예요");
      if (item === 4 && mine.length === 1) notes.push("입주권·분양권이 2개 이상이어도 주택이 한 채뿐이면 중과에서 빼는 시행령 제167조의4 제3항 제4호 문언에 따랐어요.");
      if (mine.some((h) => h !== home && h.tag && ["rental", "legacyRental", "employee", "daycare"].includes(h.tag.type) && !(h.tag as { met?: boolean }).met))
        notes.push("임대·사용 기간을 채우기 전에 이 집을 팔아도 돼요. 나중에 채우지 못하면 그달 말일부터 2개월 안에 덜 낸 세금을 내야 해요(제167조의3 제5항).");
    } else if (rest.every((h) => h.newHome)) {
      disputes.push(`주택 수에서 빼는 새 주택을 함께 가지고 있어요. 한 채만 남는지 볼 때 빼는 집으로 ${no.art} 제${no.only}호가 새 주택(제${no.newHome}호)을 적지 않아, 문언대로 중과로 계산했어요. 새 주택도 뺀다고 보면 중과하지 않아요.`);
    }
    // 임대주택 등을 빼면 일시적 2주택인 3주택: 배제 규정이 없고 판결이 갈린다
    const next = item === 3 && rest.length === 1 && mine.length > 2 ? rest[0].acquired : undefined;
    if (next && home.acquired < next && by(sold, addYears(next, M.tempYears)))
      notes.push("빠지는 집을 빼면 일시적 2주택이에요. 3주택에는 일시적 2주택을 빼 주는 규정이 없어 중과로 계산했어요(서울고법 2021누70815·2021누75186). 투기 목적 없이 이사하느라 잠시 겹친 특별한 사정을 인정해 중과하지 않은 판결도 있어요(대법원 2010두27806, 서울행정법원 2022구단60137).");
    for (const h of rest) {
      const ask = h.tag && isCommonTag(h.tag) && tagOn(h.tag, sold, false) === null ? tagAsk(h.tag, sold) : null;
      if (ask) checks.push(ask);
      if (h.local && h.price === undefined) checks.push("다른 지방 주택의 기준시가가 3억원 이하이면 결과가 달라져요. 기준시가를 넣어 주세요.");
      if (item === 1 && h.tag?.type === "study" && tagOn(h.tag, sold, false) === null) checks.push("취학·근무·요양으로 산 집에서 1년 이상 살았으면 중과하지 않아요.");
    }
  } else if (i.others.some((h) => h.local && h.price === undefined)) checks.push("다른 지방 입주권·분양권의 가액이 3억원 이하이면 결과가 달라져요. 가액을 넣어 주세요.");
  if (item >= 3 && i.others.some((h) => h.kind !== "house" && h.local && h.price === undefined)) checks.push("지방 입주권·분양권의 가액이 3억원 이하이면 결과가 달라져요. 가액을 넣어 주세요.");
  if (sold >= M.presaleFrom && i.others.some((h) => h.kind === "presale" && !h.acquired)) checks.push("분양권은 2021년부터 취득한 것만 세어요. 취득일(분양계약일)을 넣어 주세요.");

  if (grounds.length) return ((checks.length = disputes.length = 0), result("none", { item }));

  // 4) 중과: 세율과 한시 완화
  const kind = pair ? "twoHouses" : "threeHouses";
  const rule = surchargeRuleOn(sold, kind, era ? { adjusted: true } : { designated: true });
  const basePlus = rule?.rate.type === "basicPlus" ? rule.rate.plus : 0;
  if (!era) grounds.push({ ref: `${law} 제${item - 2}호`, text: item === 3 ? "지정지역 1세대 3주택 이상" : "지정지역 주택과 입주권 합이 3 이상" });
  else grounds.push({ ref: `${law} 제${item}호`, text: item === 1 ? "조정대상지역 1세대 2주택" : item === 2 ? "조정대상지역 1주택 + 입주권·분양권 1개" : item === 3 ? "조정대상지역 1세대 3주택 이상" : "조정대상지역 주택과 입주권·분양권 합이 3 이상" });
  const inCrisis = (d: string) => CRISIS_ACQUISITION.from <= d && d <= CRISIS_ACQUISITION.to;
  const crisis = inCrisis(home.acquired);
  let plus = basePlus;
  let relief = false;
  let plusIfFiled2027: number | null = null;
  if (crisis && !era) {
    disputes.push("2009.3.16.~2012.12.31.에 취득한 집의 기본세율 특례(법률 제9270호 부칙 제14조 제1항)는 제104조 제1항의 세율만 적고 제4항은 적지 않아, 지정지역 10%p를 더해 계산했어요. 10%p도 빠진다고 보면 기본세율이에요.");
  } else if (crisis) {
    plus = 0;
    grounds.push({ ref: CRISIS_ACQUISITION.source, text: "2009.3.16.~2012.12.31.에 취득한 집이라 기본세율이에요. 장기보유특별공제는 받지 못해요" });
    notes.push("이 기간에 취득한 지분에만 적용돼요. 다른 때 취득한 지분이 있으면 나눠서 계산해요(서면-2026-부동산-1543).");
  } else {
    const r = surchargeReliefOn(sold, hold);
    if (r) {
      if (!r.filedFrom || (i.filed && i.filed >= r.filedFrom)) {
        relief = true;
        plus = r.plus[kind];
        grounds.push({ ref: r.source, text: `한시 완화로 ${basePlus}%p 대신 ${plus}%p를 더해요` });
        notes.push("완화 대상 주택은 시행령으로 정해요. 재정경제부 2026년 세제개편안(2년 이상 보유한 조정대상지역 주택)에 따라 계산했고, 시행령이 공포되면 달라질 수 있어요.");
      } else {
        plusIfFiled2027 = r.plus[kind];
        notes.push(`${fmtDate(r.filedFrom)} 이후 신고하면 ${basePlus}%p 대신 ${plusIfFiled2027}%p가 적용될 수 있어요(법률 제22151호 부칙 제14조 제2항). 대상 주택은 시행령으로 정해요.`);
      }
    }
  }
  if (home.giftedOn && inCrisis(home.giftedOn) !== crisis) notes.push(`이월과세 주택이라 2009.3.16.~2012.12.31. 취득인지를 증여자 취득일(${fmtDate(home.acquired)})로 봤어요. 증여받은 날(${fmtDate(home.giftedOn)})로 보면 ${crisis ? "중과세율이에요" : "기본세율이에요"}.`);
  if (inArea === undefined) checks.push(`파는 날 ${area}이었는지 골라 주세요. 아니었으면 중과하지 않아요.`);
  return result(checks.length ? "check" : "apply", { item, plus, basePlus, relief, plusIfFiled2027, ltdExcluded: era, compareShortTerm: rateHold < (periodOn("shortUnder2", sold) ? 2 : 1), crisis });
}

/** 제167조의3 제1항 제12호(주택 수에서 빼는 새 주택) */
export interface NewHomeInput {
  /** small=소형 신축, unsold=준공 후 미분양, decline=인구감소지역, watch=인구감소관심지역 */
  type: keyof typeof NEW_HOME;
  sold: string;
  acquired: string;
  /** 수도권(서울·인천·경기) */
  capital: boolean;
  /** 광역시(군 지역 제외) */
  metro?: boolean;
  /** 접경지역(접경지역 지원 특별법) */
  border?: boolean;
  /** 전용면적 ㎡ */
  area?: number;
  /** 취득가액(가·나목), 취득일 현재 기준시가(다·라목) */
  price?: number;
  /** 가목: 준공일, 아파트인지(도시형 생활주택 아파트는 false) */
  builtOn?: string;
  apt?: boolean;
  /** 가·나목: 시행규칙 제82조 요건(사업주체 등에게서 처음 산 집, 입주한 적 없음 또는 미분양 확인 날인) */
  ruleMet?: boolean;
  /** 다·라목: 취득 당시 그 지역인지, 먼저 가진 집·입주권·분양권과 같은 시·군·구인지 */
  inArea?: boolean;
  sameDistrict?: boolean;
}

/** 갖췄으면 ok, 어긋난 요건이 있으면 fail, 모르는 요건이 남으면 check */
export function judgeNewHome(i: NewHomeInput): { verdict: "ok" | "fail" | "check"; fails: string[]; missing: string[] } {
  const fails: string[] = [];
  const missing: string[] = [];
  if (!periodOn("newHome", i.sold)) fails.push(`${fmtDate(P.newHome.from)} 이후 양도`);
  const need = (v: boolean | undefined, text: string) => void (v === undefined ? missing.push(text) : v || fails.push(text));
  const max = (v: number | undefined, m: number, text: string) => need(v === undefined ? undefined : v <= m, text);
  const eok = (n: number) => `${n / 100_000_000}억원`;
  if (i.type === "small" || i.type === "unsold") {
    const r = NEW_HOME[i.type];
    need(r.acquiredFrom <= i.acquired && i.acquired <= r.acquiredTo, `${fmtDate(r.acquiredFrom)}~${fmtDate(r.acquiredTo)} 취득`);
    max(i.area, r.area, `전용면적 ${r.area}㎡ 이하`);
    const limit = i.type === "small" ? (i.capital ? NEW_HOME.small.price : NEW_HOME.small.priceOutside) : i.acquired >= NEW_HOME.unsold.priceRaisedFrom ? NEW_HOME.unsold.price : NEW_HOME.unsold.priceBefore;
    max(i.price, limit, `취득가액 ${eok(limit)} 이하`);
    if (i.type === "small") {
      need(i.builtOn === undefined ? undefined : r.acquiredFrom <= i.builtOn && i.builtOn <= r.acquiredTo, `${fmtDate(r.acquiredFrom)}~${fmtDate(r.acquiredTo)} 준공`);
      need(i.apt === undefined ? undefined : !i.apt, "아파트가 아닌 집(도시형 생활주택은 가능)");
    } else need(!i.capital, "수도권 밖");
    need(i.ruleMet, "시행규칙 제82조 요건");
  } else {
    const r = NEW_HOME[i.type];
    need(i.acquired >= r.acquiredFrom, `${fmtDate(r.acquiredFrom)} 이후 취득`);
    if (i.sold < r.soldFrom) missing.push(`${fmtDate(r.soldFrom)} 규정 시행 뒤 양도`);
    need(i.inArea, i.type === "decline" ? "취득 당시 인구감소지역" : "취득 당시 인구감소관심지역");
    if (i.type === "watch") need(!i.capital, "수도권 밖");
    else if (i.capital) need(i.border, "수도권이면 접경지역");
    need(!i.metro, "광역시 밖(군은 가능)");
    need(i.sameDistrict === undefined ? undefined : !i.sameDistrict, "먼저 가진 집과 다른 시·군·구");
    const limit = i.type === "decline" && !i.capital ? NEW_HOME.decline.priceOutside : r.price;
    max(i.price, limit, `취득일 기준시가 ${eok(limit)} 이하`);
  }
  return { verdict: fails.length ? "fail" : missing.length ? "check" : "ok", fails, missing };
}
