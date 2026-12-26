// 계산기 점검: node --experimental-strip-types --no-warnings scripts/check-calcs.mts
// 손으로 푼 값(주석의 산식)과 계산 결과를 맞춰 본다.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dutyOf, judgeRental, type RentalInput } from "../src/lib/calc/longTermRental.ts";
import { findRentalType, start973, toRental, type RentalTypeInput } from "../src/lib/calc/rentalType.ts";
import { NO_LEGACY, legacyAsks, type LegacyInput } from "../src/lib/calc/legacyRental.ts";
import { deduct973, deduct974, exemptIncome975, relief975, shareByStdPrice } from "../src/lib/calc/rentalDeduction.ts";
import { NO_CRT, judgeCrt, type CrtInput } from "../src/lib/calc/crtExclusion.ts";
import { prevHomeIncome } from "../src/lib/calc/prevResidenceHome.ts";
import { calcCar, type CarInput } from "../src/lib/calc/carExpense.ts";
import { calcSettle, defaultWorkMonths } from "../src/lib/calc/retireSettle.ts";
import { calcRetireIncome, monthsOf, payDeduction, taxOf, unionMonths, yearsDeduction, type RetireInput } from "../src/lib/calc/retireIncome.ts";
import { calcAcq, temp2Years, houseRateBp, type AcqInput } from "../src/lib/calc/acquisitionTax.ts";
import { calcBurden, calcClaw, calcRelief, filingDue, reliefDef, type ClawInput, type ReliefInput, type ReliefKey } from "../src/lib/calc/acqRelief.ts";
import { calcCapitalGains, fullYears, residenceOf, type CgInput } from "../src/lib/calc/capitalGains.ts";
import { calcHouseTax, calcHouseTax2027, calcLandTax, housePropTax, ageAt, yearsHeld, type HouseIn } from "../src/lib/calc/comprehensiveRealEstateTax.ts";
import { increase, judgeWinWin, leaseMonths, saleDeadline, type WinWinInput } from "../src/lib/calc/winWinRental.ts";
import { judgeMultiHome, judgeNewHome, type Holding, type MultiHomeInput, type NewHomeInput } from "../src/lib/calc/multiHomeSurcharge.ts";
import { isGraceListed, isLocalZone } from "../src/data/tax-tables/multiHomeRules.ts";
import { BOK_BASE_RATES, bokBaseRateOn } from "../src/data/tax-tables/bokBaseRates.ts";

const base: CarInput = { biz: "corp", car: "passenger", special: false, since: "y2026", ev: false, months: 12, insured: true, nth: 1, plate: "na", logPct: null, buy: null, lease: null, rent: null };
const by = (r: ReturnType<typeof calcCar>, m: string) => r.results.find((x) => x.method === m)!;

// 1) 법인·12개월·보험 가입·운행기록 없음, 매입 6,000만원 + 유지비 600만원
//    감가상각 6,000만 ÷ 5 = 1,200만, 관련비용 1,800만 > 1,500만 → 비율 1,500/1,800
//    업무사용 1,500만, 감가상각 업무분 1,200만 × 1,500/1,800 = 1,000만 → 800만 초과 200만 이월 → 인정 1,300만
{
  const r = by(calcCar({ ...base, buy: { cost: 60_000_000, upkeep: 6_000_000 } }), "buy");
  assert.equal(r.total, 18_000_000);
  assert.equal(r.use, 15_000_000);
  assert.equal(r.depUse, 10_000_000);
  assert.equal(r.carry, 2_000_000);
  assert.equal(r.allowed, 13_000_000);
  assert.equal(r.deny, 3_000_000);
}
// 2) 리스 월 120만 × 12 = 1,440만, 보험료·자동차세 250만, 수선유지비 구분 없음, 별도 유지비 300만
//    감가상각비 상당액 (1,440만 − 250만) × 93% = 1,106.7만, 관련비용 1,740만 → 비율 1,500/1,740
//    업무사용 1,500만, 상당액 업무분 11,067,000 × 1,500/1,740 = 9,540,517.24 → 9,540,517, 이월 1,540,517 → 인정 13,459,483
{
  const r = by(calcCar({ ...base, lease: { monthly: 1_200_000, insTax: 2_500_000, repair: null, upkeep: 3_000_000 } }), "lease");
  assert.equal(r.depBase, 11_067_000);
  assert.equal(r.use, 15_000_000);
  assert.equal(r.depUse, 9_540_517);
  assert.equal(r.carry, 1_540_517);
  assert.equal(r.allowed, 13_459_483);
}
// 3) 렌트 월 130만 × 12 = 1,560만, 상당액 70% = 1,092만, 운행기록 업무비율 90%, 유지비 300만
//    관련비용 1,860만 × 90% = 1,674만, 상당액 업무분 1,092만 × 90% = 982.8만 → 182.8만 이월 → 인정 1,491.2만
{
  const r = by(calcCar({ ...base, logPct: 90, rent: { monthly: 1_300_000, upkeep: 3_000_000 } }), "rent");
  assert.equal(r.use, 16_740_000);
  assert.equal(r.depUse, 9_828_000);
  assert.equal(r.carry, 1_828_000);
  assert.equal(r.allowed, 14_912_000);
}
// 4) 법인 보험 미가입 → 0원, 번호판 미부착 → 0원
{
  assert.equal(by(calcCar({ ...base, insured: false, buy: { cost: 60_000_000, upkeep: 0 } }), "buy").allowed, 0);
  assert.equal(by(calcCar({ ...base, plate: "no", buy: { cost: 90_000_000, upkeep: 0 } }), "buy").allowed, 0);
}
// 5) 개인 복식부기·미가입: 1대째는 비율대로, 2대째 0원
{
  const one = by(calcCar({ ...base, biz: "double", insured: false, nth: 1, buy: { cost: 30_000_000, upkeep: 2_000_000 } }), "buy");
  assert.equal(one.allowed, 8_000_000); // 600만 + 200만 = 800만 ≤ 1,500만, 감가 600만 ≤ 800만
  assert.equal(by(calcCar({ ...base, biz: "double", insured: false, nth: 2, buy: { cost: 30_000_000, upkeep: 2_000_000 } }), "buy").allowed, 0);
}
// 6) 6개월 보유: 한도 750만·400만, 매입 5,000만 → 감가 500만, 유지비 300만 = 800만 > 750만 → 비율 750/800
//    업무사용 750만, 감가 업무분 500만 × 750/800 = 468.75만 → 68.75만 이월 → 인정 681.25만
{
  const r = by(calcCar({ ...base, months: 6, buy: { cost: 50_000_000, upkeep: 3_000_000 } }), "buy");
  assert.equal(r.use, 7_500_000);
  assert.equal(r.depUse, 4_687_500);
  assert.equal(r.carry, 687_500);
  assert.equal(r.allowed, 6_812_500);
}
// 7) 특정법인: 1,500→500만, 800→400만. 매입 3,000만(감가 600만) + 유지비 400만 = 1,000만 → 비율 500/1,000
//    업무사용 500만, 감가 업무분 300만 ≤ 400만 → 인정 500만
{
  const r = by(calcCar({ ...base, special: true, buy: { cost: 30_000_000, upkeep: 4_000_000 } }), "buy");
  assert.equal(r.allowed, 5_000_000);
}
// 8) 간편장부대상자·경차: 제한 없음
{
  assert.equal(by(calcCar({ ...base, biz: "simple", buy: { cost: 60_000_000, upkeep: 6_000_000 } }), "buy").allowed, 18_000_000);
  assert.equal(by(calcCar({ ...base, car: "excluded", insured: false, buy: { cost: 60_000_000, upkeep: 6_000_000 } }), "buy").allowed, 18_000_000);
}
// 8-2) 감가상각비 한도: 2026년까지 취득 800만, 2027년부터 전기·수소차 1,000만·그 밖 700만, 특정법인 400만
//      (법인세법 제27조의2③⑤·부칙 제22148호 제7조, 소득세법 제33조의2②·부칙 제22151호 제19조)
//      운행기록 100%, 유지비 0. 한도의 바로 아래·같은 값·바로 위(취득가액 = 감가상각비 × 5)
let carCap = 0;
for (const biz of ["corp", "double"] as const)
  for (const [since, ev, special, cap] of [
    ["y2026", false, false, 8_000_000],
    ["y2026", true, false, 8_000_000],
    ["y2027", false, false, 7_000_000],
    ["y2027", true, false, 10_000_000],
    ["y2026", false, true, 4_000_000],
    ["y2027", false, true, 4_000_000],
    ["y2027", true, true, 4_000_000],
  ] as const) {
    if (biz === "double" && special) continue;
    for (const months of [12, 6, 1])
      for (const d of [-1, 0, 1]) {
        const capM = Math.floor((cap * months) / 12);
        const dep = capM + d;
        const r = by(calcCar({ ...base, biz, since, ev, special, months, logPct: 100, buy: { cost: Math.ceil((dep * 60) / months), upkeep: 0 } }), "buy");
        assert.equal(r.depUse, dep);
        assert.equal(r.carry, Math.max(0, d));
        assert.equal(r.allowed, Math.min(dep, capM));
        carCap++;
      }
  }

// ── 퇴직정산
// 9) 2020 입사, 2026.11.30 퇴사, 보수총액 61,601,234, 근무월수 11
//    부과 1~11월 11개월, 보수월액 5,600,112(원 미만 버림)
//    건강 5,600,112 × 3.595% = 201,324.0 → 201,320 × 11 = 2,214,520
//    장기 201,320 × 13.14% = 26,453.4 → 26,450 × 11 = 290,950
//    고용 61,601,234 × 0.9% = 554,411.1 → 554,410
{
  const s = calcSettle({ hire: "", retire: "2026-11-30", total: 61_601_234, workMonths: 11, paidHealth: 2_200_060, paidLtc: 289_070, paidEmp: 559_660 });
  assert.ok(s.ok);
  if (s.ok) {
    assert.equal(s.chargeMonths, 11);
    assert.equal(s.monthlyPay, 5_600_112);
    assert.deepEqual(s.rows.map((x) => x.due), [2_214_520, 290_950, 554_410]);
    assert.deepEqual(s.rows.map((x) => x.diff), [14_460, 1_880, -5_250]);
    assert.equal(s.total, 11_090);
  }
}
// 10) 3.16 입사 → 4월부터, 9.10 퇴사 → 9월까지 6개월. 근무월수 기본값 3~9월 = 7
{
  assert.equal(defaultWorkMonths("2026-03-16", "2026-09-10"), 7);
  const s = calcSettle({ hire: "2026-03-16", retire: "2026-09-10", total: 21_000_000, workMonths: 7, paidHealth: 0, paidLtc: 0, paidEmp: 0 });
  assert.ok(s.ok && s.chargeMonths === 6 && s.warnings.length === 1);
}
// 11) 1일 입사 → 그 달부터
{
  const s = calcSettle({ hire: "2026-03-01", retire: "2026-03-31", total: 3_000_000, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 });
  assert.ok(s.ok && s.chargeMonths === 1 && s.rows[0].due === 107_850 && s.rows[1].due === 14_170 && s.rows[2].due === 27_000);
}
// 12) 4대사회보험 정보연계센터 모의계산(2026)과 같은 월 보험료 — 2026-12-14 대조값
for (const [pay, health, ltc, emp] of [
  [3_000_000, 107_850, 14_170, 27_000],
  [2_513_377, 90_350, 11_870, 22_620],
  [4_123_457, 148_230, 19_470, 37_110],
  [987_654, 35_500, 4_660, 8_880],
  [200_000, 10_080, 1_320, 1_800],
  [2_777_777, 99_860, 13_120, 24_990],
  [6_123_123, 220_120, 28_920, 55_100],
  // 장기요양을 "건강 근로자분 × 13.14%"로 하느냐 "보수월액 × 0.4724%"로 하느냐가 갈리는 금액 — 모의계산은 앞쪽(9,440)
  [2_000_424, 71_910, 9_440, 18_000],
  [3_100_777, 111_470, 14_640, 27_900],
  [4_444_123, 159_760, 20_990, 39_990],
  [2_876_543, 103_410, 13_580, 25_880],
]) {
  const s = calcSettle({ hire: "2026-01-01", retire: "2026-01-31", total: pay, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 });
  assert.ok(s.ok);
  if (s.ok) assert.deepEqual(s.rows.map((x) => x.monthly), [health, ltc, emp], `월 ${pay}`);
}
// 13) 상한: 고시 9,183,480 ÷ 2
{
  const s = calcSettle({ hire: "", retire: "2026-01-31", total: 130_000_000, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 });
  assert.ok(s.ok && s.rows[0].monthly === 4_591_740 && s.capped === "max");
}
// 14) 2027년 퇴사분 — 건강 7.19%·고용 1.8%는 그대로, 장기요양만 0.9994 ÷ 7.19 = 0.13899… → 13.90%(조문 산식 손계산, 사용자 제공 사례 없음)
//     건강 201,320 × 11 = 2,214,520 / 장기 201,320 × 13.90% = 27,983.48 → 27,980 × 11 = 307,780 / 고용 554,410
{
  const s = calcSettle({ hire: "", retire: "2027-11-30", total: 61_601_234, workMonths: 11, paidHealth: 2_200_060, paidLtc: 305_800, paidEmp: 559_660 });
  assert.ok(s.ok);
  if (s.ok) {
    assert.equal(s.year, 2027);
    assert.deepEqual(s.rows.map((x) => x.due), [2_214_520, 307_780, 554_410]);
    assert.equal(s.total, 14_460 + 1_980 - 5_250);
    assert.equal(s.warnings.length, 1);
  }
}
// 하한·상한: 바로 아래(보수월액을 1원 줄이면 산식값이 10원 낮아지는 곳)·같음·바로 위. [보수월액, 건강, 장기, 적용]
//     하한 10,080 ÷ 3.595% = 280,389.4…, 다음 10원 10,090 ÷ 3.595% = 280,667.5…
//     상한 4,591,740 ÷ 3.595% = 127,725,730.1…, 다음 10원 4,591,750 ÷ 3.595% = 127,726,008.3…
for (const [pay, health, ltc, capped] of [
  [280_389, 10_080, 1_400, "min"],
  [280_390, 10_080, 1_400, ""],
  [280_667, 10_080, 1_400, ""],
  [280_668, 10_090, 1_400, ""],
  [127_725_730, 4_591_730, 638_250, ""],
  [127_725_731, 4_591_740, 638_250, ""],
  [127_726_008, 4_591_740, 638_250, ""],
  [127_726_009, 4_591_740, 638_250, "max"],
] as const) {
  const s = calcSettle({ hire: "2027-01-01", retire: "2027-01-31", total: pay, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 });
  assert.ok(s.ok);
  if (s.ok) {
    assert.deepEqual([s.rows[0].monthly, s.rows[1].monthly, s.capped], [health, ltc, capped], `2027 월 ${pay}`);
    assert.equal(s.warnings.length, capped ? 2 : 1);
  }
}
// 입사일: 1일(그 달부터)·2일(다음 달부터)·같은 달 입퇴사·전년 12월 31일 입사
for (const [hire, retire, months] of [
  ["2027-03-01", "2027-05-31", 3],
  ["2027-03-02", "2027-05-31", 2],
  ["2027-03-01", "2027-03-01", 1],
  ["2027-03-02", "2027-03-31", 0],
  ["2026-12-31", "2027-01-01", 1],
  ["2027-12-31", "2027-12-31", 0],
] as const) {
  const s = calcSettle({ hire, retire, total: 3_000_000, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 });
  assert.ok(s.ok && s.chargeMonths === months, `${hire}~${retire}`);
}
// 15) 연도 경계·순서 오류 막기
for (const [retire, ok] of [["2025-12-31", false], ["2026-01-01", true], ["2026-12-31", true], ["2027-01-01", true], ["2027-12-31", true], ["2028-01-01", false]] as const)
  assert.equal(calcSettle({ hire: "", retire, total: 1, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 }).ok, ok, retire);
assert.equal(calcSettle({ hire: "2026-05-01", retire: "2026-04-30", total: 1, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 }).ok, false);

// ── 취득세 ── [과세표준 × 세율] 손계산. 배열 = [취득세, 지방교육세, 농어촌특별세]
const acq0: AcqInput = { who: "person", cause: "buy", kind: "house", price: 0, sharePct: null, small: false, houses: 1, adjusted: false, temp2: false, excluded: false, inheritOneHouse: false, giftOver3: false, giftFamilyOneHouse: false };
const acqCases: [string, Partial<AcqInput>, [number, number, number]][] = [
  // 5억 × 1% / × 1% × 50% × 20% = 0.1% / × 2% × 10% = 0.2%
  ["1주택 5억", { price: 500_000_000 }, [5_000_000, 500_000, 1_000_000]],
  // 7억: (7억 × 2/3억 − 3)/100 = 0.016666… → 0.0167 = 1.67%, 85㎡ 이하 농특 비과세
  ["1주택 7억 85㎡ 이하", { price: 700_000_000, small: true }, [11_690_000, 1_169_000, 0]],
  // 8억: 0.023333… → 2.33%
  ["1주택 8억", { price: 800_000_000 }, [18_640_000, 1_864_000, 1_600_000]],
  // 6.5억: 0.013333… → 1.33%; 교육세 650,000,000 × 1.33% × 10% = 864,500
  ["1주택 6.5억", { price: 650_000_000 }, [8_645_000, 864_500, 1_300_000]],
  // 712,345,678: 2V/3,000,000 = 474.897… → 475 → 1.75%; 12,466,049.4 → 12,466,040 / 1,246,604.9 → 1,246,600 / 1,424,691.4 → 1,424,690
  ["1주택 712,345,678", { price: 712_345_678 }, [12_466_040, 1_246_600, 1_424_690]],
  ["1주택 10억", { price: 1_000_000_000 }, [30_000_000, 3_000_000, 2_000_000]],
  ["1주택 6억 경계", { price: 600_000_000 }, [6_000_000, 600_000, 1_200_000]],
  // 2주택 조정 → 4% + 2% × 200% = 8%, 교육 (4−2)% × 20% = 0.4%, 농특 (2 + 4)% × 10% = 0.6%
  ["2주택 조정 6억", { price: 600_000_000, houses: 2, adjusted: true }, [48_000_000, 2_400_000, 3_600_000]],
  ["2주택 조정 일시적", { price: 600_000_000, houses: 2, adjusted: true, temp2: true }, [6_000_000, 600_000, 1_200_000]],
  ["2주택 비조정", { price: 600_000_000, houses: 2 }, [6_000_000, 600_000, 1_200_000]],
  ["3주택 비조정 → 8%", { price: 300_000_000, houses: 3 }, [24_000_000, 1_200_000, 1_800_000]],
  // 3주택 조정 → 12%, 농특 (2 + 8)% × 10% = 1%
  ["3주택 조정 → 12%", { price: 300_000_000, houses: 3, adjusted: true }, [36_000_000, 1_200_000, 3_000_000]],
  ["4주택 비조정 → 12%", { price: 300_000_000, houses: 4 }, [36_000_000, 1_200_000, 3_000_000]],
  ["3주택 조정 중과 제외", { price: 300_000_000, houses: 3, adjusted: true, excluded: true }, [3_000_000, 300_000, 600_000]],
  ["법인 3억 85㎡ 이하", { who: "corp", price: 300_000_000, small: true }, [36_000_000, 1_200_000, 0]],
  // 지분 50%, 지분 가액 4억 → 전체 8억 → 2.33%
  ["지분 50% 4억", { price: 400_000_000, sharePct: 50 }, [9_320_000, 932_000, 800_000]],
  // 상속 2.8%, 교육 (2.8−2)% × 20% = 0.16%, 농특 0.2%
  ["상속 주택 5억", { cause: "inherit", price: 500_000_000 }, [14_000_000, 800_000, 1_000_000]],
  // 상속 1가구 1주택: 2.8 − 2 = 0.8%, 교육 0.16%, 농특 비과세
  ["상속 1가구 1주택", { cause: "inherit", price: 500_000_000, inheritOneHouse: true }, [4_000_000, 800_000, 0]],
  ["상속 농지 1억", { cause: "inherit", kind: "farm", price: 100_000_000 }, [2_300_000, 60_000, 200_000]],
  ["증여 주택 비조정 4억", { cause: "gift", price: 400_000_000 }, [14_000_000, 1_200_000, 800_000]],
  ["증여 조정 3억 이상 → 12%", { cause: "gift", price: 400_000_000, adjusted: true, giftOver3: true }, [48_000_000, 1_600_000, 4_000_000]],
  ["증여 조정 1세대1주택 가족", { cause: "gift", price: 400_000_000, adjusted: true, giftOver3: true, giftFamilyOneHouse: true }, [14_000_000, 1_200_000, 800_000]],
  ["신축 주택 85㎡ 이하", { cause: "build", price: 300_000_000, small: true }, [8_400_000, 480_000, 0]],
  ["상가 매매 10억", { kind: "other", price: 1_000_000_000 }, [40_000_000, 4_000_000, 2_000_000]],
  ["농지 매매 1억", { kind: "farm", price: 100_000_000 }, [3_000_000, 200_000, 200_000]],
];
for (const [name, patch, want] of acqCases) {
  const r = calcAcq({ ...acq0, ...patch });
  assert.ok(r.ok, name);
  if (r.ok) assert.deepEqual(r.rows.map((x) => x.amount), want, name);
}
// 면세점(지방세법 제17조①): 50만원까지 0, 50만 1원부터 과세(상가 4% → 20,000.04 → 20,000)
for (const [price, want] of [[499_999, 0], [500_000, 0], [500_001, 20_000]]) {
  const r = calcAcq({ ...acq0, kind: "other", price });
  assert.ok(r.ok && r.rows[0].amount === want, `면세점 ${price}`);
}
// 일시적 2주택 처분 기한(시행령 제28조의5①, 부칙 제36736호 제2조): [종전도 조정, 예전 규정] → 년
for (const [prev, old, want] of [[false, false, 3], [false, true, 3], [true, true, 3], [true, false, 2]] as [boolean, boolean, 2 | 3][]) {
  const i = { ...acq0, price: 600_000_000, houses: 2, adjusted: true, temp2: true, temp2PrevAdjusted: prev, temp2OldRule: old };
  assert.equal(temp2Years(i), want);
  const r = calcAcq(i);
  assert.ok(r.ok && r.warnings.some((w) => w.includes(`취득한 날부터 ${want}년 안에`)));
}
// 6억 초과 9억 이하 세율 경계: 6억 1원 → 1.00%, 9억 → 3.00%
assert.equal(houseRateBp(600_000_001), 100);
assert.equal(houseRateBp(900_000_000), 300);
assert.equal(houseRateBp(750_000_000), 200);
assert.equal(calcAcq({ ...acq0, who: "corp", cause: "inherit", price: 1 }).ok, false);

// ── 취득세 감면 ── 손계산. 배열 = 낼 [취득세, 지방교육세, 농어촌특별세]
const rel0 = (key: ReliefKey, p: Partial<ReliefInput> = {}): ReliefInput => ({ key, acqDate: "2027-03-02", met: reliefDef(key).needs.map((n) => n.key), metro: true, firstType: "general", popArea: "out", extraPct: 0, joint: true, farmHome: false, ...p });
const relCases: [string, Partial<AcqInput>, ReliefInput, [number, number, number] | null][] = [
  // 7억 1.67% = 11,690,000 − 200만. 교육세 1,169,000 × 969/1169 = 969,000
  ["생애최초 7억 85㎡ 이하", { price: 700_000_000, small: true }, rel0("first"), [9_690_000, 969_000, 0]],
  // 85㎡ 초과: (2% 14,000,000 − 200만) × 10% + 200만 × 20% = 1,600,000
  ["생애최초 7억 85㎡ 초과", { price: 700_000_000 }, rel0("first"), [9_690_000, 969_000, 1_600_000]],
  ["생애최초 200만원 아래(면제)", { price: 199_999_999, small: true }, rel0("first"), [0, 0, 0]],
  ["생애최초 12억", { price: 1_200_000_000, small: true }, rel0("first"), [34_000_000, 3_400_000, 0]],
  ["생애최초 12억 1원", { price: 1_200_000_001, small: true }, rel0("first"), null],
  // 비아파트 수도권 6억까지 300만원, 넘으면 200만원
  ["생애최초 비아파트 6억", { price: 600_000_000, small: true }, rel0("first", { firstType: "small" }), [3_000_000, 300_000, 0]],
  ["생애최초 비아파트 6억 1원", { price: 600_000_001, small: true }, rel0("first", { firstType: "small" }), [4_000_000, 400_000, 0]],
  // 부부 공동 50%씩: 지분 3.5억, 전체 7억 1.67% = 5,845,000 − 100만
  ["생애최초 지분 50%", { price: 350_000_000, sharePct: 50, small: true }, rel0("first"), [4_845_000, 484_500, 0]],
  ["출산 9억", { price: 900_000_000, small: true }, rel0("birth"), [22_000_000, 2_200_000, 0]],
  // 3억 1% = 300만: 25% = 75만(한도와 같음). 조례 25%p 더하면 150만
  ["인구감소 3억", { price: 300_000_000, small: true }, rel0("pop"), [2_250_000, 225_000, 0]],
  ["인구감소 3억 조례 25%p", { price: 300_000_000, small: true }, rel0("pop", { extraPct: 25 }), [1_500_000, 150_000, 0]],
  ["지방 미분양 2026년 말일", { price: 300_000_000, small: true }, rel0("unsold", { acqDate: "2026-12-31" }), [2_250_000, 225_000, 0]],
  ["지방 미분양 2027년", { price: 300_000_000, small: true }, rel0("unsold", { acqDate: "2027-01-01" }), null],
  ["서민주택 1억 1원 아래", { price: 99_999_999, small: true }, rel0("small40"), [0, 0, 0]],
  ["서민주택 1억", { price: 100_000_000, small: true }, rel0("small40"), null],
  // 최소납부: 취득세 200만원까지 면제, 넘으면 85%
  ["등록임대 2억", { price: 200_000_000, small: true }, rel0("rental60"), [0, 0, 0]],
  ["등록임대 2.1억", { price: 210_000_000, small: true }, rel0("rental60"), [315_000, 31_500, 0]],
  // 원시 2.8% 5,600,000 − 280만, 교육세 절반. 농특 (400만 − 280만) × 10%, 감면분 비과세
  ["농어촌 주택개량 2억", { cause: "build", price: 200_000_000 }, rel0("rural"), [2_800_000, 160_000, 120_000]],
  // 농지 3% 50%, 농특 2% × 50% × 10%, 감면분 비과세
  ["귀농인 농지 1억", { kind: "farm", price: 100_000_000 }, rel0("returnFarm"), [1_500_000, 100_000, 100_000]],
];
for (const [name, patch, q, want] of relCases) {
  const r = calcRelief({ ...acq0, ...patch }, q);
  assert.deepEqual(r.ok ? [r.after.acq, r.after.edu, r.after.farm] : null, want, name);
}
assert.equal(calcRelief({ ...acq0, price: 700_000_000 }, { ...rel0("first"), met: [] }).ok, false);
// 부담부증여: 8억 가운데 채무 3억. 유상 3억 × 2.33%(전체 8억 기준), 무상 5억 × 3.5%
{
  const b = calcBurden({ base: { ...acq0, cause: "gift", price: 800_000_000 }, debt: 300_000_000, family: true, proven: true });
  assert.ok(b.ok);
  if (b.ok) assert.deepEqual([b.total.acq, b.total.edu, b.total.farm, b.debtOnlyGap], [6_990_000 + 17_500_000, 699_000 + 1_500_000, 600_000 + 1_000_000, 4_389_000]);
  const g = calcBurden({ base: { ...acq0, cause: "gift", price: 800_000_000 }, debt: 300_000_000, family: true, proven: false });
  assert.ok(g.ok && g.total.acq === 28_000_000 && g.paid === null);
}
// 추징: 취득 2027.3.2. 생애최초, 3년 되는 날까지는 추징, 다음 날부터 아님
{
  const base = { ...acq0, price: 700_000_000, small: true };
  const rl = calcRelief(base, rel0("first"));
  assert.ok(rl.ok);
  const q: ClawInput = { acqDate: "2027-03-02", reason: "sell", causeDate: "2028-05-10", leaseEnd: "", useDate: "", payDate: "", partPct: 100, noInterest: false };
  if (rl.ok) {
    // 기한 2027.5.4.(5.1. 토, 5.2. 일, 5.3. 대체공휴일) 다음 날부터 372일 × 200만 × 0.022% = 163,680
    assert.equal(filingDue("2027-03-02", "buy"), "2027-05-04");
    const c = calcClaw(base, rl, q);
    assert.ok(c.ok && c.hit && c.interestDays === 372 && c.interest === 163_680 && c.total === 2_363_680 && c.due === "2028-07-10");
    for (const [d, hit] of [["2030-03-01", true], ["2030-03-02", true], ["2030-03-03", false]] as const) {
      const x = calcClaw(base, rl, { ...q, causeDate: d });
      assert.ok(x.ok && x.hit === hit, `추징 3년 ${d}`);
    }
    // 무신고가산세 감면: 기한 뒤 1개월 50%, 3개월 30%, 6개월 20%, 그 뒤 없음
    for (const [d, pct, no] of [["2028-07-10", 0, 0], ["2028-07-11", 50, 200_000], ["2028-08-10", 50, 200_000], ["2028-08-11", 30, 280_000], ["2028-10-10", 30, 280_000], ["2028-10-11", 20, 320_000], ["2029-01-10", 20, 320_000], ["2029-01-11", 0, 400_000]] as const) {
      const x = calcClaw(base, rl, { ...q, payDate: d });
      assert.ok(x.ok && x.hit && x.noFileCutPct === pct && x.noFile === no, `가산세 ${d}`);
    }
  }
  // 2025년 이전 취득: 2024.5.20. 취득, 기한 7.19. → 2027.2.1. 927일
  const past = { key: "first" as const, acq: 2_000_000, edu: 200_000, due: "" };
  const p = calcClaw(base, null, { ...q, acqDate: "2024-05-20", causeDate: "2027-02-01" }, past);
  assert.ok(p.ok && p.hit && p.interestDays === 927 && p.interest === 407_880 && p.total === 2_607_880);
  assert.equal(calcClaw(base, null, { ...q, acqDate: "2024-05-20", causeDate: "2025-12-31" }, past).ok, false);
  // 일시적 2주택: 둘 다 조정대상지역 2년. 8% − 3%, 교육세 0.4% − 0.3%
  const t2 = { ...acq0, price: 900_000_000, small: true, houses: 2, adjusted: true, temp2: true, temp2PrevAdjusted: true };
  const t = calcClaw(t2, null, { ...q, reason: "" });
  assert.ok(t.ok && t.hit && t.causeDate === "2029-03-03" && t.interest === 0 && t.tax.acq === 45_000_000 && t.tax.edu === 900_000);
  // 농특세 납부지연가산세: 법정납부기한이 2027.1.1. 이후면 납부일까지, 그 전이면 납부일 전날까지(법률 제22143호 부칙 제5조①)
  // 농특세 360만원 × 일수 × 10만분의 22. 60일째가 2026.12.31. / 2027.1.1.(공휴일 → 1.4.)
  const farmLate = (acqDate: string, payDate: string, due: string) => {
    const x = calcClaw({ ...t2, small: false }, null, { ...q, reason: "", acqDate, payDate });
    assert.ok(x.ok && x.hit && x.tax.farm === 3_600_000 && x.due === due, `농특세 기한 ${acqDate}`);
    const local = x.ok && x.hit ? [x.tax.acq, x.tax.edu].reduce((a, n) => a + Math.floor((n * x.lateDays * 22) / 1_000_000) * 10, 0) : 0;
    return x.ok && x.hit ? x.late - local : -1;
  };
  for (const [acqDate, due, payDate, want] of [
    ["2024-10-31", "2026-12-31", "2026-12-31", 0],
    ["2024-10-31", "2026-12-31", "2027-01-01", 0],
    ["2024-10-31", "2026-12-31", "2027-01-08", 5_540],
    ["2024-11-01", "2027-01-04", "2027-01-04", 0],
    ["2024-11-01", "2027-01-04", "2027-01-05", 790],
    ["2024-11-01", "2027-01-04", "2027-01-12", 6_330],
    ["2024-11-01", "2027-01-04", "2027-02-04", 24_550],
  ] as const) assert.equal(farmLate(acqDate, payDate, due), want, `농특세 가산세 ${payDate}`);
}

// ── 종합부동산세 ──
const crtH = (price: number, p: Partial<HouseIn> = {}): HouseIn => ({ price, sharePct: 100, prevPrice: null, propTax: null, propOne: false, excluded: false, special: "none", ...p });
const crtOne = (r: ReturnType<typeof calcHouseTax>) => {
  assert.ok(r.ok);
  return r.ok ? r.results : [];
};
// 재산세: 6억 × 60% = 3.6억 → 57만 + 6천만 × 0.4% = 81만, 10억 → 6억 → 177만(지방세법 §111①3호나목)
assert.equal(housePropTax(600_000_000, 10000, false), 810_000);
assert.equal(housePropTax(1_000_000_000, 10000, false), 1_770_000);
// 1세대 1주택 5억(9억 이하 특례세율): 5억 × 44% = 2.2억 → 12만 + 7천만 × 0.2% = 26만(§111의2, 영 §109①2호나목)
assert.equal(housePropTax(500_000_000, 10000, true), 260_000);
// 1세대 1주택 20억: 20억 × 45% = 9억(특례세율 안 됨) → 57만 + 6억 × 0.4% = 297만
assert.equal(housePropTax(2_000_000_000, 10000, true), 2_970_000);
// 나이·보유: 생일 당일 한 살, 같은 날 돌아오면 1년
assert.equal(ageAt("1966-06-01", "2026-06-01"), 60);
assert.equal(ageAt("1966-06-02", "2026-06-01"), 59);
assert.equal(yearsHeld("2021-06-01", "2026-06-01"), 5);
assert.equal(yearsHeld("2021-06-02", "2026-06-01"), 4);
{
  // 2주택 6억 + 10억: 과세표준 (16억 − 9억) × 60% = 4.2억, 산출 150만 + 1.2억 × 0.7% = 234만
  // 재산세 공제 258만 × (4.2억 × 60% × 0.4% = 100.8만) ÷ (9.6억 → 321만) = 810,168
  // 종부세 2,340,000 − 810,168 = 1,529,832 → 1,529,830, 농특 305,960
  const [d] = crtOne(calcHouseTax({ who: "person", status: "other", houses: [crtH(600_000_000), crtH(1_000_000_000)], birth: "", acquired: "", prevTotal: null }));
  assert.deepEqual([d.base, d.gross, d.propCredit, d.crt, d.farm], [420_000_000, 2_340_000, 810_168, 1_529_830, 305_960]);
}
{
  // 1세대 1주택 20억, 만 68세(30%)·보유 13년(40%): 과세표준 (20억 − 12억) × 60% = 4.8억, 산출 276만
  // 재산세 297만 × (4.8억 × 45% × 0.4% = 86.4만) ÷ 297만 = 86.4만 → 189.6만 × 70% = 132.72만 공제 → 568,800
  // 상한: 작년 18억 → 재산세 261만 + 종부세 (6억×60%=3.6억 → 192만 − 64.8만 = 127.2만) × 30% = 381,600 → 2,991,600 × 150% = 4,487,400 > 3,538,800
  const [d] = crtOne(calcHouseTax({ who: "person", status: "one", houses: [crtH(2_000_000_000, { propOne: true, prevPrice: 1_800_000_000 })], birth: "1958-03-02", acquired: "2012-07-01", prevTotal: null }));
  assert.deepEqual([d.base, d.gross, d.propCredit, d.creditRate, d.credit, d.prevTotal, d.capExcess, d.crt, d.farm], [480_000_000, 2_760_000, 864_000, 70, 1_327_200, 2_991_600, 0, 568_800, 113_760]);
}
{
  // 3주택 이상 중과: 10억 × 3채 = 30억 − 9억 = 21억 × 60% = 12.6억 → 960만 + 0.6억 × 2% = 1,080만
  // 재산세 177만 × 3 = 531만, 공제 531만 × (12.6억 × 60% × 0.4% = 302.4만) ÷ (18억 → 57만 + 15억 × 0.4% = 657만) = 2,444,054
  // 상한: 직전 연도 500만 × 150% = 750만, 올해 531만 + 8,355,946 = 13,665,946 → 초과 6,165,946 → 종부세 219만
  const [d] = crtOne(calcHouseTax({ who: "person", status: "other", houses: [crtH(1e9), crtH(1e9), crtH(1e9)], birth: "", acquired: "", prevTotal: 5_000_000 }));
  assert.deepEqual([d.gross, d.propCredit, d.capExcess, d.crt, d.farm], [10_800_000, 2_444_054, 6_165_946, 2_190_000, 438_000]);
}
{
  // 법인 3주택 각 3억: 공제 0, 9억 × 60% = 5.4억 × 5% = 2,700만, 상한 없음
  const [d] = crtOne(calcHouseTax({ who: "corp", status: "other", houses: [crtH(3e8), crtH(3e8), crtH(3e8)], birth: "", acquired: "", prevTotal: 1 }));
  assert.equal(d.gross, 27_000_000);
  assert.equal(d.capExcess, 0);
  // 재산세 공제(법인): 재산세 3억×60%=1.8억 → 27만 ×3 = 81만, 분자 누진(5.4억×60%=3.24억) = 66.6만, 분모 누진(9억×60%=5.4억) = 153만
  //   81만 × 66.6만 ÷ 153만 = 352,588 — 홈택스 종부세 간이세액계산(2026 귀속)과 같음(2026-12-15 대조)
  assert.equal(d.propCredit, 352_588);
  assert.equal(d.crt, 26_647_410);
}
{
  // 법인 1주택 8억: 과세표준 4.8억 × 2.7% = 1,296만, 재산세 129만, 분자 누진(2.88억) = 54만 = 분모와 비례해 공제 54만 → 1,242만
  const [d] = crtOne(calcHouseTax({ who: "corp", status: "other", houses: [crtH(8e8)], birth: "", acquired: "", prevTotal: null }));
  assert.equal(d.propCredit, 540_000);
  assert.equal(d.crt, 12_420_000);
}
{
  // 부부 공동명의 20억 반반: 각자 10억 − 9억 = 1억 × 60% = 6천만 × 0.5% = 30만 − 재산세 공제 137,076 → 162,920 ×2
  //   (재산세 지분 148.5만, 공제 = 148.5만 × (6천만 × 45% × 0.4% = 10.8만) ÷ (4.5억 → 117만))
  // 특례: 위 1세대 1주택 20억과 같은 568,800 → 각자 과세(합계 391,000)가 유리
  const r = crtOne(calcHouseTax({ who: "person", status: "couple", houses: [crtH(2_000_000_000, { propOne: true, sharePct: 50 })], birth: "1958-03-02", acquired: "2012-07-01", prevTotal: null }));
  assert.deepEqual(r.map((x) => x.crt), [325_840, 568_800]);
  assert.equal(r[0].total, 391_000);
}
{
  // 1주택 15억 + 지방 저가주택 3억: 12억 공제, (18억 − 12억) × 60% = 3.6억 → 192만
  // 재산세 일반 60%: 15억 → 9억 → 297만, 3억 → 1.8억 → 27만(19.5만 + 3천만 × 0.25%) = 324만
  // 공제 324만 × (3.6억 × 60% × 0.4% = 86.4만) ÷ (10.8억 → 369만) = 758,634 → 1,161,366
  // 세액공제는 지방 저가주택분(3/18) 빼고: 1,161,366 × 15/18 = 967,805 × 40%(보유 10년, 만 59세) = 387,122
  const [d] = crtOne(
    calcHouseTax({ who: "person", status: "onePlus", houses: [crtH(1_500_000_000), crtH(300_000_000, { special: "local" })], birth: "1967-01-01", acquired: "2016-01-01", prevTotal: null }),
  );
  assert.deepEqual([d.base, d.gross, d.propCredit, d.creditRate, d.credit, d.crt], [360_000_000, 1_920_000, 758_634, 40, 387_122, 774_240]);
}
{
  // 토지: 종합합산 20억 → 15억 × 1% = 1,500만, 재산세 14억 → 25만 + 13억 × 0.5% = 675만, 공제 = 15억 × 70% × 0.5% = 525만
  //       별도합산 100억 → 20억 × 0.5% = 1,000만, 재산세 70억 → 280만 + 60억 × 0.4% = 2,680만, 공제 20억 × 70% × 0.4% = 560만
  const r = calcLandTax({ price: 2e9, propTax: null, prevPrice: null, prevTotal: null }, { price: 1e10, propTax: null, prevPrice: null, prevTotal: null });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.parts.map((p) => [p.gross, p.propTotal, p.propCredit, p.crt]), [
      [15_000_000, 6_750_000, 5_250_000, 9_750_000],
      [10_000_000, 26_800_000, 5_600_000, 4_400_000],
    ]);
    assert.equal(r.farm, 2_830_000);
  }
}

// ── 원천징수 세액·간이지급명세서 기한 (src/lib/calc/withholding.ts)
import { calcWithholding, type WhInput } from "../src/lib/calc/withholding.ts";
{
  const w = (p: Partial<WhInput>) => calcWithholding({ kind: "biz", payDate: "2027-01-25", amount: 1_000_000, half: false, actualCost: 0, filedDate: "", ...p });
  // 1) 사업소득 2027.1.25 지급 100만원: 2%(법률 제22151호 제129조①3호) 20,000 + 지방 2,000 = 22,000, 실지급 978,000, 3%였다면 33,000
  //    간이지급명세서 2027.2.28(일) → 3.1 삼일절 → 3.2
  {
    const r = w({});
    assert.equal(r.ratePct, 2);
    assert.equal(r.incomeTax, 20_000);
    assert.equal(r.localTax, 2_000);
    assert.equal(r.net, 978_000);
    assert.equal(r.oldTotal, 33_000);
    assert.equal(r.slip!.raw, "2027-02-28");
    assert.equal(r.slip!.date, "2027-03-02");
    assert.equal(r.pay!.raw, "2027-02-10");
  }
  // 2) 2026.12.31 지급 1,234,567원: 3% = 37,037.01 → 37,030, 지방 3,703 → 3,700, 실지급 1,193,837
  {
    const r = w({ payDate: "2026-12-31", amount: 1_234_567 });
    assert.equal(r.ratePct, 3);
    assert.equal(r.incomeTax, 37_030);
    assert.equal(r.localTax, 3_700);
    assert.equal(r.net, 1_193_837);
    assert.equal(r.oldTotal, null);
  }
  // 3) 보험모집·방문판매·음료배달, 의료보건 용역은 2027년에도 3%(소득세법 제129조①3호 가목·나목)
  assert.equal(w({ kind: "biz-yearend" }).incomeTax, 30_000);
  assert.equal(w({ kind: "biz-medical" }).incomeTax, 30_000);
  // 4) 인적용역 기타소득 50만원: 필요경비 30만, 소득금액 20만 × 20% = 40,000, 지방 4,000
  {
    const r = w({ kind: "other", payDate: "2027-03-15", amount: 500_000 });
    assert.equal(r.incomeAmount, 200_000);
    assert.equal(r.incomeTax, 40_000);
    assert.equal(r.localTax, 4_000);
  }
  // 5) 기타소득 12만원: 소득금액 48,000 ≤ 5만 → 과세최저한
  {
    const r = w({ kind: "other", amount: 120_000 });
    assert.equal(r.belowThreshold, true);
    assert.equal(r.incomeTax, 0);
  }
  // 6) 상용 근로소득 2027.1 지급, 2027.7.30 제출: 월 기한 3.2는 넘었지만 반기 기한 7.31(토)→8.2 안이라 가산세 면제
  {
    const r = w({ kind: "wage", amount: 3_000_000, filedDate: "2027-07-30" });
    assert.equal(r.penalty!.status, "waived");
    assert.equal(r.penalty!.amount, 0);
  }
  // 7) 상용 근로소득 2026.3 지급분은 반기 제출: 2026.7.31(금)
  {
    const r = w({ kind: "wage", payDate: "2026-03-25" });
    assert.equal(r.slipHalfWage, true);
    assert.equal(r.slip!.date, "2026-07-31");
  }
  // 8) 사업소득 2027.5.20 지급 100만원, 7.10 제출: 기한 6.30, 1개월 이내 → 100만 × 0.125% = 1,250
  {
    const r = w({ payDate: "2027-05-20", filedDate: "2027-07-10" });
    assert.equal(r.slip!.date, "2027-06-30");
    assert.equal(r.penalty!.status, "late1m");
    assert.equal(r.penalty!.amount, 1_250);
  }
  // 9) 같은 건 8.10 제출: 1개월 넘음 → 0.25% = 2,500
  assert.equal(w({ payDate: "2027-05-20", filedDate: "2027-08-10" }).penalty!.amount, 2_500);
  // 10) 반기납부자 2027.3.5 지급 → 원천세 7.10(토) → 7.12
  {
    const r = w({ payDate: "2027-03-05", half: true });
    assert.equal(r.pay!.raw, "2027-07-10");
    assert.equal(r.pay!.date, "2027-07-12");
  }
  console.log("withholding ok");
}

{
  // 국세청 서면-2023-부동산-2107(2024.6.17.) 적용 예시: A 15억(재산세 1세대 1주택 45%) + B 9억(60%) → 가중 평균 50.625%
  // 과세표준 (24억 − 9억) × 60% = 9억, 분자 9억 × 50.625% × 0.4% = 1,822,500, 분모 24억 × 50.625% = 12.15억 → 4,230,000
  // 재산세 3,600,000 × 1,822,500 ÷ 4,230,000 = 1,551,063
  const [d] = crtOne(calcHouseTax({ who: "person", status: "other", houses: [crtH(1_500_000_000, { propOne: true }), crtH(900_000_000)], birth: "", acquired: "", prevTotal: null }));
  assert.deepEqual([d.base, d.propTotal, d.propCredit], [900_000_000, 3_600_000, 1_551_063]);
  assert.ok(d.warnings.some((w) => w.includes("50.625%")));
}

{
  // 1주택 15억 + 인구감소지역 주택 3억(조특법 §71의2②) → 1세대 1주택자(12억 공제), 주택 수 1. 68세·16년 보유 80%
  // 과세표준 (18억 − 12억) × 60% = 3.6억, 산출 1,920,000, 재산세 3,240,000 × (3.6억×60%×0.4%) ÷ 누진(10.8억) = 758,634
  // 2026: 제9조⑦이 4종만 열거 → 세액공제 1,161,366 × 80% = 929,092 → 232,270 (독립 Python 검산 일치)
  const H = (sp: "pop" | "unsold") => calcHouseTax({ who: "person", status: "onePlus", houses: [crtH(1_500_000_000), crtH(300_000_000, { special: sp })], birth: "1958-01-01", acquired: "2010-01-01", prevTotal: null });
  for (const sp of ["pop", "unsold"] as const) {
    const [d] = crtOne(H(sp));
    assert.deepEqual([d.deduct, d.base, d.houseCount, d.propCredit, d.credit, d.crt, d.farm], [1_200_000_000, 360_000_000, 1, 758_634, 929_092, 232_270, 46_450]);
  }
}

/* ── 종부세 2027년(법률 제22153호, 2026.12.22. 공포) ── */
const e = (n: number, res: boolean[], resYears: number | null = null) => ({ prices: Array(n).fill(null) as (number | null)[], resident: res, resYears, ratio: 70 });
{
  // 2027: 개정법 제9조⑦5·6호 — 인구감소지역·지방 준공후미분양 주택분 산출세액을 세액공제에서 뺌 → 지방 저가주택과 같은 결과
  const run = (sp: "pop" | "unsold" | "local") => crtOne(calcHouseTax2027({ who: "person", status: "onePlus", houses: [crtH(1_500_000_000), crtH(300_000_000, { special: sp })], birth: "1958-01-01", acquired: "2010-01-01", prevTotal: null }, e(2, [true, false], 16)))[0];
  const loc = run("local");
  for (const sp of ["pop", "unsold"] as const) {
    const d = run(sp);
    assert.deepEqual([d.houseCount, d.credit, d.crt], [loc.houseCount, loc.credit, loc.crt]);
    assert.ok(d.credit < Math.floor((d.afterProp * d.creditRate) / 100));
    assert.ok(d.warnings.some((w) => w.includes(sp === "pop" ? "2029.12.31." : "2027.12.31.")));
  }
}
{
  // 1주택 거주 20억, 비율 70%: (20억 − 14억) × 70% = 4.2억 → 150만 + 1.2억 × 0.7% = 234만
  // 재산세(2027년은 1주택 특례비율 없음 → 60%) 12억 → 417만, 공제 = 4.2억 × 60% × 0.4% = 1,008,000 → 1,332,000
  // 세액공제: 2027.6.1. 만 69세 30% + max(거주 14년 40%, 보유 14년 20%) = 70% → 932,400 → 399,600
  // 상한: 2026년 공시가격·법령 재산세 297만 + 종부세 568,800 = 3,538,800 × 150% > 4,569,600
  const [d] = crtOne(calcHouseTax2027({ who: "person", status: "one", houses: [crtH(2e9, { propOne: true })], birth: "1958-03-02", acquired: "2012-07-01", prevTotal: null }, e(1, [true], 14)));
  assert.deepEqual([d.deduct, d.base, d.gross, d.propTotal, d.propCredit, d.creditRate, d.credit, d.prevTotal, d.capExcess, d.crt, d.farm], [1_400_000_000, 420_000_000, 2_340_000, 4_170_000, 1_008_000, 70, 932_400, 3_538_800, 0, 399_600, 79_920]);
}
{
  // 비거주면 12억 공제: 8억 × 70% = 5.6억 → 150만 + 2.6억 × 0.7% = 332만, 재산세 공제 5.6억 × 0.24% = 1,344,000
  //   세액공제 30% + 보유 20%(거주 0) = 50% → (3,320,000 − 1,344,000) × 50% = 988,000 → 988,000
  const [d] = crtOne(calcHouseTax2027({ who: "person", status: "one", houses: [crtH(2e9, { propOne: true })], birth: "1958-03-02", acquired: "2012-07-01", prevTotal: null }, e(1, [false], 0)));
  assert.deepEqual([d.deduct, d.base, d.gross, d.propCredit, d.creditRate, d.credit, d.crt], [1_200_000_000, 560_000_000, 3_320_000, 1_344_000, 50, 988_000, 988_000]);
}
{
  // 세액공제 한도 800만원(개정법 제9조⑤): 60억 거주 → (60억 − 14억) × 70% = 32.2억 → 3,090만 + 7.2억 × 2% = 4,530만
  //   재산세 36억 → 57만 + 33억 × 0.4% = 1,377만, 공제 32.2억 × 0.24% = 7,728,000 → 37,572,000 × 80% = 30,057,600 → 800만
  const [d] = crtOne(calcHouseTax2027({ who: "person", status: "one", houses: [crtH(6e9, { propOne: true })], birth: "1950-01-01", acquired: "2005-01-01", prevTotal: null }, e(1, [true], 20)));
  assert.deepEqual([d.gross, d.propCredit, d.creditRate, d.credit], [45_300_000, 7_728_000, 80, 8_000_000]);
}
{
  // 그 밖(2주택 10억 거주 + 10억): 공제 4억 + 5억 × 10/20 = 6.5억 → 13.5억 × 70% = 9.45억
  //   → 150만 + 210만 + 3.45억 × 1.3% = 8,085,000, 재산세 177만 × 2 = 354만, 공제 354만 × 2,268,000 ÷ 417만 = 1,925,352
  //   상한: 2026년 9억 공제 6.6억 → 420만 − 1,344,690 = 2,855,310, + 354만 = 6,395,310 × 150% = 9,592,965
  //   올해 354만 + 6,159,648 = 9,699,648 → 초과 106,683 → 6,052,960, 농특 1,210,590
  const [d] = crtOne(calcHouseTax2027({ who: "person", status: "other", houses: [crtH(1e9), crtH(1e9)], birth: "", acquired: "", prevTotal: null }, e(2, [true, false])));
  assert.deepEqual([d.deduct, d.base, d.gross, d.propCredit, d.prevTotal, d.capExcess, d.crt, d.farm], [650_000_000, 945_000_000, 8_085_000, 1_925_352, 6_395_310, 106_683, 6_052_960, 1_210_590]);
}
{
  // 법인 2주택 3억 + 3억: 6억 × 70% = 4.2억 × 3.5% = 14,700,000
  const [d] = crtOne(calcHouseTax2027({ who: "corp", status: "other", houses: [crtH(3e8), crtH(3e8)], birth: "", acquired: "", prevTotal: null }, e(2, [false, false])));
  assert.deepEqual([d.deduct, d.base, d.gross], [0, 420_000_000, 14_700_000]);
}
{
  // 부부 공동 20억 50:50 거주: 각자 10억 − 9억 = 1억 × 70% × 0.5% = 35만, 재산세 2,085,000, 공제 2,085,000 × 168,000 ÷ 177만 = 197,898
  //   → 152,100 + 농특 30,420 = 182,520 × 2 = 365,040. 특례(1주택자 14억)는 첫 사례와 같아 479,520 → 각자가 유리
  const r = crtOne(calcHouseTax2027({ who: "person", status: "couple", houses: [crtH(2e9, { propOne: true, sharePct: 50 })], birth: "1958-03-02", acquired: "2012-07-01", prevTotal: null }, e(1, [true], 14)));
  assert.deepEqual(r.map((x) => x.total), [365_040, 479_520]);
}
{
  // 재산세 1주택 43~45% 유지로 고르면: 재산세 9억 과표 297만, 공제 4.2억 × 45% × 0.4% = 756,000
  //   → 2,340,000 − 756,000 = 1,584,000 × (1 − 70%) = 475,200
  const [d] = crtOne(calcHouseTax2027({ who: "person", status: "one", houses: [crtH(2e9, { propOne: true })], birth: "1958-03-02", acquired: "2012-07-01", prevTotal: null }, { ...e(1, [true], 14), propSpecial: true }));
  assert.deepEqual([d.propTotal, d.propCredit, d.credit, d.crt], [2_970_000, 756_000, 1_108_800, 475_200]);
}
{
  // 공정시장가액비율 범위 밖이면 계산하지 않음
  const r = calcHouseTax2027({ who: "person", status: "one", houses: [crtH(2e9)], birth: "", acquired: "", prevTotal: null }, { prices: [null], resident: [true], resYears: null, ratio: 60 });
  assert.equal(r.ok, false);
}

/* 구간 전수: 과세표준·공제율이 구간별로 다른 곳은 모든 구간을 끝값·가운데 값으로 본다. 기댓값은 조문 표의 "기본세액 + 초과분 × 세율"을 그대로 옮긴 것 */
let crtSeg = 0;
{
  const M = 10_000;
  type Row = [from: number, baseTax: number, permil: number];
  const table = (rows: Row[], base: number) => {
    const r = rows.filter(([from]) => base > from).at(-1) ?? rows[0];
    return Math.floor(r[1] + ((base - r[0]) * r[2]) / 1000);
  };
  const LO26: Row[] = [[0, 0, 5], [3e8, 150 * M, 7], [6e8, 360 * M, 10], [12e8, 960 * M, 13], [25e8, 2650 * M, 15], [50e8, 6400 * M, 20], [94e8, 15200 * M, 27]];
  const HI26: Row[] = [[0, 0, 5], [3e8, 150 * M, 7], [6e8, 360 * M, 10], [12e8, 960 * M, 20], [25e8, 3560 * M, 30], [50e8, 11060 * M, 40], [94e8, 28660 * M, 50]];
  const LO27: Row[] = [[0, 0, 5], [3e8, 150 * M, 7], [6e8, 360 * M, 13], [12e8, 1140 * M, 15], [25e8, 3090 * M, 20], [50e8, 8090 * M, 27], [94e8, 19970 * M, 35]];
  const HI27: Row[] = [[0, 0, 5], [3e8, 150 * M, 7], [6e8, 360 * M, 13], [12e8, 1140 * M, 20], [25e8, 3740 * M, 30], [50e8, 11240 * M, 40], [94e8, 28840 * M, 50]];
  const bases = [15e7, 3e8, 45e7, 6e8, 9e8, 12e8, 18e8, 25e8, 36e8, 50e8, 72e8, 94e8, 120e8];
  for (const base of bases) {
    for (const n of [1, 3]) {
      const split = (sum: number) => (n === 1 ? [crtH(sum)] : [crtH(sum - 2e8), crtH(1e8), crtH(1e8)]);
      // 2026: 9억원 공제, 60% — 과세표준이 딱 base가 되는 공시가격
      const [a] = crtOne(calcHouseTax({ who: "person", status: "other", houses: split(9e8 + Math.ceil(base / 0.6)), birth: "", acquired: "", prevTotal: null }));
      assert.deepEqual([a.base, a.gross], [base, table(n === 1 ? LO26 : HI26, base)], `2026 ${n}채 과세표준 ${base}`);
      // 2027: 모두 거주(공제 9억원), 비율 100%
      const [b] = crtOne(calcHouseTax2027({ who: "person", status: "other", houses: split(9e8 + base), birth: "", acquired: "", prevTotal: null }, { ...e(n, Array(n).fill(true)), ratio: 100 }));
      assert.deepEqual([b.base, b.gross], [base, table(n === 1 ? LO27 : HI27, base)], `2027 ${n}채 과세표준 ${base}`);
      crtSeg += 2;
    }
  }
  // 법인: 2채·3채
  for (const [n, r26, r27] of [[2, 27, 35], [3, 50, 50]]) {
    const i = { who: "corp" as const, status: "other" as const, houses: Array(n).fill(crtH(5e8)) as HouseIn[], birth: "", acquired: "", prevTotal: null };
    const [a] = crtOne(calcHouseTax(i));
    const [b] = crtOne(calcHouseTax2027(i, e(n, Array(n).fill(false))));
    assert.deepEqual([a.gross, b.gross, b.exempt], [(n * 5e8 * 6 * r26) / 10000, (n * 5e8 * 7 * r27) / 10000, null]);
    crtSeg += 2;
  }
  // 주택 재산세: 표준세율 4구간, 1세대 1주택 특례세율 4구간(9억원 이하), 특례비율 43·44·45%
  const P: Row[] = [[0, 0, 1], [6e7, 6 * M, 1.5], [15e7, 19.5 * M, 2.5], [3e8, 57 * M, 4]];
  const PS: Row[] = [[0, 0, 0.5], [6e7, 3 * M, 1], [15e7, 12 * M, 2], [3e8, 42 * M, 3.5]];
  const ten = (x: number) => Math.floor(x / 10) * 10;
  for (const p of [5e7, 1e8, 2e8, 25e7, 4e8, 5e8, 8e8, 9e8, 10e8]) {
    assert.equal(housePropTax(p, 10000, false), ten(table(P, p * 0.6)));
    assert.equal(housePropTax(p, 10000, true, false), ten(table(p <= 9e8 ? PS : P, p * 0.6)));
    crtSeg += 2;
  }
  for (const [p, pct] of [[299_000_000, 43], [3e8, 43], [301_000_000, 44], [6e8, 44], [601_000_000, 45], [9e8, 45], [901_000_000, 45]]) {
    assert.equal(housePropTax(p, 10000, true), ten(table(p <= 9e8 ? PS : P, (p * pct) / 100)));
    crtSeg++;
  }
  // 1세대 1주택자 공제율: 연령 4구간 × 보유(2026)·거주·보유(2027) 구간을 생일·취득일 하루 전후로
  const ages: [string, number][] = [["06-02", 0], ["06-01", 1]];
  for (const [y, day] of [[2026, 0], [2027, 1]] as const) {
    for (const [md, k] of ages) {
      for (const [n, before, after] of [[60, 0, 20], [65, 20, 30], [70, 30, 40]]) {
        const i = { who: "person" as const, status: "one" as const, houses: [crtH(3e9)], birth: `${y - n}-${md}`, acquired: `${y}-01-01`, prevTotal: null };
        const [d] = crtOne(day ? calcHouseTax2027(i, e(1, [true], 0)) : calcHouseTax(i));
        assert.equal(d.creditRate, k ? after : before, `${y} 연령 ${n} ${md}`);
        crtSeg++;
      }
      for (const [n, b26, a26, b27, a27] of [[5, 0, 20, 0, 10], [10, 20, 40, 10, 20], [15, 40, 50, 20, 25]]) {
        const i = { who: "person" as const, status: "one" as const, houses: [crtH(3e9)], birth: "1990-01-01", acquired: `${y - n}-${md}`, prevTotal: null };
        const [d] = crtOne(day ? calcHouseTax2027(i, e(1, [true], 0)) : calcHouseTax(i));
        assert.equal(d.creditRate, day ? (k ? a27 : b27) : k ? a26 : b26, `${y} 보유 ${n} ${md}`);
        crtSeg++;
      }
    }
  }
  for (const [res, rate] of [[0, 0], [4, 0], [5, 20], [9, 20], [10, 40], [14, 40], [15, 50], [20, 50]]) {
    const i = { who: "person" as const, status: "one" as const, houses: [crtH(3e9)], birth: "1990-01-01", acquired: "2027-01-01", prevTotal: null };
    const [d] = crtOne(calcHouseTax2027(i, e(1, [true], res)));
    assert.deepEqual([d.creditRate, d.warnings.some((w) => w.includes("제9조⑫"))], [rate, rate > 0]);
    crtSeg++;
  }
  // 토지: 종합합산 3구간 · 별도합산 3구간(공정시장가액비율 100%)
  const AG: Row[] = [[0, 0, 10], [15e8, 1500 * M, 20], [45e8, 7500 * M, 30]];
  const SE: Row[] = [[0, 0, 5], [200e8, 10000 * M, 6], [400e8, 22000 * M, 7]];
  const none = { price: 0, propTax: null, prevPrice: null, prevTotal: null };
  for (const [kind, ded, rows, list] of [["agg", 5e8, AG, [0, 7e8, 15e8, 30e8, 45e8, 60e8]], ["sep", 80e8, SE, [0, 100e8, 200e8, 300e8, 400e8, 500e8]]] as const)
    for (const base of list) {
      const part = { ...none, price: ded + base };
      const r = kind === "agg" ? calcLandTax(part, none) : calcLandTax(none, part);
      assert.ok(r.ok);
      assert.deepEqual([r.parts[0].base, r.parts[0].gross], [base, table(rows, base)]);
      crtSeg++;
    }
}

/* 2027 납세의무 기준(개정법 제7조①): 기준 금액 바로 아래·같은 값·바로 위 */
let crtLine = 0;
{
  const run = (status: "one" | "couple" | "onePlus" | "other", houses: HouseIn[], res: boolean) => crtOne(calcHouseTax2027({ who: "person", status, houses, birth: "", acquired: "", prevTotal: null }, e(houses.length, houses.map((_, k) => res && k === 0))));
  const chk = (d: ReturnType<typeof run>[number], exempt: number | null, base: number) => {
    assert.deepEqual([d.exempt, d.base], [exempt, base]);
    if (exempt !== null) assert.deepEqual([d.gross, d.tax, d.crt, d.farm, d.total], [0, 0, 0, 0, 0]);
    crtLine++;
  };
  for (const [gap, over] of [[-1e6, false], [0, false], [1e6, true]] as const) {
    const at = (line: number, ded: number) => (over ? Math.floor(((line + gap - ded) * 70) / 100) : 0);
    // 1세대 1주택 14억원(1호): 거주 14억·비거주 12억 공제
    chk(run("one", [crtH(14e8 + gap)], true)[0], over ? null : 14e8, at(14e8, 14e8));
    chk(run("one", [crtH(14e8 + gap)], false)[0], over ? null : 14e8, at(14e8, 12e8));
    // 조특법 주택만 있으면 1호의 1세대 1주택자(조특법 제71조의2②·제98조의9②)
    for (const sp of ["pop", "unsold"] as const) chk(run("onePlus", [crtH(11e8 + gap), crtH(3e8, { special: sp })], false)[0], over ? null : 14e8, at(14e8, 12e8));
    // 그 밖의 자 9억원(3호): 거주주택이 없으면 공제 4억, 1채 거주면 4억 + 5억 × 비율
    chk(run("other", [crtH(5e8 + gap), crtH(4e8)], false)[0], over ? null : 9e8, at(9e8, 4e8));
    chk(run("other", [crtH(9e8 + gap)], false)[0], over ? null : 9e8, at(9e8, 4e8));
    // 부부 각자 9억원(3호): 거주 9억·비거주 6억 공제. 특례(합계 18억원)는 9억원 기준을 넘음
    const [each] = run("couple", [crtH(18e8 + 2 * gap, { sharePct: 50 })], false);
    chk(each, over ? null : 9e8, 2 * at(9e8, 6e8));
    // 공동명의 특례·제8조⑤ 특례주택: 9억원 기준(3호), 12억 초과~14억 이하 비거주는 14억원 해석을 함께 적음
    for (const d of [run("couple", [crtH(14e8 + gap, { sharePct: 50 })], false)[1], run("onePlus", [crtH(11e8 + gap), crtH(3e8, { special: "local" })], false)[0]]) {
      chk(d, null, Math.floor(((2e8 + gap) * 70) / 100));
      assert.equal(d.warnings.some((w) => w.includes("제7조①1호의 14억원")), !over);
    }
  }
  // 신청 안내: 지방 저가주택은 신청 대상 아님(개정법 제8조⑥), 일시적 2주택·상속주택은 신청
  for (const [sp, need] of [["local", false], ["temp", true], ["inherit", true]] as const) {
    const [d] = run("onePlus", [crtH(15e8), crtH(3e8, { special: sp })], true);
    assert.equal(d.warnings.some((w) => w.includes("적용 신청을 해야 합니다")), need);
    assert.equal(d.warnings.some((w) => w.includes("신청 대상이 아닙니다")), !need);
    assert.equal(d.warnings.some((w) => w.includes("제4조의2⑤")), need);
    crtLine++;
  }
  // 한 번 신청하면 변동이 없는 한 다음 해부터 생략(종부세령 제4조의2⑤, 조특령 제68조의2④·제98조의8④), 부부 특례는 변경신청(종부세령 제5조의2⑤)
  for (const [sp, art] of [["pop", "제68조의2④"], ["unsold", "제98조의8④"], ["temp", "제4조의2⑤"], ["inherit", "제4조의2⑤"], ["local", "제4조의2⑤"]] as const) {
    const i = { who: "person" as const, status: "onePlus" as const, houses: [crtH(15e8), crtH(3e8, { special: sp })], birth: "", acquired: "", prevTotal: null };
    assert.ok(crtOne(calcHouseTax(i))[0].warnings.some((w) => w.includes(art)));
    if (sp !== "local") assert.ok(crtOne(calcHouseTax2027(i, e(2, [true, false])))[0].warnings.some((w) => w.includes(art)));
    crtLine++;
  }
  assert.ok(run("couple", [crtH(20e8, { sharePct: 50 })], true)[1].warnings.some((w) => w.includes("제5조의2⑤")));
  crtLine++;
  // 공제 4억 + 5억 × 비율은 정수로 계산: 모두 거주하면 큰 금액에서도 정확히 9억원
  assert.deepEqual([run("other", [crtH(7_700_000_529)], true)[0].deduct, run("other", [crtH(5_900_000_641)], true)[0].deduct], [9e8, 9e8]);
  crtLine++;
}

/* ── 상생임대주택 판정(소득세법 시행령 제155조의3). 사용자 제공 사례 없음: 정부 공개 계산 예시 2건, 국세청 회신에 나온 기간, 조문 경계값으로 본다 ── */
let ww = 0;
const eq = (a: unknown, b: unknown) => {
  assert.deepEqual(a, b);
  ww++;
};
{
  // 회신에 나온 기간: 서면-2022-법규재산-2784(1년 5개월 19일 → 1년 6개월), 사전-2026-법규재산-0866(2024.5.30.~2026.5.22. → 2년)
  eq(leaseMonths("2020-01-01", "2021-06-19").months, 18);
  eq(leaseMonths("2024-05-30", "2026-05-22").months, 24);
  // 딱 떨어지는 기간과 하루 모자란·넘친 기간, 말일 시작
  eq(leaseMonths("2022-01-10", "2024-01-09"), { months: 24, exact: true });
  eq(leaseMonths("2022-01-10", "2024-01-10"), { months: 25, exact: false });
  eq(leaseMonths("2022-01-10", "2023-12-09"), { months: 23, exact: true });
  eq(leaseMonths("2022-01-10", "2023-12-10"), { months: 24, exact: false });
  eq(leaseMonths("2023-01-31", "2023-02-27"), { months: 1, exact: true });
  eq(leaseMonths("2023-01-01", "2023-01-01"), { months: 1, exact: false });

  // 양도 기한(제155조의3① 본문)
  eq(saleDeadline("2024-05-31"), "2027-12-31");
  eq(saleDeadline("2026-12-31"), "2027-12-31");
  eq(saleDeadline("2027-01-01"), "2028-01-01");
  eq(saleDeadline("2028-02-29"), "2029-02-28");
  eq(saleDeadline("2028-12-30"), "2029-12-30");
  eq(saleDeadline("2029-03-01"), "2029-12-31");

  // 기준금리 표: 날짜 오름차순, 바뀐 날 당일부터 새 금리
  assert.ok(BOK_BASE_RATES.every((r, i) => i === 0 || BOK_BASE_RATES[i - 1].from < r.from));
  eq([bokBaseRateOn("2020-03-16"), bokBaseRateOn("2026-11-25"), bokBaseRateOn("2026-11-26")], [null, 300, 325]);

  const L = (signed: string, start: string, end: string, deposit: number | null, rent: number | null) => ({ signed, start, end, deposit, rent });
  const good: WinWinInput = {
    acquired: "2020-03-02",
    inherited: false,
    prev: L("2022-02-10", "2022-03-01", "2024-02-29", 400_000_000, null),
    next: L("2024-01-20", "2024-03-01", "2026-02-28", 420_000_000, null),
    raised: false,
    sold: "",
  };
  const v = (p: Partial<WinWinInput>) => judgeWinWin({ ...good, ...p });
  const failed = (p: Partial<WinWinInput>) => v(p).reqs.filter((r) => r.status === "fail").map((r) => r.key);
  eq([v({}).verdict, v({}).deadline], ["ok", "2027-12-31"]); // 4억 × 1.05 = 4.2억 → 딱 5%는 통과
  eq(failed({ next: { ...good.next, deposit: 420_000_001 } }), ["rate"]);
  eq(failed({ inherited: true }), ["prev"]);
  eq(failed({ acquired: "2022-02-11" }), ["prev"]);
  eq([v({ acquired: "2022-02-10" }).verdict, v({ acquired: "2022-02-10" }).cautions.length], ["ok", 1]);
  eq(failed({ prev: { ...good.prev, end: "2023-07-31" } }), ["prevTerm"]); // 17개월
  eq(failed({ prev: { ...good.prev, end: "2023-08-01" } }), []); // 17개월 1일 → 18개월
  eq(failed({ prev: { ...good.prev, signed: "2021-12-01" }, next: { ...good.next, signed: "2021-12-19" } }), ["signed"]);
  eq(failed({ prev: { ...good.prev, signed: "2021-12-01" }, next: { ...good.next, signed: "2021-12-20" } }), []);
  eq(failed({ next: { ...good.next, signed: "2026-12-31" } }), []);
  eq(failed({ next: { ...good.next, signed: "2027-01-01" } }), ["signed"]);
  eq(failed({ raised: true }), ["rate"]);
  eq(failed({ sold: "2025-06-01" }), ["nextTerm"]); // 2년 전 양도
  eq([failed({ sold: "2027-12-31" }), failed({ sold: "2028-01-01" })], [[], ["sale"]]);
  // 2026.10.1. 전 양도는 기한 없음
  eq([v({ sold: "2026-09-30" }).deadline, v({ sold: "2026-10-01" }).deadline], [null, "2027-12-31"]);
  eq(v({ sold: "2022-08-01", next: { ...good.next, signed: "", start: "", end: "" } }).verdict, "old");
  eq(v({ next: { ...good.next, start: "2024-02-01" } }).verdict, "invalid");
  eq(v({ next: { ...good.next, deposit: null } }).verdict, "wait");

  // 월세: 100만 → 105만 통과, 105만 1원 미달
  const inc = (d0: number, r0: number, d1: number, r1: number, signed = "2026-12-01") => increase(L("", "", "", d0, r0), L(signed, "", "", d1, r1))!;
  eq([inc(0, 1_000_000, 0, 1_050_000).over, inc(0, 1_000_000, 0, 1_050_001).over], [false, true]);
  // 서면-2026-부동산-3829의 금액(2억·150만 → 2억·160만), 2026.12.1. 체결: 산정률 3.25 + 2 = 5.25%
  //   2억 × 5.25% ÷ 12 = 87만5천 → 237.5만 → 247.5만 = 4.2105%, 한도 월세 = 237.5만 × 1.05 − 87.5만 = 161만 8,750
  {
    const r = inc(200_000_000, 1_500_000, 200_000_000, 1_600_000);
    eq([r.convBp, r.over, r.oneSideOver, r.maxRent, r.rate.toFixed(6)], [525, false, true, 1_618_750, "0.042105"]);
  }
  // 정부가 공개한 정답: 기획재정부 "상생임대주택 양도세 특례 확대·개편 관련 10문 10답"(2022.6.24.) 문 10, 기준금리 1.75% → 산정률 3.75%
  //   전세 3억 → 보증금 5천만이면 월세 828,125원까지 / 보증금 2천만·월세 50만 → 전세면 1억 8,900만원까지
  {
    const day = "2022-06-23";
    eq([inc(300_000_000, 0, 50_000_000, 800_000, day).convBp, inc(300_000_000, 0, 50_000_000, 800_000, day).maxRent], [375, 828_125]);
    eq([inc(300_000_000, 0, 50_000_000, 828_125, day).over, inc(300_000_000, 0, 50_000_000, 828_126, day).over], [false, true]);
    eq(inc(20_000_000, 500_000, 180_000_000, 0, day).maxDeposit, 189_000_000);
    eq([inc(20_000_000, 500_000, 189_000_000, 0, day).over, inc(20_000_000, 500_000, 189_000_001, 0, day).over], [false, true]);
    // 보증금만으로 5%를 넘으면 월세 한도 대신 보증금 한도
    eq([inc(20_000_000, 500_000, 200_000_000, 100_000, day).maxRent, inc(20_000_000, 500_000, 200_000_000, 100_000, day).maxDeposit], [null, 189_000_000]);
  }
  // 전세 3억 → 보증금 1억 + 월세: 산정률 2022.3.1. 1.25 + 2 = 3.25%, 한도 = (3억 × 1.05 − 1억) × 3.25% ÷ 12 = 582,291.67
  {
    const r = inc(300_000_000, 0, 100_000_000, 582_291, "2022-03-01");
    eq([r.convBp, r.over, r.maxRent, inc(300_000_000, 0, 100_000_000, 582_292, "2022-03-01").over], [325, false, 582_291, true]);
  }
}

// 장기임대주택: 국세청·기재부 회신과 판결의 날짜 사례(정답은 회신·판결 결론) + 경계 날짜
let rental = 0;
{
  const eqr = (a: unknown, b: unknown, m: string) => {
    assert.deepEqual(a, b, m);
    rental++;
  };
  const base: RentalInput = {
    supply: "buy", apt: false, capital: true, kind: "short4", applied: "2018-03-20", bizReg: "2018-03-20", leaseStart: "", converted: "",
    price: 500_000_000, twoUnits: true, areaOk: true, overRaised: false, acquired: "2017-01-10", hadHome: "yes", adjusted: "yes",
    state: "auto", cancelled: "2022-03-20", sold: "", homeAcquired: "2016-05-02", homeLived: "yes", homeSold: "", firstCancelled: "",
  };
  const j = (p: Partial<RentalInput>) => judgeRental({ ...base, ...p });
  const sur = (p: Partial<RentalInput>) => j(p).surcharge;
  const home = (p: Partial<RentalInput>) => j(p).home;
  const bad = (b: { reqs: { key: string; status: string }[] }) => b.reqs.filter((r) => r.status !== "ok").map((r) => `${r.key}:${r.status}`);

  // ── 회신·판결
  // 사전-2026-법규재산-1067: 2018.6.27. 단기 → 2018.9.18. 장기 변경, 2026.7.1. 말소, 2026.7.8. 양도 → 변경일부터 8년이라 못 채움
  const m1067 = { applied: "2018-06-27", bizReg: "2018-06-27", converted: "2018-09-18", state: "ended", cancelled: "2026-07-01", acquired: "2015-11-20" } as const;
  eqr([sur({ ...m1067, sold: "2026-07-08" }).verdict, sur(m1067).from], ["fail", "2026-09-18"], "1067");
  // 사전-2026-법규재산-0026: 2020.1.10. 단기, 2022.8.5. 자진 말소, 2025.12.30. 거주주택 양도 → 특례 가능
  eqr(home({ applied: "2020-01-10", bizReg: "2020-01-10", state: "self", cancelled: "2022-08-05", homeAcquired: "2016-09-19", homeSold: "2025-12-30" }).verdict, "ok", "0026");
  // 사전-2026-법규재산-1374: 2018.3.28. 단기 아파트, 2022.3.28. 자동 말소, 2019.12. 취득 주택을 2026.7. 양도 → 특례 가능
  eqr(home({ apt: true, applied: "2018-03-28", bizReg: "2018-03-28", cancelled: "2022-03-28", homeAcquired: "2019-12-15", homeSold: "2026-07-15" }).verdict, "ok", "1374");
  // 서면-2023-법규재산-2340: 먼저 말소(2023.6.)한 집부터 5년. 2027.7. 양도는 되고 2030.10. 양도는 안 됨
  const m2340 = { apt: true, kind: "long", applied: "2018-02-10", bizReg: "2018-02-10", cancelled: "2026-02-10", firstCancelled: "2023-06-15", homeAcquired: "2021-07-10" } as const;
  eqr([home({ ...m2340, homeSold: "2027-07-10" }).verdict, home({ ...m2340, homeSold: "2027-07-10" }).until], ["ok", "2028-06-15"], "2340");
  eqr(home({ ...m2340, homeSold: "2030-10-10" }).verdict, "fail", "2340-2");
  // 서면-2024-법규재산-2300: 2006년 등록, 의무기간은 이미 끝남 → 2020.8.18. 말소로 보아 5년
  eqr(home({ applied: "2006-10-10", bizReg: "2006-10-10", cancelled: "2020-08-18" }).until, "2025-08-18", "2300");
  eqr(bad(home({ applied: "2006-10-10", bizReg: "2006-10-10", state: "self", cancelled: "2020-05-10", acqPrice: 500_000_000 })), ["cancel:fail"], "2300-2");
  // 서면-2022-법규재산-1999: 2022.3.31. 자동 말소, 5년 뒤 거주주택 양도 → 특례 안 됨
  eqr(home({ applied: "2018-03-31", bizReg: "2018-03-31", cancelled: "2022-03-31", homeSold: "2028-05-01" }).verdict, "fail", "1999");
  // 기재부 재산세제과-1308: 자동 말소 뒤에 산 집은 특례 안 됨
  eqr(bad(home({ applied: "2006-10-10", bizReg: "2006-10-10", cancelled: "2020-08-18", homeAcquired: "2020-12-10", homeSold: "2025-03-10", acqPrice: 500_000_000 })), ["homeAcq:fail"], "1308");
  // 수원지법 2024구단10045: 2019.7.19. 임대 개시, 2021.6.23. 자진 말소 → 절반(2년) 전이라 인정 안 됨
  const court = { applied: "2019-01-10", bizReg: "2019-01-10", leaseStart: "2019-07-19", state: "self", cancelled: "2021-06-23" } as const;
  eqr(bad(home(court)), ["cancel:fail"], "10045");
  // 사전-2022-법규재산-0455: 단기는 2018.3.31.까지 사업자등록도 마쳐야 중과 배제
  eqr(bad(sur({ bizReg: "2018-04-03", state: "active", cancelled: "" })), ["reg:fail"], "0455");
  // 서면-2021-법규재산-7873: 2018.2.21. 등록, 2018.7.12. 임대 개시도 가목
  eqr([sur({ applied: "2018-02-21", bizReg: "2018-02-21", leaseStart: "2018-07-12", state: "self", cancelled: "2021-10-01" }).verdict, sur({ applied: "2018-02-21", bizReg: "2018-02-21", leaseStart: "2018-07-12", state: "self", cancelled: "2021-10-01" }).until], ["ok", "2022-10-01"], "7873");

  // ── 경계 날짜
  eqr([sur({ applied: "2018-03-31", bizReg: "2018-03-31", cancelled: "2022-03-31" }).verdict, sur({ applied: "2018-04-02", bizReg: "2018-04-02", cancelled: "2022-04-02" }).verdict, sur({ applied: "2018-04-02", bizReg: "2018-04-03", cancelled: "2022-04-02" }).verdict], ["ok", "ok", "fail"], "가목 기한(서면-2021-법규재산-3280)");
  eqr([home({ applied: "2020-07-10", bizReg: "2020-07-20", cancelled: "2024-07-10" }).verdict, home({ applied: "2020-07-11", bizReg: "2020-07-20", cancelled: "2024-07-11" }).verdict], ["ok", "fail"], "거주주택 등록 신청 기한");
  // 자진 말소: 절반 되는 날, 말소 뒤 1년
  const self = { state: "self", cancelled: "2020-08-20" } as const;
  eqr([sur({ ...self, applied: "2018-03-20", bizReg: "2018-03-20" }).verdict, sur({ ...self, leaseStart: "2018-08-20" }).verdict, sur({ ...self, leaseStart: "2018-08-21" }).verdict], ["ok", "ok", "fail"], "절반");
  const s25 = { apt: true, kind: "long", applied: "2018-03-20", bizReg: "2018-09-20", state: "self", cancelled: "2025-03-05", acquired: "2018-01-10" } as const;
  eqr([sur({ ...s25, sold: "2026-03-05" }).verdict, sur({ ...s25, sold: "2026-03-06" }).verdict], ["ok", "fail"], "말소 뒤 1년");
  // 사목(1년)은 2020.8.18. 이후 의무기간 안의 자진 말소만. 그 전에 말소한 아파트는 제11항 기한
  const early = { apt: true, applied: "2015-12-30", bizReg: "2015-12-30", converted: "2016-03-02", state: "self", acquired: "2014-01-10" } as const;
  eqr([sur({ ...early, applied: "2006-10-10", bizReg: "2006-10-10", converted: "", cancelled: "2020-05-10" }).until, sur({ ...early, cancelled: "2021-01-10" }).until], ["2027-12-31", "2022-01-10"], "사목 범위");
  // 거주주택: 말소 뒤 5년
  eqr([home({ homeSold: "2027-03-20" }).verdict, home({ homeSold: "2027-03-21" }).verdict], ["ok", "fail"], "말소 뒤 5년");
  // 아파트 양도 기한: 2027.12.31. / 의무기간이 2027년 뒤에 끝나면 말소일부터 1년
  const apt8 = { apt: true, kind: "long", applied: "2018-03-20", bizReg: "2018-03-20", cancelled: "2026-03-20" } as const;
  eqr([sur(apt8).until, sur({ ...apt8, sold: "2027-12-31" }).verdict, sur({ ...apt8, sold: "2028-01-01" }).verdict], ["2027-12-31", "ok", "fail"], "아파트 기한");
  const late = { apt: true, kind: "long", bizReg: "2020-07-10", applied: "2020-07-10", state: "active", cancelled: "", hadHome: "no" } as const;
  eqr([sur(late).from, sur(late).until], ["2028-07-10", "2029-07-10"], "아파트 늦은 말소");
  eqr([sur({ ...late, applied: "2020-07-11", bizReg: "2020-07-11" }).verdict, sur({ ...late, apt: false, applied: "2020-07-11", bizReg: "2020-07-11" }).until], ["fail", null], "아파트 등록 신청");
  eqr(sur({ ...apt8, apt: false, state: "active", cancelled: "" }).until, null, "아파트가 아니면 기한 없음");
  // 8년·10년
  const long = { kind: "long", state: "active", cancelled: "", hadHome: "no" } as const;
  eqr([sur({ ...long, applied: "2020-08-17", bizReg: "2020-08-17" }).from, sur({ ...long, applied: "2020-08-18", bizReg: "2020-08-18" }).from], ["2028-08-17", "2030-08-18"], "8년·10년");
  // 조정대상지역 신규 취득: 2018.9.13.까지면 괜찮고, 거주주택 특례에는 마목 1)이 걸리지 않음
  const adj = { ...long, applied: "2019-01-10", bizReg: "2019-01-10", hadHome: "yes" } as const;
  eqr([sur({ ...adj, acquired: "2018-09-13" }).verdict, sur({ ...adj, acquired: "2018-09-14" }).verdict, home({ ...adj, acquired: "2018-09-14" }).verdict, sur({ ...adj, acquired: "2018-09-14", adjusted: "" }).verdict], ["ok", "fail", "ok", "wait"], "조정 신규 취득");
  // 기준시가: 6억·3억, 건설 장기 6억 → 2025.2.28. 등록분부터 9억, 6년 단기 4억·2억
  eqr([sur({ price: 600_000_000 }).verdict, sur({ price: 600_000_001 }).verdict, sur({ capital: false, price: 300_000_001 }).verdict], ["ok", "fail", "fail"], "기준시가");
  const build = { ...long, supply: "build", price: 900_000_000 } as const;
  eqr([sur({ ...build, applied: "2025-02-27", bizReg: "2025-02-27" }).verdict, sur({ ...build, applied: "2025-02-28", bizReg: "2025-02-28" }).verdict, sur({ ...build, applied: "2025-02-28", bizReg: "2025-02-28", twoUnits: false }).verdict], ["fail", "ok", "fail"], "건설 9억");
  const six = { kind: "short6", state: "active", cancelled: "", applied: "2025-06-04", bizReg: "2025-06-04", acquired: "2025-05-01", hadHome: "yes", adjusted: "no", price: 400_000_000 } as const;
  eqr([sur(six).verdict, sur(six).from, sur({ ...six, price: 400_000_001 }).verdict, sur({ ...six, apt: true }).verdict, sur({ ...six, adjusted: "yes" }).verdict], ["ok", "2031-06-04", "fail", "fail", "fail"], "6년 단기");
  // 입력이 어긋날 때
  eqr([j({ applied: "2020-08-18", bizReg: "2020-08-18", cancelled: "" }).errors.length, j({ ...six, applied: "2025-06-03" }).errors.length, j({ kind: "short4", converted: "2018-01-01" }).errors.length], [1, 1, 1], "입력 오류");
  eqr([sur({ sold: "2016-12-31", applied: "2010-05-10", bizReg: "2010-05-10", acquired: "2010-04-10", state: "active", cancelled: "" }).verdict, home({ homeSold: "2025-02-27" }).verdict], ["old", "old"], "옛 양도");
  // 옛 양도일의 중과 배제: 5% 요건은 2019.2.12.부터, 마목 1)은 2018.10.23. 양도분부터, 가목은 2018.3.31.까지 등록 기한 없음
  const past = { applied: "2012-05-10", bizReg: "2012-05-10", acquired: "2012-04-10", state: "active", cancelled: "" } as const;
  eqr([sur({ ...past, sold: "2018-03-20" }).verdict, sur({ ...past, sold: "2017-05-09" }).verdict, sur({ ...past, sold: "2019-02-11", overRaised: true }).verdict, sur({ ...past, sold: "2019-02-12", overRaised: true }).verdict], ["ok", "fail", "ok", "fail"], "옛 가목");
  eqr(sur({ ...past, kind: "long", sold: "2018-03-20" }).clause, "가", "2018.3.31.까지는 마목 없음");
  eqr([sur({ applied: "", bizReg: "", cancelled: "" }).verdict, home({ overRaised: true }).verdict, home({ homeLived: "no" }).verdict], ["wait", "fail", "fail"], "빈칸·5%·거주");

  // ── 부칙으로 갈리는 옛 요건
  // 제23218호 부칙 제3조: 2011.10.14. 전 등록은 취득 때 기준시가. 등록일은 임대사업자 등록일이고 사업자등록일이 아니다
  const o1 = { applied: "2011-10-13", bizReg: "2012-03-10", acquired: "2010-05-10", cancelled: "2020-08-18", price: 700_000_000, acqPrice: 600_000_000 } as const;
  eqr([bad(sur(o1)), bad(home(o1)), bad(sur({ ...o1, acqPrice: 600_000_001 })), bad(sur({ ...o1, acqPrice: null })), bad(sur({ ...o1, applied: "2011-10-14" })), bad(sur({ ...o1, capital: false })), bad(sur({ ...o1, capital: false, acqPrice: 300_000_000 }))], [[], [], ["price:fail"], ["price:wait"], ["price:fail"], ["price:fail"], []], "취득 때 기준시가");
  // 제18850호 부칙 제3항: 2005.5.31. 전 사용승인 건설임대는 국민주택규모 5호 이상, 가액·149㎡ 요건 없음
  const o2 = { supply: "build", applied: "2003-05-10", bizReg: "2003-05-10", acquired: "2005-05-30", cancelled: "2020-08-18", price: 2_000_000_000, acqPrice: 2_000_000_000, twoUnits: false, areaOk: false, area85: true, fiveUnits: "yes" } as const;
  eqr([bad(sur(o2)), bad(home(o2)), bad(sur({ ...o2, fiveUnits: "" })), bad(sur({ ...o2, fiveUnits: "no" })), bad(sur({ ...o2, area85: false })), bad(sur({ ...o2, acquired: "2005-05-31" }))], [[], [], ["units:wait"], ["units:fail"], ["units:fail"], ["price:fail", "units:fail"]], "옛 건설임대");
  // 의무기간(햇수·끝나는 날)
  const duty = (p: Partial<RentalInput>) => ((d) => `${d!.years} ${d!.end}`)(dutyOf({ ...base, ...p }));
  eqr(
    [duty({ applied: "2005-09-16" }), duty({ applied: "2005-09-17" }), duty({ supply: "build", applied: "2005-09-16" }), duty({ applied: "2015-12-28" }), duty({ applied: "2015-12-29" }), duty({ kind: "long", applied: "2015-12-28" }), duty({ kind: "long", applied: "2015-12-29" }), duty({ kind: "long", applied: "2020-08-17" }), duty({ kind: "long", applied: "2020-08-18" }), duty({ kind: "short6", applied: "2025-06-04" }), duty({ applied: "2018-01-10", leaseStart: "2018-05-10" })],
    ["3 2008-09-16", "5 2010-09-17", "5 2010-09-16", "5 2020-12-28", "4 2019-12-29", "10 2025-12-28", "8 2023-12-29", "8 2028-08-17", "10 2030-08-18", "6 2031-06-04", "4 2022-05-10"], "의무기간",
  );
  // 단기 → 장기: 2014.7.16.부터 절반(918일의 절반 459일)을 넣고, 민간임대주택법은 의무기간 안이면 처음부터, 뒤면 그만큼 거슬러
  eqr([duty({ applied: "2012-01-10", converted: "2014-07-15" }), duty({ applied: "2012-01-10", converted: "2014-07-16" }), duty({ applied: "2016-01-10", converted: "2018-01-10" }), duty({ applied: "2016-01-10", converted: "2020-01-10" }), duty({ applied: "2016-01-10", converted: "2020-03-10" }), duty({ applied: "2012-01-10", converted: "2018-05-10" })], ["10 2024-07-15", "10 2023-04-13", "8 2024-01-10", "8 2024-01-10", "8 2024-03-10", "8 2021-05-10"], "변경 뒤 의무기간");
  // 말소 종류가 의무기간과 어긋날 때: 기간 전 자동 말소는 되묻고, 기간 뒤 자진 말소와 등록 중 양도는 자동 말소로 본다
  const st = { applied: "2018-03-20", bizReg: "2018-03-20", cancelled: "2022-03-19" } as const;
  eqr([bad(home(st)), bad(sur({ ...st, state: "self", cancelled: "2022-03-20", apt: true, sold: "2027-12-31" })), bad(sur({ ...st, state: "active", cancelled: "", sold: "2024-01-01" })), sur({ ...st, state: "active", cancelled: "", sold: "2024-01-01" }).from, home({ ...st, state: "active", cancelled: "", homeSold: "2026-01-01" }).until], [["cancel:wait"], [], [], "2022-03-20", "2027-03-20"], "말소 바로잡기");
  // 첫 말소 뒤에 산 거주주택(재산세제과-1308)
  eqr(bad(home({ firstCancelled: "2021-05-10", homeAcquired: "2021-06-10" })), ["homeAcq:fail"], "첫 말소 뒤 취득");

  // ── 직전거주주택보유주택 (제161조)
  const pv = { sold: "2026-07-01", price: 1_000_000_000, gain: 400_000_000, table1: 20, table2: 40, stdAcquired: 200_000_000, stdPrevSold: 300_000_000, stdSold: 600_000_000 };
  eqr(prevHomeIncome(pv), { before: 80_000_000, after: 0, total: 80_000_000, high: false }, "3.2억 × 1/4");
  // 15억: 이전분 3.2억 × 1/4 + 이후분 2.4억 × 3/4 × 3/15
  eqr(prevHomeIncome({ ...pv, price: 1_500_000_000 }), { before: 80_000_000, after: 36_000_000, total: 116_000_000, high: true }, "고가주택");
  eqr([prevHomeIncome({ ...pv, price: 1_200_000_000 })!.high, prevHomeIncome({ ...pv, price: 1_200_000_000, sold: "2021-12-07" })!.high], [false, true], "12억·9억");
  // 사전-2021-법규재산-0585: 분자가 음수면 과세할 금액 없음 / 제3항: 전체를 넘지 않음
  eqr([prevHomeIncome({ ...pv, stdPrevSold: 150_000_000 })!.total, prevHomeIncome({ ...pv, stdPrevSold: 700_000_000 })!.total, prevHomeIncome({ ...pv, stdSold: 200_000_000 })], [0, 320_000_000, null], "음수·초과");
}

// ── 양도소득세 양도 시점 비교 (현행 §95 / 법률 제22151호 §95·§103·§104) ──
const cg = (p: Partial<CgInput>): CgInput => ({ asset: "house1", price: 0, cost: 0, expense: 0, acq: "2016-01-01", residences: [], sharePct: 100, spouseCo: false, ...p });
const cgRow = (i: CgInput, sale: string) => {
  const r = calcCapitalGains(i, sale);
  assert.ok(r.ok, r.error);
  return [r.holdYears, r.resYears, r.gain, r.ratePct, r.ded, r.basic, r.base, r.tax, r.local];
};
{
  // 만 연수(첫날 산입, 재산46014-205): 2020-03-15 취득 → 3년 만료 2023-03-14
  assert.equal(fullYears("2020-03-15", "2023-03-13"), 2);
  assert.equal(fullYears("2020-03-15", "2023-03-14"), 3);
  // 국심1994경6005: 1990.1.10 취득 → 1년 만료 1991.1.9
  assert.equal(fullYears("1990-01-10", "1991-01-08"), 0);
  assert.equal(fullYears("1990-01-10", "1991-01-09"), 1);
  // 서면4팀-82의 전입일·전출일: 2001.11.9 ~ 2003.11.8 은 2년
  assert.equal(fullYears("2001-11-09", "2003-11-08"), 2);
  // 2.29 취득: 해당일이 없는 해는 그 달 말일, 윤년은 2.28
  assert.equal(fullYears("2012-02-29", "2015-02-27"), 2);
  assert.equal(fullYears("2012-02-29", "2015-02-28"), 3);
  assert.equal(fullYears("2012-02-29", "2016-02-28"), 4);
  assert.equal(fullYears("2025-03-01", "2028-02-28"), 2);
  assert.equal(fullYears("2025-03-01", "2028-02-29"), 3);
}
{
  // 거주기간 여러 번: 재산01254-1556(1989.4.27.) 질의의 사실관계 — 1985.12.5~1988.11.24 전입 뒤 1989.4.9 재전입, "11일이 부족" → 11일 더 살면 3년
  const back = (to: string) => residenceOf([{ from: "1985-12-05", to: "1988-11-24" }, { from: "1989-04-09", to }], "1985-12-01", "1990-12-31");
  assert.equal(back("1989-04-17").years, 2);
  assert.equal(back("1989-04-19").years, 3);
  // 겹친 날은 한 번만, 이어진 기간은 한 기간, 취득 전·양도 뒤는 제외, 순서 무관
  const one = residenceOf([{ from: "2020-01-01", to: "2021-12-31" }], "2015-01-01", "2028-06-30");
  assert.deepEqual([one.years, one.y, one.m, one.d, one.days], [2, 2, 0, 0, 731]);
  assert.deepEqual(residenceOf([{ from: "2021-03-01", to: "2021-12-31" }, { from: "2020-01-01", to: "2021-05-31" }], "2015-01-01", "2028-06-30"), one);
  assert.deepEqual(residenceOf([{ from: "2020-07-01", to: "2021-12-31" }, { from: "2020-01-01", to: "2020-06-30" }], "2015-01-01", "2028-06-30"), one);
  assert.deepEqual(residenceOf([{ from: "2018-01-01", to: "2021-12-31" }, { from: "2029-01-01", to: null }], "2020-01-01", "2028-06-30"), one);
  // 네 번: 2년 + 1년 6개월 + 3년 + 1년 6개월 = 8년(총 2,919일이라 ÷365로는 7년 → 안내)
  const four = [{ from: "2010-01-01", to: "2011-12-31" }, { from: "2013-01-01", to: "2014-06-30" }, { from: "2016-01-01", to: "2018-12-31" }, { from: "2020-01-01", to: "2021-06-30" }];
  const f = residenceOf(four, "2009-05-01", "2028-06-30");
  assert.deepEqual([f.years, f.y, f.m, f.d, f.altYears], [8, 8, 0, 0, 7]);
  assert.deepEqual(cgRow(cg({ price: 2_000_000_000, cost: 800_000_000, acq: "2009-05-01", residences: four }), "2028-06-30").slice(0, 4), [19, 8, 480_000_000, 68]);
}
{
  // 1세대 1주택 25억, 취득 9억, 경비 3천만, 2016.6.1 취득, 2020.6.1부터 거주
  // 차익 15.7억 × (25억 − 12억)/25억 = 8.164억
  // 2027.12.31: 보유 11년 40% + 거주 7년 28% = 68% → 15.7억 × 68% × 0.52 = 555,152,000
  //   소득 261,248,000 − 250만 = 258,748,000 → 3,706만 + (258,748,000 − 1.5억) × 38% = 78,384,240, 지방 7,838,424
  // 2028.12.31: 보유 12년 20% + 거주 8년 48% = 68% (같은 세액)
  // 2029.12.31: 거주 9년 72% → 15.7억 × 72% × 0.52 = 587,808,000 (한도 10억은 비율을 곱한 뒤 적용 → 안 걸림)
  //   과세표준 816,400,000 − 587,808,000 − 2,500,000 = 226,092,000 → 3,706만 + 76,092,000 × 38% = 65,974,960
  const i = cg({ price: 2_500_000_000, cost: 900_000_000, expense: 30_000_000, acq: "2016-06-01", residences: [{ from: "2020-06-01", to: null }] });
  assert.deepEqual(cgRow(i, "2027-12-31"), [11, 7, 816_400_000, 68, 555_152_000, 2_500_000, 258_748_000, 78_384_240, 7_838_424]);
  assert.deepEqual(cgRow(i, "2028-12-31"), [12, 8, 816_400_000, 68, 555_152_000, 2_500_000, 258_748_000, 78_384_240, 7_838_424]);
  assert.deepEqual(cgRow(i, "2029-12-31"), [13, 9, 816_400_000, 72, 587_808_000, 2_500_000, 226_092_000, 65_974_960, 6_597_496]);
}
{
  // 재정경제부 「2026년 세제개편안 문답자료」(2026.8.3.) 37쪽 적용 사례 — 공제액·산출세액(억원, 소수 둘째 자리)
  const eok = (n: number) => Math.round(n / 1_000_000) / 100;
  const moef = (price: number, cost: number, lived: number, y: number) => {
    const r = calcCapitalGains(cg({ price, cost, acq: `${y - 10}-06-01`, residences: [{ from: `${y - lived}-06-01`, to: null }] }), `${y}-12-31`);
    return [r.ratePct, eok(r.ded), eok(r.tax)];
  };
  // 사례 ①: 양도 32억·취득 12억, 2년 거주·10년 보유 (한도 안 걸림)
  assert.deepEqual([2027, 2028, 2029].map((y) => moef(3_200_000_000, 1_200_000_000, 2, y)), [[48, 6, 2.36], [32, 4, 3.2], [16, 2, 4.05]]);
  // 사례 ②: 양도 75억·취득 25억, 10년 거주·보유 (한도 20억·10억은 비율을 곱한 뒤 적용)
  assert.deepEqual([2027, 2028, 2029].map((y) => moef(7_500_000_000, 2_500_000_000, 10, y)), [[80, 33.6, 3.16], [80, 20, 9.23], [80, 10, 13.73]]);
}
{
  // 1세대 1주택 20억인데 거주 1년: 2027 표 1 보유 9년 18%, 2028 보유 10년 10%(거주 0 vs 보유 10% 중 높은 것), 2029 0%
  // 차익 12억 × 8억/20억 = 4.8억 → 2029 과세표준 4.775억 → 9,406만 + 1.775억 × 40% = 165,060,000
  const i = cg({ price: 2_000_000_000, cost: 800_000_000, acq: "2018-01-10", residences: [{ from: "2018-01-10", to: "2019-05-01" }] });
  assert.deepEqual(cgRow(i, "2027-12-31").slice(3, 5), [18, 86_400_000]);
  assert.deepEqual(cgRow(i, "2028-12-31").slice(3, 5), [10, 48_000_000]);
  assert.deepEqual(cgRow(i, "2029-12-31").slice(3, 8), [0, 0, 2_500_000, 477_500_000, 165_060_000]);
}
{
  // 1세대 1주택 15억, 거주 12년 이상: 공제 80%·장기거주주택 기본공제 2,500만(개정법 §103①단서)
  // 차익 9.8억 × 0.2 = 1.96억, 공제 1.568억 → 소득 3,920만 − 2,500만 = 1,420만 → 84만 + 20만 × 15% = 870,000
  const i = cg({ price: 1_500_000_000, cost: 500_000_000, expense: 20_000_000, acq: "2015-03-15", residences: [{ from: "2015-03-15", to: null }] });
  for (const d of ["2027-12-31", "2028-12-31", "2029-12-31"]) assert.deepEqual(cgRow(i, d).slice(3), [80, 156_800_000, 25_000_000, 14_200_000, 870_000, 87_000]);
  // 공동 50%(배우자 아님) 18억: 기본공제 2,500만 × 50% = 1,250만(개정법 §103④)
  const j = cg({ price: 1_800_000_000, cost: 400_000_000, acq: "2013-01-01", residences: [{ from: "2013-01-01", to: null }], sharePct: 50 });
  assert.equal(calcCapitalGains(j, "2029-12-31").basic, 12_500_000);
  assert.equal(calcCapitalGains({ ...j, sharePct: 5 }, "2029-12-31").basic, 2_500_000); // 2,500만 × 5% = 125만 < 250만 → 250만
  assert.equal(calcCapitalGains({ ...j, spouseCo: true }, "2029-12-31").basic, 25_000_000);
  // 12억 이하는 비과세
  assert.equal(calcCapitalGains(cg({ price: 1_100_000_000, cost: 300_000_000 }), "2028-06-30").exempt, true);
}
{
  // 그 밖의 주택 100억, 2005년 취득·계속 거주: 2028 한도 20억, 2029 한도 10억 (개정법 §95⑤)
  // 차익 90억: 2027 30% = 27억, 2028 max(거주 23년 30%, 보유 15%) = 27억 → 20억, 2029 거주 30% = 27억 → 10억
  const i = cg({ asset: "house", price: 10_000_000_000, cost: 1_000_000_000, acq: "2005-01-01", residences: [{ from: "2005-01-01", to: null }] });
  assert.equal(calcCapitalGains(i, "2027-12-31").ded, 2_700_000_000);
  assert.equal(calcCapitalGains(i, "2028-12-31").ded, 2_000_000_000);
  assert.equal(calcCapitalGains(i, "2029-12-31").ded, 1_000_000_000);
}
{
  // 비사업용 토지 5억, 취득 2억, 2015.7.1 취득 (지방소득세는 2028년에도 현행 지방세법 8호 표: 520.6만 + 1.475억 × 4.8% = 12,286,000)
  // 2027: 보유 12년 24% → 7,200만, 과세표준 2.255억 → 5,206만 + 7,550만 × 48% = 88,300,000
  // 2028: 공제 없음, 과세표준 2.975억 → 6,706만 + 1.475억 × 58% = 152,610,000
  const i = cg({ asset: "landNb", price: 500_000_000, cost: 200_000_000, acq: "2015-07-01" });
  assert.deepEqual(cgRow(i, "2027-12-31").slice(3, 8), [24, 72_000_000, 2_500_000, 225_500_000, 88_300_000]);
  assert.deepEqual(cgRow(i, "2028-12-31").slice(3, 9), [0, 0, 2_500_000, 297_500_000, 152_610_000, 12_286_000]);
}
{
  // 단기 보유 주택: 2026.6.15 취득, 2027.3.1 양도(1년 미만) → 7억 − 6억 = 1억 − 250만 = 9,750만 × 70% = 68,250,000
  // 2028.3.1(1년 이상 2년 미만) 60% = 58,500,000
  const i = cg({ asset: "house", price: 700_000_000, cost: 600_000_000, acq: "2026-06-15" });
  assert.equal(calcCapitalGains(i, "2027-03-01").tax, 68_250_000);
  assert.equal(calcCapitalGains(i, "2028-03-01").tax, 58_500_000);
  // 상속받은 주택: 피상속인이 2010년 취득 → 단기 세율 없음(§104②1호). 1억 − 250만 = 9,750만 → 1,536만 + 950만 × 35% = 18,685,000
  assert.equal(calcCapitalGains({ ...i, inheritAcq: "2010-01-01" }, "2027-03-01").tax, 18_685_000);
}
{
  // 1세대 1주택 보유 2년 미만은 전액 과세(시행령 §154①). 예외면 비과세, 세율 근거는 실제 적용한 호를 적는다
  const i = cg({ price: 1_800_000_000, cost: 700_000_000, expense: 20_000_000, acq: "2026-06-01", residences: [{ from: "2026-06-01", to: null }] });
  const a = calcCapitalGains(i, "2027-12-31");
  assert.deepEqual([a.exempt, a.holdShort, a.gain, a.total], [false, true, 1_080_000_000, 711_150_000]);
  assert.equal(calcCapitalGains({ ...i, price: 1_100_000_000 }, "2027-12-31").exempt, false);
  assert.equal(calcCapitalGains({ ...i, price: 1_100_000_000 }, "2028-05-31").exempt, true); // 초일 산입으로 만 2년
  assert.equal(calcCapitalGains({ ...i, price: 1_100_000_000, holdWaived: true }, "2027-12-31").exempt, true);
  const nb = calcCapitalGains({ ...i, asset: "landNb", price: 900_000_000 }, "2027-05-01").steps.join("\n");
  assert.ok(nb.includes("소득세법 §104①3호") && nb.includes("지방세법 §103의3①3호") && !nb.includes("거주"));
}

// 임대주택 유형 찾기: 국세청·기재부 회신의 날짜 사례(정답은 회신 결론) + 경계 날짜. 날짜가 달만 적힌 회신은 1일로 넣었다
let typed = 0;
{
  const eqt = (a: unknown, b: unknown, m: string) => {
    assert.deepEqual(a, b, m);
    typed++;
  };
  const base: RentalTypeInput = {
    supply: "buy", apt: false, capital: true, kind: "long", applied: "2018-03-20", bizReg: "2018-03-20", leaseStart: "", converted: "", price: 400_000_000,
    twoUnits: true, areaOk: true, overRaised: false, acquired: "2017-01-10", contracted: "", area85: true, hadHome: "no", adjusted: "no",
    state: "active", cancelled: "", sold: "", homeAcquired: "", homeLived: "", homeSold: "", firstCancelled: "",
  };
  const f = (p: Partial<RentalTypeInput>) => findRentalType({ ...base, ...p });
  const b = (p: Partial<RentalTypeInput>, id: string) => {
    const r = f(p);
    assert.deepEqual(r.errors, [], JSON.stringify(p));
    return r.benefits.find((x) => x.id === id)!;
  };
  const v = (p: Partial<RentalTypeInput>, id: string) => b(p, id).verdict;
  const bad = (p: Partial<RentalTypeInput>, id: string) => b(p, id).reqs.filter((q) => q.status !== "ok").map((q) => `${q.key}:${q.status}`);
  const begin = (p: Partial<RentalTypeInput>) => start973(toRental({ ...base, ...p })!).start;

  // ── 회신: 제97조의3
  // 사전-2024-법규재산-0768: 2016.3.25. 단기 → 2018.1.2. 준공공 → 2024.4.5. 자동 말소 → 2024.10.15. 양도: 50%(양도일만 판정 범위인 2025.3.10.로)
  const a768 = { apt: true, kind: "short4", applied: "2016-03-25", bizReg: "2016-03-25", converted: "2018-01-02", state: "auto", cancelled: "2024-04-05", acquired: "2016-03-10" } as const;
  eqt([v({ ...a768, sold: "2025-03-10" }, "97-3"), b(a768, "97-3").name], ["ok", "장기보유특별공제 50%"], "0768");
  // 사전-2025-법규재산-1154: 2016.10.31. 단기 → 2018.9.18. 장기: 단기 기간의 절반을 더함
  eqt(begin({ kind: "short4", applied: "2016-10-31", bizReg: "2016-10-31", converted: "2018-09-18" }), "2017-10-10", "1154");
  // 사전-2021-법규재산-1563: 2011.4.18. 매입임대 → 2017.12.20. 준공공: 절반(5년까지)
  eqt(begin({ kind: "short4", applied: "2011-04-18", bizReg: "2011-04-18", converted: "2017-12-20" }), "2014-08-19", "1563");
  // 서면-2023-부동산-2963: 2015.10.5. 매입임대 → 2020.3.20. 장기: 처음 등록일부터
  eqt(begin({ kind: "short4", applied: "2015-10-05", bizReg: "2015-10-05", converted: "2020-03-20" }), "2015-10-05", "2963");
  // 서면-2022-부동산-3026: 2013.5. 매입임대 → 2019.6. 장기: 5년을 거슬러 셈, 제97조의4는 2013.5.부터
  const a3026 = { kind: "short4", applied: "2013-05-01", bizReg: "2013-05-01", converted: "2019-06-01", acquired: "2013-04-01" } as const;
  eqt([begin(a3026), b(a3026, "97-4").from, v(a3026, "97-4")], ["2014-06-01", "2019-05-01", "ok"], "3026");
  // 사전-2026-법규재산-0216: 자동 말소 뒤 2021.12.14. 재등록 → 안 됨
  eqt(bad({ applied: "2021-12-14", bizReg: "2021-12-14" }, "97-3"), ["reg:fail"], "0216");
  // 사전-2025-법규재산-0564·0881, 서면-2024-부동산-4740: 장기로 바꾸지 않은 옛 매입임대 → 안 됨
  eqt(bad({ apt: true, kind: "short4", applied: "2004-12-05", bizReg: "2002-06-20", leaseStart: "2007-02-27", state: "auto", cancelled: "2020-08-18", acquired: "2004-10-21" }, "97-3"), ["reg:fail"], "4740");
  // 서면-2021-부동산-7262: 포괄양수 뒤 2019.12. 장기 변경, 2024.12. 자동 말소 → 50%
  eqt([v({ apt: true, applied: "2019-12-10", bizReg: "2019-12-10", state: "auto", cancelled: "2027-12-10", acquired: "2017-12-10" }, "97-3"), b({ apt: true, applied: "2016-12-10", bizReg: "2016-12-10", state: "auto", cancelled: "2024-12-10" }, "97-3").gain], ["ok", "임대기간에 생긴 양도차익의 50%를 공제해요"], "7262");
  // 서면-2020-법령해석재산-3286: 자동 말소된 아파트는 10년 넘게 임대해도 50%
  eqt(b({ apt: true, applied: "2016-01-10", bizReg: "2016-01-10", state: "auto", cancelled: "2024-01-10", sold: "2026-06-10" }, "97-3").name, "장기보유특별공제 50%", "3286");
  // 사전-2026-법규재산-0356: 5%를 넘긴 적 있음 → 안 됨
  eqt(bad({ overRaised: true }, "97-3"), ["rent:fail"], "0356");
  // 서면-2021-법규재산-6935·서면-2019-부동산-4307: 국민주택규모 초과 → 안 됨
  eqt(bad({ area85: false }, "97-3"), ["area:fail"], "6935");
  // 서면-2021-법규재산-8176: 자진 말소 뒤 2020.12.31.까지 장기로 새로 등록 → 됨
  eqt([v({ applied: "2020-12-31", bizReg: "2020-12-31" }, "97-3"), v({ applied: "2021-01-01", bizReg: "2021-01-01" }, "97-3")], ["ok", "fail"], "8176");

  // ── 회신: 제97조의4
  // 사전-2026-법규재산-0150: 2015.10.10.~2020.10.7.은 6년이 안 됨
  eqt(bad({ kind: "short4", applied: "2015-10-10", bizReg: "2015-10-10", state: "self", cancelled: "2020-10-07", acquired: "2015-10-01" }, "97-4"), ["term:fail"], "0150");
  // 서면-2021-법규재산-0684: 2020.5. 단기 → 2020.8.10. 장기: 거주주택 특례 안 됨
  eqt(bad({ kind: "short4", applied: "2020-05-10", bizReg: "2020-05-10", converted: "2020-08-10", acquired: "2020-03-10", homeAcquired: "2015-01-10", homeLived: "yes" }, "home"), ["reg:fail"], "0684");

  // ── 회신: 제97조의5
  // 재산세제과-389, 서면-2021-법령해석재산-2824: 2018.12.17. 취득 아파트는 8년 자동 말소라 안 됨
  eqt(bad({ apt: true, acquired: "2018-12-17", applied: "2018-12-26", bizReg: "2018-12-26" }, "97-5"), ["term:fail"], "2824");
  // 서면-2016-부동산-5826: 3개월을 넘겨 등록 → 안 됨. 서면-2022-부동산-1930: 1991년 취득 → 안 됨
  eqt([bad({ acquired: "2016-03-10", applied: "2016-06-11", bizReg: "2016-06-11" }, "97-5"), bad({ acquired: "2016-03-10", applied: "2016-06-10", bizReg: "2016-06-10" }, "97-5"), bad({ acquired: "1991-05-10", applied: "2017-04-10", bizReg: "2017-04-10" }, "97-5")], [["reg:fail"], [], ["acquired:fail", "reg:fail"]], "5826");
  // 서면-2015-부동산-0715: 2014년 계약, 2015년 취득 → 됨. 서면-2018-부동산-3244: 2018년까지 계약, 2019년 취득 → 됨
  eqt([v({ contracted: "2014-11-10", acquired: "2015-02-10", applied: "2015-04-10", bizReg: "2015-04-10" }, "97-5"), v({ contracted: "2017-07-10", acquired: "2019-03-10", applied: "2019-06-10", bizReg: "2019-06-10" }, "97-5"), bad({ acquired: "2019-03-10", applied: "2019-06-10", bizReg: "2019-06-10" }, "97-5")], ["ok", "ok", ["acquired:wait"]], "0715·3244");
  // 2015.12.29. 전에 준공공으로 등록한 아파트는 의무기간이 10년이라 단정하지 않는다(법률 제13499호 부칙 제3조③)
  eqt(bad({ apt: true, acquired: "2015-05-10", applied: "2015-06-10", bizReg: "2015-06-10" }, "97-5"), [], "준공공 10년");
  // 2015.12.29. 전 준공공 아파트는 의무기간이 10년: 10년 자동 말소면 70%·감면, 하루 뒤 등록은 8년
  const ten = { apt: true, acquired: "2015-02-10", state: "auto", cancelled: "2025-12-28", applied: "2015-12-28", bizReg: "2015-12-28", sold: "2026-06-10" } as const;
  eqt([b(ten, "97-3").name, v({ ...ten, applied: "2015-03-10", bizReg: "2015-03-10", cancelled: "2025-03-10" }, "97-5"), b({ ...ten, applied: "2015-12-29", bizReg: "2015-12-29", cancelled: "2023-12-29" }, "97-3").name, bad({ ...ten, applied: "2015-12-29", bizReg: "2015-12-29", cancelled: "2023-12-29", acquired: "2015-11-10" }, "97-5")], ["장기보유특별공제 70%", "ok", "장기보유특별공제 50%", ["term:fail"]], "준공공 아파트 10년");
  // 2005.9.16.까지 등록한 매입임대는 의무기간 3년이라 바꾼 날에서 3년을 거슬러 센다
  eqt([begin({ kind: "short4", applied: "2005-09-16", bizReg: "2005-09-16", converted: "2019-03-10" }), begin({ kind: "short4", applied: "2012-09-17", bizReg: "2012-09-17", converted: "2019-03-10" })], ["2014-03-10", "2014-03-10"], "3년·5년");

  // ── 회신: 제98조
  // 사전-2021-법규재산-1268: 1998.5. 계약 → 제98조 후보, 제97조의2 아님
  const old98 = f({ kind: "none", capital: false, contracted: "1998-05-10", acquired: "2000-03-10" });
  eqt([old98.legacy.map((x) => x.id), old98.others.some((x) => x.id === "97-2")], [["97", "98"], true], "1268");

  // ── 경계 날짜
  eqt([v({ apt: true, applied: "2020-07-10", bizReg: "2020-07-10" }, "97-3"), v({ apt: true, applied: "2020-07-11", bizReg: "2020-07-11" }, "97-3")], ["ok", "fail"], "아파트 신청일");
  const bld = { supply: "build", acquired: "2016-01-10" } as const;
  eqt([b({ ...bld, applied: "2022-12-31", bizReg: "2022-12-31" }, "97-3").from, b({ ...bld, applied: "2023-01-01", bizReg: "2023-01-01" }, "97-3").from, v({ ...bld, applied: "2027-12-31", bizReg: "2027-12-31" }, "97-3"), v({ ...bld, applied: "2028-01-01", bizReg: "2028-01-01" }, "97-3")], ["2030-12-31", "2033-01-01", "ok", "fail"], "건설 등록");
  eqt([v({ price: 600_000_001 }, "97-3"), v({ price: 600_000_001, acquired: "2018-09-14", applied: "2018-10-01", bizReg: "2018-10-01" }, "97-3"), v({ price: 600_000_000, acquired: "2018-09-14", applied: "2018-10-01", bizReg: "2018-10-01" }, "97-3"), v({ price: 900_000_000, contracted: "2018-09-13", acquired: "2018-11-01", applied: "2018-11-10", bizReg: "2018-11-10" }, "97-3")], ["ok", "fail", "ok", "ok"], "기준시가 적용 취득일");
  const y10 = { applied: "2016-03-20", bizReg: "2016-03-20" } as const;
  eqt([b({ ...y10, sold: "2026-03-19" }, "97-3").name, b({ ...y10, sold: "2026-03-20" }, "97-3").name], ["장기보유특별공제 50%", "장기보유특별공제 70%"], "10년");
  eqt([v({ applied: "2018-03-31", bizReg: "2018-03-31" }, "97-4"), v({ applied: "2018-03-31", bizReg: "2018-04-02" }, "97-4"), v({ applied: "2018-03-31", bizReg: "2018-04-03" }, "97-4")], ["ok", "ok", "fail"], "제97조의4 등록");
  eqt([[2025, 4], [2026, 6], [2027, 8], [2028, 10]].map(([y]) => b({ ...y10, applied: "2018-03-20", bizReg: "2018-03-20", sold: `${y}-03-20` }, "97-4").name), [4, 6, 8, 10].map((n) => `장기보유특별공제 추가 ${n}%p`), "추가 공제율");
  eqt(f({ acquired: "2018-02-10" }).benefits.filter((x) => x.oneOf).map((x) => x.id), ["97-3", "97-4", "97-5"], "하나만");
  // 유형 이름
  eqt([f({}).type?.id, f({ kind: "none" }).type?.id, f({ kind: "short4" }).type?.name, f({ kind: "short4", applied: "2015-12-28", bizReg: "2015-12-28" }).type?.name, f({ kind: "short6", applied: "2025-06-04", bizReg: "2025-06-04" }).type?.id], ["long", "none", "단기민간임대주택(4년)", "옛 매입임대주택(단기)", "short6"], "유형");
  // 옛 유형 기간 경계
  const leg = (p: Partial<RentalTypeInput>) => f({ kind: "none", ...p }).legacy.map((x) => x.id);
  eqt([leg({ contracted: "2000-06-01", acquired: "2000-12-31" }), leg({ contracted: "2000-06-01", acquired: "2001-01-01" }), leg({ acquired: "2000-12-31" }), leg({ contracted: "2001-01-01", acquired: "2004-02-01" }), leg({ contracted: "2001-12-31", acquired: "2004-02-01" }), leg({ contracted: "2002-01-01", acquired: "2004-02-01" })], [["97", "97-2"], ["97-2"], ["97", "97-2", "98"], ["97-2"], ["97-2"], []], "옛 유형 1");
  eqt([leg({ contracted: "2011-03-28", acquired: "2011-05-01" }), leg({ contracted: "2011-03-29", acquired: "2011-05-01" }), leg({ contracted: "2015-12-31", acquired: "2016-02-01" }), leg({ contracted: "2016-01-01", acquired: "2016-02-01" })], [[], ["98-6"], ["98-8"], []], "옛 유형 2");
  eqt([f({ kind: "short4", capital: false, contracted: "2009-06-30", acquired: "2010-06-30", applied: "2010-07-10", bizReg: "2010-07-10" }).legacy.map((x) => x.id), f({ kind: "short4", contracted: "2009-06-30", acquired: "2010-06-30", applied: "2010-07-10", bizReg: "2010-07-10" }).legacy.map((x) => x.id), f({ kind: "short4", acquired: "2002-05-10", applied: "2003-10-29", bizReg: "2004-06-30" }).legacy.map((x) => x.id), f({ kind: "short4", acquired: "2002-05-10", applied: "2003-10-30", bizReg: "2003-10-30" }).legacy.map((x) => x.id)], [["ra"], [], ["97-2", "na"], ["97-2"]], "나목·라목");
  // 준공 후 미분양: 계약일을 안 넣었으면 기간 뒤 1년 안에 취득한 집만 확인하게 한다
  eqt([leg({ acquired: "2016-12-31" }), leg({ acquired: "2017-01-01" }), leg({ contracted: "2015-06-01", acquired: "2017-11-10" })], [["98-8"], [], ["98-8"]], "준공 후 미분양");
  // 모든 유형이 한 번씩만: 유형 3개 + 옛 유형 7개
  for (const p of [{}, { kind: "none" }, { kind: "short4" }, { supply: "build" }] as Partial<RentalTypeInput>[]) {
    const r = f(p);
    eqt(new Set([...r.legacy, ...r.others].map((x) => x.id)).size + (r.type!.id === "none" ? 0 : 1), 11, "유형 빠짐");
  }
}

// ─────────────────────────── 옛 임대 유형
// 정답은 회신·판결의 결론이다(사용자 제공 신고 사례는 없음). 회신에 없는 날짜·값은 요건을 갖춘 것으로 채웠고, 양도일은 2026.6.10.을 기본으로 둔다.
let legacyN = 0;
{
  const base: RentalTypeInput = {
    supply: "buy", apt: false, capital: true, kind: "none", applied: "", bizReg: "", leaseStart: "", converted: "", price: null,
    twoUnits: true, areaOk: true, overRaised: false, acquired: "", contracted: "", area85: true, hadHome: "", adjusted: "",
    state: "active", cancelled: "", sold: "2026-06-10", homeAcquired: "", homeLived: "", homeSold: "", firstCancelled: "",
  };
  const L = (id: string, p: Partial<RentalTypeInput>, old: Partial<LegacyInput>) => {
    const r = findRentalType({ ...base, ...p, old: { ...NO_LEGACY, ...old } });
    assert.deepEqual(r.errors, [], JSON.stringify(p));
    return r.legacy.find((x) => x.id === id);
  };
  const eql = (a: unknown, b: unknown, m: string) => {
    assert.deepEqual(a, b, m);
    legacyN++;
  };
  /** 판정과 걸린 요건, 감면율 */
  const V = (...x: Parameters<typeof L>) => {
    const j = L(...x);
    if (!j) return "후보 아님";
    const c = j.calc;
    return [j.verdict, ...j.reqs.filter((q) => q.status !== "ok").map((q) => `${q.key}:${q.status}`), c ? (c.kind === "exempt" ? `면제 ${c.rate}` : c.kind === "rate" ? `세율 ${c.rate}` : `5년 ${c.way}`) : ""].filter(Boolean).join(" ");
  };

  // ── 제97조
  const a97 = { acquired: "1995-02-10" };
  const o97 = { rentFrom: "1995-02-20", units: "5", built: "1994-11-07", how: "used" } as const;
  // 기준-2024-법규재산-0062: 1994.11.7. 사용승인, 1995.2. 임대 시작 16호, 10년 이상 → 100%
  eql(V("97", { ...a97, sold: "2020-03-10" }, o97), "ok 면제 100", "0062");
  // 서면-2017-부동산-0602, 부동산거래관리과-1226, 조심 2022부1469: 5호 미만 → 안 됨
  eql(V("97", a97, { ...o97, units: "2" }), "fail units:fail", "0602");
  // 서면4팀-1099, 대구고법 2023누11925: 2001.1.1. 이후 임대 시작 → 안 됨
  eql([V("97", a97, { ...o97, rentFrom: "2001-01-01" }), V("97", a97, { ...o97, rentFrom: "2000-12-31" })], ["fail start:fail", "ok 면제 100"], "1099");
  // 서면4팀-870: 5년 이상 50%, 10년 이상 100%. 등록하지 못한 다가구도 됨
  eql([V("97", a97, { ...o97, rentTo: "2000-02-19" }), V("97", a97, { ...o97, rentTo: "2000-02-20" }), V("97", a97, { ...o97, rentTo: "2005-02-19" }), V("97", a97, { ...o97, rentTo: "2005-02-20" })], ["fail term:fail", "ok 면제 50", "ok 면제 50", "ok 면제 100"], "870");
  // 대법원 2025두32968: 건설임대 5년 면제는 등록한 임대사업자만
  const b97 = { supply: "build", acquired: "1996-03-10" } as const;
  const five = { rentFrom: "1996-03-20", rentTo: "2003-03-20", units: "5" } as const;
  eql([V("97", b97, five), V("97", { ...b97, kind: "short4", applied: "1996-03-15", bizReg: "1996-03-15" }, five)], ["ok 면제 50", "ok 면제 100"], "32968");
  // 법률 제5584호 부칙 제14조③: 1994년까지 임대를 시작한 건설임대는 사업계획승인을 받아 지었어야 5년 면제, 등록만으로는 50%
  const b94 = { supply: "build", acquired: "1994-03-10", kind: "short4", applied: "1994-03-15", bizReg: "1994-03-15" } as const;
  const o94 = { rentFrom: "1994-12-31", rentTo: "2001-03-20", units: "5" } as const;
  eql([V("97", b94, o94), V("97", b94, { ...o94, approved: "yes" }), V("97", b94, { ...o94, approved: "no" }), V("97", b94, { ...o94, rentFrom: "1995-01-01" }), V("97", b94, { ...o94, rentTo: "2004-12-31" }), V("97", { ...b94, kind: "none", applied: "", bizReg: "" }, { ...o94, approved: "yes" })], ["wait approved:wait", "ok 면제 100", "ok 면제 50", "ok 면제 100", "ok 면제 100", "ok 면제 100"], "1994년까지 임대 시작");
  // 법 제97조① 단서: 1995년 이후 새집을 산 등록 매입임대는 5년에 면제, 1994년 취득·살던 집·미등록은 50%
  const reg = { kind: "short4", applied: "1995-02-15", bizReg: "1995-02-15" } as const;
  const y7 = { ...o97, rentTo: "2002-02-20", how: "first" } as const;
  eql([V("97", { ...a97, ...reg }, y7), V("97", { ...a97, ...reg, acquired: "1994-12-31" }, y7), V("97", { ...a97, ...reg }, { ...y7, how: "used" }), V("97", a97, y7)], ["ok 면제 100", "ok 면제 50", "ok 면제 50", "ok 면제 50"], "단서");
  // 1985.12.31.까지 지은 집은 1986.1.1. 미입주 공동주택만
  eql([V("97", a97, { ...o97, built: "1985-12-31" }), V("97", a97, { ...o97, built: "1985-12-31", empty86: "no" }), V("97", a97, { ...o97, built: "1985-12-31", empty86: "yes" }), V("97", a97, { ...o97, built: "1986-01-01" })], ["wait built:wait", "fail built:fail", "ok 면제 100", "ok 면제 100"], "신축 시기");
  // 서면4팀-1205: 비거주자 → 안 됨
  eql(V("97", a97, { ...o97, nonResident: true }), "fail resident:fail", "1205");
  // 법률 제22152호: 양도 기한 수도권 아파트 2029.12.31., 그 밖 2031.12.31.
  eql([V("97", { ...a97, apt: true, sold: "2029-12-31" }, o97), V("97", { ...a97, apt: true, sold: "2030-01-01" }, o97), V("97", { ...a97, sold: "2031-12-31" }, o97), V("97", { ...a97, sold: "2032-01-01" }, o97), V("97", { ...a97, apt: true, capital: false, sold: "2030-01-01" }, o97)], ["ok 면제 100", "후보 아님", "ok 면제 100", "후보 아님", "ok 면제 100"], "양도 기한");

  // ── 제97조의2
  const a2 = { acquired: "2001-05-10", contracted: "2000-06-10", kind: "short4", applied: "2001-06-10", bizReg: "2001-06-10" } as const;
  const o2 = { rentFrom: "2001-06-20", units: "2", built: "2001-04-10", how: "first" } as const;
  eql(V("97-2", a2, o2), "ok 면제 100", "제97조의2");
  // 부동산거래관리과-1275, 서울고법 2013누22545: 임대사업자 미등록 → 안 됨
  eql(V("97-2", { ...a2, kind: "none", applied: "", bizReg: "" }, o2), "fail reg:fail", "1275");
  // 재재산-1291: 늦게 등록해도 실제 임대한 날부터
  eql(L("97-2", { ...a2, applied: "2005-06-10", bizReg: "2005-06-10" }, o2)?.from, "2006-06-20", "1291");
  // 분양권을 산 집: 국세청 5643 안 됨, 대법원 2009두17483 됨 → 확인 필요
  eql(V("97-2", a2, { ...o2, how: "resale" }), "fail how:fail", "5643·17483");
  // 심판 2008.12.31.: 1999.5.25. 취득 → 안 됨
  eql(V("97-2", { acquired: "1999-05-25", kind: "short4", applied: "1999-06-10", bizReg: "1999-06-10", sold: "2020-06-10" }, { ...o2, rentFrom: "1999-06-10", built: "1999-05-01" }), "후보 아님", "1999.5.25. 취득");
  eql([V("97-2", a2, { ...o2, units: "1" }), V("97-2", a2, { ...o2, how: "used" }), V("97-2", a2, { ...o2, built: "1999-08-19" }), V("97-2", a2, { ...o2, built: "1999-08-19", empty99: "yes" })], ["fail units:fail", "fail how:fail", "wait built:wait", "ok 면제 100"], "제97조의2 요건");
  // 직접 지은 집: 1999.8.20.~2001.12.31. 신축
  const bb = { ...a2, supply: "build", contracted: "" } as const;
  eql([V("97-2", { ...bb, acquired: "1999-08-20" }, o2), V("97-2", { ...bb, acquired: "2001-12-31" }, { ...o2, rentFrom: "2002-01-10" }), V("97-2", { ...bb, acquired: "2002-01-01" }, o2), V("97-2", { ...bb, acquired: "1999-08-19" }, o2)], ["ok 면제 100", "ok 면제 100", "후보 아님", "wait built:wait"], "건설 신축 시기");

  // ── 제98조
  const a98 = { apt: true, acquired: "1997-12-10", capital: false, kind: "short4", applied: "2001-02-10", bizReg: "2001-02-10" } as const;
  const o98 = { how: "first", marked: "yes", rentFrom: "2001-02-10" } as const;
  // 서면-2022-법규재산-3839: 1997.12. 취득, 2001.2. 임대등록 → 됨. 국민주택규모 이하 리모델링도 됨
  eql(V("98", a98, o98), "ok 세율 20", "3839");
  // 재산46014-346, 서면4팀-1122: 5년 이상 보유하거나 임대
  eql([V("98", { ...a98, kind: "none", applied: "", bizReg: "" }, { ...o98, rentFrom: "" }), L("98", a98, { ...o98, rentFrom: "" })?.surcharge.ok, L("98", a98, o98)?.surcharge.ok], ["ok 세율 20", false, true], "1122");
  // 재산46014-128: 처음 분양받지 않은 집 → 안 됨. 서울·미확인 → 안 됨
  eql([V("98", a98, { ...o98, how: "resale" }), V("98", { ...a98, capital: true }, { ...o98, seoul: "yes" }), V("98", { ...a98, capital: true }, { ...o98, seoul: "no" }), V("98", a98, { ...o98, marked: "no" })], ["fail how:fail", "fail place:fail", "ok 세율 20", "fail marked:fail"], "128");
  // 제1항(1995.10.31. 확인)과 제3항(1998.2.28. 확인) 가르기
  const conf = (p: Partial<RentalTypeInput>) => L("98", { ...a98, ...p }, o98)?.reqs.find((q) => q.key === "marked")?.ref;
  eql([conf({}), conf({ acquired: "1998-06-10" }), conf({ contracted: "1997-06-10", acquired: "1998-06-10" }), conf({ contracted: "1998-01-10", acquired: "1998-06-10" })], ["영 §98 ①1호", "영 §98 ⑤1호", "영 §98 ①1호", "영 §98 ⑤1호"], "제98조 항");
  // 소득세법 시행령 제167조의3①3호·⑪: 등록 매입 아파트는 2027.12.31.까지
  eql([L("98", { ...a98, sold: "2027-12-31" }, o98)?.surcharge.ok, L("98", { ...a98, sold: "2028-01-01" }, o98)?.surcharge.ok, L("98", { ...a98, apt: false, sold: "2028-01-01" }, o98)?.surcharge.ok, L("98", { ...a98, kind: "none", applied: "", bizReg: "", sold: "2028-01-01" }, o98)?.surcharge.ok], [true, false, true, true], "3호 기한");

  // ── 나목·라목
  const na = { acquired: "2002-05-10", kind: "short4", applied: "2003-10-29", bizReg: "2004-06-30" } as const;
  const ona = { rentFrom: "2002-06-10", units: "2", stdPrice: 300_000_000 } as const;
  // 부동산거래관리과-96: 2003.10.30. 이후 등록 → 안 됨
  eql([V("na", na, ona), V("na", { ...na, applied: "2003-10-30" }, ona), V("na", na, { ...ona, stdPrice: 300_000_001 }), V("na", na, { ...ona, units: "1" }), V("na", na, { ...ona, rentFrom: "2003-10-30" })], ["ok", "후보 아님", "fail price:fail", "fail units:fail", "fail start:fail"], "나목");
  // 서면4팀-2026: 두 등록을 마치고 임대한 날부터 5년
  eql(L("na", na, ona)?.from, "2009-06-30", "2026");
  eql([V("na", { ...na, apt: true, sold: "2027-12-31" }, ona), V("na", { ...na, apt: true, sold: "2028-01-01" }, ona), V("na", { ...na, sold: "2028-01-01" }, ona)], ["ok", "fail sale:fail", "ok"], "나목 기한");
  const ra = { capital: false, contracted: "2009-06-30", acquired: "2010-06-30", kind: "short4", applied: "2010-07-10", bizReg: "2010-07-10", apt: true, area85: false } as const;
  const ora = { rentFrom: "2010-07-20", units: "5", stdPrice: 300_000_000, how: "first", marked: "yes", sizeOk: "yes" } as const;
  const ra5 = { ...ra, state: "auto", cancelled: "2020-08-18" } as const;
  eql([V("ra", ra5, ora), V("ra", ra5, { ...ora, units: "2" }), V("ra", ra5, { ...ora, sizeOk: "no" }), V("ra", ra5, { ...ora, how: "resale" }), V("ra", { ...ra5, contracted: "2009-07-01" }, ora), V("ra", { ...ra5, capital: true }, ora), V("ra", ra5, { ...ora, rentTo: "2015-07-19" })], ["ok", "fail units:fail", "fail size:fail", "fail how:fail", "후보 아님", "후보 아님", "fail term:fail"], "라목");
  eql([V("ra", { ...ra5, sold: "2027-12-31" }, ora), V("ra", { ...ra5, sold: "2028-01-01" }, ora)], ["ok", "fail sale:fail"], "라목 기한");

  // 영 제155조⑳·㉓: 라목은 말소 뒤에도 살던 집 특례의 임대주택이고, 나목은 등록 중일 때만. 임대 시작 때 기준시가는 안 본다
  const row = (n: number, p: Partial<RentalTypeInput>, old: Partial<LegacyInput>) => findRentalType({ ...base, price: 900_000_000, homeAcquired: "2005-01-10", homeLived: "yes", acqPrice: 900_000_000, ...p, old: { ...NO_LEGACY, ...old } }).benefits[n].verdict;
  eql([row(0, ra5, ora), row(1, ra5, ora), row(0, ra5, { ...ora, units: "2" }), row(1, ra5, { ...ora, units: "2" }), row(0, na, ona), row(1, { ...na, sold: "", homeSold: "2020-08-10" }, ona), row(1, na, ona), row(1, { ...na, state: "auto", cancelled: "2020-08-18" }, ona)], ["ok", "ok", "fail", "fail", "ok", "ok", "fail", "fail"], "나·라목과 등록 유형 줄");

  // ── 제98조의6·제98조의8
  const a6 = { apt: true, contracted: "2011-05-10", acquired: "2011-07-10", kind: "short4", applied: "2011-07-20", bizReg: "2011-07-20", area85: false } as const;
  const o6 = { how: "first", marked: "yes", stdPrice: 600_000_000, sizeOk: "yes", rentFrom: "2011-08-10" } as const;
  eql([V("98-6", a6, o6), V("98-6", a6, { ...o6, stdPrice: 600_000_001 }), V("98-6", a6, { ...o6, rentFrom: "2012-01-10" }), V("98-6", a6, { ...o6, rentFrom: "2012-01-10", leaseSigned: "2011-12-31" }), V("98-6", a6, { ...o6, rentFrom: "2012-01-10", leaseSigned: "2012-01-01" }), V("98-6", a6, { ...o6, nonResident: true }), V("98-6", { ...a6, kind: "none", applied: "", bizReg: "" }, o6)], ["ok 5년 deduct", "fail price:fail", "wait lease:wait", "ok 5년 deduct", "fail lease:fail", "ok 5년 deduct", "fail reg:fail term:wait"], "제98조의6 2호");
  const a61 = { apt: true, acquired: "2014-03-10", area85: true } as const;
  const o61 = { builderRented: true, marked: "yes", stdPrice: 500_000_000 } as const;
  eql([V("98-6-1", { ...a61, sold: "2019-03-10" }, o61), V("98-6-1", { ...a61, sold: "2019-03-11" }, o61), V("98-6-1", a61, { ...o61, builderRented: false }), V("98-6-1", { ...a61, acquired: "2013-03-28" }, o61)], ["ok 5년 tax", "ok 5년 deduct", "후보 아님", "후보 아님"], "제98조의6 1호");
  const a8 = { apt: true, contracted: "2015-12-31", acquired: "2016-02-10", kind: "long", applied: "2016-02-20", bizReg: "2016-02-20", area85: false, state: "auto", cancelled: "2024-02-20" } as const;
  const o8 = { how: "first", marked: "yes", dealPrice: 600_000_000, sizeOk: "yes", rentFrom: "2016-03-10", leaseSigned: "2015-12-31" } as const;
  eql([V("98-8", a8, o8), V("98-8", a8, { ...o8, dealPrice: 600_000_001 }), V("98-8", a8, { ...o8, nonResident: true }), V("98-8", a8, { ...o8, rentTo: "2021-03-09" }), V("98-8", a8, { ...o8, sizeOk: "no" })], ["ok 5년 deduct", "fail price:fail", "fail resident:fail", "fail term:fail", "fail size:fail"], "제98조의8");
  // 대통령령 제28637호 부칙: 5호 중과 배제는 2018.4.1. 이후 양도부터
  eql([L("98-6", { ...a6, sold: "2018-03-31" }, o6)?.surcharge.ok, L("98-6", { ...a6, sold: "2018-04-01" }, o6)?.surcharge.ok], [false, true], "5호 시행");
  eql([L("97", { ...a97, sold: "2016-12-31" }, o97)?.verdict, L("97", { ...a97, sold: "2017-01-01" }, o97)?.verdict], ["old", "ok"], "판정 범위");
  // 날짜 경계: 법 제97조① 단서 1995.1.1., 제98조③ 1998.3.1., 제98조의8① 2015.12.31., 제98조의6①1호의 가장 이른 취득일
  eql([V("97", { ...a97, ...reg, acquired: "1995-01-01" }, y7), V("98", { ...a98, contracted: "1998-02-01", acquired: "1998-02-27" }, o98), V("98", { ...a98, contracted: "1998-02-01", acquired: "1998-03-01" }, o98)], ["ok 면제 100", "후보 아님", "ok 세율 20"], "경계 1");
  eql([V("98-8", a8, { ...o8, leaseSigned: "2016-01-01" }), V("98-6-1", { ...a61, acquired: "2013-03-29" }, o61)], ["fail lease:fail", "ok 5년 deduct"], "경계 2");
  // 묻는 칸이 모자라 "입력 전"에서 멈추는 유형이 없는지: 답이 비면 묻는 칸이 하나 이상 있어야 한다
  for (const p of [a97, a2, bb, a98, na, ra5, a6, a8, { ...a61, old: { ...NO_LEGACY, builderRented: true } }] as Partial<RentalTypeInput>[]) {
    const i = { ...base, old: NO_LEGACY, ...p };
    const wait = findRentalType(i).legacy.some((x) => x.verdict === "wait");
    eql(!wait || legacyAsks(i).size > 0, true, "물을 칸 없음");
  }
}

// ─────────────────────────── 다주택 중과
// 정답은 회신·판결의 결론이다(사용자 제공 신고 사례는 없음). 양도일은 지금 규정으로 보려고 2025.2.28. 이후로 옮겼고(옛 양도일은 아래 따로),
// 한시 배제가 끼어들지 않게 2026.6.10. 양도, 취득은 2015년을 기본으로 둔다.
let multi = 0;
{
  const H = (o: Partial<Holding> = {}): Holding => ({ kind: "house", acquired: "2015-03-10", price: 800_000_000, ...o });
  const R = (o: Partial<Holding> = {}) => H({ kind: "right", ...o });
  const P = (o: Partial<Holding> = {}) => H({ kind: "presale", acquired: "2022-03-10", ...o });
  const j = (o: Omit<Partial<MultiHomeInput>, "home"> & { home?: Partial<MultiHomeInput["home"]> } = {}) => {
    multi++;
    return judgeMultiHome({ sold: "2026-06-10", adjusted: true, others: [H()], ...o, home: { kind: "house", acquired: "2015-03-10", price: 900_000_000, redevZone: false, ...o.home } });
  };
  const v = (o: Parameters<typeof j>[0]) => {
    const r = j(o);
    // * = 해석이 갈려 반대 결과도 함께 보이는 것
    return `${r.verdict}${r.disputes.length ? "*" : ""} ${r.item ?? "-"} ${r.plus}`;
  };
  const eqm = (o: Parameters<typeof j>[0], want: string, msg: string) => assert.equal(v(o), want, msg);
  const rental = { type: "rental" } as const;
  const cheap = { local: true, price: 300_000_000 };

  // ── 호별 기본
  eqm({}, "apply 1 20", "2주택");
  eqm({ others: [R()] }, "apply 2 20", "1주택+입주권");
  eqm({ others: [P()] }, "apply 2 20", "1주택+분양권");
  eqm({ others: [H(), H()] }, "apply 3 30", "3주택");
  eqm({ others: [H(), R()] }, "apply 4 30", "2주택+입주권(서면4팀-921, 서면-2019-부동산-509)");
  eqm({ others: [] }, "none - 0", "1주택");
  eqm({ adjusted: false, others: [H(), H()] }, "none - 0", "조정대상지역 밖(서면-2024-법규재산-5081)");
  assert.deepEqual([j().ltdExcluded, j({ adjusted: false }).ltdExcluded, j().compareShortTerm, j({ home: { acquired: "2024-07-01" } }).compareShortTerm], [true, false, false, true]);
  // 상속: 단기 세율은 피상속인 취득일부터(제104조 제2항 제1호)
  assert.equal(j({ home: { acquired: "2025-05-01", rateFrom: "2010-01-01" } }).compareShortTerm, false);
  eqm({ sold: "2016-12-31" }, "old - 0", "2017.1.1. 전 양도");

  // ── 수에서 빼는 것
  eqm({ others: [H(cheap)] }, "none - 0", "지방 3억원");
  eqm({ others: [H({ local: true, price: 300_000_001 })] }, "apply 1 20", "지방 3억원 초과");
  eqm({ others: [H({ local: false, price: 100_000_000 })] }, "apply 1 20", "수도권 저가는 수에 들어감");
  eqm({ others: [R(cheap)] }, "none - 0", "지방 입주권");
  eqm({ others: [P(cheap)] }, "none - 0", "지방 분양권");
  eqm({ others: [P({ acquired: "2020-12-31" })] }, "none - 0", "2020년 분양권");
  eqm({ others: [P({ acquired: "2021-01-01" })] }, "apply 2 20", "2021년 분양권");
  eqm({ others: [H({ minorShare: true }), H()] }, "apply 1 20", "공동상속 소수지분은 빼고 셈");
  eqm({ others: [R({ minorShare: true }), R({ minorShare: true })] }, "none - 0", "재산세제과-1407: 공동상속 입주권 소수지분 2개");
  eqm({ home: { minorShare: true }, others: [H(), H()] }, "none - 0", "사전-2020-법규재산-0566·서면-2022-부동산-6821: 소수지분 양도");
  eqm({ others: [H(cheap), H()] }, "apply 1 20", "서면-2019-부동산-4098·사전-2022-법규재산-0321: 지방 저가를 빼면 2주택");
  eqm({ others: [H({ newHome: true })] }, "none - 0", "제12호 주택은 수에서 뺌");
  eqm({ home: { newHome: true }, others: [H(), H()] }, "none 3 0", "제12호 주택 양도");
  eqm({ others: [R({ oldRight: true })] }, "none - 0", "2005년까지 인가된 입주권");
  eqm({ others: [H({ local: true, price: undefined })] }, "check 1 20", "지방 기준시가 모름");

  // ── 배제 사유
  eqm({ others: [H({ tag: rental }), H(cheap)] }, "none 1 0", "사전-2021-법규재산-1074: 임대 + 지방 저가 + 일반 1채");
  eqm({ others: [H({ tag: rental }), H({ tag: rental })] }, "none 3 0", "임대 2채 + 일반 1채(부동산거래관리과-517, 재산세과-2195)");
  eqm({ others: [H({ tag: rental }), H()] }, "apply 3 30", "임대 1채 + 일반 2채");
  eqm({ others: [H({ tag: rental }), R()] }, "none 4 0", "임대 1채 + 입주권: 제167조의4 제3항 제4호");
  eqm({ others: [P(), P()] }, "none 4 0", "1주택 + 분양권 2개: 제167조의4 제3항 제4호 문언");
  eqm({ home: { tag: { type: "rental", met: true } }, others: [H(), H()] }, "none 3 0", "장기임대주택 양도");
  eqm({ home: { tag: { type: "rental", met: false } }, others: [H(), H()] }, "apply 3 30", "기간 못 채운 임대주택 양도");
  eqm({ home: { tag: rental }, others: [H(), H()] }, "check 3 30", "임대 요건 모름");
  eqm({ home: { tag: { type: "inherited", on: "2021-06-10" } }, others: [H(), H(), H()] }, "none 3 0", "부동산거래관리과-362: 상속 5년 안이면 집 수와 상관없음");
  eqm({ home: { tag: { type: "inherited", on: "2021-06-09" } }, others: [H(), H()] }, "apply 3 30", "상속 5년 지남");
  eqm({ others: [H({ tag: { type: "inherited", on: "2015-03-10" } })] }, "apply 1 20", "서면-2021-법규재산-6941·사전-2022-법규재산-0426: 5년 지난 상속주택이 있으면 중과");
  eqm({ others: [H({ tag: { type: "inherited", on: "2023-03-10" } })] }, "none 1 0", "상속 5년 안 + 일반 1채");
  eqm({ home: { tag: { type: "foreclosure", on: "2023-06-10" } } }, "none 1 0", "저당권 3년");
  eqm({ home: { tag: { type: "foreclosure", on: "2023-06-09" } } }, "apply 1 20", "저당권 3년 지남");
  eqm({ home: { tag: { type: "daycare", met: true, ended: "2025-12-10" } }, others: [H(), H()] }, "none 3 0", "어린이집 6개월");
  eqm({ home: { tag: { type: "daycare", met: true, ended: "2025-12-09" } }, others: [H(), H()] }, "apply 3 30", "어린이집 6개월 지남");
  for (const type of ["reduced", "heritage"] as const) {
    eqm({ home: { tag: { type } }, others: [H(), H()] }, "none 3 0", type);
    eqm({ others: [H({ tag: { type } }), H({ tag: rental })] }, "none 3 0", type);
  }
  eqm({ home: { tag: { type: "employee", met: true } }, others: [R()] }, "none 2 0", "사원용");
  eqm({ home: { tag: { type: "legacyRental", met: true } }, others: [H(), P()] }, "none 4 0", "감면 임대");
  // 2주택·1주택+권리에만 있는 사유
  const study = { type: "study", met: true, resolved: "2023-06-10" } as const;
  eqm({ others: [H({ tag: study })] }, "none 1 0", "취학 주택이 있을 때 일반 주택");
  eqm({ home: { tag: study }, others: [R()] }, "none 2 0", "취학 주택");
  eqm({ home: { tag: { ...study, resolved: "2023-06-09" } } }, "apply 1 20", "해소 3년 지남");
  eqm({ home: { tag: study }, others: [H(), H()] }, "apply 3 30", "3주택에는 취학 사유가 없음");
  eqm({ others: [H({ tag: { type: "outsideCapital" } })] }, "none 1 0", "수도권 밖");
  eqm({ others: [R({ tag: { type: "outsideCapital" } })] }, "apply 2 20", "1주택+권리에는 '남는 한 채' 규정이 없음");
  eqm({ home: { tag: { type: "lawsuit" } } }, "none 1 0", "소송 중");
  eqm({ home: { tag: { type: "lawsuit", judged: "2023-06-09" } } }, "apply 1 20", "확정판결 3년 지남");
  eqm({ home: { price: 100_000_000 } }, "none 1 0", "1억원");
  eqm({ home: { price: 100_000_000, redevZone: true } }, "apply 1 20", "정비구역 1억원");
  eqm({ home: { price: 100_000_000 }, others: [H(), H()] }, "apply 3 30", "3주택에는 1억원 규정이 없음");
  eqm({ others: [H({ price: 90_000_000 })] }, "apply 1 20", "다른 집이 1억원 이하인 것은 소용없음");
  eqm({ others: [H({ newHome: true }), H({ tag: rental })] }, "apply* 1 20", "제12호 + 임대 + 일반");

  // ── 계약·한시 배제
  const c = (contracted: string, sold: string, o: Partial<MultiHomeInput> = {}) => ({ contracted, depositOn: contracted, sold, permitArea: false, ...o });
  eqm({ sold: "2026-05-09" }, "none 1 0", "2026.5.9.까지");
  eqm({ sold: "2026-05-09", home: { acquired: "2024-05-11" } }, "apply 1 20", "2년 미만");
  eqm({ sold: "2026-05-09", home: { acquired: "2024-05-10" } }, "none 1 0", "2년(초일 산입)");
  eqm(c("2026-05-09", "2026-09-09"), "none 1 0", "다목 4개월");
  eqm(c("2026-05-09", "2026-09-10"), "apply 1 20", "다목 4개월 지남");
  eqm(c("2026-05-09", "2026-11-09", { graceListed: true }), "none 1 0", "다목 6개월");
  eqm(c("2026-05-10", "2026-05-20"), "apply 1 20", "다목 5.10. 계약");
  const p = { permitArea: true, permitApplied: "2026-05-09", permitted: true };
  eqm(c("2026-05-28", "2026-09-09", p), "none 1 0", "나목 뒤늦은 계약");
  eqm(c("2026-05-28", "2026-09-10", p), "apply 1 20", "나목 기한 지남");
  eqm(c("2026-05-28", "2026-11-09", { ...p, graceListed: true }), "none 1 0", "나목 표 지역");
  eqm(c("2026-04-20", "2026-08-21", p), "apply 1 20", "나목 5.9.까지 계약은 계약일부터 4개월");
  eqm(c("2026-05-28", "2026-06-28", { ...p, permitApplied: "2026-05-10" }), "apply 1 20", "나목 늦은 신청");
  eqm({ ...c("2026-04-20", "2026-06-28"), permitArea: undefined }, "check 1 20", "허가 대상 모름");
  // 공고일: 당일 계약 포함(사전-2026-법규재산-1125), 잔금은 늦어도 됨(1206), 계약금을 공고일까지 받아야 함(사전-2019-법령해석재산-0067)
  const n = { sold: "2026-10-10", noticeOn: "2026-07-01" };
  eqm({ ...n, contracted: "2026-07-01", depositOn: "2026-07-01" }, "none 1 0", "1125·1206");
  eqm({ ...n, contracted: "2026-06-30", depositOn: "2026-07-02", permitArea: false }, "apply 1 20", "0067");
  eqm({ ...n, contracted: "2026-07-02", depositOn: "2026-07-02", permitArea: false }, "apply 1 20", "서면-2021-법규재산-7563");
  // 서면-2021-법규재산-8497: 거주주택 + 입주권 특례가 겹쳐 비과세 요건을 갖춤
  eqm({ oneHome: true, others: [H({ tag: rental }), H(), R()] }, "none 4 0", "8497");

  // ── 혼인
  const m = { marriedOn: "2021-06-10" };
  eqm({ ...m, others: [H({ spouse: true }), H({ spouse: true })] }, "none - 0", "재산세제과-1400·서면-2023-법규재산-0831: 배우자 세대원 집까지 뺌");
  eqm({ marriedOn: "2021-06-09", others: [H({ spouse: true }), H({ spouse: true })] }, "apply 3 30", "5년 지남");
  eqm({ ...m, boughtAfterMarriage: "2023-01-10", others: [H({ spouse: true }), H({ spouse: true })] }, "apply 3 30", "혼인 뒤 새 집");
  eqm({ ...m, others: [H(), H({ spouse: true })] }, "apply* 1 20", "빼면 2채");
  eqm({ ...m, others: [H({ spouse: true }), P({ acquired: "2021-02-01", spouse: true })] }, "none - 0", "제167조의4 제5항");
  eqm({ ...m, others: [H({ spouse: true })] }, "apply 1 20", "2주택에는 혼인 규정이 없음");
  eqm({ ...m, others: [H(), H(), H(), H({ spouse: true })] }, "apply 3 30", "빼도 3채");

  // ── 2009.3.16.~2012.12.31. 취득(재산세제과-1422, 서면-2026-부동산-1543, 수원고법 2022누13943, 대법원 2025두33460)
  for (const [acquired, want] of [["2009-03-15", 30], ["2009-03-16", 0], ["2012-12-31", 0], ["2013-01-01", 30]] as const) {
    const r = j({ home: { acquired }, others: [H(), H()] });
    assert.deepEqual([r.verdict, r.plus, r.ltdExcluded], ["apply", want, true], acquired);
  }
  assert.equal(j({ home: { acquired: "2010-01-10", tag: { type: "rental", met: true } }, others: [H(), H()] }).ltdExcluded, false, "배제 주택이면 공제도 됨");
  eqm({ home: { acquired: "2010-01-10", giftedOn: "2020-01-10" } }, "apply 1 0", "이월과세");

  // ── 한시 완화
  const relief = (sold: string, filed?: string, others = [H()]) => {
    const r = j({ sold, filed, others });
    return [r.plus, r.relief, r.plusIfFiled2027];
  };
  assert.deepEqual([relief("2026-06-10", "2026-08-31"), relief("2026-12-10", "2027-01-01"), relief("2027-01-01"), relief("2027-12-31", undefined, [H(), H()]), relief("2028-06-10"), relief("2028-12-31", undefined, [H(), H()]), relief("2029-01-01")], [[20, false, 5], [5, true, null], [5, true, null], [10, true, null], [10, true, null], [15, true, null], [20, false, null]]);
  assert.equal(j({ sold: "2027-06-10", home: { acquired: "2025-06-12" } }).plus, 20, "2년 미만은 완화 없음(정부안)");

  // ── 옛 양도일(2017.1.1.~2023.2.27.). 회신·심판례·판결의 결론과 부칙 경계
  const T = (acquired: string, o: Partial<Holding> = {}) => H({ acquired, ...o });
  // 두 집 모두 2009.3.16.~2012.12.31. 취득이라 더하는 세율은 0, 남는 쟁점은 장기보유특별공제
  eqm({ sold: "2018-05-24", home: { acquired: "2012-05-10" }, others: [T("2006-05-10", cheap), T("2018-03-21")] }, "apply* 1 0", "서면-2018-부동산-1836(중과) 대 수원지법 2021구단14237(중과 아님)");
  eqm({ sold: "2018-11-20", home: { acquired: "2009-05-12" }, others: [T("2011-03-02", cheap), T("2017-08-08")] }, "apply* 1 0", "수원지법 2021구단14237");
  eqm({ sold: "2020-03-16", home: { acquired: "2018-09-06" }, others: [T("2020-01-29")] }, "none 1 0", "사전-2020-법령해석재산-0193: 2년 미만도 8호");
  eqm({ sold: "2019-09-06", home: { acquired: "2017-08-29" }, others: [T("2018-03-28")] }, "none 1 0", "사전-2019-법령해석재산-0603");
  eqm({ sold: "2021-11-15", home: { acquired: "2019-05-14" }, others: [T("2021-05-08")] }, "none 1 0", "사전-2021-법령해석재산-1728");
  eqm({ sold: "2022-03-10", home: { acquired: "2011-06-10" }, others: [T("2020-02-10")] }, "none 1 0", "서면-2022-법규재산-4333");
  eqm({ sold: "2020-04-10", home: { acquired: "2005-05-10", houseFrom: "2013-09-10" }, others: [R()] }, "apply 2 10", "사전-2020-법령해석재산-0434: 주택으로 쓴 지 10년 미만");
  eqm({ sold: "2020-06-20", home: { acquired: "2005-05-10" }, others: [H(), H()] }, "none 3 0", "서면-2020-법규재산-1407: 10년 보유");
  eqm({ sold: "2018-11-09", noticeOn: "2017-11-10", contracted: "2017-08-21", depositOn: "2017-08-21", others: [H(), H()] }, "none 3 0", "서면-2019-법규재산-4276");
  eqm({ sold: "2019-09-10", others: [H(cheap), H(cheap), T("2014-01-10")] }, "apply 1 10", "서면-2019-부동산-4098");
  eqm({ sold: "2020-07-01", home: { acquired: "2018-01-10" }, others: [T("2018-02-19", { tag: rental }), T("2019-08-28")] }, "apply 3 20", "조심 2022.11.14. 결정(2020.7.1. 양도)");
  eqm({ sold: "2018-04-19", oneHome: true, oneHomeBy: "rental", home: { acquired: "1985-06-20" }, others: [T("2018-03-23", { tag: rental }), T("2018-03-01")] }, "apply 3 20", "조심 2022.3.14. 결정(2018.4.19. 양도)");
  eqm({ sold: "2018-12-11", home: { acquired: "2006-04-26" }, others: [T("2010-07-14", { tag: { type: "inherited", on: "2010-07-14" } }), T("2018-06-01")] }, "apply 3 20", "서울고법 2021누75186");
  assert.ok(j({ sold: "2018-12-11", home: { acquired: "2006-04-26" }, others: [H({ tag: rental }), T("2018-06-01")] }).notes.some((x) => x.includes("2010두27806")), "특별한 사정 안내");
  {
    const r = j({ sold: "2020-06-17", home: { acquired: "2012-03-19", houseFrom: "2012-03-19" }, others: [H(), H()] });
    assert.deepEqual([r.verdict, r.plus, r.basePlus, r.ltdExcluded], ["apply", 0, 20, true], "서울행정법원 2023구단78036");
  }
  // 세율·장특·단기 비교의 경계
  const shape = (o: Parameters<typeof j>[0]) => {
    const r = j({ designated: true, others: [H(), H()], ...o });
    return [r.verdict, r.plus, r.ltdExcluded, r.compareShortTerm];
  };
  assert.deepEqual([shape({ sold: "2018-03-31" }), shape({ sold: "2018-04-01" }), shape({ sold: "2021-05-31" }), shape({ sold: "2021-06-01" })], [["apply", 10, false, false], ["apply", 20, true, false], ["apply", 20, true, false], ["apply", 30, true, false]]);
  assert.deepEqual([shape({ sold: "2021-05-31", home: { acquired: "2020-01-10" } })[3], shape({ sold: "2021-05-31", home: { acquired: "2020-06-02" } })[3], shape({ sold: "2021-06-01", home: { acquired: "2020-01-10" } })[3]], [false, true, true]);
  eqm({ sold: "2018-03-31", designated: true }, "none - 0", "2018.3.31.까지 2주택");
  eqm({ sold: "2018-03-31", designated: false, others: [H(), H()] }, "none - 0", "지정지역 밖");
  eqm({ sold: "2018-03-31", others: [H(), H()] }, "check 3 10", "지정지역인지 모름");
  eqm({ sold: "2018-03-31", designated: true, others: [H(), R()] }, "apply 4 10", "지정지역 주택+입주권");
  eqm({ sold: "2018-03-31", designated: true, home: { acquired: "2010-01-10" }, others: [H(), H()] }, "apply* 3 10", "2009~2012년 취득 + 지정지역");
  eqm({ sold: "2018-03-20", designated: true, home: { acquired: "2003-05-10", price: 40_000_000, oldSmall: true }, others: [H(), H()] }, "none 3 0", "소형주택");
  // 배제가 생기고 없어진 날
  const edge = (o: Parameters<typeof j>[0], days: string[]) => days.map((sold) => j({ others: [H(), H()], ...o, sold }).verdict);
  const nt = { noticeOn: "2017-11-10", contracted: "2017-11-10", depositOn: "2017-11-10" };
  assert.deepEqual(edge(nt, ["2018-08-27", "2018-08-28"]), ["apply", "none"], "공고일 계약");
  assert.deepEqual(edge({ home: { acquired: "2005-01-10" } }, ["2019-12-16", "2019-12-17", "2020-06-30", "2020-07-01"]), ["apply", "none", "none", "apply"], "10년 보유");
  assert.deepEqual([edge({ home: { acquired: "2010-01-11" } }, ["2020-01-09", "2020-01-10"]), edge({ home: { newHome: true, acquired: "2024-01-15" } }, ["2024-02-28", "2024-02-29"])], [["apply", "none"], ["apply", "none"]], "10년(초일 산입), 제12호 시작");
  assert.deepEqual(edge({}, ["2022-05-09", "2022-05-10"]), ["apply", "none"], "한시 배제 시작");
  assert.deepEqual(edge({ oneHome: true, oneHomeBy: "other" }, ["2021-02-16", "2021-02-17"]), ["apply", "none"], "사전-2021-법령해석재산-1719: 제13호 시작");
  assert.deepEqual(edge({ oneHome: true, others: [H(), R()] }, ["2020-12-31", "2021-01-01", "2021-02-17"]), ["apply", "none", "none"], "제167조의4 제3항 제7호");
  assert.deepEqual(edge({ home: { tag: { type: "reduced", art: "77" } } }, ["2021-02-16", "2021-02-17"]), ["apply", "none"], "조특법 제77조");
  assert.deepEqual([edge({ designated: true, home: { tag: { type: "reduced", art: "other" } } }, ["2018-03-31", "2018-04-01"]), edge({ home: { tag: { type: "reduced" } } }, ["2021-02-16"])], [["apply", "none"], ["check"]], "그 밖의 감면주택");
  assert.deepEqual(edge({ home: { tag: { type: "daycare", met: true, family: false } } }, ["2022-02-14", "2022-02-15"]), ["apply", "none"], "어린이집 종류");
  // 분양권·소규모 정비사업 입주권을 세기 시작한 날
  assert.deepEqual([v({ sold: "2020-12-31", others: [P({ acquired: undefined })] }), v({ sold: "2022-03-10", others: [R({ smallProjectRight: true, acquired: "2021-12-31" })] }), v({ sold: "2022-03-10", others: [R({ smallProjectRight: true, acquired: "2022-01-01" })] })], ["none - 0", "none - 0", "apply 2 20"]);
  // 2주택·1주택+권리의 옛 호. 2년 미만 보유로 한시 배제를 피한다
  const late = { acquired: "2021-06-10" };
  eqm({ sold: "2023-02-27", home: late, others: [T("2022-03-10")] }, "none 1 0", "일시적 2주택 제8호 마지막 날");
  eqm({ sold: "2023-02-28", home: late, others: [T("2022-03-10")] }, "apply 1 20", "2023.2.28.부터는 비과세 요건을 갖춰야 함");
  eqm({ sold: "2023-02-28", home: late, others: [T("2022-03-10")], oneHome: true }, "none 1 0", "제15호");
  eqm({ sold: "2021-03-10", others: [T("2018-03-10")] }, "none 1 0", "새집 3년");
  eqm({ sold: "2021-03-11", others: [T("2018-03-10")] }, "apply 1 10", "새집 3년 지남");
  eqm({ sold: "2021-03-11", others: [T("2018-03-10")], tempExtended: true }, "none 1 0", "제155조 제18항 사유");
  eqm({ sold: "2021-03-10", home: { acquired: "2019-06-10" }, others: [T("2018-06-10")] }, "apply 1 10", "나중에 산 집을 먼저 팜");
  eqm({ sold: "2021-03-10", eldersMergedOn: "2011-03-10", home: { acquired: "2008-03-10" }, others: [T("2005-03-10", { elder: true })] }, "none 1 0", "합가 10년");
  eqm({ sold: "2021-03-10", eldersMergedOn: "2011-03-09", home: { acquired: "2010-03-10" }, others: [T("2005-03-10", { elder: true })] }, "apply 1 0", "합가 10년 지남");
  eqm({ sold: "2021-03-10", marriedOn: "2016-03-10", others: [T("2010-03-10", { spouse: true })] }, "none 1 0", "혼인 5년");
  eqm({ sold: "2021-03-10", marriedOn: "2016-03-09", others: [T("2010-03-10", { spouse: true })] }, "apply 1 10", "혼인 5년 지남");
  eqm({ sold: "2021-03-10", marriedOn: "2018-03-10", others: [R({ acquired: "2010-03-10", spouse: true })] }, "none 2 0", "혼인: 1주택+입주권");
  eqm({ sold: "2021-03-10", oneHome: true, oneHomeBy: "right", others: [R({ acquired: "2020-03-10" })] }, "none 2 0", "제167조의11 제1항 제1호");
  eqm({ sold: "2021-03-10", oneHome: true, oneHomeBy: "other", others: [R({ acquired: "2020-03-10" })] }, "apply 2 10", "사전-2019-법령해석재산-0584: 농어촌주택 특례는 옛 제1호에 없음");
  eqm({ sold: "2021-03-10", oneHome: true, others: [R({ acquired: "2020-03-10" })] }, "check 2 10", "어느 특례인지 모름");
  for (const [sold, want] of [["2021-02-16", "apply 1 10"], ["2021-02-17", "none 1 0"]] as const) eqm({ sold, oneHome: true, oneHomeBy: "inherited", others: [T("2010-03-10")] }, want, "제13호 상속주택+일반주택");
  // 권리 자체를 팔 때
  eqm({ home: { kind: "right" }, others: [H(), H()] }, "none - 0", "입주권 양도");
  assert.equal(j({ sold: "2021-05-31", home: { kind: "presale", acquired: "2019-01-10" }, others: [H()] }).notes.length, 1, "서면-2020-부동산-2546: 분양권 50%");
  // 지방 지역: 2018.4.1. 전에는 세종시가 빠지지 않았다
  assert.deepEqual([isLocalZone("세종특별자치시 나성동", "2018-03-31"), isLocalZone("세종특별자치시 나성동", "2018-04-01")], [true, false]);

  // ── 새 주택(제12호)
  const N = (o: Partial<NewHomeInput>) => {
    multi++;
    return judgeNewHome({ type: "small", sold: "2026-06-10", acquired: "2024-05-10", capital: true, area: 60, price: 600_000_000, builtOn: "2024-03-10", apt: false, ruleMet: true, inArea: true, sameDistrict: false, metro: false, border: false, ...o }).verdict;
  };
  assert.deepEqual([N({}), N({ area: 60.1 }), N({ price: 600_000_001 }), N({ capital: false }), N({ capital: false, price: 300_000_000 }), N({ apt: true }), N({ builtOn: "2024-01-09" }), N({ acquired: "2024-01-09" }), N({ acquired: "2027-12-31" }), N({ ruleMet: false }), N({ ruleMet: undefined })], ["ok", "fail", "fail", "fail", "ok", "fail", "fail", "fail", "ok", "fail", "check"]);
  const u = { type: "unsold", capital: false, area: 85, price: 700_000_000 } as const;
  assert.deepEqual([N({ ...u, acquired: "2026-02-27" }), N({ ...u, acquired: "2026-02-26" }), N({ ...u, acquired: "2026-02-26", price: 600_000_000 }), N({ ...u, acquired: "2026-02-27", capital: true })], ["ok", "fail", "ok", "fail"]);
  const d = { type: "decline", acquired: "2026-01-01", capital: false, price: 900_000_000 } as const;
  assert.deepEqual([N(d), N({ ...d, acquired: "2025-12-31" }), N({ ...d, price: 900_000_001 }), N({ ...d, metro: true }), N({ ...d, sameDistrict: true }), N({ ...d, capital: true, border: true, price: 400_000_000 }), N({ ...d, capital: true, border: true }), N({ ...d, capital: true, price: 400_000_000 }), N({ ...d, sold: "2026-02-26" })], ["ok", "fail", "fail", "fail", "fail", "ok", "fail", "fail", "check"]);
  const w = { type: "watch", acquired: "2026-01-01", capital: false, price: 400_000_000 } as const;
  assert.deepEqual([N(w), N({ ...w, price: 400_000_001 }), N({ ...w, capital: true }), N({ ...w, metro: true })], ["ok", "fail", "fail", "fail"]);

  // ── 지역
  for (const [name, want] of [
    ["서울특별시 강남구 역삼동", false], ["인천광역시 강화군 강화읍", true], ["인천광역시 연수구 송도동", false], ["대구광역시 군위군 군위읍", true], ["부산광역시 기장군 기장읍", true],
    ["경기도 양평군 양평읍", true], ["경기도 화성시 봉담읍 상리", true], ["경기도 용인시 처인구 포곡읍", true], ["경기도 용인시 처인구 김량장동", false], ["경기도 과천시 별양동", false], ["경기도 과천시", null],
    ["세종특별자치시 조치원읍 원리", true], ["세종특별자치시 나성동", false], ["강원특별자치도 춘천시 퇴계동", true], ["제주특별자치도 제주시 노형동", true], ["충청북도 청주시 흥덕구 복대동", true],
    ["전남광주통합특별시 광산구 수완동", false], ["전남광주통합특별시 순천시 조례동", true], ["전남광주통합특별시 담양군 담양읍", true], ["광주광역시 서구 치평동", false], ["", null],
  ] as const) assert.equal(isLocalZone(name), want, name);
  assert.deepEqual(["서울특별시 강남구 역삼동", "서울특별시 중구 신당동", "서울특별시 중랑구 면목동", "경기도 용인시 수지구 풍덕천동", "경기도 용인시 기흥구 보정동", "경기도 하남시 망월동"].map(isGraceListed), [false, true, true, true, false, true]);
}

// 임대주택 공제·감면: 회신이 정한 계산 방법(문서번호를 적음)과 조문 산식을 손으로 푼 값
let relief = 0;
{
  const eqr = (a: unknown, b: unknown, m: string) => {
    assert.deepEqual(a, b, m);
    relief++;
  };
  const M = 1_000_000;
  const std = (acquired: number, rentStart: number, rentEnd: number, sale: number) => ({ acquired: acquired * M, rentStart: rentStart * M, rentEnd: rentEnd * M, sale: sale * M });
  const pick = (r: ReturnType<typeof deduct973>) => [r.rent?.kind, r.rent?.amount, r.special, r.general, r.total, r.checks.length];

  // ── 제97조의3 산식
  // 사전-2021-법규재산-1563의 기준시가(취득 213·변경 228·말소 465·양도 879백만): 6.66억 차익이면 임대기간분 (465−228)/(879−213) = 2.37억
  //   2.37억 × 50% = 1.185억, 나머지 4.29억 × 일반 20% = 0.858억
  eqr(pick(deduct973({ gain: 666 * M, generalRate: 20, rate: 50, std: std(213, 228, 465, 879) })), ["part", 237 * M, 118_500_000, 85_800_000, 204_300_000, 0], "1563 기준시가");
  // 사전-2026-법규재산-0671: 분자가 분모보다 크거나 같으면 양도차익 전체
  eqr(pick(deduct973({ gain: 300 * M, generalRate: 30, rate: 50, std: std(400, 300, 700, 600) })), ["all", 300 * M, 150 * M, 0, 150 * M, 0], "0671 큰 경우");
  eqr(shareByStdPrice(300 * M, 200, 200), { kind: "all", amount: 300 * M }, "0671 같은 경우");
  // 사전-2026-법규재산-0906: 분자·분모가 모두 음수면 임대기간분 없음 → 전부 일반 공제
  eqr(pick(deduct973({ gain: 300 * M, generalRate: 20, rate: 50, std: std(500, 500, 450, 480) })), ["none", 0, 0, 60 * M, 60 * M, 0], "0906");
  eqr(shareByStdPrice(300 * M, -50, -20).kind, "none", "0906 분자가 더 작은 음수");
  eqr(shareByStdPrice(300 * M, -20, -50).kind, "none", "0906 분자가 더 큰 음수");
  eqr([shareByStdPrice(300 * M, -20, 50).kind, shareByStdPrice(300 * M, 0, 50).kind], ["none", "none"], "분자가 0 이하");
  eqr(pick(deduct973({ gain: 300 * M, generalRate: 20, rate: 50, std: std(500, 400, 450, 480) })), ["unknown", 0, 0, 60 * M, 60 * M, 1], "산식으로 못 나눔");
  // 사전-2026-법규재산-0439·사전-2021-법령해석재산-1392: 나머지는 전체 보유기간 일반 공제율. 70%
  eqr(pick(deduct973({ gain: 500 * M, generalRate: 30, rate: 70, std: std(100, 200, 500, 600) })), ["part", 300 * M, 210 * M, 60 * M, 270 * M, 0], "0439");
  eqr(pick(deduct973({ gain: -M, generalRate: 30, rate: 70, std: std(100, 200, 500, 600) })), ["none", 0, 0, 0, 0, 0], "양도차손");
  eqr([deduct973({ gain: 500 * M, generalRate: 80, rate: 50, std: std(100, 200, 500, 600) })].map((r) => [r.total, r.without])[0], [310 * M, 400 * M], "특례가 불리하면 견줄 값");
  // 원 미만 버림: 100,000,000 × 1/3 = 33,333,333.3
  eqr(deduct973({ gain: 100 * M, generalRate: 0, rate: 50, std: std(1, 2, 3, 4) }).special, 16_666_666, "버림");
  // 중과 대상: 임대기간분만
  eqr(pick(deduct973({ gain: 500 * M, generalRate: 30, rate: 70, ltdExcluded: true, std: std(100, 200, 500, 600) })), ["part", 300 * M, 210 * M, 0, 210 * M, 1], "중과 대상");
  // 2028년 한도 20억
  eqr(((r) => [r.total, r.capped, r.checks.length])(deduct973({ gain: 4_000 * M, generalRate: 0, rate: 70, cap: 2_000 * M, std: std(100, 100, 600, 600) })), [2_000 * M, true, 1], "한도");

  // ── 제97조의4: 사전-2025-법규재산-0557 전체 양도차익에 더한 공제율
  eqr(((r) => [r.rent, r.special, r.general, r.total])(deduct974({ gain: 300 * M, generalRate: 28, add: 10 })), [null, 30 * M, 84 * M, 114 * M], "0557");
  eqr(deduct974({ gain: 300 * M, generalRate: 60, add: 10, table2: true }).total, 180 * M, "표 2에는 더하지 않음");
  eqr(((r) => [r.total, r.checks.length])(deduct974({ gain: 300 * M, generalRate: 28, add: 10, ltdExcluded: true })), [0, 1], "중과와 함께 들어온 입력");

  // ── 제97조의5: 시행령 제97조의5② 는 임대 시작이 아니라 취득 당시 기준시가를 뺀다
  eqr(exemptIncome975(500 * M, std(100, 250, 500, 600)), { kind: "part", amount: 400 * M, checks: [] }, "감면소득");
  eqr(((r) => [r.kind, r.amount, r.checks.length])(exemptIncome975(500 * M, std(100, 100, 700, 600))), ["all", 500 * M, 1], "감면소득 전체");
  eqr(((r) => [r.kind, r.checks.length])(exemptIncome975(500 * M, std(500, 500, 450, 480))), ["none", 1], "감면소득 없음");
  // 소득세법 제90조①·제103조②: 소득 5억 중 감면 4억, 기본공제 250만은 나머지 1억에서 먼저 → C = 0
  //   과세표준 497,500,000 × 40% − 25,940,000 = 173,060,000, 감면 173,060,000 × 4억/497,500,000 = 139,143,718.5…
  eqr(relief975({ tax: 173_060_000, taxBase: 497_500_000, income: 500 * M, exempt: 400 * M, basic: 2_500_000 }), { basicOnExempt: 0, reduced: 139_143_718, ruralTax: 27_828_743, localReduced: 13_914_371 }, "감면세액");
  // 전부 감면소득이면 기본공제가 모두 감면소득에서 빠져 산출세액 전액 감면
  eqr(relief975({ tax: 173_060_000, taxBase: 497_500_000, income: 500 * M, exempt: 500 * M, basic: 2_500_000 }), { basicOnExempt: 2_500_000, reduced: 173_060_000, ruralTax: 34_612_000, localReduced: 17_306_000 }, "전액 감면");
  eqr(relief975({ tax: 173_060_000, taxBase: 497_500_000, income: 500 * M, exempt: 499 * M, basic: 2_500_000 }).basicOnExempt, 1_500_000, "기본공제 일부");
  eqr(relief975({ tax: 0, taxBase: 0, income: 0, exempt: 0, basic: 0 }).reduced, 0, "세액 없음");

  // ── 유형 찾기가 넘기는 값
  const home: RentalTypeInput = {
    supply: "buy", apt: false, capital: true, kind: "long", applied: "2016-03-10", bizReg: "2016-03-10", leaseStart: "", converted: "", price: 400 * M,
    twoUnits: true, areaOk: true, overRaised: false, acquired: "2016-02-10", contracted: "", area85: true, hadHome: "no", adjusted: "no",
    state: "active", cancelled: "", sold: "2026-06-10", homeAcquired: "", homeLived: "", homeSold: "", firstCancelled: "",
  };
  const calcs = (p: Partial<RentalTypeInput>) => findRentalType({ ...home, ...p }).benefits.filter((x) => x.id.startsWith("97")).map((x) => x.calc && [x.calc.rate, x.calc.start, x.calc.end].join(" "));
  eqr(calcs({}), ["70 2016-03-10 2026-06-10", "10 2016-03-10 2026-06-10", "100 2016-03-10 2026-06-10"], "세 가지 모두");
  // 자동 말소 아파트: 50%, 임대기간 끝은 말소일(재산세제과-720, 서면-2020-법령해석재산-3286)
  eqr(calcs({ apt: true, state: "auto", cancelled: "2024-03-10" }), ["50 2016-03-10 2024-03-10", "6 2016-03-10 2024-03-10", undefined], "자동 말소");
  // 단기 → 장기(2019.2.12. 전): 단기 기간의 절반을 더한 날이 시작(사전-2025-법규재산-1154, 서울행정법원 2025구단2620)
  eqr(calcs({ kind: "short4", applied: "2004-04-10", bizReg: "2004-04-10", acquired: "2004-01-10", converted: "2017-10-10", supply: "build" })[0], "70 2012-10-10 2026-06-10", "단기에서 변경");
  eqr(calcs({ overRaised: true, }), [undefined, undefined, undefined], "요건을 어기면 값 없음");
  eqr(calcs({ sold: "" }), [undefined, undefined, undefined], "양도일 없음");
}

// 종부세 합산배제: 국세청 회신의 날짜 사례(정답은 회신 결론) + 조문의 경계 값. 달만 적힌 회신은 1일로, 회신에 없는 값은 요건을 갖춘 것으로 넣었다
let crtN = 0;
{
  const E = 100_000_000;
  const home: RentalTypeInput = {
    supply: "buy", apt: false, capital: true, kind: "long", applied: "2019-03-20", bizReg: "2019-03-20", leaseStart: "", converted: "", price: 4 * E,
    twoUnits: true, areaOk: true, overRaised: false, acquired: "2018-03-10", contracted: "", area85: true, hadHome: "", adjusted: "",
    state: "active", cancelled: "", sold: "", homeAcquired: "", homeLived: "", homeSold: "", firstCancelled: "",
  };
  const j = (h: Partial<RentalTypeInput>, c: Partial<CrtInput> = {}) => judgeCrt({ ...home, ...h }, { year: 2026, ...NO_CRT, ...c });
  const eqc = (h: Partial<RentalTypeInput>, c: Partial<CrtInput>, want: string, m: string) => {
    const r = j(h, c);
    const bad = r.reqs.filter((q) => q.status !== "ok").map((q) => q.key);
    assert.equal([r.clause ?? "-", r.verdict, ...bad].join(" "), want, m);
    crtN++;
  };
  const adj = { adjNow: "yes", noticeAt: "2025-10-15" } as const;
  const build = { supply: "build", acquired: "2021-03-10", applied: "2021-03-05", bizReg: "2021-03-05" } as const;

  // ── 회신
  eqc({ price: 7 * E }, { firstPrice: 6 * E }, "8 ok", "서면-2020-부동산-5030: 처음 신고하는 해 가격이 한도 이하");
  eqc({ price: 6 * E }, { firstPrice: 7 * E }, "8 ok", "5030: 임대 시작 가격이 한도 이하");
  eqc({ applied: "2018-04-02", bizReg: "2018-04-02" }, {}, "2 ok", "서면-2020-법규재산-3534: 토요일 다음 월요일까지");
  eqc({ applied: "2018-04-03", bizReg: "2018-04-02", kind: "short4", state: "auto", cancelled: "2022-06-02" }, { year: 2022 }, "- fail kind", "2018.4.3. 등록 단기는 대상 아님");
  eqc({ kind: "short4", applied: "2018-03-20", bizReg: "2018-03-20", converted: "2020-06-15" }, {}, "2 ok", "서면-2023-부동산-2171: 장기로 바꿔도 제2호");
  assert.equal(j({ applied: "2018-03-20", bizReg: "2018-03-20" }).until, "2023-03-20", "제2호나목 5년");
  eqc({ apt: true, kind: "short4", applied: "2018-02-06", bizReg: "2018-02-06", converted: "2018-03-29", acquired: "2018-02-01" }, { year: 2023 }, "2 ok", "서면-2020-부동산-4233 A: 제2호");
  eqc({ apt: true, applied: "2018-03-07", bizReg: "2018-04-03", acquired: "2018-02-01" }, { year: 2023 }, "8 ok", "서면-2020-부동산-4233 B: 사업자등록이 하루 늦어 제8호");
  const late = { acquired: "2019-02-10", hadHome: "yes" } as const;
  eqc(late, { year: 2022, adjNow: "yes", noticeAt: "2018-08-28" }, "8 fail adjusted", "2018.9.14. 이후 조정대상지역 새 취득 제외");
  eqc(late, { year: 2023, adjNow: "no" }, "8 ok", "서면-2022-부동산-5052: 6.1. 현재 해제됐으면 됨");
  const corp = { owner: "corp", adjNow: "yes", noticeAt: "2025-10-15" } as const;
  eqc({ applied: "2021-05-10", bizReg: "2021-05-10" }, corp, "8 ok", "서면-2025-부동산-3811: 등록 뒤에 다시 지정");
  eqc({ applied: "2020-06-18", bizReg: "2020-06-18" }, { ...corp, year: 2022, noticeAt: "2018-08-28" }, "8 fail adjusted", "서면-2021-부동산-6745: 법인 2020.6.18. 이후 신청");
  eqc({ applied: "2020-06-17", bizReg: "2020-06-17" }, { ...corp, year: 2022, noticeAt: "2018-08-28" }, "8 ok", "법인 2020.6.17.까지 신청");
  eqc({ applied: "2020-06-17", bizReg: "2020-06-18" }, { ...corp, year: 2022, noticeAt: "2018-08-28" }, "8 fail adjusted", "법인 두 등록 가운데 하나가 늦음");
  eqc({ apt: true, applied: "2021-05-10", bizReg: "2021-05-10" }, { publicSupport: true, ...adj }, "8 ok", "서면-2022-부동산-0904: 공공지원은 조정대상지역 아파트도 됨");
  assert.equal(j({ applied: "2020-08-17", bizReg: "2020-08-17" }).until, "2028-08-17", "사전-2021-법령해석재산-1774: 8년");
  assert.equal(j({ applied: "2020-08-18", bizReg: "2020-08-18" }).until, "2030-08-18", "2020.8.18.부터 10년");
  eqc({ leaseStart: "2026-06-02", acquired: "2018-03-10" }, {}, "8 fail rent", "사전-2020-법령해석재산-0896: 6.1.에 임대 시작 전");
  eqc({ apt: true, applied: "2020-07-10", bizReg: "2020-07-10" }, {}, "8 ok", "서면-2020-부동산-3530: 2020.7.10.까지 신청한 아파트");
  eqc({ apt: true, applied: "2020-07-11", bizReg: "2020-07-11" }, { year: 2022 }, "8 fail apt", "2020.7.11. 이후 신청한 아파트");
  eqc({ apt: false, applied: "2024-05-01", bizReg: "2018-01-01", acquired: "2016-01-01" }, {}, "8 ok", "사전-2021-법규재산-0695: 말소 뒤 장기로 다시 등록");
  eqc({ applied: "2005-01-06", bizReg: "2005-01-06", kind: "short4", acquired: "2004-01-01", price: 7 * E, state: "auto", cancelled: "2022-07-01" }, { year: 2022, firstPrice: 7 * E, price2005: 2 * E }, "2 fail price", "사전-2021-법령해석재산-0622: 2005.1.5. 뒤 등록은 제3호 아님");
  eqc({ ...build, price: 9 * E }, { year: 2022 }, "7 ok", "서면-2021-부동산-7363: 2021.2.17. 이후 사용승인 9억원");
  eqc({ ...build, acquired: "2021-02-16", applied: "2021-02-10", bizReg: "2021-02-10", price: 9 * E }, { year: 2022, firstPrice: 9 * E }, "7 fail price", "그 전 사용승인은 6억원");
  eqc({ ...build, applied: "2021-04-01", bizReg: "2021-04-01" }, { regBefore: "no" }, "7 fail built", "집행기준 8-3-4: 보존등기 뒤 등록");

  // ── 조문의 경계
  eqc({ price: 6 * E + 1 }, { firstPrice: 6 * E + 1 }, "8 fail price", "수도권 6억원");
  eqc({ capital: false, price: 3 * E + 1 }, { firstPrice: 3 * E + 1 }, "8 fail price", "수도권 밖 3억원");
  eqc({ price: 9 * E }, { units: "30" }, "8 ok", "30호 이상 9억원");
  eqc({ price: 9 * E }, { units: "30", year: 2024, firstPrice: 9 * E }, "8 fail price", "30호 한도는 2025년부터");
  eqc({ capital: false, price: 6 * E }, { units: "30" }, "8 ok", "수도권 밖 30호 이상 6억원");
  eqc({ ...build, price: 12 * E }, { units: "30" }, "7 ok", "건설 30호 이상 12억원");
  eqc({ ...build, price: 12 * E }, { firstPrice: 12 * E }, "7 fail price", "건설 30호 미만 9억원");
  eqc({ ...build, twoUnits: false }, {}, "7 fail units", "건설 2호");
  eqc({ ...build, area85: false }, { area149: "no" }, "7 fail area", "전용 149㎡");
  const oldB = { ...build, acquired: "2020-05-10", applied: "2020-05-01", bizReg: "2020-05-01" };
  eqc({ ...oldB, price: 8 * E }, { firstPrice: 8 * E }, "7 fail price", "2025년부터 갈리는 한도");
  eqc({ ...oldB, price: 10 * E }, { firstPrice: 10 * E }, "7 fail price", "9억원도 넘음");
  eqc({ ...oldB, price: 6 * E }, {}, "7 ok", "6억원 이하는 어느 쪽이든 됨");
  const six = { kind: "short6", applied: "2025-09-30", bizReg: "2025-09-30", acquired: "2017-01-10", price: 4 * E } as const;
  eqc(six, { year: 2025 }, "11 ok", "제35352호 부칙 제3조: 2025.9.30.까지 등록");
  eqc({ ...six, applied: "2025-10-01" }, { year: 2025 }, "11 fail reg", "신고기간을 넘긴 등록");
  eqc({ ...six, price: 4 * E + 1 }, { firstPrice: 5 * E }, "11 fail price", "6년 단기 매입 4억원");
  eqc({ ...six, capital: false, price: 2 * E + 1 }, { firstPrice: 5 * E }, "11 fail price", "6년 단기 매입 수도권 밖 2억원");
  eqc({ ...six, acquired: "2025-11-01", applied: "2025-11-20", bizReg: "2025-11-20", hadHome: "yes" }, adj, "11 fail adjusted", "6년 단기 조정대상지역 새 취득");
  eqc({ ...six, contracted: "2025-10-15", acquired: "2025-11-01", applied: "2025-11-20", bizReg: "2025-11-20", hadHome: "yes" }, adj, "11 ok", "공고일에 계약했으면 됨");
  eqc({ ...six, supply: "build", acquired: "2025-10-10", applied: "2025-10-01", bizReg: "2025-10-01", price: 6 * E }, {}, "10 ok", "6년 단기 건설 6억원");
  eqc({ ...six, supply: "build", acquired: "2025-10-10", applied: "2025-10-01", bizReg: "2025-10-01", price: 6 * E + 1 }, { firstPrice: 7 * E }, "10 fail price", "6년 단기 건설 6억원 초과");
  assert.equal(j(six).until, "2031-09-30");
  eqc({ overRaised: true }, { raisedAt: "2025-08-01" }, "8 fail raise", "5% 어긴 다음 해");
  eqc({ overRaised: true }, { raisedAt: "2024-08-01" }, "8 ok", "2년이 지나면 다시 됨");
  eqc({ overRaised: true }, { raisedAt: "2019-02-11" }, "8 ok", "2019.2.12. 전 계약");
  eqc({}, { status: "empty", vacatedAt: "2024-06-01" }, "8 ok", "빈 지 2년");
  eqc({}, { status: "empty", vacatedAt: "2024-05-31" }, "8 fail rent", "빈 지 2년 초과");
  eqc({ ...build }, { status: "empty", vacatedAt: "2022-05-31" }, "7 ok", "건설은 의무기간까지 계속 임대");
  const never = { ...build, acquired: "2024-06-01", applied: "2024-05-01", bizReg: "2024-05-01" };
  eqc(never, { status: "never", firstPrice: 9 * E }, "4 ok", "세놓지 않은 건설임대 2년");
  eqc({ ...never, acquired: "2024-05-31" }, { status: "never", firstPrice: 9 * E }, "4 fail rent", "2년 초과");
  eqc(never, { status: "never", firstPrice: 9 * E + 1 }, "4 fail price", "9억원 초과");
  const old3 = { applied: "2005-01-05", bizReg: "2005-01-05", kind: "short4", acquired: "2003-01-01", price: 7 * E, state: "auto", cancelled: "2022-07-01" } as const;
  eqc(old3, { year: 2022, firstPrice: 7 * E, price2005: 3 * E }, "3 ok", "제3호");
  eqc({ capital: false, applied: "2018-05-01", bizReg: "2018-05-01", kind: "short4", contracted: "2009-06-30", acquired: "2010-10-01", price: 3 * E, state: "auto", cancelled: "2022-07-01" }, { year: 2022, unsold: "yes" }, "6 ok", "제6호");
  eqc({ state: "self", cancelled: "2026-05-31" }, {}, "8 fail reg term", "6.1. 전에 말소");
  eqc({ apt: true, state: "self", cancelled: "2026-06-02", applied: "2019-03-20" }, {}, "8 ok", "폐지유형 말소는 추징 없음(영 제10조③2호)");
  eqc({ sold: "2026-06-01" }, {}, "8 fail own term", "6.1.에 판 집");
  eqc({ sold: "2026-08-01" }, {}, "8 fail term", "의무기간 전에 팔면 추징");
  eqc({ apt: true, applied: "2018-05-01", bizReg: "2018-05-01" }, {}, "8 fail reg", "자동 말소됐을 아파트");
  eqc({ kind: "none" }, {}, "- fail reg", "등록 안 함");
}

// ─────────────────────────── 퇴직소득세
let retN = 0;
{
  const p: RetireInput = { who: "staff", start: "2004-01-01", retire: "2023-12-31", pay: "", amount: 100_000_000, nontax: 0, excluded: 0, priors: [], irp: "none", irpAmount: null, pensionYears: 10, execStart: "", ruleAmount: null, pay1y: 0, pay2019: 0, pay3y: 0, rule2011: null };
  const run = (o: Partial<RetireInput>) => {
    retN++;
    const r = calcRetireIncome({ ...p, ...o });
    assert.ok(r.ok, r.ok ? "" : r.message);
    return r;
  };
  // 국세청 누리집 "퇴직소득세 계산방법"(cntntsId=7880) 계산 사례: 근속 20년, 퇴직급여 1억원 → 산출세액 1,120천원
  {
    const l = run({}).line;
    assert.deepEqual([l.years, l.yearsDed, l.converted, l.payDed, l.base, l.convertedTax, l.tax], [20, 40_000_000, 36_000_000, 24_800_000, 11_200_000, 672_000, 1_120_000]);
  }
  // 하루 더 다니면 21년: 공제 4,300만 → 57,000,000 × 12 ÷ 21 = 32,571,428, 공제 800만 + 24,571,428 × 60% = 22,742,856, 과표 9,828,572 × 6% = 589,714 × 21 ÷ 12 = 1,031,999
  assert.equal(run({ retire: "2024-01-01" }).line.tax, 1_031_999);
  // 근속연수공제 표의 경계(1·5·6·10·11·20·21년)
  for (const [n, d] of [[1, 1], [5, 5], [6, 7], [10, 15], [11, 17.5], [20, 40], [21, 43]]) {
    assert.equal(yearsDeduction(n), d * 1_000_000);
    retN++;
  }
  // 환산급여공제 표의 경계: 바로 아래·같음·바로 위(원 미만 버림)
  for (const [c, d] of [[7_999_999, 7_999_999], [8_000_000, 8_000_000], [8_000_002, 8_000_001], [70_000_000, 45_200_000], [70_000_002, 45_200_001], [100_000_000, 61_700_000], [100_000_003, 61_700_001], [300_000_000, 151_700_000], [300_000_003, 151_700_001]]) {
    assert.equal(payDeduction(c), d);
    retN++;
  }
  // 근속공제보다 적으면 세액 0
  assert.equal(run({ amount: 40_000_000 }).line.tax, 0);
  // 개월수: 첫날·끝날 포함, 1개월 미만은 1개월(손금 한도는 버림)
  assert.deepEqual([monthsOf("2026-01-15", "2026-02-14"), monthsOf("2026-01-15", "2026-02-15"), monthsOf("2026-01-15", "2026-02-15", "down"), monthsOf("2026-01-31", "2026-02-28"), monthsOf("2026-01-31", "2026-03-01")], [1, 2, 1, 1, 2]);
  // 연금계좌: 전액이면 떼는 세금 0, 연금 10년이면 70%. 절반이면 세액 절반(56만원), 지방소득세 5만6천원
  {
    const a = run({ irp: "direct" });
    assert.deepEqual([a.tax, a.local, a.deferred, a.pension!.lump, a.pension!.tax, a.cash], [0, 0, 1_120_000, 1_232_000, 862_400, 0]);
    const b = run({ irp: "direct", irpAmount: 50_000_000 });
    assert.deepEqual([b.tax, b.local, b.deferred, b.cash], [560_000, 56_000, 560_000, 49_384_000]);
    // 받은 뒤 세후 금액 98,768,000원을 모두 넣으면 뗀 세금을 모두 환급
    const c = run({ irp: "after" });
    assert.deepEqual([c.irpAmount, c.first!.backTax, c.first!.backLocal, c.tax, c.local], [98_768_000, 1_120_000, 112_000, 0, 0]);
    // 연금 30년: 10년 70% + 10년 60% + 10년 50% = 평균 60%
    assert.equal(run({ irp: "direct", pensionYears: 30 }).pension!.keepPct, 60);
  }
  // 임원: 2012.1.1. 선임·2027.12.31. 퇴직, 규정 10억. 2019년까지 1억 × 10% × 96/12 × 3 = 2.4억, 2020년부터 1.2억 × 10% × 96/12 × 2 = 1.92억 → 한도 4.32억
  {
    const e = { who: "exec", start: "2012-01-01", retire: "2027-12-31", pay2019: 300_000_000, pay3y: 360_000_000, ruleAmount: 1_000_000_000 } as const;
    for (const d of [-1, 0, 1]) {
      const r = run({ ...e, amount: 432_000_000 + d });
      assert.deepEqual([r.exec!.limit, r.wage, r.income], [432_000_000, Math.max(0, d), 432_000_000 + Math.min(0, d)]);
    }
    // 규정이 없으면 1년 1.2억 × 10% × 16년 = 1.92억까지만 손금 → 5억을 주면 3.08억이 근로소득
    const n = run({ ...e, amount: 500_000_000, ruleAmount: null, pay1y: 120_000_000 });
    assert.deepEqual([n.exec!.corpLimit, n.exec!.corpExcess, n.exec!.incomeExcess, n.income], [192_000_000, 308_000_000, 0, 192_000_000]);
    // 2002.1.1. 입사: 2011년까지 120/312개월 몫은 한도에서 뺀다. 6.24억 × 120/312 = 2.4억, 남은 3.84억 < 4.32억
    const o = run({ ...e, start: "2002-01-01", amount: 624_000_000 });
    assert.deepEqual([o.exec!.before2012, o.exec!.compared, o.wage], [240_000_000, 384_000_000, 0]);
    // 직원으로 있다가 2025.1.1. 임원: 임원 기간 36개월만 센다. 1.2억 × 10% × 3 × 2 = 7,200만원
    const s = run({ ...e, execStart: "2025-01-01", amount: 100_000_000 });
    assert.deepEqual([s.exec!.limit, s.exec!.windows.avg2019, s.wage], [72_000_000, null, 28_000_000]);
  }
  // 정산: 2013~2018년 중간정산 6천만원(세액 1,944,000원) + 2019~2027년 1억원
  {
    const prior = { from: "2013-01-01", to: "2018-12-31", amount: 60_000_000, tax: taxOf(60_000_000, 72).tax, withheld: null };
    const r = run({ start: "2019-01-01", retire: "2027-12-31", priors: [prior] });
    assert.equal(r.all!.line.months, 180);
    assert.equal(r.all!.due, taxOf(160_000_000, 180).tax - prior.tax);
    assert.equal(r.chosen, r.all!.due < r.separate!.due ? "all" : "separate");
    // 같은 해에 받은 것은 언제나 합산
    const y = run({ start: "2027-03-01", retire: "2027-12-31", amount: 3_000_000, priors: [{ from: "2010-01-01", to: "2027-02-28", amount: 90_000_000, tax: 1_000_000, withheld: null }] });
    assert.deepEqual([y.mustCombine, y.chosen, y.separate!.line.income], [true, "all", 93_000_000]);
    // 세액이 줄면 min(차액, 실제로 뗀 세액)만 환급하고 나머지는 이연세액에서 줄인다(영 제203조②⑤)
    const c = run({ start: "2027-03-01", retire: "2027-12-31", amount: 3_000_000, priors: [{ from: "2010-01-01", to: "2027-02-28", amount: 90_000_000, tax: 5_000_000, withheld: 300_000 }] });
    assert.deepEqual([c.refund, c.refundLocal], [300_000, 30_000]);
    assert.equal(c.refund + c.deferredCut, 5_000_000 - c.separate!.line.tax);
  }
  // 겹치거나 이어진 기간은 한 번만 센다
  assert.equal(unionMonths([{ from: "2020-01-01", to: "2020-12-31" }, { from: "2020-07-01", to: "2021-06-30" }]), 18);
  assert.equal(unionMonths([{ from: "2020-01-01", to: "2020-03-15" }, { from: "2020-03-16", to: "2020-06-30" }]), 6);
  // 지급의제(법 제147조): 11월 퇴직은 12.31., 12월 퇴직은 다음 해 2월 말일
  for (const [retire, pay, paid, deemed] of [["2027-11-30", "2027-12-31", "2027-12-31", false], ["2027-11-30", "2028-01-01", "2027-12-31", true], ["2027-12-01", "2028-02-29", "2028-02-29", false], ["2027-12-01", "2028-03-01", "2028-02-29", true]] as const) {
    const d = run({ retire, pay }).dates;
    assert.deepEqual([d.paid, d.deemed], [paid, deemed]);
  }
  // 납부 2027.7.10.은 토요일 → 7.12., 60일, 영수증 말일, 지급명세서
  {
    const d = run({ retire: "2027-06-30" }).dates;
    assert.deepEqual([d.withhold, d.rollover, d.receipt, d.statement], ["2027-07-12", "2027-08-29", "2027-07-31", "2028-03-10"]);
  }
  // 1,000원 미만은 걷지 않는다
  assert.equal(run({ start: "2027-01-01", retire: "2027-12-31", amount: 1_707_000 }).tax, 0);
  // 계산하는 기간 밖
  for (const retire of ["2022-12-31", "2028-01-01"]) {
    assert.equal(calcRetireIncome({ ...p, retire }).ok, false);
    retN++;
  }
}

// ─────────────────────────── 화면 글자에 "확실하지 않음"이 없는지 (주석은 뺀다)
{
  const root = new URL("../src/", import.meta.url);
  const found = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) =>
      readFileSync(new URL(f.replaceAll("\\", "/"), root), "utf8")
        .split("\n")
        .flatMap((line, n) => (/확실하지\s*않|불확실/.test(line.replace(/^\s*(\/\/|\/?\*).*|\s\/\/ .*$/g, "")) ? [`${f}:${n + 1}`] : [])),
    );
  assert.deepEqual(found, [], "화면 글자에 '확실하지 않음'이 있음");
}

console.log(`계산기 점검 통과: 업무용승용차 8건·감가상각비 한도 ${carCap}건, 퇴직정산 2026년 6건(모의계산 대조 11개 금액 포함)·2027년 15건·연도 경계 6건, 퇴직소득세 ${retN}건, 취득세 ${acqCases.length}건·감면 ${relCases.length}건·부담부증여·추징 경계, 종합부동산세 18건(국세청 회신 예시 1건 포함), 종부세 2027년 9건·납세의무 기준 경계·신청 안내 ${crtLine}건·세율과 공제율 전 구간 ${crtSeg}건, 상생임대주택 ${ww}건, 장기임대주택 ${rental}건, 임대주택 유형 찾기 ${typed}건, 옛 임대 유형 ${legacyN}건, 종부세 합산배제 ${crtN}건, 다주택 중과 ${multi}건, 임대주택 공제·감면 ${relief}건, 양도세 시점 비교 14건·거주기간 합산 7건(재정경제부 계산 사례 2건 포함)`);
