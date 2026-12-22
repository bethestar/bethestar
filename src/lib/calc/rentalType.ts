/**
 * 임대주택 유형 찾기 — 어느 유형의 임대주택인지 가리고, 유형별 양도세 혜택을 판정한다.
 *
 * 다주택 중과 배제와 거주주택 비과세는 longTermRental.ts가 판정한다. 여기서는 조세특례제한법 제97조의3·4·5를 더하고,
 * 옛 유형(제97조·제97조의2·제98조·제98조의6·제98조의8, 소득세법 시행령 제167조의3①2호 나목·라목)은 날짜로 후보만 가린다.
 *
 * 회신으로 정한 처리
 * - 장기(준공공)로 등록하거나 바꾸지 않은 집은 제97조의3을 못 받음(사전-2025-법규재산-0564·0881, 조심 2022광6166).
 * - 8년 자동 말소된 아파트는 8년 임대로 보아 50%만, 계속 임대해도 70% 아님(서면-2020-법령해석재산-3286). 2023.2.28. 이후 양도도 같음(기준-2024-법규재산-0079).
 * - 단기 → 장기: 2019.2.12. 전 변경은 단기 기간의 절반(5년까지)을 이어 붙임(서면-2018-부동산-0650, 사전-2025-법규재산-1154),
 *   그 뒤는 의무기간 안이면 처음 등록일부터(서면-2023-부동산-2963), 끝난 뒤면 의무기간만큼 거슬러 올라간 날부터(사전-2020-법령해석재산-0286).
 * - 제97조의3 공제율은 임대기간에 생긴 양도차익에만(사전-2021-법령해석재산-1392), 나머지는 일반 공제율(사전-2026-법규재산-0439).
 * - 제97조의4 기간은 유형 전환과 관계없이 처음 두 등록을 마치고 임대한 날부터(사전-2025-법규재산-0065) 말소일까지(서면-2021-법규재산-8176).
 * - 제97조의5: 자동 말소 아파트는 안 됨(기획재정부 재산세제과-389), 취득 3개월을 넘겨 등록하면 안 됨(서면-2016-부동산-5826),
 *   10년을 채운 뒤에는 요건을 안 지켜도 됨(재산세제과-493), 2014년 계약·2015년 취득도 됨(서면-2015-부동산-0715).
 */
import { DEDUCTION_97_3 as D3, EXEMPT_97_5 as D5, EXTRA_97_4 as D4, LEGACY_TYPES, LONG_FROM, type LegacyType } from "../../data/tax-tables/rentalTypeRules.ts";
import { RENTAL_DATES as R } from "../../data/tax-tables/rentalHousingRules.ts";
import { SOLD_FROM, cancelReq, dutyOf, isAbolished, judgeRental, surchargeAs, type BenefitResult, type RentalInput, type ReqStatus } from "./longTermRental.ts";
import { addMonths, fmtDate, monthText } from "./winWinRental.ts";

export interface RentalTypeInput extends Omit<RentalInput, "kind"> {
  /** none = 등록하지 않음·모름 */
  kind: RentalInput["kind"] | "none";
  /** 취득일(잔금일). RentalInput과 달리 계약일을 섞지 않는다 */
  acquired: string;
  /** 매매계약을 하고 계약금을 낸 날. 모르면 비움 */
  contracted: string;
  /** 전용 85㎡(수도권 밖 읍·면은 100㎡) 이하 */
  area85: boolean;
}

export interface TypeReq {
  key: string;
  title: string;
  ref: string;
  status: ReqStatus;
  detail: string;
}
export interface TypeBenefit {
  id: "surcharge" | "home" | "97-3" | "97-4" | "97-5";
  name: string;
  verdict: ReqStatus | "old";
  from: string | null;
  until: string | null;
  /** 해당할 때 보일 한 줄 */
  gain: string;
  reqs: TypeReq[];
  notes: string[];
  /** 세액 계산에 쓰는 값(rentalDeduction.ts). 요건이 어긋났거나 양도일·말소일이 없으면 없음 */
  calc?: {
    /** 제97조의3 공제율, 제97조의4 추가공제율, 제97조의5 감면율(%) */
    rate: number;
    /** 임대를 시작한 것으로 보는 날 */
    start: string;
    /** 임대기간이 끝난 날: 말소일, 등록 중이면 양도일. 그 전에 임대를 그만뒀으면 실제 마지막 날로 바꿔 쓴다 */
    end: string;
  };
  /** 함께 받을 수 없는 혜택이 또 해당해 하나만 골라야 하는지 */
  oneOf: boolean;
}
export interface TypeCandidate {
  id: string;
  name: string;
  law: string;
  why: string;
}
export interface RentalTypeResult {
  errors: string[];
  /** 이 집의 유형. 입력이 모자라면 null */
  type: { id: string; name: string; sub: string } | null;
  benefits: TypeBenefit[];
  /** 날짜가 맞아 확인해 볼 옛 유형 */
  legacy: (TypeCandidate & { gain: string; confirm: string[]; until: string | null })[];
  /** 해당하지 않는 유형과 이유 */
  others: TypeCandidate[];
}

const max = (...d: string[]) => d.filter(Boolean).sort().at(-1) ?? "";
const min = (...d: string[]) => d.filter(Boolean).sort()[0] ?? "";
const RANK: Record<ReqStatus, number> = { ok: 0, wait: 1, check: 2, fail: 3 };
const worst = (reqs: TypeReq[]) => reqs.reduce<ReqStatus>((a, r) => (RANK[r.status] > RANK[a] ? r.status : a), "ok");
const req = (key: string, title: string, ref: string, status: ReqStatus, detail: string): TypeReq => ({ key, title, ref, status, detail });
const DAY = 86_400_000;

/** 화면 입력을 중과 배제·거주주택 판정 입력으로. 계약일이 앞서면 그날을 취득일로 본다(두 규정 모두 계약금 낸 날을 인정) */
export function toRental(i: RentalTypeInput): RentalInput | null {
  if (i.kind === "none") return null;
  const r: RentalInput = { ...i, kind: i.kind, acquired: min(i.contracted, i.acquired), converted: i.kind === "short4" ? i.converted : "" };
  if (r.state !== "active" && !isAbolished(r)) r.state = "ended";
  return r;
}

/** 옛 임대주택법 매입임대의 의무기간. 2006년 이후 등록 회신은 모두 5년, 2000년 등록 회신은 3년이라 그 사이는 확인이 필요하다 */
const OLD_DUTY_SURE_FROM = "2006-01-01";

/** 제97조의3의 임대 시작일(영 제97조의3④)과 확인이 필요한 이유 */
export function start973(i: RentalInput): { start: string; note: string; unsure: string } {
  const none = { start: "", note: "", unsure: "" };
  if (!i.applied || !i.bizReg) return none;
  const first = max(i.applied, i.bizReg, i.leaseStart);
  if (!i.converted) return { ...none, start: first };
  if (i.converted <= first) return { ...none, start: first };
  const half = i.converted < D3.convertRuleFrom || addMonths(first, 96) < D3.convertRuleFrom;
  if (half) {
    const days = Math.floor((Date.parse(i.converted) - Date.parse(first)) / DAY / 2);
    const back = new Date(Date.parse(i.converted) - days * DAY).toISOString().slice(0, 10);
    return { ...none, start: max(back, addMonths(i.converted, -D3.convertHalfCapMonths)), note: "단기 임대 기간의 절반(5년까지)을 더했어요" };
  }
  const old = i.applied < "2015-12-29";
  const duty = old ? 60 : 48;
  const rentFrom = max(i.applied, i.leaseStart);
  const unsure = i.applied < OLD_DUTY_SURE_FROM ? "처음 등록 때 의무기간이 3년인지 5년인지 확인해 주세요" : "";
  if (i.converted < addMonths(rentFrom, duty)) return { start: first, note: "처음 등록한 날부터 셌어요", unsure: "" };
  return { start: max(addMonths(i.converted, -duty), i.bizReg), note: `장기로 바꾼 날에서 의무기간 ${duty / 12}년을 거슬러 셌어요`, unsure };
}

/** 만 개월 수(기념일 기준) */
export function fullMonths(from: string, to: string): number {
  if (!from || !to || to < from) return 0;
  let n = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
  while (n > 0 && addMonths(from, n) > to) n--;
  return n;
}

const areaReq = (i: RentalTypeInput, ref: string) => req("area", "국민주택규모 이하", ref, i.area85 ? "ok" : "fail", i.area85 ? "전용 85㎡ 이하(수도권 밖 읍·면은 100㎡)" : "전용 85㎡(수도권 밖 읍·면은 100㎡)를 넘으면 안 돼요");
const rentReq = (i: RentalTypeInput, ref: string) => req("rent", "임대료 5% 이하 인상", ref, i.overRaised ? "fail" : "ok", i.overRaised ? "임대기간에 5%를 넘게 올리면 받을 수 없어요" : "임대기간에 맺은 계약마다 봐요");

/** 제97조의3③4호. 2018.9.13.까지 취득·계약했으면 안 본다 */
function priceReq(i: RentalTypeInput): TypeReq {
  const t = "임대 시작 때 기준시가";
  const ref = "영 §97의3 ③4호";
  const day = min(i.contracted, i.acquired);
  if (!day) return req("price", t, ref, "wait", "취득일을 넣어 주세요");
  if (day <= D3.priceExemptTo) return req("price", t, ref, "ok", `${fmtDate(D3.priceExemptTo)}까지 취득(계약)해 한도가 없어요`);
  const cap = i.capital ? D3.price.capital : D3.price.other;
  return req("price", t, ref, i.price === null ? "wait" : i.price <= cap ? "ok" : "fail", `한도 ${cap / 100_000_000}억원(${i.capital ? "수도권" : "수도권 밖"})`);
}

const blank = (id: TypeBenefit["id"], name: string): TypeBenefit => ({ id, name, verdict: "wait", from: null, until: null, gain: "", reqs: [], notes: [], oneOf: false });

function saleFrom(sold: string, from: string, ref: string): TypeReq[] {
  if (!from || !sold || sold >= from) return [];
  return [req("sale", "파는 날", ref, "fail", `${fmtDate(from)}부터 팔아야 해요`)];
}

function withCalc(b: TypeBenefit, r: RentalInput, rate: number, start: string) {
  const end = r.state === "active" ? r.sold : r.cancelled;
  if ((b.verdict === "ok" || b.verdict === "check") && rate && start && end && r.sold) b.calc = { rate, start, end };
}

function deduction973(i: RentalTypeInput, r: RentalInput): TypeBenefit {
  const b = blank("97-3", "장기보유특별공제 50%·70%");
  const longDate = r.kind === "long" ? r.applied : r.converted;
  const build = r.supply === "build";
  const isNew = build && longDate > D3.buildOldTo;
  const aptBuy = !build && r.apt;
  const T = "장기일반으로 등록";
  const L = "법 §97의3 ①";
  if (r.kind !== "long" && !r.converted) b.reqs.push(req("reg", T, L, "fail", "장기(옛 준공공)로 등록하거나 바꾼 집만 돼요"));
  else if (!longDate || !r.bizReg) b.reqs.push(req("reg", T, L, "wait", "임대사업자 등록일과 사업자등록일을 넣어 주세요"));
  else if (r.converted >= D3.abolishedFrom) b.reqs.push(req("reg", T, L, "fail", `${fmtDate(D3.abolishedFrom)} 이후 단기에서 장기로 바꾼 집은 빠져요`));
  else if (aptBuy && longDate >= D3.abolishedFrom) b.reqs.push(req("reg", T, L, "fail", `${fmtDate(D3.abolishedFrom)} 이후 등록 신청한 아파트는 빠져요`));
  else if (!build && longDate > D3.buyTo) b.reqs.push(req("reg", T, L, "fail", `산 집은 ${fmtDate(D3.buyTo)}까지 등록해야 해요`));
  else if (build && longDate > D3.buildTo) b.reqs.push(req("reg", T, L, "fail", `직접 지은 집은 ${fmtDate(D3.buildTo)}까지 등록해야 해요`));
  else b.reqs.push(req("reg", T, L, "ok", `${fmtDate(longDate)} ${r.converted ? "장기로 변경" : "등록"}`));

  b.reqs.push(areaReq(i, "영 §97의3 ③2호"), priceReq(i), rentReq(i, "영 §97의3 ③1호"));

  const need = isNew ? D3.full : D3.half;
  const { start, note, unsure } = start973(r);
  const TT = `임대기간 ${need.months / 12}년`;
  const TR = "영 §97의3 ②·④";
  if (b.reqs[0].status === "fail") {
    b.verdict = "fail";
    return b;
  }
  const from8 = start ? addMonths(start, need.months) : "";
  const from10 = start ? addMonths(start, D3.full.months) : "";
  let rate: number = need.rate;
  if (!start) b.reqs.push(req("term", TT, TR, "wait", "등록일을 넣으면 채우는 날이 나와요"));
  else if (aptBuy && r.state === "auto") {
    const c = cancelReq(r).req;
    b.reqs.push(req("term", TT, TR, c.status, c.status === "ok" ? "자동 말소되면 8년 임대한 것으로 봐요" : c.detail));
    b.from = r.cancelled || null;
  } else {
    const duty = dutyOf(r);
    const auto = aptBuy && r.state === "active" && duty ? max(duty.end, R.cancelFrom) : "";
    const first = auto && auto < from8 ? auto : from8;
    const end = r.state === "active" ? r.sold : r.cancelled;
    const months = fullMonths(start, end);
    b.from = first;
    const tail = [note, unsure].filter(Boolean).map((x) => ` · ${x}`).join("");
    if (r.state !== "active" && !r.cancelled) b.reqs.push(req("term", TT, TR, "wait", "말소된 날을 넣어 주세요"));
    else if (r.state !== "active" && months < need.months) b.reqs.push(req("term", TT, TR, unsure ? "check" : "fail", `${fmtDate(first)}에 채우는데 그 전에 말소했어요${tail}`));
    else b.reqs.push(req("term", TT, TR, unsure ? "check" : "ok", (auto && auto < from8 ? `${fmtDate(auto)}에 자동 말소되면 8년 임대한 것으로 봐요` : `${fmtDate(start)}부터 세어 ${fmtDate(first)}에 채워요`) + tail));
    if (!aptBuy && months >= D3.full.months) rate = D3.full.rate;
    if (r.state !== "active" && r.cancelled) b.from = r.cancelled;
    b.reqs.push(...saleFrom(r.sold, b.from, TR));
    if (!aptBuy && !isNew && rate === D3.half.rate && r.state === "active" && !r.sold) b.notes.push(`${fmtDate(from10)}까지 10년을 채우면 70%예요.`);
  }
  if (aptBuy && longDate < D5.oldDutyBefore) b.notes.push(`${fmtDate(D5.oldDutyBefore)} 전에 준공공으로 등록했으면 의무기간이 10년이라, 10년을 임대했으면 70%가 될 수 있어요. 확인이 필요해요.`);
  else if (aptBuy) b.notes.push("아파트는 8년 뒤 자동 말소돼, 계속 임대해도 70%는 받을 수 없어요(국세청 서면-2020-법령해석재산-3286).");
  b.gain = `임대기간에 생긴 양도차익의 ${rate}%를 공제해요`;
  b.name = `장기보유특별공제 ${rate}%`;
  b.verdict = worst(b.reqs);
  withCalc(b, r, rate, start);
  b.notes.push("나머지 양도차익에는 일반 장기보유특별공제율을 써요. 임대하지 않은 기간은 빼고 세요.");
  b.notes.push("재건축·리모델링으로 국민주택규모를 넘으면 받을 수 없고, 공사기간은 임대기간에서 빠져요(국세청 서면-2021-법규재산-6935, 서면-2020-부동산-0782).");
  return b;
}

function extra974(i: RentalTypeInput, r: RentalInput): TypeBenefit {
  const b = blank("97-4", "장기보유특별공제 추가 2~10%p");
  const REF = "영 §97의4 ①";
  if (r.kind === "short6") {
    b.reqs.push(req("reg", "2018.3.31.까지 등록", REF, "fail", "2018.3.31.까지 두 등록을 마친 집만 돼요"));
    b.verdict = "fail";
    return b;
  }
  const base = surchargeAs(r, r.supply === "build" ? "다" : "가");
  for (const q of base.reqs) if (["reg", "price", "units", "rent"].includes(q.key)) b.reqs.push({ ...q, title: q.key === "reg" ? "2018.3.31.까지 두 등록" : q.title, ref: REF });
  if (b.reqs[0].status === "fail") {
    b.verdict = "fail";
    return b;
  }
  const T = "임대기간 6년";
  const TR = "영 §97의4 ②";
  const start = r.applied && r.bizReg ? max(r.applied, r.bizReg, r.leaseStart) : "";
  const duty = dutyOf(r);
  const auto = isAbolished(r) && duty ? max(duty.end, R.cancelFrom) : "";
  const end = r.state === "active" ? r.sold : r.cancelled;
  const pick = (m: number) => D4.rates.find((x) => m >= x.months)?.add ?? 0;
  if (!start) b.reqs.push(req("term", T, TR, "wait", "등록일을 넣으면 채우는 날이 나와요"));
  else {
    const from = addMonths(start, 72);
    b.from = r.state === "active" ? from : r.cancelled || null;
    if (r.state !== "active" && !r.cancelled) b.reqs.push(req("term", T, TR, "wait", "말소된 날을 넣어 주세요"));
    else if (r.state !== "active" && fullMonths(start, r.cancelled) < 72) b.reqs.push(req("term", T, TR, "fail", `말소될 때까지 ${monthText(fullMonths(start, r.cancelled))}이에요. 말소 뒤 임대는 안 쳐요`));
    else if (r.state === "active" && auto && auto < from) b.reqs.push(req("term", T, TR, "fail", `${fmtDate(auto)}에 자동 말소돼 6년을 채울 수 없어요`));
    else b.reqs.push(req("term", T, TR, "ok", end ? `${fmtDate(start)}부터 ${monthText(fullMonths(start, end))} 임대` : `${fmtDate(start)}부터 세어 ${fmtDate(from)}에 채워요`));
    b.until = base.until;
    b.reqs.push(...saleFrom(r.sold, b.from ?? "", TR));
    if (r.sold && b.until && r.sold > b.until) b.reqs.push(req("sale", "파는 날", REF, "fail", `양도 기한 ${fmtDate(b.until)}을 지났어요`));
    if (b.until) b.notes.push("해석: 이 공제는 소득세법 시행령 제167조의3①2호 가목 주택만 받는데, 그 요건에 아파트 양도 기한이 들어 있어 기한을 같이 적용했어요. 직접 다룬 회신은 찾지 못했어요.");
  }
  const add = end ? pick(fullMonths(start, end)) : 0;
  b.gain = add ? `보유기간별 공제율에 ${add}%p를 더해요` : "보유기간별 공제율에 임대 6년 2%p부터 10년 10%p까지 더해요";
  if (add) b.name = `장기보유특별공제 추가 ${add}%p`;
  b.verdict = worst(b.reqs);
  withCalc(b, r, add, start);
  b.notes.push("1세대 1주택 공제율(표 2)을 쓰는 집에는 더하지 않아요.");
  return b;
}

function exempt975(i: RentalTypeInput, r: RentalInput): TypeBenefit {
  const b = blank("97-5", "양도세 100% 감면");
  const longDate = r.kind === "long" ? r.applied : r.converted;
  const L1 = "법 §97의5 ①1호";
  const L2 = "법 §97의5 ①2호";
  const deal = min(i.contracted, i.acquired);
  if (r.supply === "build") b.reqs.push(req("supply", "매입임대", L1, "fail", "산 집(매입임대)만 돼요"));
  else if (r.kind !== "long" && !r.converted) b.reqs.push(req("reg", "장기일반으로 등록", L1, "fail", "장기(옛 준공공)로 등록한 집만 돼요"));
  if (b.reqs.length) {
    b.verdict = "fail";
    return b;
  }
  const T = "2015~2018년 취득";
  if (!i.acquired) b.reqs.push(req("acquired", T, L1, "wait", "취득일을 넣어 주세요"));
  else if (i.acquired < D5.acquiredFrom) b.reqs.push(req("acquired", T, L1, "fail", `${fmtDate(D5.acquiredFrom)} 이후 취득한 집만 돼요`));
  else if (deal > D5.acquiredTo) {
    // 계약일을 안 넣었고 취득이 기한 뒤면, 계약이 기한 안이었는지 묻는다
    const ask = !i.contracted && i.acquired <= addMonths(D5.acquiredTo, 36);
    b.reqs.push(req("acquired", T, L1, ask ? "check" : "fail", ask ? `${fmtDate(D5.acquiredTo)}까지 계약했다면 계약일을 넣어 주세요` : `${fmtDate(D5.acquiredTo)}까지 취득하거나 계약해야 해요`));
  } else b.reqs.push(req("acquired", T, L1, "ok", i.contracted && i.acquired > D5.acquiredTo ? `${fmtDate(i.contracted)} 계약` : `${fmtDate(i.acquired)} 취득`));

  const by = i.acquired ? addMonths(i.acquired, D5.registerMonths) : "";
  b.reqs.push(req("reg", "취득 후 3개월 안에 장기 등록", L1, !longDate || !by ? "wait" : longDate <= by ? "ok" : "fail", !by ? "취득일을 넣어 주세요" : !longDate ? `기한 ${fmtDate(by)}` : longDate <= by ? `${fmtDate(longDate)} 등록 · 기한 ${fmtDate(by)}` : `기한 ${fmtDate(by)}을 넘겨 ${fmtDate(longDate)}에 ${r.converted ? "장기로 바꿨어요" : "등록했어요"}`));
  b.reqs.push(areaReq(i, "영 §97의3 ③2호"), priceReq(i), rentReq(i, "법 §97의5 ①3호"));

  const start = longDate && r.bizReg ? max(longDate, r.bizReg, r.leaseStart) : "";
  const from = start ? addMonths(start, D5.months) : "";
  const T2 = "장기로 10년 계속 임대";
  if (r.apt && longDate && longDate < D5.oldDutyBefore) b.reqs.push(req("term", T2, L2, "check", `${fmtDate(D5.oldDutyBefore)} 전에 준공공으로 등록했으면 의무기간이 10년이라, 10년을 채웠는지 확인해 주세요`));
  else if (r.apt) b.reqs.push(req("term", T2, L2, "fail", "아파트는 8년에 자동 말소돼 10년을 채울 수 없어요"));
  else if (!start) b.reqs.push(req("term", T2, L2, "wait", "등록일을 넣으면 채우는 날이 나와요"));
  else {
    b.from = r.state === "active" ? from : r.cancelled || null;
    if (r.state !== "active" && !r.cancelled) b.reqs.push(req("term", T2, L2, "wait", "말소된 날을 넣어 주세요"));
    else if (r.state !== "active" && r.cancelled < from) b.reqs.push(req("term", T2, L2, "fail", `${fmtDate(from)}에 채우는데 그 전에 말소했어요`));
    else b.reqs.push(req("term", T2, L2, "ok", `${fmtDate(start)}부터 세어 ${fmtDate(from)}에 채워요`));
    b.reqs.push(...saleFrom(r.sold, b.from ?? "", L2));
  }
  b.gain = "임대기간에 생긴 양도소득의 세금을 전액 감면해요";
  b.verdict = worst(b.reqs);
  withCalc(b, r, 100, start);
  b.notes.push("세입자가 바뀌는 사이 빈 기간은 한 번에 6개월까지 임대한 것으로 봐요(국세청 서면-2020-법규재산-4965).");
  return b;
}

const fromRental = (id: "surcharge" | "home", name: string, gain: string, x: BenefitResult): TypeBenefit => ({
  id,
  name,
  verdict: x.verdict,
  from: x.from,
  until: x.until,
  gain,
  reqs: x.reqs.map((q) => ({ ...q, ref: q.ref.startsWith("§155") ? `영 ${q.ref}` : `영 §167의3 ${q.ref}` })),
  notes: x.notes,
  oneOf: false,
});

/** 날짜로 옛 유형 후보를 가린다. 계약일을 안 넣어 기간 밖으로 보일 수 있으면(보통 3년 안) 계약일을 확인하게 한다 */
function legacyOf(t: LegacyType, i: RentalTypeInput): { hit: boolean; why: string; first?: string; until: string | null } {
  const until = t.deadline ? (i.apt && i.capital ? t.deadline.capitalApt : t.deadline.other) : null;
  const no = (why: string) => ({ hit: false, why, until });
  if (t.supply === "buy" && i.supply === "build") return no("산 집만 돼요");
  if (t.nonCapital && i.capital) return no("수도권 밖 집만 돼요");
  if (!i.acquired) return no(t.outside);
  const within = (d: string) => !!d && t.windows.some((w) => (!w.from || d >= w.from) && d <= w.to);
  // 계약일 기준인 유형은 계약일을 넣었으면 계약일로만, 직접 지은 집은 지은 날로 본다
  const started = t.windows[0].by === "acquired";
  const byAcquired = t.windows[0].by !== "contract" || !i.contracted || i.supply === "build";
  const sure = (i.supply === "buy" && !started && within(i.contracted)) || (byAcquired && within(i.acquired));
  const near = !sure && !started && i.supply === "buy" && !i.contracted && t.windows.some((w) => i.acquired > w.to && i.acquired <= addMonths(w.to, t.nearMonths ?? 36));
  // 시작 전 신축 공동주택으로 미입주였던 건설임대(제97조의2①1호나목)
  const early = t.id === "97-2" && i.supply === "build" && i.acquired < "1999-08-20";
  if (!sure && !near && !early) return no(t.outside);
  if (t.registeredTo) {
    if (i.kind === "none") return no("시·군·구와 세무서에 모두 등록한 집만 돼요");
    const reg = max(i.applied, i.bizReg);
    // 사업자등록은 2004.6.30.까지 했으면 임대사업자 등록일에 한 것으로 본다
    if (reg && (i.applied > t.registeredTo || i.bizReg > "2004-06-30")) return no(t.outside);
  }
  if (t.id === "97" && i.leaseStart > "2000-12-31") return no(t.outside);
  if (t.id === "ra" && i.applied >= R.abolishedFrom && (i.apt || i.kind === "short4")) return no(`${fmtDate(R.abolishedFrom)} 이후 등록 신청한 집은 빠져요`);
  if (t.id === "ra" && i.converted >= R.abolishedFrom) return no(`${fmtDate(R.abolishedFrom)} 이후 장기로 바꾼 집은 빠져요`);
  if (t.needs85 && !i.area85) return no("전용 85㎡ 이하만 돼요");
  if (until && i.sold > until) return no(`양도 기한 ${fmtDate(until)}을 지났어요`);
  const first = near ? `계약일이 기간 안인지(${t.outside.replace(/만 돼요$/, "")})` : early ? "1999.8.19.까지 지어 1999.8.20.에 아무도 입주하지 않은 공동주택" : undefined;
  return { hit: true, why: "", first, until };
}

const REGISTERED: (TypeCandidate & { kind: "short4" | "long" | "short6" })[] = [
  { id: "long", kind: "long", name: "장기일반민간임대주택", law: "소득세법 시행령 §167의3 ①2호 마·바목", why: "" },
  { id: "short4", kind: "short4", name: "단기 4년(옛 매입임대 포함)", law: "소득세법 시행령 §167의3 ①2호 가·다목", why: "" },
  { id: "short6", kind: "short6", name: "단기 6년", law: "소득세법 시행령 §167의3 ①2호 아·자목", why: "" },
];

function typeOf(i: RentalTypeInput): RentalTypeResult["type"] {
  if (i.kind === "none") return { id: "none", name: "등록하지 않은 집", sub: "등록임대 혜택은 시·군·구와 세무서에 모두 등록해야 받아요" };
  if (!i.applied) return null;
  const way = i.supply === "buy" ? "매입" : "건설";
  const long = i.kind === "long" || !!i.converted;
  const gone = isAbolished({ ...i, kind: i.kind, converted: i.converted });
  if (long) {
    const d = i.converted || i.applied;
    const years = i.applied < R.cancelFrom ? 8 : 10;
    return { id: "long", name: "장기일반민간임대주택", sub: [way, d < "2018-07-17" && "옛 이름 준공공임대", i.converted && "단기에서 변경", gone ? `${years}년 뒤 자동 말소` : `의무기간 ${years}년`].filter(Boolean).join(" · ") };
  }
  if (i.kind === "short6") return { id: "short6", name: "단기민간임대주택(6년)", sub: `${way} · 2025.6.4.부터 등록` };
  const old = i.applied < "2015-12-29";
  return { id: "short4", name: old ? `옛 ${way}임대주택(단기)` : "단기민간임대주택(4년)", sub: `${way} · ${old ? "옛 임대주택법" : "2020.8.18. 폐지"} · 의무기간 뒤 자동 말소` };
}

export function findRentalType(input: RentalTypeInput): RentalTypeResult {
  const i: RentalTypeInput = input.kind === "short4" ? input : { ...input, converted: "" };
  const r = toRental(i);
  const errors: string[] = [];
  if (i.contracted && i.acquired && i.contracted > i.acquired) errors.push("계약일이 취득일보다 늦어요.");
  if (i.acquired && i.sold && i.sold < i.acquired) errors.push("양도일이 취득일보다 빨라요.");
  // 준공공(장기일반의 옛 이름)은 옛 임대주택법 제6조의2가 시행된 날부터 등록할 수 있었다. 건설임대는 그 전 10년 임대도 장기로 본다
  const longDate = i.kind === "long" ? i.applied : i.converted;
  if (i.supply === "buy" && i.kind !== "none" && longDate && longDate < LONG_FROM) errors.push(`산 집은 ${fmtDate(LONG_FROM)}부터 장기(옛 준공공)로 등록할 수 있어요. 그 전 등록이면 단기를 골라 주세요.`);
  const judged = r ? judgeRental(r) : null;
  if (judged) errors.push(...judged.errors);

  const legacy: RentalTypeResult["legacy"] = [];
  const others: TypeCandidate[] = [];
  const type = errors.length ? null : typeOf(i);
  if (type)
    for (const t of REGISTERED) {
      if (t.id === type.id) continue;
      const why = type.id === "none" ? "등록하지 않았어요" : t.id === "short6" ? "2025.6.4. 이후 6년 단기로 등록한 집만 돼요" : t.id === "short4" ? (i.converted ? "장기로 바꾼 집이에요" : "단기 4년으로 등록한 집이 아니에요") : "장기로 등록하거나 바꾼 집이 아니에요";
      others.push({ id: t.id, name: t.name, law: t.law, why });
    }
  if (!errors.length && i.acquired)
    for (const t of LEGACY_TYPES) {
      const m = legacyOf(t, i);
      const c = { id: t.id, name: t.name, law: t.law, why: m.why };
      if (m.hit) legacy.push({ ...c, gain: t.gain, confirm: m.first ? [m.first, ...t.confirm] : t.confirm, until: m.until });
      else others.push(c);
    }

  const benefits: TypeBenefit[] = [];
  if (!errors.length && r && judged && type) {
    benefits.push(fromRental("surcharge", "다주택 중과 배제", "이 집을 팔 때 중과세율을 쓰지 않아요", judged.surcharge));
    benefits.push(fromRental("home", "살던 집 비과세", "살던 집을 팔 때 이 집은 주택 수에서 빼요", judged.home));
    if (i.sold && i.sold < SOLD_FROM) for (const [id, name] of [["97-3", "장기보유특별공제 50%·70%"], ["97-4", "장기보유특별공제 추가 2~10%p"], ["97-5", "양도세 100% 감면"]] as const) benefits.push({ ...blank(id, name), verdict: "old" });
    else benefits.push(deduction973(i, r), extra974(i, r), exempt975(i, r));
    // 제97조의3②, 제97조의5②: 세 가지는 함께 받을 수 없다
    const tax = benefits.filter((b) => b.id.startsWith("97") && b.verdict === "ok");
    if (tax.length > 1) tax.forEach((b) => (b.oneOf = true));
  }
  return { errors, type, benefits, legacy, others };
}
