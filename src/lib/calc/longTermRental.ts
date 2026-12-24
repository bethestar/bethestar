/**
 * 장기임대주택 판정 — ① 임대주택을 팔 때 다주택 중과 배제 ② 거주주택을 팔 때 1세대 1주택 비과세 특례.
 *
 * 근거(2026-12-22 국가법령정보센터 현행본·연혁본·부칙 확인). 숫자와 날짜는 rentalHousingRules.ts 한 곳에 있다.
 * - 중과 배제: 소득세법 시행령 제167조의3①2호·③·⑪, 2주택은 제167조의10①2호가 그대로 끌어 쓴다.
 * - 거주주택: 같은 영 제155조⑳~㉓.
 * - 말소: 민간임대주택법 제6조①11호(자진)·⑤(자동), 법률 제17482호 부칙 제5조·제7조.
 *
 * 회신으로 정한 처리
 * - 단기 → 장기로 바꾼 집의 마목 기간은 장기로 바꾼 날부터(사전-2026-법규재산-1067), 가목 5년은 단기 임대 시작부터(서면-2020-법규재산-1959).
 * - 임대기간을 채운 뒤 말소하고 팔아도 중과 배제(기재부 재산세제과-536, 서면-2022-법규재산-3076).
 * - 자동 말소 뒤에는 임대·5% 요건을 안 봄(서면-2022-법규재산-0208), 자진 말소 뒤도 같음(서면-2021-법규재산-5655).
 * - 자진 말소가 처리되기 전에 팔면 사목 아님(서면-2021-법규재산-6894).
 * - 말소 뒤 5년: 임대·5%·사업자등록 유지 불요(기재부 재산세제과-151). 2020.8.18. 전에 말소한 집은 대상 아님,
 *   그 전에 의무기간이 끝난 집은 2020.8.18. 말소로 봄(서면-2024-법규재산-2300).
 * - 여러 채면 가장 먼저 말소된 날부터 5년이고, 그 집을 이미 팔았어도 같음(기재부 재산세제과-1308, 서면-2023-법규재산-2340).
 *   그래서 첫 말소 뒤에 산 집은 특례를 못 받는 것으로 본다(해석). 직권 말소나 의무기간 절반을 못 채운 자진 말소는
 *   제155조㉓의 말소가 아니라 첫 말소에 넣지 않는다(서면-2023-법규재산-1863, 서면-2024-법규재산-3773).
 * - 폐지유형을 다 팔고 그 밖의 임대주택만 남으면 5년 제한 없음(기재부 재산세제과-1420).
 */
import { DUTY, OLD_BUILD, RENTAL_CLAUSES, RENTAL_DATES as R, clausePrice, clauseYears, shortDutyYears, type RentalClause, type RentalClauseRule } from "../../data/tax-tables/rentalHousingRules.ts";
import { addMonths, fmtDate } from "./winWinRental.ts";

/** 거주주택 특례·조특법 혜택: 이보다 앞선 양도는 옛 요건(평생 한 번 등)이라 판정하지 않는다 */
export const SOLD_FROM = "2025-02-28";
/** 중과 배제는 이 양도일부터 판정한다. 2018.3.31.까지는 가목·다목뿐이고 등록 기한이 없었다 */
export const SURCHARGE_SOLD_FROM = "2017-01-01";

export type RentalKind = "short4" | "long" | "short6";
export type RentalState = "active" | "auto" | "self" | "ended";
export type YesNo = "yes" | "no" | "";

export interface RentalInput {
  supply: "buy" | "build";
  /** 아파트(도시형 생활주택 제외) */
  apt: boolean;
  /** 수도권 */
  capital: boolean;
  kind: RentalKind;
  /** 임대사업자 등록(신청)일 */
  applied: string;
  /** 세무서 사업자등록일 */
  bizReg: string;
  /** 등록 뒤 실제 임대를 시작한 날. 등록 때 이미 임대 중이면 비움 */
  leaseStart: string;
  /** 단기 → 장기 변경 신고일. 없으면 비움 */
  converted: string;
  /** 임대개시일 당시 기준시가(주택+토지) */
  price: number | null;
  /** 취득 당시 기준시가. 2011.10.14. 전 등록한 가·다목만 쓴다 */
  acqPrice?: number | null;
  /** 2005.5.31. 전에 사용승인을 받은 건설임대의 국민주택규모·5호 이상 */
  area85?: boolean;
  fiveUnits?: YesNo;
  /** 건설임대: 2호 이상 / 면적 요건 */
  twoUnits: boolean;
  areaOk: boolean;
  /** 임대료를 5% 넘게(또는 1년 안에 다시) 올린 적 */
  overRaised: boolean;
  /** 취득일. 계약금을 낸 날이 더 빠르면 그날 */
  acquired: string;
  /** 취득할 때 세대가 다른 주택을 갖고 있었는지 */
  hadHome: YesNo;
  /** 취득(계약) 때 조정대상지역이었는지 */
  adjusted: YesNo;
  state: RentalState;
  /** settleState가 이 상태에서 자동 말소로 바꿨는지 */
  settled?: "self" | "active";
  cancelled: string;
  /** 임대주택 양도(예정)일 */
  sold: string;
  /** 거주주택 */
  homeAcquired: string;
  homeLived: YesNo;
  homeSold: string;
  /** 다른 임대주택 가운데 더 먼저 말소된 날. 없으면 비움 */
  firstCancelled: string;
}

/** wait = 입력이 모자람. 해석이 갈리는 요건도 국세청 회신이나 조문대로 ok·fail을 정하고 반대 결론을 detail·notes에 적는다 */
export type ReqStatus = "ok" | "fail" | "wait";
export interface RentalReq {
  key: "reg" | "term" | "price" | "units" | "rent" | "adjusted" | "cancel" | "sale" | "lived" | "homeAcq";
  title: string;
  ref: string;
  status: ReqStatus;
  detail: string;
}
export interface BenefitResult {
  verdict: ReqStatus | "old";
  /** 어느 목으로 봤는지 */
  clause: RentalClause | null;
  clauseLabel: string;
  /** 이 기간 안에 팔면 된다. null = 끝(시작) 없음 */
  from: string | null;
  until: string | null;
  reqs: RentalReq[];
  notes: string[];
}
export interface RentalResult {
  errors: string[];
  surcharge: BenefitResult;
  home: BenefitResult;
}

const max = (...d: string[]) => d.filter(Boolean).sort().at(-1) ?? "";
const won = (n: number) => `${(n / 100_000_000).toLocaleString("ko-KR")}억원`;
const RANK: Record<ReqStatus, number> = { ok: 0, wait: 1, fail: 2 };
const worst = (reqs: RentalReq[]): ReqStatus => reqs.reduce<ReqStatus>((a, r) => (RANK[r.status] > RANK[a] ? r.status : a), "ok");

/** 법률 제17482호 부칙 제5조①의 폐지유형: 옛 4년 단기, 아파트 장기 매입임대 */
export const isAbolished = (i: Pick<RentalInput, "kind" | "supply" | "apt" | "applied" | "converted">) =>
  i.applied < R.cancelFrom && i.kind !== "short6" && ((i.kind === "short4" && !i.converted) || (i.supply === "buy" && i.apt));

/**
 * 임대사업자 등록의 의무기간 시작·햇수·끝(자동 말소일·절반 계산용). 등록일이 없으면 null.
 * sure = 계산법이 법령에 적혀 있는지. 2015.12.29.~2017.9.18.에 장기로 바꾼 집은 기산일 규정이 없어 그 뒤와 같은 방식으로 세고,
 * 이용자가 고른 말소 종류·날짜와 어긋나도 따지지 않는다.
 */
export function dutyOf(i: Pick<RentalInput, "supply" | "kind" | "applied" | "leaseStart" | "converted">): { start: string; years: number; end: string; sure: boolean } | null {
  const first = max(i.applied, i.leaseStart);
  if (!i.applied) return null;
  const out = (start: string, years: number, sure = true) => ({ start, years, end: addMonths(start, years * 12), sure });
  const longYears = (day: string) => (day < DUTY.newLawFrom ? 10 : day < R.cancelFrom ? 8 : 10);
  if (i.kind === "short6") return out(first, 6);
  if (i.kind === "long") return out(first, longYears(i.applied));
  const short = shortDutyYears(i.supply, i.applied);
  if (!i.converted) return out(first, short);
  const years = longYears(i.converted);
  if (i.converted < DUTY.newLawFrom) return out(i.converted < DUTY.halfCreditFrom ? i.converted : halfBack(first, i.converted, 60), years);
  return out(shortBack(first, i.converted, short), years, i.converted >= DUTY.convertRuleFrom);
}

/** 단기 임대 기간의 절반(cap 개월까지)만큼 바꾼 날에서 거슬러 올라간 날 */
export function halfBack(first: string, converted: string, cap: number): string {
  if (converted <= first) return converted;
  const days = Math.floor((Date.parse(converted) - Date.parse(first)) / 86_400_000 / 2);
  return max(new Date(Date.parse(converted) - days * 86_400_000).toISOString().slice(0, 10), addMonths(converted, -cap));
}
/** 단기 의무기간 안에 바꿨으면 처음 임대한 날, 끝난 뒤면 바꾼 날에서 그 의무기간만큼 거슬러 올라간 날 */
const shortBack = (first: string, converted: string, shortYears: number) => (converted < addMonths(first, shortYears * 12) ? first : addMonths(converted, -shortYears * 12));

/** 의무기간이 끝나 법에 따라 자동 말소되는 날(민간임대주택법 제6조⑤, 법률 제17482호 부칙 제7조). 폐지유형이 아니거나 기산일 규정이 없으면 빈 값 */
export function autoCancelOf(i: RentalInput): string {
  const d = isAbolished(i) ? dutyOf(i) : null;
  return d?.sure ? max(d.end, R.cancelFrom) : "";
}

/**
 * 폐지유형은 의무기간이 끝나면 법에 따라 자동 말소되므로, 이용자가 고른 상태가 어긋나면 되묻지 않고 바로잡아 판정한다.
 * - 의무기간이 끝난 뒤의 자진 말소 → 자동 말소(말소일은 넣은 날 그대로)
 * - "등록 중"인데 그 뒤에 파는 집 → 의무기간이 끝난 날 자동 말소
 */
export function settleState(i: RentalInput): RentalInput {
  if (i.state !== "self" && i.state !== "active") return i;
  const auto = autoCancelOf(i);
  if (!auto) return i;
  if (i.state === "self") return i.cancelled >= auto ? { ...i, state: "auto", settled: "self" } : i;
  return max(i.sold, i.homeSold) > auto && !(i.sold && i.sold <= auto) ? { ...i, state: "auto", cancelled: auto, settled: "active" } : i;
}

/** 신고한 유형으로 볼 수 있는 목. 유리한 순서가 아니라 조문 순서 */
function clausesOf(i: RentalInput): RentalClauseRule[] {
  const long = i.kind === "long" || !!i.converted;
  return RENTAL_CLAUSES.filter((c) => {
    if (c.supply !== i.supply) return false;
    if (c.clause === "아" || c.clause === "자") return i.kind === "short6";
    if (i.kind === "short6") return false;
    return c.clause === "마" || c.clause === "바" ? long : true;
  });
}

/** 한 목으로 두 특례에 공통인 요건을 본다 */
function commonReqs(i: RentalInput, c: RentalClauseRule, benefit: "surcharge" | "home") {
  const reqs: RentalReq[] = [];
  const old = c.clause === "가" || c.clause === "다";
  const isLong = c.clause === "마" || c.clause === "바";
  const both = max(i.applied, i.bizReg);
  /** 이 날 양도분부터인 요건을 아직 안 보던 때 판 것인지(중과 배제만 옛 양도일을 판정한다) */
  const before = (from: string) => benefit === "surcharge" && !!i.sold && i.sold < from;

  // 등록
  const reg: RentalReq = { key: "reg", title: "등록", ref: `①2호 ${c.clause}목`, status: "ok", detail: "" };
  if (!i.applied || !i.bizReg) Object.assign(reg, { status: "wait", detail: "임대사업자 등록일과 사업자등록일을 넣어 주세요" });
  else if (old && benefit === "surcharge") {
    reg.detail = both <= c.registeredTo! ? `${fmtDate(both)} 등록 · 기한 ${fmtDate(c.registeredTo!)}` : `${fmtDate(both)}에 등록을 마쳐 기한 ${fmtDate(c.registeredTo!)}을 넘겼어요`;
    if (both >= "2018-03-15" && both <= "2018-04-30") reg.detail += ". 신청한 날이 아니라 등록된 날로 봐요(국세청 서면-2021-법규재산-3280)";
    if (both > c.registeredTo!) reg.status = "fail";
  } else if (old) {
    Object.assign(reg, { ref: "§155⑳" });
    reg.detail = i.applied <= R.homeAppliedTo ? `${fmtDate(i.applied)} 등록 신청 · 기한 ${fmtDate(R.homeAppliedTo)}` : `${fmtDate(R.homeAppliedTo)}까지 등록 신청한 집만 돼요`;
    if (i.applied > R.homeAppliedTo) reg.status = "fail";
  } else if (isLong && i.converted && i.converted >= R.abolishedFrom && !before(R.abolishedSoldFrom)) {
    Object.assign(reg, { status: "fail", detail: `${fmtDate(R.abolishedFrom)} 이후 단기에서 장기로 바꾼 집은 빠져요` });
  } else if (c.clause === "마" && i.apt && i.applied >= R.abolishedFrom && !before(R.abolishedSoldFrom)) {
    Object.assign(reg, { status: "fail", detail: `${fmtDate(R.abolishedFrom)} 이후 등록 신청한 아파트는 빠져요` });
  } else if (c.registeredFrom && i.applied < c.registeredFrom) {
    Object.assign(reg, { status: "fail", detail: `6년 단기는 ${fmtDate(c.registeredFrom)}부터 등록할 수 있어요` });
  } else if (c.registeredFrom && i.apt) {
    Object.assign(reg, { status: "fail", detail: "아파트는 6년 단기로 등록할 수 없어요" });
  } else reg.detail = `${fmtDate(i.applied)} 등록${i.converted ? ` · ${fmtDate(i.converted)} 장기로 변경` : ""}`;
  // 2020.7.11.~8.17.에 장기로 바꾼 집: 거주주택 특례는 안 됨(서면-2021-법규재산-0684). 중과 배제 가·다목에는 그런 제외 문구가 없어 된다고 본다(해석)
  if (old && benefit === "home" && reg.status === "ok" && i.converted >= R.abolishedFrom) Object.assign(reg, { status: "fail", detail: `${fmtDate(R.abolishedFrom)} 이후 단기에서 장기로 바꾼 집은 빠져요` });
  else if (old && reg.status === "ok" && i.converted >= R.abolishedFrom && !before(R.abolishedSoldFrom)) reg.detail += `. ${fmtDate(R.abolishedFrom)} 이후 장기로 바꿨지만 ${c.clause}목에는 그런 집을 빼는 문구가 없어요(조문 해석)`;
  reqs.push(reg);

  // 기준시가
  const oldBuild = isOldBuild(i) && c.clause === "다";
  // 가·다목의 가액 기준 시점은 임대사업자 등록일로 갈린다(제23218호 부칙 제3조 "임대주택으로 등록하는 주택부터")
  const lim = i.applied ? clausePrice(c, old ? i.applied : both || i.applied, i.capital) : null;
  const atAcq = lim?.at === "acquired";
  const price = atAcq ? (i.acqPrice ?? null) : i.price;
  if (!oldBuild)
    reqs.push({
      key: "price",
      title: atAcq ? "취득 때 기준시가" : "임대 시작 때 기준시가",
      ref: `①2호 ${c.clause}목`,
      status: price === null || !lim ? "wait" : price <= lim.cap ? "ok" : "fail",
      detail: !lim ? "등록일을 넣으면 한도가 나와요" : `한도 ${won(lim.cap)}${i.supply === "buy" ? (i.capital ? "(수도권)" : "(수도권 밖)") : ""}${atAcq ? ` · ${fmtDate("2011-10-14")} 전에 등록해 취득할 때 가격으로 봐요(제23218호 부칙 제3조)` : ""}`,
    });

  if (oldBuild) {
    const five = i.fiveUnits ?? "";
    const why = `${fmtDate(OLD_BUILD.builtBefore)} 전에 사용승인을 받아 옛 요건으로 봐요(제18850호 부칙 제3항). 기준시가 한도는 없어요`;
    reqs.push({
      key: "units",
      title: "국민주택규모 5호 이상",
      ref: `①2호 ${c.clause}목`,
      status: i.area85 === false || five === "no" ? "fail" : five === "yes" ? "ok" : "wait",
      detail: i.area85 === false ? "전용 85㎡(수도권 밖 읍·면은 100㎡)를 넘으면 안 돼요" : five === "" ? `몇 호를 임대했는지 골라 주세요. ${why}` : five === "no" ? "5호보다 적으면 받을 수 없어요" : why,
    });
  } else if (c.units > 1)
    reqs.push({
      key: "units",
      title: "2호 이상 · 대지 298㎡·연면적 149㎡ 이하",
      ref: `①2호 ${c.clause}목`,
      status: i.twoUnits && i.areaOk ? "ok" : "fail",
      detail: i.twoUnits && i.areaOk ? "호수와 면적이 맞아요" : !i.twoUnits ? "건설임대는 2호 이상 임대해야 해요" : "면적 한도를 넘어요",
    });

  reqs.push({
    key: "rent",
    title: "임대료 5% 이하 인상",
    ref: benefit === "home" ? "§155⑳2호" : `①2호 ${c.clause}목`,
    status: i.overRaised && !before(R.rentCapFrom) ? "fail" : "ok",
    detail: before(R.rentCapFrom) ? `${fmtDate(R.rentCapFrom)} 전에 판 집에는 이 요건이 없었어요` : i.overRaised ? "말소 전에 5%를 넘게 올리면 요건을 잃어요" : `${fmtDate(R.rentCapFrom)} 이후 맺거나 갱신한 계약부터 봐요`,
  });

  // 조정대상지역 신규 취득. 거주주택 특례는 마목 1)을 빼지 않는다고 적혀 있고 아목 4)는 그런 말이 없다
  if ((c.clause === "마" && benefit === "surcharge") || c.clause === "아") {
    const q: RentalReq = { key: "adjusted", title: "조정대상지역 신규 취득 아님", ref: c.clause === "마" ? "마목 1)" : "아목 4)", status: "ok", detail: "" };
    if (before(R.adjustedRuleSoldFrom)) q.detail = `${fmtDate(R.adjustedRuleSoldFrom)} 전에 판 집에는 이 요건이 없었어요`;
    else if (!i.acquired) Object.assign(q, { status: "wait", detail: "취득일(계약금 낸 날)을 넣어 주세요" });
    else if (i.acquired <= R.adjustedExemptTo) q.detail = `${fmtDate(R.adjustedExemptTo)}까지 취득(계약)해 해당 없어요`;
    else if (i.hadHome === "no") q.detail = "취득할 때 다른 집이 없었어요";
    else if (i.adjusted === "no") q.detail = "취득(계약)할 때 조정대상지역이 아니었어요";
    else if (i.hadHome === "yes" && i.adjusted === "yes") Object.assign(q, { status: "fail", detail: "집이 있는 상태에서 조정대상지역 집을 새로 샀어요" });
    else Object.assign(q, { status: "wait", detail: "취득 때 다른 집이 있었는지, 조정대상지역이었는지 골라 주세요" });
    reqs.push(q);
  }

  // 세법의 임대 시작일(제167조의3③): 두 등록을 마치고 임대하는 날. 마·바목은 장기로 바꾼 날부터
  const start = i.applied && i.bizReg ? max(i.applied, i.bizReg, i.leaseStart, isLong ? i.converted : "") : "";
  const years = i.applied ? clauseYears(c, isLong && i.converted ? i.converted : i.applied) : 0;
  return { reqs, start, years, termEnd: start ? addMonths(start, years * 12) : "" };
}

/** 2005.5.31. 전에 사용승인을 받은 건설임대인지. 직접 지은 집은 취득일이 사용승인일이다 */
export const isOldBuild = (i: Pick<RentalInput, "supply" | "acquired">) => i.supply === "build" && !!i.acquired && i.acquired < OLD_BUILD.builtBefore;

/** 말소 상태에서 두 특례가 함께 보는 것: 폐지유형인지, 절반을 채웠는지 */
export function cancelReq(i: RentalInput): { req: RentalReq; date: string } {
  const req: RentalReq = { key: "cancel", title: i.state === "auto" ? "자동 말소" : "자진 말소", ref: i.state === "auto" ? "①2호 단서" : "사목", status: "ok", detail: "" };
  if (!i.cancelled) return { req: { ...req, status: "wait", detail: "말소된 날을 넣어 주세요" }, date: "" };
  if (!isAbolished(i)) return { req: { ...req, status: "fail", detail: "옛 4년 단기와 아파트 장기 매입임대만 이 말소를 인정해요" }, date: i.cancelled };
  const duty = dutyOf(i)!;
  if (i.cancelled < R.cancelFrom) return { req: { ...req, status: "fail", detail: `${fmtDate(R.cancelFrom)} 전에 말소한 집은 받을 수 없어요(국세청 서면-2024-법규재산-2300). 그날까지 등록이 남아 있던 집이면 말소일에 ${fmtDate(R.cancelFrom)}을 넣어 주세요` }, date: i.cancelled };
  if (i.state === "auto") {
    if (duty.sure && i.cancelled < duty.end) return { req: { ...req, status: "wait", detail: `의무기간(${duty.years}년)은 ${fmtDate(duty.end)}에 끝나요. 그 전에 신청해서 말소했으면 "자진 말소"를 골라 주세요` }, date: i.cancelled };
    if (i.settled) return { req: { ...req, detail: `의무기간(${duty.years}년)이 ${fmtDate(duty.end)}에 끝나 ${i.settled === "self" ? "자진 말소가 아니라 자동 말소로 봐요" : `${fmtDate(i.cancelled)}에 자동 말소된 것으로 봐요`}. 등록 뒤에 임대를 시작했으면 "등록 뒤에 임대 시작"을 눌러 날짜를 넣어 주세요` }, date: i.cancelled };
    return { req: { ...req, detail: `${fmtDate(i.cancelled)} 말소 · 임대기간을 채운 것으로 봐요` }, date: i.cancelled };
  }
  const half = addMonths(duty.start, duty.years * 6);
  if (i.cancelled < half) return { req: { ...req, status: "fail", detail: `절반(${fmtDate(half)})을 채우기 전에 말소했어요` }, date: i.cancelled };
  return { req: { ...req, detail: `절반(${fmtDate(half)})을 채우고 ${fmtDate(i.cancelled)} 말소` }, date: i.cancelled };
}

function saleReq(sold: string, from: string | null, until: string | null, ref: string, lateWord: string): RentalReq {
  const q: RentalReq = { key: "sale", title: "파는 날", ref, status: "ok", detail: "" };
  if (!sold) q.detail = from && until ? `${fmtDate(from)}부터 ${fmtDate(until)}까지` : from ? `${fmtDate(from)}부터` : until ? `${fmtDate(until)}까지` : "기한 없음";
  else if (from && sold < from) Object.assign(q, { status: "fail", detail: `${fmtDate(from)}부터 팔아야 해요` });
  else if (until && sold > until) Object.assign(q, { status: "fail", detail: `${lateWord} ${fmtDate(until)}을 지났어요` });
  else q.detail = `${fmtDate(sold)} 양도${until ? ` · 기한 ${fmtDate(until)}` : ""}`;
  return q;
}

function surcharge(i: RentalInput, c: RentalClauseRule): BenefitResult {
  const { reqs, start, years, termEnd } = commonReqs(i, c, "surcharge");
  const notes: string[] = [];
  const gone = isAbolished(i);
  const aptRule = gone && i.supply === "buy" && i.apt && (!i.sold || i.sold >= R.aptDeadlineFrom);
  const duty = dutyOf(i);
  let from: string | null = null;
  let until: string | null = null;

  const term = (): RentalReq => ({ key: "term", title: `임대기간 ${years}년`, ref: "③", status: start ? "ok" : "wait", detail: start ? `${fmtDate(start)}부터 세어 ${fmtDate(termEnd)}에 채워요` : "등록일을 넣으면 채우는 날이 나와요" });
  if (i.state === "self" || i.state === "auto") {
    const { req, date } = cancelReq(i);
    // 말소 전에 세법상 기간을 이미 채웠으면 말소 규정이 없어도 된다(재산세제과-536)
    const filled = !!termEnd && !!date && termEnd <= date;
    reqs.push(filled ? term() : req);
    if (date) from = date;
    if (i.state === "self" && date && !filled) until = addMonths(date, R.selfCancelMonths);
    // 아파트는 사목이면 1년, 아니면 제11항 기한
    // 사목은 2020.8.18. 이후, 의무기간 안에 자진 말소한 집만이다
    const inDuty = i.state === "self" && date >= R.cancelFrom;
    if (aptRule && date) until = inDuty ? addMonths(date, R.selfCancelMonths) : i.state === "self" ? R.aptDeadline : date >= R.aptLateTermFrom ? max(R.aptDeadline, addMonths(date, 12)) : R.aptDeadline;
  } else if (i.state === "ended") {
    const q = term();
    if (!i.cancelled) Object.assign(q, { status: "wait", detail: "말소된 날을 넣어 주세요" });
    else if (termEnd && i.cancelled < termEnd) Object.assign(q, { status: "fail", detail: `${fmtDate(termEnd)}에 채우는데 그 전에 말소했어요` });
    reqs.push(q);
    from = termEnd || null;
    if (aptRule) until = R.aptDeadline;
  } else {
    // 등록 중: 세법 기간을 채우거나, 폐지유형이면 자동 말소되는 날 채운 것으로 본다
    const autoDay = gone && duty ? max(duty.end, R.cancelFrom) : "";
    from = termEnd ? (autoDay && autoDay < termEnd ? autoDay : termEnd) : null;
    const q = term();
    if (autoDay && autoDay < termEnd) q.detail = `${fmtDate(autoDay)}에 자동 말소되면 채운 것으로 봐요`;
    reqs.push(q);
    if (aptRule) until = autoDay >= R.aptLateTermFrom ? max(R.aptDeadline, addMonths(autoDay, 12)) : R.aptDeadline;
  }
  if (aptRule) notes.push("재건축·재개발 인가를 받았거나 2027년에 새로 조정대상지역이 된 곳이면 아파트 양도 기한이 더 늦어질 수 있어요(제167조의3⑪).");
  reqs.push(saleReq(i.sold, from, until, until ? (i.state === "self" && until !== R.aptDeadline ? "사목" : "⑪") : "①2호", "양도 기한"));
  const verdict = worst(reqs);
  return { verdict, clause: c.clause, clauseLabel: c.label, from, until, reqs, notes };
}

function homeBenefit(i: RentalInput, c: RentalClauseRule): BenefitResult {
  const { reqs, termEnd } = commonReqs(i, c, "home");
  const notes: string[] = [];
  let until: string | null = null;
  reqs.push({
    key: "lived",
    title: "거주주택에 2년 이상 거주",
    ref: "§155⑳1호",
    status: i.homeLived === "yes" ? "ok" : i.homeLived === "no" ? "fail" : "wait",
    detail: i.homeLived === "yes" ? "보유기간 중 2년 이상 살았어요" : i.homeLived === "no" ? "조정대상지역이 아니어도 2년 거주가 필요해요" : "거주기간을 골라 주세요",
  });
  if (i.state === "auto" || i.state === "self") {
    const { req, date } = cancelReq(i);
    reqs.push({ ...req, ref: i.state === "auto" ? "§155㉓2호" : "§155㉓1호" });
    const first = date && i.firstCancelled && i.firstCancelled < date ? i.firstCancelled : date;
    if (date) until = addMonths(first, R.homeAfterCancelMonths);
    const q: RentalReq = { key: "homeAcq", title: "말소 전에 산 거주주택", ref: "§155㉓", status: "ok", detail: "" };
    if (!i.homeAcquired || !date) Object.assign(q, { status: "wait", detail: "거주주택 취득일을 넣어 주세요" });
    else if (i.homeAcquired > date) Object.assign(q, { status: "fail", detail: `${fmtDate(date)} 말소된 뒤에 산 집은 특례를 못 받아요` });
    else if (i.homeAcquired > first) Object.assign(q, { status: "fail", detail: `가장 먼저 말소된 ${fmtDate(first)} 뒤에 산 집이에요. 말소된 집을 이미 팔았어도 첫 말소일로 봐요(기획재정부 재산세제과-1308에 따른 해석)` });
    else q.detail = `${fmtDate(i.homeAcquired)} 취득`;
    reqs.push(q);
    if (date) notes.push("말소 뒤에는 계속 임대하지 않아도, 5%를 넘겨 올려도, 사업자등록을 닫아도 돼요(기획재정부 재산세제과-151).");
  } else if (i.state === "ended") {
    reqs.push({ key: "cancel", title: "파는 날 등록·임대 중", ref: "§155⑳2호", status: "fail", detail: "말소 뒤 5년 규정은 옛 4년 단기와 아파트 장기 매입임대에만 있어요. 이 유형은 등록하고 임대 중일 때 팔아야 해요" });
  } else {
    if (termEnd && (!i.homeSold || i.homeSold < termEnd)) notes.push(`임대기간을 다 채우기 전에 거주주택을 팔아도 돼요. 대신 ${fmtDate(termEnd)}까지(폐지된 유형은 말소될 때까지) 임대하지 못하면 그달 말일부터 2개월 안에 세금을 더 내야 해요(제155조㉒).`);
    if (isAbolished(i)) notes.push("이 집은 의무기간이 끝나면 자동 말소돼요. 말소된 뒤에는 5년 안에 거주주택을 팔아야 해요.");
  }
  // 말소일이 있으면 그날부터가 아니라 전에 팔아도 되므로 시작일은 두지 않는다
  reqs.push(saleReq(i.homeSold, null, until, until ? "§155㉓" : "§155⑳", "말소 뒤 5년"));
  return { verdict: worst(reqs), clause: c.clause, clauseLabel: c.label, from: null, until, reqs, notes };
}

/** 정한 목 하나로만 본 중과 배제. 조특법 제97조의4는 가목·다목 주택만 받는다(영 제97조의4①) */
export const surchargeAs = (i: RentalInput, clause: RentalClause): BenefitResult => surcharge(i, RENTAL_CLAUSES.find((c) => c.clause === clause)!);

const count = (b: BenefitResult, f: (r: RentalReq) => boolean) => b.reqs.filter((r) => r.status === "fail" && f(r)).length;

/** 여러 목 가운데 가장 유리한 것: 판정이 좋은 순, 등록부터 막힌 목은 뒤로, 같으면 먼저 팔 수 있는 순, 기한이 늦은 순 */
function best(list: BenefitResult[]): BenefitResult {
  return [...list].sort(
    (a, b) =>
      RANK[a.verdict as ReqStatus] - RANK[b.verdict as ReqStatus] ||
      count(a, (r) => r.key === "reg") - count(b, (r) => r.key === "reg") ||
      count(a, () => true) - count(b, () => true) ||
      (a.from ?? "").localeCompare(b.from ?? "") ||
      (b.until ?? "9999").localeCompare(a.until ?? "9999"),
  )[0];
}

export function judgeRental(input: RentalInput): RentalResult {
  // 장기·6년 단기에 남아 있는 변경 신고일은 무시한다
  const i = settleState(input.kind === "short4" ? input : { ...input, converted: "" });
  const errors: string[] = [];
  if (i.kind === "short4" && i.applied >= R.cancelFrom) errors.push(`4년 단기는 ${fmtDate(R.cancelFrom)}에 없어졌어요. 그 전에 등록했으면 등록일을, 그 뒤에 등록했으면 유형을 바꿔 주세요.`);
  if (i.kind === "short6" && i.applied && i.applied < "2025-06-04") errors.push("6년 단기는 2025.6.4.부터 등록할 수 있어요.");
  if (i.converted && i.applied && i.converted < i.applied) errors.push("장기로 바꾼 날이 등록일보다 빨라요.");
  if (i.converted >= R.cancelFrom) errors.push(`${fmtDate(R.cancelFrom)}부터는 단기를 장기로 바꿀 수 없어요.`);
  if (i.state !== "active" && i.cancelled && i.applied && i.cancelled < i.applied) errors.push("말소일이 등록일보다 빨라요.");
  if ((i.state === "auto" || i.state === "ended") && i.cancelled && i.sold && i.sold < i.cancelled) errors.push('말소 전에 파는 거라면 등록 상태를 "등록 중"으로 바꿔 주세요.');
  const empty = (verdict: BenefitResult["verdict"]): BenefitResult => ({ verdict, clause: null, clauseLabel: "", from: null, until: null, reqs: [], notes: [] });
  if (errors.length) return { errors, surcharge: empty("wait"), home: empty("wait") };
  const cs = clausesOf(i);
  // 마·바목은 2018.4.1. 양도분부터, 아·자목은 2025.6.4. 양도분부터. 가·다목은 그 전에도 등록 기한 없이 있었다
  const live = cs.filter((c) => c.clause === "가" || c.clause === "다" || !i.sold || i.sold >= c.soldFrom);
  return {
    errors,
    surcharge: i.sold && i.sold < SURCHARGE_SOLD_FROM ? empty("old") : best((live.length ? live : cs).map((c) => surcharge(i, c))),
    home: i.homeSold && i.homeSold < SOLD_FROM ? empty("old") : best(cs.map((c) => homeBenefit(i, c))),
  };
}
