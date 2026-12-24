/**
 * 비사업용 토지 기간기준 판정 (소득세법 제104조의3, 시행령 제168조의6·제168조의14)
 *
 * 토지를 사업에 쓴 기간인지(재촌자경, 재산세 별도합산·분리과세 등)는 이용자가 기간으로 넣고, 여기서는 그 일수로 가린다.
 * 근거(2026-12-23 조문·부칙·집행기준 본문 확인)
 * - 시행령 제168조의6: 소유 5년 이상·3년 이상 5년 미만·3년 미만으로 나눠 비사업용으로 쓴 기간이 정한 기간을 모두 넘으면 비사업용.
 *   "기간의 계산은 일수로 한다." 첫날은 빼고 끝날은 넣는다(집행기준 104의3-168의6-2~5의 예시 일수).
 * - 시행령 제168조의14①: 사용 금지·제한 등 부득이한 기간은 사업에 쓴 기간으로 본다. ②: 경매·공매는 최초 경매기일·공매일이 양도일.
 * - 시행령 제168조의14③: 아예 비사업용으로 보지 않는 토지. 3호나목의 5년은 2021.5.4. 이후 사업인정고시분부터, 그 전 고시는 2년
 *   (대통령령 제31659호 부칙 제4조).
 * - 취득일: 이월과세면 증여자의 취득일(부동산거래관리과-1112 2010.8.31.), 아니면 증여받은 날(부동산거래관리과-510 2012.9.25.).
 */
import { CRISIS_ACQUISITION } from "../../data/tax-tables/multiHomeRules.ts";
import { surchargeRuleOn } from "../../data/tax-tables/transferSurcharge.ts";
import { sameDayAfter } from "./period.ts";

export interface Span {
  from: string;
  /** null 이면 양도일까지 */
  to: string | null;
}

/** 시행령 제168조의14 제3항 */
export type LandExemption =
  /** 1의2호. 양도 때 도시지역(녹지지역·개발제한구역 제외)이면 안 된다 */
  | { type: "parents8"; city: boolean }
  /** 3호. 사업인정고시일 */
  | { type: "taken"; noticeOn: string }
  /** 4호 가목 */
  | { type: "clan" }
  /** 4호 나목 */
  | { type: "farmInherit" }
  /** 5호, 시행규칙 제83조의5 제4항 */
  | { type: "rule" };

export interface NonBizInput {
  /** all=가진 동안 내내 비사업용, spans=사업에 쓴 기간으로 판정 */
  mode: "all" | "spans";
  /** 사업에 쓴 기간과 부득이한 사유가 있던 기간 */
  spans?: Span[];
  /** 최초 경매기일·공매일 등 양도일로 보는 날 */
  judgedOn?: string;
  exempt?: LandExemption;
}

export interface NonBizTest {
  label: string;
  days: number;
  limit: number;
}
export interface NonBizVerdict {
  nonBiz: boolean;
  /** 판정 이유 한 줄과 근거 */
  why: string;
  ref: string;
  /** 기간기준 계산. 모두 넘으면 비사업용 */
  tests: NonBizTest[];
  /** 기준과 2일 안으로 맞닿아 세는 법에 따라 달라질 수 있는지 */
  close: boolean;
}

const DAY = 86_400_000;
const gap = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / DAY));
const back = (d: string, n: number) => sameDayAfter(d, -n).date ?? sameDayAfter(d, -n).monthEnd;

export function judgeNonBiz(i: NonBizInput, own: { acqDate: string; saleDate: string; inheritAcq?: string; inherited?: boolean }): NonBizVerdict {
  const no = (why: string, ref: string): NonBizVerdict => ({ nonBiz: false, why, ref, tests: [], close: false });
  const decree = (n: string) => `소득세법 시행령 제168조의14 제3항 ${n}`;
  const x = i.exempt;
  let failed = "";
  if (x?.type === "taken") {
    const years = x.noticeOn >= "2021-05-04" ? 5 : 2;
    const first = own.inheritAcq ?? own.acqDate;
    if (x.noticeOn <= "2006-12-31") return no("2006년까지 사업인정고시된 수용 토지", decree("제3호 가목"));
    if (first <= back(x.noticeOn, years)) return no(`사업인정고시일 ${years}년 전에 취득한 수용 토지`, decree("제3호 나목"));
    failed = `사업인정고시일 ${years}년 전에 취득하지 않아 수용 예외는 쓸 수 없음. `;
  } else if (x?.type === "parents8") {
    if (!x.city) return no("직계존속·배우자가 8년 이상 재촌자경한 땅을 상속·증여받음", decree("제1호의2"));
    failed = "양도 때 도시지역(녹지·개발제한 제외)이라 8년 재촌자경 예외는 쓸 수 없음. ";
  } else if (x?.type === "clan") {
    if (own.acqDate <= "2005-12-31") return no("종중이 2005년까지 취득한 농지", decree("제4호 가목"));
    failed = "종중 농지 예외는 2005년까지 취득한 것만. ";
  } else if (x?.type === "farmInherit") {
    const end = sameDayAfter(own.acqDate, 5);
    if (own.inherited && own.saleDate <= (end.date ?? end.monthEnd)) return no("상속받고 5년 안에 파는 농지", decree("제4호 나목"));
    failed = own.inherited ? "상속받고 5년이 지나 상속 농지 예외는 쓸 수 없음. " : "상속받은 농지가 아니라 상속 농지 예외는 쓸 수 없음. ";
  } else if (x?.type === "rule") return no("시행규칙 제83조의5 제4항의 부득이한 토지", decree("제5호"));
  if (i.mode === "all") return { nonBiz: true, why: `${failed}가진 동안 내내 비사업용`, ref: "소득세법 제104조의3 제1항", tests: [], close: false };

  const end = i.judgedOn && i.judgedOn < own.saleDate ? i.judgedOn : own.saleDate;
  const spans = (i.spans ?? [])
    .map((s) => ({ from: s.from < own.acqDate ? own.acqDate : s.from, to: !s.to || s.to > end ? end : s.to }))
    .filter((s) => s.from <= s.to)
    .sort((a, b) => a.from.localeCompare(b.from))
    .reduce<{ from: string; to: string }[]>((out, s) => {
      const last = out.at(-1);
      // 앞 기간이 끝난 다음 날 이어지면 한 기간이다
      if (last && gap(last.to, s.from) <= 1) last.to = s.to > last.to ? s.to : last.to;
      else out.push({ ...s });
      return out;
    }, []);
  /** from 부터 양도일까지 비사업용 일수 */
  const idle = (from: string) => gap(from, end) - spans.reduce((n, s) => n + gap(s.from < from ? from : s.from, s.to < from ? from : s.to), 0);
  const total = gap(own.acqDate, end);
  const y = (n: number) => back(end, n);
  const share = { label: "소유기간의 40%", days: idle(own.acqDate), limit: (total * 40) / 100 };
  const three = { label: "직전 3년 중 1년", days: idle(y(3)), limit: 365 };
  const tests: NonBizTest[] =
    own.acqDate <= y(5)
      ? [{ label: "직전 5년 중 2년", days: idle(y(5)), limit: 730 }, three, share]
      : own.acqDate <= y(3)
        ? [{ label: "소유기간에서 3년을 뺀 기간", days: idle(own.acqDate), limit: total - gap(y(3), end) }, three, share]
        : own.acqDate <= y(2)
          ? [{ label: "소유기간에서 2년을 뺀 기간", days: idle(own.acqDate), limit: total - gap(y(2), end) }, share]
          : [share];
  const nonBiz = tests.every((t) => t.days > t.limit);
  const loose = tests.every((t) => t.days > t.limit - 2);
  const strict = tests.every((t) => t.days > t.limit + 2);
  return { nonBiz, why: `${failed}${nonBiz ? "비사업용 기간이 기준을 모두 넘음" : "사업에 쓴 기간이 기준을 채움"}`, ref: "소득세법 시행령 제168조의6", tests, close: loose !== strict };
}

/** 기본세율에 더할 %p. 2009.3.16.~2012.12.31. 취득분은 0(법률 제9270호 부칙 제14조, 기획재정부 재산세제과-854 2018.10.10.) */
export function nonBizPlus(acqDate: string, saleDate: string, noCrisis = false): { plus: number; localPlus: number; crisis: boolean } {
  const crisis = !noCrisis && CRISIS_ACQUISITION.from <= acqDate && acqDate <= CRISIS_ACQUISITION.to;
  const rule = surchargeRuleOn(saleDate, "nonBusinessLand");
  const plus = crisis || rule?.rate.type !== "basicPlus" ? 0 : rule.rate.plus;
  // 지방세법 제103조의3①8호는 2028년에도 1.6~5.5%(기본세율 + 1%p) 그대로다
  return { plus, localPlus: Math.min(plus, 10), crisis };
}

/** 주택에 딸린 토지의 배율(시행령 제154조⑦·제168조의12, 2022.1.1. 이후 수도권 주거·상업·공업 3배) */
export type SiteZone = "capital" | "city" | "out";
export const houseSiteTimes = (zone: SiteZone, saleDate: string) => (zone === "out" ? 10 : zone === "capital" && saleDate >= "2022-01-01" ? 3 : 5);
