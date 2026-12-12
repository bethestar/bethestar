// 기준표 점검: node --experimental-strip-types --no-warnings scripts/check-tax-tables.mts
import assert from "node:assert/strict";
import { shiftDeadline, HOLIDAYS } from "../src/data/tax-tables/holidays.ts";
import { LATE_PAYMENT_DAILY_RATES, REFUND_ANNUAL_RATES, rateOn, splitByRate } from "../src/data/tax-tables/interestRates.ts";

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

console.log("기준표 점검 통과");
