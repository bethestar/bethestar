/**
 * 임대주택의 종합부동산세 합산배제 판정(종합부동산세법 제8조 제2항 제1호, 같은 법 시행령 제3조).
 *
 * 과세기준일(6.1.) 하루의 상태로 그해를 판정한다. 숫자와 날짜는 crtExclusionRules.ts 한 곳에 있다.
 *
 * 회신으로 정한 처리
 * - 공시가격은 임대를 시작한 날과 처음 신고하는 해의 6.1. 가운데 하나만 한도 이하면 됨(서면-2020-부동산-5030).
 * - 두 등록을 2018.4.2.까지 마친 집은 장기로 등록했거나 나중에 장기로 바꿨어도 제2호(서면-2020-부동산-4233, 서면-2023-부동산-2171). 기간은 제2호나목의 5년.
 * - 조정대상지역 제외: 개인은 6.1. 현재 조정대상지역인 집만(서면-2022-부동산-5052), 공고일은 6.1. 현재 유효한 공고(서면-2025-부동산-3811, 법인 회신).
 * - 공공지원민간임대주택은 조정대상지역·아파트 제외를 받지 않음(사전-2021-법령해석재산-1774, 서면-2022-부동산-0904).
 * - 8년 의무기간은 2020.8.18. 전에 등록을 신청한 집(사전-2021-법령해석재산-1774).
 * - 6.1.에 임대를 시작하지 않았으면 등록했어도 안 됨(사전-2020-법령해석재산-0896).
 * - 2005.1.5. 뒤에 등록한 집은 제3호가 아님(사전-2021-법령해석재산-0622).
 */
import {
  CRT_BIG_FROM_YEAR, CRT_CLAUSES, CRT_DATES as D, CRT_NEVER_MONTHS, CRT_PRICE as P, CRT_VACANT_MONTHS, crtDeadline,
  type CrtClause, type CrtClauseNo,
} from "../../data/tax-tables/crtExclusionRules.ts";
import { RENTAL_DATES as R } from "../../data/tax-tables/rentalHousingRules.ts";
import { dutyOf, isAbolished, type ReqStatus, type YesNo } from "./longTermRental.ts";
import { toRental, type RentalTypeInput, type TypeReq } from "./rentalType.ts";
import { addMonths, fmtDate } from "./winWinRental.ts";

/** 종부세에만 필요한 답 */
export interface CrtInput {
  year: number;
  owner: "person" | "corp";
  /** 6.1. 현재 임대한 집 수(직접 지은 집은 같은 시·도에서). 빈 값이면 앞 칸의 "2호 이상 임대"를 쓴다 */
  units: "" | "1" | "2" | "30";
  /** 전용 149㎡ 이하 */
  area149: YesNo;
  /** 처음 합산배제를 신고하는 해의 6.1. 공시가격 */
  firstPrice: number | null;
  /** 6.1. 상태. never = 지은 뒤 한 번도 세놓지 않음 */
  status: "rented" | "empty" | "never";
  vacatedAt: string;
  /** 5%를 넘게 올린(1년 안에 다시 올린) 가장 최근 계약일 */
  raisedAt: string;
  /** 6.1. 현재 조정대상지역 */
  adjNow: YesNo;
  noticeAt: string;
  /** 상속 또는 재건축·재개발로 임대기간이 이어지는 취득 */
  inherited: boolean;
  publicSupport: boolean;
  /** 지은 집을 소유권보존등기 전에 임대등록했는지 */
  regBefore: YesNo;
  price2005: number | null;
  /** 지방 미분양 5호 이상 요건(제6호) */
  unsold: YesNo;
}
export const NO_CRT: Omit<CrtInput, "year"> = {
  owner: "person", units: "", area149: "", firstPrice: null, status: "rented", vacatedAt: "", raisedAt: "", adjNow: "", noticeAt: "",
  inherited: false, publicSupport: false, regBefore: "", price2005: null, unsold: "",
};
export type CrtAsk = "units" | "big" | "area149" | "firstPrice" | "vacatedAt" | "raisedAt" | "hadHome" | "adjNow" | "noticeAt" | "publicSupport" | "regBefore" | "price2005" | "unsold";

export interface CrtResult {
  id: "crt";
  name: string;
  verdict: ReqStatus;
  clause: CrtClauseNo | null;
  /** 이날까지 임대해야 줄어든 세금을 돌려내지 않는다 */
  until: string | null;
  reqs: TypeReq[];
  notes: string[];
  asks: Set<CrtAsk>;
}

const max = (...d: string[]) => d.filter(Boolean).sort().at(-1) ?? "";
const min = (...d: string[]) => d.filter(Boolean).sort()[0] ?? "";
const won = (n: number) => `${n / 100_000_000}억원`;
const RANK: Record<ReqStatus, number> = { ok: 0, wait: 1, check: 2, fail: 3 };
const worst = (reqs: TypeReq[]) => reqs.reduce<ReqStatus>((a, r) => (RANK[r.status] > RANK[a] ? r.status : a), "ok");
const ref = (part: string) => `종부령 §3 ${part}`;

/** 임대기간을 세기 시작하는 날. 단기를 장기로 바꾼 집은 민간임대주택법 시행령 제34조①3호(2025.6.2. 개정 뒤 4호)의 시점: 의무기간 안이면 처음 임대한 날, 끝난 뒤면 의무기간만큼 거슬러 올라간 날 */
export function crtStart(i: RentalTypeInput, no: CrtClauseNo): string {
  if (!i.applied || !i.bizReg) return "";
  const rentFrom = max(i.applied, i.leaseStart);
  if (no === 3) return max(rentFrom, D.before2005);
  if ((no === 7 || no === 8) && i.converted) {
    const duty = i.applied < "2015-12-29" ? 60 : 48;
    if (i.converted >= addMonths(rentFrom, duty)) return max(addMonths(i.converted, -duty), i.bizReg);
  }
  return max(rentFrom, i.bizReg, D.before2005);
}

/** 폐지유형이 의무기간이 끝나 자동 말소되는 날(민간임대주택법 제6조⑤). 해당 없으면 빈 값 */
function autoCancel(i: RentalTypeInput): string {
  const r = toRental(i);
  if (!r || !isAbolished(r) || !i.applied) return "";
  const from = max(i.applied, i.leaseStart);
  const end = dutyOf(r)?.end ?? (i.converted ? addMonths(crtStart(i, 8) || i.converted, 96) : addMonths(from, i.kind === "long" ? 120 : 60));
  return max(end, R.cancelFrom);
}

function pickClause(i: RentalTypeInput, c: CrtInput, taxDay: string): CrtClauseNo | null {
  const reg = max(i.applied, i.bizReg);
  if (i.supply === "build" && (c.status === "never" || i.leaseStart > taxDay)) return 4;
  if (reg <= D.oldRegTo) return i.supply === "build" ? 1 : 2;
  if (i.kind === "short6") return i.supply === "build" ? 10 : 11;
  if (i.kind === "long" || i.converted) return i.supply === "build" ? 7 : 8;
  return null;
}

export function judgeCrt(input: RentalTypeInput, c: CrtInput): CrtResult {
  const i: RentalTypeInput = input.kind === "short4" ? input : { ...input, converted: "" };
  const taxDay = `${c.year}-06-01`;
  const deadline = crtDeadline(c.year);
  const asks = new Set<CrtAsk>();
  const req = (key: string, title: string, part: string, status: ReqStatus, detail: string): TypeReq => ({ key, title, ref: part.startsWith("종부") ? part : ref(part), status, detail });
  const blank: CrtResult = { id: "crt", name: "종부세 합산배제", verdict: "wait", clause: null, until: null, reqs: [], notes: [], asks };

  if (i.kind === "none") return { ...blank, verdict: "fail", reqs: [req("reg", "임대 등록", "①", "fail", "시·군·구 임대사업자 등록과 세무서 사업자등록을 모두 해야 해요")] };
  if (!i.applied) return { ...blank, reqs: [req("reg", "임대 등록", "①", "wait", "임대사업자 등록일을 넣어 주세요")] };

  const deal = min(i.contracted, i.acquired);
  const units = c.units || (i.twoUnits ? "2" : "1");
  const big = units === "30" && c.year >= CRT_BIG_FROM_YEAR;
  const gone = !!toRental(i) && isAbolished(toRental(i)!);

  const own = (): TypeReq => {
    const t = "6.1. 현재 소유";
    const L = "종부법 §7 ①";
    if (!i.acquired) return req("own", t, L, "wait", "취득일을 넣어 주세요");
    if (i.acquired > taxDay) return req("own", t, L, "fail", `${c.year}.6.1.에는 아직 취득하지 않았어요`);
    if (i.sold && i.sold <= taxDay) return req("own", t, L, "fail", `${c.year}.6.1.에는 산 사람이 세금을 내요`);
    return req("own", t, L, "ok", `${fmtDate(i.acquired)} 취득`);
  };

  const reg = (): TypeReq => {
    const t = "임대 등록 두 곳";
    if (!i.bizReg) return req("reg", t, "①", "wait", "세무서 사업자등록일을 넣어 주세요");
    if (max(i.applied, i.bizReg) > deadline) return req("reg", t, "①", "fail", `${fmtDate(deadline)}까지 시·군·구와 세무서에 모두 등록해야 해요`);
    if (i.state !== "active") {
      if (!i.cancelled) return req("reg", t, "①", "wait", "말소일을 넣어 주세요");
      if (i.cancelled < taxDay) return req("reg", t, "①", "fail", `${fmtDate(i.cancelled)} 말소돼 ${c.year}.6.1.에는 등록임대가 아니에요`);
      if (i.cancelled === taxDay) return req("reg", t, "①", "check", "6.1. 당일 말소예요. 그날 등록이 남아 있었는지 시·군·구에 확인해 주세요");
    } else {
      const auto = autoCancel(i);
      if (auto && auto <= taxDay) return req("reg", t, "①", "check", `의무기간이 끝나 ${fmtDate(auto)}쯤 자동 말소됐을 집이에요. 등록 상태를 확인해 주세요`);
    }
    return req("reg", t, "①", "ok", `${fmtDate(max(i.applied, i.bizReg))}까지 모두 등록`);
  };

  const rented = (no: CrtClauseNo): TypeReq => {
    const t = no === 4 ? "임대한 적 없음, 2년 이내" : "6.1. 현재 임대";
    if (no === 4) {
      if (!i.acquired) return req("rent", t, "①4호다목", "wait", "사용승인일을 취득일 칸에 넣어 주세요");
      const last = addMonths(i.acquired, CRT_NEVER_MONTHS);
      return req("rent", t, "①4호다목", last >= taxDay ? "ok" : "fail", `사용승인 뒤 2년(${fmtDate(last)})까지만 돼요`);
    }
    if (i.leaseStart > taxDay || c.status === "never") return req("rent", t, "①", "fail", `${c.year}.6.1.에 임대를 시작하지 않았으면 안 돼요`);
    if (c.status === "rented") return req("rent", t, "①", "ok", "세입자가 있음");
    asks.add("vacatedAt");
    if (!c.vacatedAt || c.vacatedAt > taxDay) return req("rent", t, "⑦4호", "wait", "6.1. 전에 세입자가 나간 날을 넣어 주세요");
    const last = addMonths(c.vacatedAt, CRT_VACANT_MONTHS);
    if (last >= taxDay) return req("rent", t, "⑦4호", "ok", `비어 있어도 ${fmtDate(last)}까지 새 세입자가 들어오면 계속 임대로 봐요`);
    if (i.supply === "build" && no !== 3) {
      const end = dutyOf(toRental(i)!)?.end;
      if (!end) return req("rent", t, "⑦6호", "check", "직접 지은 집은 임대의무기간까지 계속 임대로 봐요. 의무기간이 끝났는지 확인해 주세요");
      if (end >= taxDay) return req("rent", t, "⑦6호", "ok", `직접 지은 집은 의무기간(${fmtDate(end)})까지 계속 임대로 봐요`);
    }
    return req("rent", t, "⑦4호", "fail", "2년 넘게 비어 있으면 계속 임대로 보지 않아요");
  };

  /** 임대를 시작한 날과 처음 신고하는 해 6.1. 중 하나라도 한도 이하면 된다 */
  const eitherPrice = (part: string, cap: number, area: string): TypeReq => {
    const t = `공시가격 ${won(cap)} 이하`;
    if (i.price === null && c.firstPrice === null) return req("price", t, part, "wait", "임대 시작 때 기준시가를 넣어 주세요");
    if (i.price !== null && i.price <= cap) return req("price", t, part, "ok", `${area}, 임대를 시작한 날 기준`);
    asks.add("firstPrice");
    if (c.firstPrice === null) return req("price", t, part, "wait", "임대를 시작한 날은 넘었어요. 처음 신고하는 해 6.1. 공시가격이 한도 이하면 돼요");
    return c.firstPrice <= cap ? req("price", t, part, "ok", `${area}, 처음 신고하는 해 6.1. 기준`) : req("price", t, part, "fail", `${area}, 임대를 시작한 날과 처음 신고하는 해 6.1. 모두 넘었어요`);
  };

  const buildPrice = (no: 1 | 4 | 7): TypeReq => {
    const part = `①${no}호${no === 4 ? "나" : "가"}목`;
    const tier = big && no !== 4 ? P.build.big : P.build.few;
    const label = big && no !== 4 ? "30호 이상 임대" : "직접 지은 집";
    const single = (cap: number): TypeReq => {
      if (no !== 4) return eitherPrice(part, cap, label);
      asks.add("firstPrice");
      const t = `6.1. 공시가격 ${won(cap)} 이하`;
      return req("price", t, part, c.firstPrice === null ? "wait" : c.firstPrice <= cap ? "ok" : "fail", c.firstPrice === null ? `${c.year}.6.1. 공시가격을 넣어 주세요` : "신고하는 해의 6.1. 기준");
    };
    if (!i.acquired) return req("price", "공시가격 한도", part, "wait", "사용승인일을 취득일 칸에 넣어 주세요");
    if (i.acquired >= D.buildCapFrom) return single(tier);
    const old = single(P.buildOld);
    if (c.year < CRT_BIG_FROM_YEAR || no === 4 || old.status !== "fail") return old;
    if (Math.min(i.price ?? Infinity, c.firstPrice ?? Infinity) > tier) return { ...old, title: `공시가격 ${won(tier)} 이하` };
    return req("price", "공시가격 한도", part, "check", `${fmtDate(D.buildCapFrom)} 전에 사용승인을 받은 집이라 한도가 6억원인지 ${won(tier)}인지 갈려요. 신고 전에 국세청에 확인해 주세요`);
  };

  const price = (no: CrtClauseNo): TypeReq => {
    if ((no === 2 || no === 8) && c.year >= CRT_BIG_FROM_YEAR) asks.add("big");
    const where = i.capital ? "capital" : "other";
    const area = i.capital ? "수도권" : "수도권 밖";
    if (no === 1 || no === 4 || no === 7) return buildPrice(no);
    if (no === 2 || no === 8) return eitherPrice(`①${no}호가목`, P.buy[where][big ? "big" : "few"], big ? `${area} 30호 이상 임대` : area);
    if (no === 10) return eitherPrice("①10호가목", P.short6Build, "직접 지은 집");
    if (no === 11) return eitherPrice("①11호가목", P.short6Buy[where], area);
    if (no === 6) return eitherPrice("①6호가목", P.unsold, "수도권 밖");
    asks.add("price2005");
    return req("price", "2005년 공시가격 3억원 이하", "①3호가목", c.price2005 === null ? "wait" : c.price2005 <= P.before2005 ? "ok" : "fail", c.price2005 === null ? "2005년 6.1. 공시가격을 넣어 주세요" : "2005년 6.1. 기준");
  };

  const area = (no: CrtClauseNo): TypeReq | null => {
    if (no === 3) return req("area", "국민주택규모 이하", "①3호가목", i.area85 ? "ok" : "fail", "전용 85㎡(수도권 밖 읍·면은 100㎡)까지");
    if (![1, 4, 6, 7, 10].includes(no)) return null;
    const part = `①${no}호가목`;
    if (i.area85) return req("area", "전용 149㎡ 이하", part, "ok", "전용 85㎡ 이하");
    asks.add("area149");
    return req("area", "전용 149㎡ 이하", part, c.area149 === "yes" ? "ok" : c.area149 === "no" ? "fail" : "wait", c.area149 ? "건축물대장의 전용면적 기준" : "전용면적을 확인해 주세요");
  };

  const term = (cl: CrtClause): { q: TypeReq | null; end: string } => {
    if (!cl.years) return { q: null, end: "" };
    const years = cl.years === 10 && i.applied < D.tenYearsFrom ? 8 : cl.years;
    const start = crtStart(i, cl.no);
    const t = `${years}년 이상 계속 임대`;
    const part = cl.no === 8 || cl.no === 11 ? `①${cl.no}호가목` : `①${cl.no}호나목`;
    if (!start) return { q: req("term", t, part, "wait", "등록일 두 가지를 넣어 주세요"), end: "" };
    const end = addMonths(start, years * 12);
    const span = `${fmtDate(start)}부터 ${fmtDate(end)}까지`;
    // 폐지유형의 자진·자동 말소는 기간을 못 채워도 돌려내지 않는다(제10조③). 말소 뒤에 판 것도 같다
    const stop = min(i.state === "active" ? "" : i.cancelled, i.sold);
    const forgiven = gone && i.state !== "active" && !!i.cancelled && (!i.sold || i.sold >= i.cancelled);
    if (stop && stop < end && !forgiven) return { q: req("term", t, "종부령 §10 ①", "check", `${fmtDate(end)} 전에 말소되거나 팔면 그동안 줄어든 세금과 이자를 내야 해요`), end };
    if (stop && stop < end) return { q: req("term", t, "종부령 §10 ③", "ok", `${fmtDate(i.cancelled)} 말소. 폐지된 유형이라 기간이 모자라도 줄어든 세금을 돌려내지 않아요`), end };
    return { q: req("term", t, part, "ok", span), end };
  };

  const raise = (cl: CrtClause, end: string): TypeReq | null => {
    if (!cl.rentCap) return null;
    const t = "임대료 5% 이하 인상";
    if (!input.overRaised) return req("raise", t, "⑧", "ok", "전세·월세 계약마다 봐요");
    asks.add("raisedAt");
    if (!c.raisedAt) return req("raise", t, "⑧", "wait", "5% 넘게 올린 계약일을 넣어 주세요");
    if (c.raisedAt < D.rentCapFrom) return req("raise", t, "⑧", "ok", `${fmtDate(D.rentCapFrom)} 전 계약은 보지 않아요`);
    const y = Number(c.raisedAt.slice(0, 4));
    if (c.year === y || c.year === y + 1) return req("raise", t, "⑧", "fail", `${y}년과 ${y + 1}년 두 해는 빠져요${end && c.raisedAt < end ? ". 앞서 줄어든 세금도 돌려내야 할 수 있어요" : ""}`);
    return req("raise", t, "⑧", "ok", c.year > y ? `${y}년과 ${y + 1}년만 빠지고 ${c.year}년은 다시 돼요` : `${c.year}년에는 어기지 않았어요`);
  };

  const twoUnits = (cl: CrtClause): TypeReq | null => {
    if (!cl.two) return null;
    asks.add("units");
    const same = cl.no !== 3;
    return req("units", same ? "같은 시·도에서 2호 이상" : "2호 이상", same ? "⑤" : "①3호", units === "1" ? "fail" : "ok", same ? "다른 시·도의 집은 합치지 않고, 다가구는 가구마다 1호로 세요" : "다가구는 가구마다 1호로 세요");
  };

  const excluded = (no: CrtClauseNo): TypeReq[] => {
    const out: TypeReq[] = [];
    if (no === 7 || no === 8) {
      if (i.converted >= D.abolishedFrom) out.push(req("convert", "장기로 바꾼 날", no === 7 ? "①7호" : "①8호나목", "fail", `${fmtDate(D.abolishedFrom)} 이후 단기에서 장기로 바꾼 집은 빠져요`));
    }
    if (no !== 8 && no !== 11) return out;
    const part = `①${no}호나목`;
    asks.add("publicSupport");
    if (no === 8 && i.apt && !i.converted && i.applied >= D.abolishedFrom)
      out.push(c.publicSupport ? req("apt", "아파트", part, "ok", "공공지원민간임대주택은 아파트도 돼요") : req("apt", "아파트", part, "fail", `${fmtDate(D.abolishedFrom)} 이후 등록 신청한 아파트는 빠져요`));
    const t = "조정대상지역 제외";
    const add = (s: ReqStatus, d: string) => out.push(req("adjusted", t, part, s, d));
    if (c.publicSupport && no === 8) {
      add("ok", "공공지원민간임대주택은 보지 않아요");
      return out;
    }
    if (c.owner === "person") {
      if (deal && deal <= D.adjustedExemptTo) add("ok", `${fmtDate(D.adjustedExemptTo)}까지 취득(계약)한 집은 보지 않아요`);
      else if (!deal) add("wait", "취득일을 넣어 주세요");
      else {
        asks.add("hadHome");
        if (!i.hadHome) add("wait", "취득할 때 세대에 다른 집이 있었는지 골라 주세요");
        else if (i.hadHome === "no") add("ok", "취득할 때 다른 집이 없었어요");
        else if (c.inherited) add("ok", "상속이나 재건축으로 임대기간이 이어지는 취득은 보지 않아요");
        else zone(deal, `${fmtDate(deal)} 취득(계약)`);
      }
      return out;
    }
    const filed = i.applied;
    if (max(filed, i.bizReg) <= D.corpExemptTo) add("ok", `법인이 ${fmtDate(D.corpExemptTo)}까지 등록을 신청했어요`);
    else zone(max(filed, i.bizReg), "법인 등록 신청", filed);
    return out;

    /** 6.1. 현재 조정대상지역이고 유효한 공고일보다 늦으면 빠진다 */
    function zone(day: string, what: string, first = day) {
      asks.add("adjNow");
      if (!c.adjNow) return add("wait", `${c.year}.6.1.에 조정대상지역인지 골라 주세요`);
      if (c.adjNow === "no") return add("ok", `${c.year}.6.1.에 조정대상지역이 아니면 보지 않아요`);
      asks.add("noticeAt");
      if (!c.noticeAt) return add("wait", "조정대상지역 지정 공고일을 넣어 주세요");
      const line = c.owner === "corp" ? max(c.noticeAt, D.corpExemptTo) : c.noticeAt;
      if (day <= line) return add("ok", `${what}이 공고일(${fmtDate(line)})보다 늦지 않아요`);
      if (first <= line) return add("check", `임대사업자 등록은 ${fmtDate(line)}까지 했지만 사업자등록이 늦어요. 세무서에 확인해 주세요`);
      return add("fail", c.owner === "corp" ? `법인이 ${fmtDate(line)} 뒤에 등록을 신청한 집은 빠져요` : `다른 집이 있는 세대가 공고일(${fmtDate(line)}) 뒤에 산 집은 빠져요`);
    }
  };

  const built = (no: CrtClauseNo): TypeReq | null => {
    if (![1, 4, 7, 10].includes(no) || !i.acquired || i.applied <= i.acquired) return null;
    asks.add("regBefore");
    const t = "보존등기 전 임대등록";
    if (!c.regBefore) return req("built", t, `①${no}호`, "wait", "소유권보존등기 전에 등록했는지 골라 주세요");
    return req("built", t, `①${no}호`, c.regBefore === "yes" ? "ok" : "fail", c.regBefore === "yes" ? "건설임대주택으로 봐요" : "보존등기 뒤에 등록하면 건설임대가 아니에요. 매입임대로 등록했으면 위에서 \"산 집\"을 골라 주세요");
  };

  const judge = (no: CrtClauseNo) => {
    const cl = CRT_CLAUSES[no];
    const { q, end } = term(cl);
    const extra = no === 6 ? req("unsold", "지방 미분양 5호 이상", "①6호", c.unsold === "yes" ? "ok" : c.unsold === "no" ? "fail" : "wait", "시·군·구 미분양주택 확인서와 매매계약서 사본을 신고할 때 내요") : null;
    const reqs = [own(), reg(), rented(no), built(no), extra, area(no), twoUnits(cl), price(no), q, raise(cl, end), ...excluded(no)].filter((x): x is TypeReq => !!x);
    return { no, cl, end, reqs, verdict: worst(reqs) };
  };

  const first = pickClause(i, c, taxDay);
  let best = first && judge(first);
  // 다른 호로 되는 집: 2005.1.5. 이전 임대(제3호), 지방 미분양(제6호)
  if (!best || best.verdict === "fail") {
    const alts: CrtClauseNo[] = [];
    if (i.applied <= D.before2005 && (i.leaseStart || i.applied) <= D.before2005) alts.push(3);
    const signed = i.contracted || i.acquired;
    const abolished = i.applied >= D.abolishedFrom && (i.kind === "short4" || (i.kind === "long" && i.apt));
    if (i.supply === "buy" && !i.capital && i.kind !== "short6" && !abolished && i.converted < D.abolishedFrom && signed >= D.unsoldFrom && signed <= (i.contracted ? D.unsoldTo : addMonths(D.unsoldTo, 36))) {
      asks.add("unsold");
      alts.push(6);
    }
    for (const no of alts) {
      const alt = judge(no);
      if (!best || RANK[alt.verdict] < RANK[best.verdict]) best = alt;
    }
  }
  if (!best)
    return { ...blank, verdict: "fail", reqs: [own(), reg(), req("kind", "대상 유형", "①", "fail", "2018.3.31. 뒤에 등록한 4년 단기는 대상이 아니에요")] };

  const { no, cl, end, reqs, verdict } = best;
  const notes = [
    `해마다 9.16.부터 9.30.까지 관할 세무서에 합산배제를 신고해야 빼 줘요. 한 번 신고하고 소유권과 전용면적이 그대로면 다음 해부터는 안 해도 돼요(제3조 제9항, 시행규칙 제2조).`,
    ...(cl.years ? [`의무기간을 못 채우면 그동안 줄어든 세금에 하루 10만분의 22의 이자를 더해 내요(종부세법 제17조 제5항, 영 제10조). 상속이면 돌아가신 분의 임대기간을 이어서 세요.`] : []),
    ...(no === 1 || no === 7 ? [`2호 이상 임대를 시작한 날의 공시가격과 기간으로 봐요. 임대 시작일이 집마다 다르면 두 번째 집을 세놓은 날을 넣으세요.`] : []),
    ...(reqs.some((q) => q.key === "adjusted" && q.status !== "ok") || (no === 8 && c.owner === "person") ? ["집이 없는 세대가 같은 날 여러 채를 사면 한 채만 조정대상지역 제외를 피해요(서면-2020-법령해석재산-2650)."] : []),
    ...(reqs.some((q) => q.key === "price" && q.status === "check")
      ? [
          "6억원으로 보는 근거: 대통령령 제31447호 부칙 제2조가 9억원 한도를 2021.2.17. 이후 사용승인분에만 적용하고, 국세청 집행기준 8-3-2도 그 조건을 그대로 적고 있어요.",
          "9억원(30호 이상 12억원)으로 보는 근거: 대통령령 제35352호가 2025.2.28. 이 목을 새로 쓰면서 부칙 제2조 제1항에 그날 이후 납세의무가 성립하는 분부터 적용한다고만 적었어요.",
        ]
      : []),
  ];
  return { id: "crt", name: `${cl.name}(제${no}호)`, verdict, clause: no, until: end || null, reqs, notes, asks };
}
