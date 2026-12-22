/**
 * 조회한 필지에 대해 취득일·양도일(기준일)로 보유기간을 재고, 그날 적용되는 양도소득세율·장기보유특별공제율을 고른다.
 *
 * - 보유기간: 취득일부터 양도일까지(소득세법 제95조 제4항, 제104조 제2항). 기간 계산은 민법에 따른다(국세기본법 제4조).
 *   민법은 첫날을 넣지 않아(제157조) 취득일 다음 날부터 세고, 해당 연도의 같은 날 전날로 끝난다(제160조).
 *   그래서 "취득일의 N년 뒤 같은 날"이 양도일 이전이면 N년 이상 보유로 본다(예: 2020.3.1. 취득 → 2022.3.1. 양도는 2년).
 * - 세율·공제율 표는 src/data/tax-tables(PR 97~100)에서 가져온다.
 * - 다주택 중과(제104조 제7항), 비사업용 토지(제1항 제8호), 미등기(제10호), 1세대 1주택 비과세·고가주택(제89조·제95조 제3항)은
 *   여기서 판단하지 않는다. 주택 수·사용 현황을 화면만으로 알 수 없어서다.
 */
import { generalTransferBracketsOn, shortTermRateOn } from "@/data/tax-tables/transferTaxRates";
import { ltdPeriodOn, ltdRateOn } from "@/data/tax-tables/longTermDeduction";

const addYears = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y + n, m - 1, d));
  // 2.29. 취득처럼 그해에 같은 날이 없으면 그달 말일로 맞춘다
  if (t.getUTCMonth() !== m - 1) t.setUTCDate(0);
  return t.toISOString().slice(0, 10);
};
const addMonths = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, d));
  if (t.getUTCDate() !== d) t.setUTCDate(0);
  return t.toISOString().slice(0, 10);
};

/** 꽉 채운 햇수·개월수 */
export function holdingPeriod(acq: string, sale: string): { years: number; months: number } | null {
  if (!acq || !sale || acq >= sale) return null;
  let years = 0;
  while (addYears(acq, years + 1) <= sale) years++;
  const from = addYears(acq, years);
  let months = 0;
  while (months < 12 && addMonths(from, months + 1) <= sale) months++;
  return { years, months };
}

export interface TransferRateView {
  hold: { years: number; months: number };
  /** 적용 세율 설명. 수록 전 날짜면 null */
  rate: { text: string; basis: string } | null;
  /** 장기보유특별공제율(일반, 표 1). 3년 미만은 0, 수록 전 날짜면 null */
  ltdGeneral: number | null;
  /** 1세대 1주택(표 2) 보유분·거주분. 주택이 아니거나 수록 전이면 null */
  ltdOneHouse: { hold: number; live: number | null; total: number | null } | null;
}

export function transferRateView(opt: { acq: string; sale: string; housing: boolean; liveYears?: number }): TransferRateView | null {
  const hold = holdingPeriod(opt.acq, opt.sale);
  if (!hold) return null;
  const short = shortTermRateOn(opt.sale, { holdYears: hold.years, housing: opt.housing });
  let rate: TransferRateView["rate"] = null;
  if (typeof short === "number") {
    rate = { text: `${short}% (단일세율, 보유 ${hold.years < 1 ? "1년 미만" : "1년 이상 2년 미만"})`, basis: "소득세법 제104조 제1항(양도일 당시 단기 보유 세율)" };
  } else if (short !== undefined) {
    const b = generalTransferBracketsOn(opt.sale);
    if (b) rate = { text: `기본세율 ${b[0].rate}~${b[b.length - 1].rate}% 누진`, basis: "소득세법 제104조 제1항 제1호(양도일 당시 세율표)" };
  }
  const p = ltdPeriodOn(opt.sale);
  const ltdGeneral = p ? ltdRateOn(opt.sale, { holdYears: hold.years, housing: opt.housing, liveYears: opt.liveYears }) : null;
  let ltdOneHouse: TransferRateView["ltdOneHouse"] = null;
  if (opt.housing && p && (p.oneHouseHold || p.oneHouseLive)) {
    const holdOnly = ltdRateOn(opt.sale, { holdYears: hold.years, oneHouse: true, liveYears: 0 }) ?? 0;
    const withLive = opt.liveYears === undefined ? null : ltdRateOn(opt.sale, { holdYears: hold.years, oneHouse: true, liveYears: opt.liveYears });
    ltdOneHouse = { hold: holdOnly, live: withLive === null ? null : withLive - holdOnly, total: withLive };
  }
  return { hold, rate, ltdGeneral, ltdOneHouse };
}
