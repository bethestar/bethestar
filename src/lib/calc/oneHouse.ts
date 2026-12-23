/**
 * 1세대 1주택 비과세의 보유 2년·거주 2년 요건 판정 (소득세법 시행령 제154조 제1항·제5항·제6항·제8항)
 *
 * 날짜와 취득 당시 조정대상지역 여부로 알 수 있는 것만 판정한다. 1세대인지, 집이 몇 채인지, 일시적 2주택 같은 특례에
 * 맞는지는 이용자가 고른다(사용자 결정 2026-12-23). 거주 요건의 연혁은 residenceExemption.ts.
 *
 * 증여·상속의 날짜 기준(국세청·재정경제부 회신 본문 확인 2026-12-23)
 * - 따로 살던 분에게 받은 집: 보유·거주 모두 증여일·상속개시일부터. 조정대상지역도 그날 기준.
 *   서면-2023-부동산-0700(2023.5.15.), 재산세과-318(2009.1.29., 상속 전 함께 산 기간은 넣지 않음)
 * - 같은 세대였으면 같은 세대로 보유·거주한 기간을 더하고(제154조⑧3호, 재산세과-316 2009.1.29.), 조정대상지역은 처음 취득한 날 기준:
 *   서면-2024-부동산-2580(2024.7.17.), 사전-2020-법령해석재산-0836(2020.12.14.), 서면-2022-부동산-1182(2022.3.30.)
 * - 이월과세를 적용해 볼 때 보유기간은 증여한 분의 취득일부터(부동산거래관리과-451 2012.8.27., 서면-2022-부동산-1727 2022.11.2.),
 *   거주 요건이 있는지는 증여받은 날 기준(사전-2023-법규재산-0444 2023.10.24., 사전-2026-법규재산-0353 2026.3.26.),
 *   거주기간은 증여한 분과 같은 세대로 산 기간을 더함(부동산거래관리과-672 2010.5.13.)
 */
import { residenceOf, type ResPeriod } from "./capitalGains.ts";
import { HOLDING_YEARS, holdingRestart, RESIDENCE_YEARS, residenceRequirement } from "../../data/tax-tables/residenceExemption.ts";
import { holdYears } from "./period.ts";

/** 요건을 덜 채워도 되는 사유. 이용자가 고른다 */
export type OneHouseWaiver =
  /** 보유·거주 모두: 제154조①1호, 2호 가목, 2호 나·다목, 3호 */
  | "rental5"
  | "taken"
  | "abroad"
  | "hardship"
  /** 거주만: 제154조①5호, 제155조의3, 구 제154조①4호 */
  | "contract"
  | "winwin"
  | "registered";

export const WAIVERS: { key: OneHouseWaiver; label: string; hint: string; hold: boolean; law: string; from?: string; to?: string }[] = [
  { key: "taken", label: "협의매수·수용", hint: "사업인정고시 전에 취득한 집", hold: true, law: "소득세법 시행령 제154조 제1항 제2호 가목" },
  { key: "abroad", label: "해외이주·1년 이상 국외 취학·근무", hint: "세대 전원이 출국하고 2년 안에 양도, 출국일에 1주택", hold: true, law: "소득세법 시행령 제154조 제1항 제2호 나목·다목" },
  { key: "hardship", label: "취학·전근·요양 등으로 이사", hint: "그 집에 1년 이상 살았어야 함", hold: true, law: "소득세법 시행령 제154조 제1항 제3호" },
  { key: "rental5", label: "건설·공공임대로 살다가 분양받음", hint: "임차일부터 양도일까지 세대 전원이 5년 이상 거주", hold: true, law: "소득세법 시행령 제154조 제1항 제1호" },
  { key: "contract", label: "조정대상지역 지정 전에 계약", hint: "공고일까지 계약금을 냈고 그날 세대가 무주택", hold: false, law: "소득세법 시행령 제154조 제1항 제5호" },
  { key: "winwin", label: "상생임대주택", hint: "5% 이내 인상 등 요건을 갖춘 집", hold: false, law: "소득세법 시행령 제155조의3", from: "2022-08-02", to: "2029-12-31" },
  { key: "registered", label: "2019.12.16.까지 신청한 임대등록주택", hint: "세무서·지자체 등록을 모두 하고 의무임대기간을 채운 집", hold: false, law: "구 소득세법 시행령 제154조 제1항 제4호, 대통령령 제30395호 부칙 제38조" },
];

export interface OneHouseFacts {
  /** 취득 당시 조정대상지역이었는지(날짜는 requirementDate). 모르면 null */
  adjusted: boolean | null;
  waiver?: OneHouseWaiver | null;
  /** 상속·증여한 분과 같은 세대였으면: 그분의 취득일, 같은 세대로 보유하기 시작한 날(비우면 취득일) */
  family?: { acqDate: string; from?: string };
  /** 2021년 이후 다른 집을 과세로 팔아 1주택이 된 날(2021.1.1.~2022.5.9. 양도만) */
  lastSold?: string;
}

/** 조정대상지역이었는지를 보는 날 */
export const requirementDate = (acqDate: string, f: Pick<OneHouseFacts, "family">) => f.family?.acqDate || acqDate;

export interface OneHouseVerdict {
  ok: boolean;
  /** 보유기간을 세기 시작한 날과 햇수 */
  holdFrom: string;
  hold: number;
  holdOk: boolean;
  /** 거주 요건이 있는지. 취득 당시 조정대상지역인지 몰라 정할 수 없으면 null */
  needLive: boolean | null;
  needLiveWhy: string;
  live: number;
  liveOk: boolean;
  /** 표 2(제159조의4)의 거주 2년에 쓰는 햇수: 같은 세대 기간을 더하고 재기산은 하지 않음 */
  tableLive: number;
  /** 고른 예외가 받아들여졌는지 */
  waived: boolean;
  /** 못 갖춘 요건 */
  fails: string[];
}

export function judgeOneHouse(
  i: { acqDate: string; saleDate: string; residences?: ResPeriod[] },
  f: OneHouseFacts,
  /** 이월과세로 계산할 때: 증여한 분의 취득일, 배우자인지 */
  carry?: { acqDate: string; spouse: boolean },
): OneHouseVerdict {
  const { saleDate, residences = [] } = i;
  const later = (a: string, b?: string) => (b && b > a ? b : a);
  const family = f.family?.acqDate && f.family.acqDate <= i.acqDate ? later(f.family.acqDate, f.family.from) : null;
  const own = family && family < i.acqDate ? family : i.acqDate;
  const restart = f.lastSold ? holdingRestart({ saleDate, lastDisposal: { date: f.lastSold, kind: "taxedSale" } }) : null;
  const again = restart?.restart === true ? restart.startDate : undefined;

  const holdFrom = later(carry ? carry.acqDate : own, again);
  const hold = holdYears(holdFrom, saleDate);
  const liveBase = carry?.spouse ? carry.acqDate : own;
  const live = residenceOf(residences, later(liveBase, again), saleDate).years;
  const tableLive = residenceOf(residences, liveBase, saleDate).years;

  const req = residenceRequirement({ saleDate, acqDate: requirementDate(i.acqDate, f), adjustedAtAcq: f.adjusted !== false });
  const needLive = !req?.required ? false : f.adjusted === null ? null : true;

  const w = WAIVERS.find((x) => x.key === f.waiver && (!x.from || saleDate >= x.from) && (!x.to || saleDate <= x.to));
  // 3호는 그 집에 1년 이상 살았어야 한다
  const lived1 = w?.key !== "hardship" || tableLive >= 1;
  const holdOk = hold >= HOLDING_YEARS || Boolean(w?.hold && lived1);
  const liveOk = !needLive || live >= RESIDENCE_YEARS || Boolean(w && lived1);
  const fails: string[] = [];
  if (!holdOk) fails.push(`보유 ${hold}년`);
  if (!liveOk) fails.push(`거주 ${live}년`);
  return {
    ok: holdOk && liveOk, holdFrom, hold, holdOk, needLive, needLiveWhy: req?.reason ?? "", live, liveOk, tableLive,
    waived: Boolean(w && lived1 && (hold < HOLDING_YEARS || (needLive && live < RESIDENCE_YEARS))), fails,
  };
}
