// 기장업체용 도구 점검: node --experimental-strip-types --no-warnings scripts/check-office-tools.mts
// 손으로 푼 값(주석의 산식)과 판정 결과를 맞춰 본다.
import assert from "node:assert/strict";
import { judgeDuty } from "../src/lib/calc/bookkeepingDuty.ts";
import { judgeVat, monthsToYearEnd, type VatInput } from "../src/lib/calc/simpleVat.ts";
import { checkWork, type WorkInput } from "../src/lib/calc/laborContract.ts";

let n = 0;
const ok = (f: () => void) => {
  f();
  n++;
};

/* ── 장부 의무(영 제208조⑤⑦) ── */
const duty = (rows: [string, number][], extra: Partial<Parameters<typeof judgeDuty>[0]> = {}) =>
  judgeDuty({ year: 2027, isNew: false, always: "none", rows: rows.map(([industry, amount]) => ({ industry, amount })), ...extra });
// 음식 1.2억(나목 1.5억, 주업종) + 도소매 0.6억 × 1.5/3 = 0.3억 → 1.5억, 미달 아님 → 복식
ok(() => assert.equal(duty([["food", 120_000_000], ["trade", 60_000_000]]).duty, "double"));
ok(() => assert.equal(duty([["food", 120_000_000], ["trade", 60_000_000]]).converted, 150_000_000));
// 음식 1.2억 + 도소매 0.5억 × 1/2 = 1.45억 < 1.5억 → 간편
ok(() => assert.equal(duty([["food", 120_000_000], ["trade", 50_000_000]]).duty, "simple"));
// 도소매 2.9억(가목 3억) + 전문서비스 0.05억 × 3/0.75 = 0.2억 → 3.1억 → 복식
ok(() => assert.equal(duty([["trade", 290_000_000], ["pro", 5_000_000]]).converted, 310_000_000));
// 부동산임대 7,499만 → 간편, 7,500만 → 복식(미달 아님)
ok(() => assert.equal(duty([["rent", 74_990_000]]).duty, "simple"));
ok(() => assert.equal(duty([["rent", 75_000_000]]).duty, "double"));
// 욕탕업 1.4억 → 규칙 제95조의2 1.5억 미달 → 간편
ok(() => assert.equal(duty([["bath", 140_000_000]]).duty, "simple"));
// 신규 → 간편, 전문직·의료 → 복식(수입금액 무관)
ok(() => assert.equal(duty([["rent", 999_000_000]], { isNew: true }).duty, "simple"));
ok(() => assert.equal(duty([["rent", 1]], { always: "pro" }).duty, "double"));
ok(() => assert.equal(duty([["rent", 1]], { always: "medical", isNew: true }).duty, "double"));
// 같은 업종 두 줄은 합친다: 임대 4천만 + 4천만 = 8천만 → 복식
ok(() => assert.equal(duty([["rent", 40_000_000], ["rent", 40_000_000]]).duty, "double"));

/* ── 간이과세(법 제61조, 영 제109조) ── */
const v0: VatInput = { corp: false, mode: "prev", baseYear: 2026, supply: 0, startDate: "", biz: "general", cityExcluded: false, otherGeneral: false, otherSupply: 0, otherRentSupply: 0, doubleEntry: false, acquired: false, acquiredSupply: 0 };
const vat = (p: Partial<VatInput>) => judgeVat({ ...v0, ...p });
ok(() => assert.equal(vat({ supply: 103_999_999 }).ok, true));
ok(() => assert.equal(vat({ supply: 104_000_000 }).ok, false));
ok(() => assert.equal(vat({ supply: 95_000_000 }).period, "2027년 7월 1일 ~ 2028년 6월 30일"));
// 개업 7.15 → 13−7 = 6개월, 5,000만 × 12/6 = 1억 → 가능 / 5,200만 → 1억400만 → 불가
ok(() => assert.equal(monthsToYearEnd("2026-07-15"), 6));
ok(() => assert.equal(monthsToYearEnd("2026-01-01"), 12));
ok(() => assert.equal(vat({ mode: "newLast", startDate: "2026-07-15", supply: 50_000_000 }).base, 100_000_000));
ok(() => assert.equal(vat({ mode: "newLast", startDate: "2026-07-15", supply: 52_000_000 }).ok, false));
// 부동산임대 4,799만 → 가능, 4,800만 → 불가, 다른 임대 1,000만 + 4,000만 → 불가
ok(() => assert.equal(vat({ biz: "rent", supply: 47_990_000 }).ok, true));
ok(() => assert.equal(vat({ biz: "rent", supply: 48_000_000 }).ok, false));
ok(() => assert.equal(vat({ biz: "rent", supply: 40_000_000, otherRentSupply: 10_000_000, otherSupply: 10_000_000 }).ok, false));
// 사업장 합계 6,000만 + 5,000만 = 1억1천만 → 불가(제61조①4호)
ok(() => assert.equal(vat({ supply: 60_000_000, otherSupply: 50_000_000 }).ok, false));
// 업종 배제·예외
ok(() => assert.equal(vat({ biz: "mfg", supply: 10_000_000 }).ok, false));
ok(() => assert.equal(vat({ biz: "mfg-consumer", supply: 10_000_000 }).ok, true));
ok(() => assert.equal(vat({ biz: "build-consumer", supply: 10_000_000 }).ok, true));
ok(() => assert.equal(vat({ biz: "pro", supply: 10_000_000 }).ok, false));
// 양수: 양수 뒤 9,000만 → 가능(8호 단서), 1억1천만 → 불가
ok(() => assert.equal(vat({ supply: 50_000_000, acquired: true, acquiredSupply: 90_000_000 }).ok, true));
ok(() => assert.equal(vat({ supply: 50_000_000, acquired: true, acquiredSupply: 110_000_000 }).ok, false));
ok(() => assert.equal(vat({ corp: true, supply: 1 }).ok, false));
ok(() => assert.equal(vat({ doubleEntry: true, supply: 1 }).ok, false));
// 국세청 고시 배제 종목·지역(영 제109조②9호): 해당하면 불가, 임대업에는 쓰지 않음(고시 제6조)
ok(() => assert.equal(vat({ noticeItem: true, supply: 1 }).ok, false));
ok(() => assert.equal(vat({ noticeArea: true, supply: 1 }).ok, false));
ok(() => assert.equal(vat({ biz: "rent", noticeArea: true, supply: 1 }).ok, true));

/* ── 근로계약(최저임금법 시행령 제5조, 근로기준법 제50·54·18조) ── */
const std = { start: "09:00", end: "18:00", breakMin: 60 };
const w5 = { 월: std, 화: std, 수: std, 목: std, 금: std };
const w0: WorkInput = { kind: "regular", days: w5, fullTimeDays: 5, payUnit: "month", pay: 0, fixedAllowance: 0, start: "2027-01-02" };
const warn = (c: ReturnType<typeof checkWork>) => c.issues.filter((x) => x.tone === "warn").map((x) => x.text);
// 주 40 + 주휴 8 = 48 × 365/7/12 = 208.571…시간
ok(() => assert.equal(Math.round(checkWork(w0).monthBase * 1000) / 1000, 208.571));
// 2027 월 2,236,300 ÷ 208.571 = 10,722 ≥ 10,700 통과 / 2,230,000 ÷ 208.571 = 10,691 < 10,700 경고
ok(() => assert.equal(warn(checkWork({ ...w0, pay: 2_236_300 })).length, 0));
ok(() => assert.equal(warn(checkWork({ ...w0, pay: 2_230_000 })).length, 1));
// 시간급 2026 10,319 → 경고, 10,320 → 통과
ok(() => assert.equal(warn(checkWork({ ...w0, payUnit: "hour", pay: 10_319, start: "2026-03-02" })).length, 1));
ok(() => assert.equal(warn(checkWork({ ...w0, payUnit: "hour", pay: 10_320, start: "2026-03-02" })).length, 0));
// 단시간 3일 × 5시간(휴게 30분) = 15시간 → 주휴 15 ÷ 5 = 3시간(별표2)
const p5 = { start: "09:00", end: "14:30", breakMin: 30 };
ok(() => assert.equal(checkWork({ ...w0, kind: "part", days: { 월: p5, 수: p5, 금: p5 } }).holidayHours, 3));
// 14시간 → 주휴 0(제18조③)
const p7 = { start: "09:00", end: "16:30", breakMin: 30 };
ok(() => assert.equal(checkWork({ ...w0, kind: "part", days: { 월: p7, 수: p7 } }).holidayHours, 0));
// 1일 9시간 → 8시간 초과 경고, 주 45시간 → 40시간 초과 경고
const l9 = { start: "09:00", end: "19:00", breakMin: 60 };
ok(() => assert.equal(warn(checkWork({ ...w0, days: { 월: l9, 화: l9, 수: l9, 목: l9, 금: l9 } })).length, 6));
// 4시간 근로·휴게 0 → 제54조① 단서 안내(경고 1)
ok(() => assert.equal(warn(checkWork({ ...w0, kind: "part", days: { 월: { start: "09:00", end: "13:00", breakMin: 0 } } })).length, 1));
// 일급 80,000 ÷ 8시간 = 10,000 < 10,320(2026) → 경고
ok(() => assert.equal(warn(checkWork({ ...w0, payUnit: "day", pay: 80_000, start: "2026-05-01" })).length, 1));

console.log(`기장업체용 도구 점검 통과: ${n}건`);
