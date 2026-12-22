// 기준표 점검: node --experimental-strip-types --no-warnings scripts/check-tax-tables.mts
import assert from "node:assert/strict";
import { shiftDeadline, HOLIDAYS } from "../src/data/tax-tables/holidays.ts";
import { LATE_PAYMENT_DAILY_RATES, LATE_PAYMENT_MONTHLY_RATE, REFUND_ANNUAL_RATES, rateOn, splitByRate } from "../src/data/tax-tables/interestRates.ts";
import { INCOME_TAX_RATES, incomeTaxOn, incomeTaxTableOn } from "../src/data/tax-tables/incomeTaxRates.ts";
import {
  GENERAL_TRANSFER_RATES,
  generalTransferTaxOn,
  shortTermRateOn,
  unregisteredRateOn,
} from "../src/data/tax-tables/transferTaxRates.ts";
import { LONG_TERM_DEDUCTION, ltdRateOn } from "../src/data/tax-tables/longTermDeduction.ts";
import { DESIGNATED_AREA_NOTICES, replayDesignatedAreas, isDesignatedOn } from "../src/data/tax-tables/designatedAreas.ts";

import { HOME_RULE_PERIODS, PREV_HOME_HIGH_PRICE, RENTAL_CLAUSES, homeRuleOn } from "../src/data/tax-tables/rentalHousingRules.ts";
import { SURCHARGE_RULES, surchargeExcludedOn, surchargeRuleOn } from "../src/data/tax-tables/transferSurcharge.ts";

// 공휴일: 날짜 형식·중복·오름차순
const dates = HOLIDAYS.map((h) => h.date);
assert.equal(new Set(dates).size, dates.length, "공휴일 날짜 중복");
assert.deepEqual([...dates].sort(), dates, "공휴일 오름차순 아님");
for (const d of dates) assert.equal(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10), d);

// 기한 미루기 (국세기본법 제5조 제1항)
assert.equal(shiftDeadline("2026-12-25").date, "2026-12-28"); // 금(기독탄신일) → 토 → 일 → 월
assert.equal(shiftDeadline("2027-01-10").date, "2027-01-11"); // 일 → 월
assert.equal(shiftDeadline("2027-01-25").date, "2027-01-25"); // 월, 그대로
assert.equal(shiftDeadline("2027-05-01").date, "2027-05-04"); // 토(노동절) → 일 → 월(대체공휴일) → 화
assert.equal(shiftDeadline("2027-10-10").date, "2027-10-12"); // 일 → 월(대체공휴일 한글날) → 화
assert.equal(shiftDeadline("2028-01-01").weekendOnly, true); // 2028년 목록 없음

// 이율
for (const table of [LATE_PAYMENT_DAILY_RATES, REFUND_ANNUAL_RATES]) {
  const froms = table.map((p) => p.from);
  assert.deepEqual([...froms].sort(), froms);
}
assert.equal(rateOn(LATE_PAYMENT_DAILY_RATES, "2019-02-11")!.num / rateOn(LATE_PAYMENT_DAILY_RATES, "2019-02-11")!.den, 0.0003);
assert.equal(rateOn(LATE_PAYMENT_DAILY_RATES, "2019-02-12")!.text, "1일 10만분의 25");
assert.equal(rateOn(LATE_PAYMENT_DAILY_RATES, "2026-12-12")!.text, "1일 10만분의 22");
assert.equal(rateOn(REFUND_ANNUAL_RATES, "2013-02-28")!.num, 40);
assert.equal(rateOn(REFUND_ANNUAL_RATES, "2013-03-01")!.num, 34);
assert.equal(rateOn(REFUND_ANNUAL_RATES, "2022-06-01")!.num, 12);
assert.equal(rateOn(REFUND_ANNUAL_RATES, "2012-02-29"), undefined);

// 기간 나누기: 2022.2.1.~2022.2.28. → 14일(10만분의 25) + 14일(10만분의 22)
const s = splitByRate(LATE_PAYMENT_DAILY_RATES, "2022-02-01", "2022-02-28")!;
assert.deepEqual(s.map((x) => [x.from, x.to, x.days, x.rate.num]), [["2022-02-01", "2022-02-14", 14, 25], ["2022-02-15", "2022-02-28", 14, 22]]);
// 가정: 미납세액 10,000,000원 → 10,000,000 × (14×25 + 14×22)/100,000 = 65,800원
const tax = 10_000_000;
const add = s.reduce((sum, x) => sum + (tax * x.days * x.rate.num) / x.rate.den, 0);
assert.equal(add, 65_800);
assert.equal(splitByRate(LATE_PAYMENT_DAILY_RATES, "2010-12-31", "2011-01-05"), undefined);

// 종합소득세 기본세율: 조문에 적힌 누진 기본세액이 앞 구간 계산과 맞는지
for (const t of INCOME_TAX_RATES) {
  let lower = 0;
  let acc = 0;
  for (const b of t.brackets) {
    assert.equal(b.base, acc, `${t.from} 기본세액 ${b.base} ≠ ${acc}`);
    if (b.upTo !== null) {
      acc += ((b.upTo - lower) * b.rate) / 100;
      lower = b.upTo;
    }
  }
}
for (let i = 1; i < INCOME_TAX_RATES.length; i++) {
  assert.ok(INCOME_TAX_RATES[i - 1].from < INCOME_TAX_RATES[i].from);
}
assert.equal(incomeTaxTableOn("1995-12-31"), null);
assert.equal(incomeTaxOn("2026-12-12", 100_000_000), 19_560_000); // 1,536만 + 1,200만×35%
assert.equal(incomeTaxOn("2022-12-31", 100_000_000), 20_100_000); // 1,590만 + 1,200만×35%
assert.equal(incomeTaxOn("2009-06-30", 50_000_000), 7_160_000); // 616만 + 400만×25%
assert.equal(incomeTaxOn("2011-12-31", 100_000_000), 20_100_000);
assert.equal(incomeTaxOn("2012-01-01", 400_000_000), 128_100_000); // 9,010만 + 1억×38%
assert.equal(incomeTaxOn("2001-12-31", 100_000_000), 27_000_000); // 1,900만 + 2,000만×40%
assert.equal(incomeTaxOn("2023-01-01", 1_200_000_000), 474_060_000); // 3억8,406만 + 2억×45%

// 양도소득세 일반 누진세율(제104조 제1항 제1호)
for (const t of GENERAL_TRANSFER_RATES) {
  if (!t.brackets) continue;
  let lower = 0;
  let acc = 0;
  for (const b of t.brackets) {
    assert.equal(b.base, acc, `양도 ${t.from} 기본세액 ${b.base} ≠ ${acc}`);
    if (b.upTo !== null) {
      acc += ((b.upTo - lower) * b.rate) / 100;
      lower = b.upTo;
    }
  }
}
assert.equal(generalTransferTaxOn("1995-12-31", 1), null);
assert.equal(generalTransferTaxOn("1998-12-31", 100_000_000), 41_000_000); // 2,100만 + 4,000만×50%
assert.equal(generalTransferTaxOn("2001-12-31", 100_000_000), 31_000_000); // 1,500만 + 4,000만×40%
assert.equal(generalTransferTaxOn("2003-06-30", 100_000_000), 24_300_000); // 제55조: 1,710만 + 2,000만×36%
assert.equal(generalTransferTaxOn("2006-06-30", 100_000_000), 24_300_000); // 자체 표(제55조는 8~35%)
assert.equal(generalTransferTaxOn("2008-12-31", 100_000_000), 24_300_000);
assert.equal(generalTransferTaxOn("2009-01-01", 100_000_000), 20_860_000); // 제55조: 1,666만 + 1,200만×35%
assert.equal(generalTransferTaxOn("2026-12-12", 100_000_000), 19_560_000);

// 장기보유특별공제율(제95조 제2항): 조문 표의 값과 대조
for (let i = 1; i < LONG_TERM_DEDUCTION.length; i++) {
  assert.ok(LONG_TERM_DEDUCTION[i - 1].from < LONG_TERM_DEDUCTION[i].from);
}
const g = (d: string, h: number) => ltdRateOn(d, { holdYears: h });
const o = (d: string, h: number, l?: number) => ltdRateOn(d, { holdYears: h, oneHouse: true, liveYears: l });
assert.equal(g("1995-12-31", 10), null);
assert.deepEqual([2, 3, 4, 5, 9, 10, 20].map((h) => g("2000-06-30", h)), [0, 10, 10, 15, 15, 30, 30]);
assert.deepEqual([10, 14, 15].map((h) => o("2007-06-30", h)), [30, 30, 45]);
assert.deepEqual([3, 4, 5, 9, 10, 15].map((h) => g("2008-02-01", h)), [10, 12, 15, 27, 30, 30]);
assert.deepEqual([10, 14, 15, 16].map((h) => o("2008-02-01", h)), [30, 42, 45, 45]);
assert.deepEqual([3, 10, 19, 20, 25].map((h) => o("2008-06-30", h)), [12, 40, 76, 80, 80]);
assert.deepEqual([3, 4, 9, 10, 12].map((h) => o("2009-01-01", h)), [24, 32, 72, 80, 80]);
assert.deepEqual([3, 9, 10, 15].map((h) => g("2018-12-31", h)), [10, 27, 30, 30]);
assert.deepEqual([3, 9, 10, 14, 15, 16].map((h) => g("2019-01-01", h)), [6, 18, 20, 28, 30, 30]);
assert.equal(o("2020-12-31", 10, 0), 80);
assert.equal(o("2021-01-01", 10, 0), 40);
assert.equal(o("2021-01-01", 10, 10), 80);
assert.equal(o("2026-12-12", 3, 2), 20); // 보유 12 + 거주 8
assert.equal(o("2026-12-12", 5, 3), 32); // 보유 20 + 거주 12
assert.equal(o("2026-12-12", 2, 2), 0);
assert.equal(LONG_TERM_DEDUCTION.find((p) => p.from === "2003-01-01")?.smallHighPriced?.[2][1], 50);

// 단기 보유·미등기 세율(제104조 제1항)
const st = (d: string, h: number, housing: boolean) => shortTermRateOn(d, { holdYears: h, housing });
assert.equal(st("1995-12-31", 0, true), undefined);
assert.equal(st("1998-12-31", 1, false), 50);
assert.equal(st("2001-12-31", 1, true), 40);
assert.equal(st("2003-12-31", 0, true), 36);
assert.equal(st("2003-12-31", 1, true), null);
assert.equal(st("2004-01-01", 0, false), 50);
assert.equal(st("2013-12-31", 1, true), 40);
assert.equal(st("2014-01-01", 0, true), 40);
assert.equal(st("2014-01-01", 1, true), null);
assert.equal(st("2014-01-01", 1, false), 40);
assert.equal(st("2021-05-31", 0, true), 40);
assert.equal(st("2021-06-01", 0, true), 70);
assert.equal(st("2026-12-12", 1, true), 60);
assert.equal(st("2026-12-12", 1, false), 40);
assert.equal(st("2026-12-12", 2, true), null);
assert.deepEqual(
  ["1995-12-31", "1996-01-01", "1999-01-01", "2002-01-01", "2004-01-01", "2026-12-12"].map(unregisteredRateOn),
  [null, 75, 65, 60, 70, 70],
);

// 지정지역(투기지역) 공고: 모든 해제가 앞선 지정과 맞아야 함
assert.equal(DESIGNATED_AREA_NOTICES.length, 49);
for (let i = 1; i < DESIGNATED_AREA_NOTICES.length; i++) {
  assert.ok(DESIGNATED_AREA_NOTICES[i - 1].date <= DESIGNATED_AREA_NOTICES[i].date);
}
const dzNow = replayDesignatedAreas("2026-12-12");
assert.deepEqual(dzNow.issues, []);
assert.deepEqual([...dzNow.housing].sort(), ["서울 강남구", "서울 서초구", "서울 송파구", "서울 용산구"]);
assert.deepEqual(dzNow.land, []);
const dz2012 = replayDesignatedAreas("2012-05-14");
assert.deepEqual([...dz2012.housing].sort(), ["서울 강남구", "서울 서초구", "서울 송파구"]);
assert.deepEqual(replayDesignatedAreas("2012-05-15").housing, []);
assert.deepEqual(replayDesignatedAreas("2017-08-02").housing, []);
assert.equal(isDesignatedOn("2003-04-29", "housing", "서울 강남구"), false);
assert.equal(isDesignatedOn("2003-04-30", "housing", "서울 강남구"), true);
assert.equal(isDesignatedOn("2008-11-06", "housing", "경기 수원시 영통구"), true); // 2003년 수원시 전체 지정
assert.equal(isDesignatedOn("2008-11-07", "housing", "경기 수원시 영통구"), false);
assert.equal(isDesignatedOn("2008-11-06", "land", "경기 고양시 일산동구"), true);
assert.equal(isDesignatedOn("2022-09-25", "housing", "세종 행정중심복합도시 건설 예정지역"), true);
assert.equal(isDesignatedOn("2022-09-26", "housing", "세종 행정중심복합도시 건설 예정지역"), false);
assert.equal(isDesignatedOn("2023-01-05", "housing", "서울 마포구"), false);

// 다주택·비사업용 토지 중과(제104조)
const sr = (d: string, k: Parameters<typeof surchargeRuleOn>[1], w = {}) => surchargeRuleOn(d, k, w)?.rate ?? null;
for (const r of SURCHARGE_RULES) assert.ok(r.to === null || r.from <= r.to, `중과 기간 뒤집힘 ${r.from}`);
assert.equal(sr("2003-12-31", "threeHouses"), null);
assert.deepEqual(sr("2004-01-01", "threeHouses"), { type: "flat", rate: 60 });
assert.deepEqual(sr("2009-03-15", "threeHouses"), { type: "flat", rate: 45 });
assert.deepEqual(sr("2009-03-16", "threeHouses"), { type: "basicPlus", plus: 0 });
assert.deepEqual(sr("2012-05-14", "threeHouses", { designated: true }), { type: "basicPlus", plus: 10 });
assert.equal(sr("2014-01-01", "threeHouses"), null);
assert.deepEqual(sr("2018-03-31", "threeHouses", { designated: true }), { type: "basicPlus", plus: 10 });
assert.equal(sr("2018-03-31", "threeHouses", { adjusted: true }), null);
assert.deepEqual(sr("2018-04-01", "threeHouses", { adjusted: true }), { type: "basicPlus", plus: 20 });
assert.deepEqual(sr("2026-12-12", "threeHouses", { adjusted: true }), { type: "basicPlus", plus: 30 });
assert.equal(sr("2026-12-12", "threeHouses"), null);
assert.equal(sr("2006-12-31", "twoHouses"), null);
assert.deepEqual(sr("2007-01-01", "twoHouses"), { type: "flat", rate: 50 });
assert.deepEqual(sr("2009-01-01", "twoHouses"), { type: "basicPlus", plus: 0 });
assert.equal(sr("2014-01-01", "twoHouses", { adjusted: true }), null);
assert.deepEqual(sr("2021-05-31", "twoHouses", { adjusted: true }), { type: "basicPlus", plus: 10 });
assert.deepEqual(sr("2021-06-01", "twoHouses", { adjusted: true }), { type: "basicPlus", plus: 20 });
assert.equal(sr("2006-12-31", "nonBusinessLand"), null);
assert.deepEqual(sr("2009-03-15", "nonBusinessLand"), { type: "flat", rate: 60 });
assert.deepEqual(sr("2015-12-31", "nonBusinessLand"), { type: "basicPlus", plus: 0 });
assert.deepEqual(sr("2015-12-31", "nonBusinessLand", { designated: true }), { type: "basicPlus", plus: 10 });
assert.deepEqual(sr("2016-01-01", "nonBusinessLand"), { type: "basicPlus", plus: 10 });
assert.deepEqual(sr("2026-12-12", "nonBusinessLand", { designated: true }), { type: "basicPlus", plus: 20 });
// 제8호 자체 세율표 = 그때 제55조 세율 + 10%p (시행본의 구간별 누적세액과 대조)
const nbl = (d: string, base: number) => incomeTaxOn(d, base)! + base * 0.1;
assert.equal(nbl("2016-01-01", 150_000_000), 52_600_000); // 2016.1.1. 시행본: 1억5천만원까지 5,260만원
assert.equal(nbl("2017-01-01", 500_000_000), 220_600_000); // 2017.1.1. 시행본: 5억원까지 2억2,060만원
assert.equal(nbl("2018-04-01", 500_000_000), 224_600_000); // 2018.4.1. 시행본: 5억원까지 2억2,460만원
assert.equal(nbl("2021-06-01", 1_000_000_000), 484_600_000); // 2021.6.1. 시행본: 10억원까지 4억8,460만원
assert.equal(nbl("2026-12-12", 1_000_000_000), 484_060_000); // 현행본: 10억원까지 4억8,406만원

// 다주택 중과 한시 배제(시행령 제167조의3 제1항 제12호의2), 지정납부기한 뒤 월 이자율
assert.equal(surchargeExcludedOn("2022-05-09", "threeHouses", 5), false);
assert.equal(surchargeExcludedOn("2022-05-10", "threeHouses", 2), true);
assert.equal(surchargeExcludedOn("2026-05-09", "twoHouses", 2), true);
assert.equal(surchargeExcludedOn("2026-05-10", "twoHouses", 10), false);
assert.equal(surchargeExcludedOn("2024-01-01", "twoHouses", 1), false);
assert.equal(surchargeExcludedOn("2024-01-01", "nonBusinessLand", 10), false);
assert.equal(LATE_PAYMENT_MONTHLY_RATE.num / LATE_PAYMENT_MONTHLY_RATE.den, 0.0067);

// 장기임대주택 규칙 표: 기간이 끊기거나 겹치지 않는지, 목마다 마지막 줄이 열려 있는지
for (const table of [HOME_RULE_PERIODS, PREV_HOME_HIGH_PRICE]) {
  table.forEach((p, i) => {
    const next = table[i + 1];
    if (!next) return assert.equal(p.to, null);
    assert.equal(new Date(Date.parse(`${p.to}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10), next.from);
  });
}
assert.deepEqual(RENTAL_CLAUSES.map((c) => c.clause).join(""), "가다마바아자");
for (const c of RENTAL_CLAUSES) {
  assert.equal(c.years.at(-1)!.appliedBefore, null, c.clause);
  assert.equal(c.price.at(-1)!.registeredBefore, null, c.clause);
}
assert.deepEqual([homeRuleOn("2019-02-11")!.once, homeRuleOn("2019-02-12")!.once, homeRuleOn("2025-02-27")!.once, homeRuleOn("2025-02-28")!.once], [false, true, true, false]);

console.log("기준표 점검 통과");
