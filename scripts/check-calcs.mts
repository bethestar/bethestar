// 계산기 점검: node --experimental-strip-types --no-warnings scripts/check-calcs.mts
// 손으로 푼 값(주석의 산식)과 계산 결과를 맞춰 본다.
import assert from "node:assert/strict";
import { calcCar, type CarInput } from "../src/lib/calc/carExpense.ts";
import { calcSettle, defaultWorkMonths } from "../src/lib/calc/retireSettle.ts";
import { calcAcq, houseRateBp, type AcqInput } from "../src/lib/calc/acquisitionTax.ts";
import { calcHouseTax, calcLandTax, housePropTax, ageAt, yearsHeld, type HouseIn } from "../src/lib/calc/comprehensiveRealEstateTax.ts";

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

console.log(`계산기 점검 통과: 업무용승용차 8건, 퇴직정산 6건(모의계산 대조 11개 금액 포함), 취득세 ${acqCases.length}건, 종합부동산세 15건`);

// ── 원천징수 세액·간이지급명세서 기한 (src/lib/calc/withholding.ts)
import { calcWithholding, type WhInput } from "../src/lib/calc/withholding.ts";
{
  const w = (p: Partial<WhInput>) => calcWithholding({ kind: "biz", payDate: "2027-01-25", amount: 1_000_000, half: false, actualCost: 0, filedDate: "", ...p });
  // 1) 사업소득 2027.1.25 지급 100만원: 2%(통과안) 20,000 + 지방 2,000 = 22,000, 실지급 978,000, 3%였다면 33,000
  //    간이지급명세서 2027.2.28(일) → 3.1 삼일절 → 3.2
  {
    const r = w({});
    assert.equal(r.ratePct, 2);
    assert.equal(r.pending, true);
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
  // 3) 보험모집·방문판매·음료배달, 의료보건 용역은 2027년에도 3%(개정안 제129조①3호 가목·나목)
  assert.equal(w({ kind: "biz-yearend" }).incomeTax, 30_000);
  assert.equal(w({ kind: "biz-medical" }).incomeTax, 30_000);
  assert.equal(w({ kind: "biz-medical" }).pending, false);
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
