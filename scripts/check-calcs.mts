// 계산기 점검: node --experimental-strip-types --no-warnings scripts/check-calcs.mts
// 손으로 푼 값(주석의 산식)과 계산 결과를 맞춰 본다.
import assert from "node:assert/strict";
import { calcCar, type CarInput } from "../src/lib/calc/carExpense.ts";
import { calcSettle, defaultWorkMonths } from "../src/lib/calc/retireSettle.ts";
import { calcAcq, houseRateBp, type AcqInput } from "../src/lib/calc/acquisitionTax.ts";

const base: CarInput = { biz: "corp", car: "passenger", special: false, months: 12, insured: true, nth: 1, plate: "na", logPct: null, buy: null, lease: null, rent: null };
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
// 14) 2027 퇴사·순서 오류 막기
assert.equal(calcSettle({ hire: "", retire: "2027-01-31", total: 1, workMonths: 1, paidHealth: 0, paidLtc: 0, paidEmp: 0 }).ok, false);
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
// 6억 초과 9억 이하 세율 경계: 6억 1원 → 1.00%, 9억 → 3.00%
assert.equal(houseRateBp(600_000_001), 100);
assert.equal(houseRateBp(900_000_000), 300);
assert.equal(houseRateBp(750_000_000), 200);
assert.equal(calcAcq({ ...acq0, who: "corp", cause: "inherit", price: 1 }).ok, false);

console.log(`계산기 점검 통과: 업무용승용차 8건, 퇴직정산 6건(모의계산 대조 11개 금액 포함), 취득세 ${acqCases.length}건`);
