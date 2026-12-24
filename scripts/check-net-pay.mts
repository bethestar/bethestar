// 월급 실수령액 계산기 점검: node --experimental-strip-types --no-warnings scripts/check-net-pay.mts
// 1) 간이세액표 자료가 원문 모양대로 이어지는지 2) 원문 표본 행 3) 손으로 푼 실수령액
import assert from "node:assert/strict";
import { WAGE_TABLE, WAGE_TAX_AT_10M, wageTaxFromTable } from "../src/data/tax-tables/wageWithholding2026.ts";
import { calcNetPay, kidsCredit, tableTax, type NetPayInput } from "../src/lib/calc/netPay.ts";

let n = 0;
const eq = (a: unknown, b: unknown, m?: string) => {
  assert.equal(a, b, m);
  n++;
};

// 1) 표 모양: 646행 + 10,000천원 행, 구간 폭 5→10→20천원, 끊김 없음, 단조
eq(WAGE_TABLE.length, 646);
eq(WAGE_TABLE[0][0], 770);
eq(WAGE_TABLE.at(-1)![1], 10_000);
for (let i = 0; i < WAGE_TABLE.length; i++) {
  const [lo, hi, ...t] = WAGE_TABLE[i];
  const w = lo < 1500 ? 5 : lo < 3000 ? 10 : 20;
  eq(hi - lo, w, `폭 ${lo}`);
  if (i > 0) {
    eq(WAGE_TABLE[i - 1][1], lo, `이어짐 ${lo}`);
    t.forEach((v, c) => assert.ok(v >= WAGE_TABLE[i - 1][2 + c], `월급여 증가 시 감소 ${lo} 가족${c + 1}`));
  }
  t.slice(1).forEach((v, c) => assert.ok(v <= t[c], `가족 증가 시 증가 ${lo} 가족${c + 2}`));
  t.forEach((v) => assert.ok(v === 0 || (v >= 1000 && v % 10 === 0), `값 ${lo} ${v}`));
}
eq(WAGE_TAX_AT_10M.length, 11);

// 2) 원문 표본(법령 도구가 HWP에서 읽은 값)
const sample: [number, number[]][] = [
  [1060, [1040]], [1250, [3700]], [1340, [5560, 1060]], [1500, [8920, 4420]], [1720, [13460, 8960, 1040]],
  [1980, [18880, 14330, 6200, 2820]], [2000, [19520, 14750, 6600, 3220]], [2200, [25950, 18950, 10570, 7190, 3820]],
  [2400, [32380, 25380, 14530, 11160, 7780, 4410, 1030]], [2590, [38830, 31680, 18430, 15060, 11680, 8310, 4930, 1560]],
  [2730, [50810, 36470, 22880, 18030, 14650, 11280, 7900, 4530, 1150]],
  [2890, [64510, 47010, 28150, 22900, 18040, 14670, 11290, 7920, 4540, 1170]],
  [2980, [72210, 54710, 31120, 25870, 20620, 16570, 13200, 9820, 6450, 3070]],
];
for (const [k, vals] of sample) for (let f = 1; f <= 11; f++) eq(wageTaxFromTable(k * 1000 + 1, f), vals[f - 1] ?? 0, `표본 ${k} 가족${f}`);
// 원문 끝 행(PDF 27쪽)과 10,000천원 행
eq(wageTaxFromTable(9_999_999, 1), 1_503_990);
eq(wageTaxFromTable(10_000_000, 1), 1_507_400);
eq(wageTaxFromTable(10_000_000, 11), 960_840);
// 구간 경계: 이상·미만
eq(wageTaxFromTable(769_999, 1), 0);
eq(wageTaxFromTable(2_000_000, 1), 19_520);
eq(wageTaxFromTable(1_999_999, 1), 19_200);

// 1,000만원 초과 산식: 1,200만원·가족 1명 = 1,507,400 + 200만 × 98% × 35% + 25,000 = 2,218,400
eq(wageTaxFromTable(12_000_000, 1), 2_218_400);
// 2,000만원: 1,507,400 + 1,397,000 + 600만 × 98% × 38% (2,234,400) = 5,138,800
eq(wageTaxFromTable(20_000_000, 1), 5_138_800);
// 5,000만원: 1,507,400 + 13,394,600 + 500만 × 42% (2,100,000) = 17,002,000
eq(wageTaxFromTable(50_000_000, 1), 17_002_000);

// 비고 3·4
eq(kidsCredit(1), 20_830);
eq(kidsCredit(2), 45_830);
eq(kidsCredit(4), 45_830 + 2 * 33_330);
// 가족 13명 = 11명 세액 − (10명 − 11명) × 2. 5,000천원 행: 87,850 − (106,600 − 87,850) × 2 = 50,350
eq(tableTax(5_010_000, 13), 87_850 - (106_600 - 87_850) * 2);

// 3) 실수령액 손 계산
const base: NetPayInput = { year: 2026, gross: 3_000_000, nonTax: 200_000, family: 1, kids: 0, ratio: 100, insBase: null, noPension: false, noEmp: false };
const amt = (r: ReturnType<typeof calcNetPay>, k: string) => (r.ok ? r.lines.find((x) => x.key === k)?.amount : undefined);
{
  // 과세 2,800,000. 연금 2,800,000 × 4.75% = 133,000 / 건강 × 3.595% = 100,660 / 장기요양 100,660 × 13.14% = 13,226 → 13,220
  // 고용 × 0.9% = 25,200 / 소득세 2,800~2,810천원 가족1 56,800 / 지방 5,680 → 공제 334,560, 실수령 2,665,440
  const r = calcNetPay(base);
  eq(amt(r, "pension"), 133_000);
  eq(amt(r, "health"), 100_660);
  eq(amt(r, "ltc"), 13_220);
  eq(amt(r, "emp"), 25_200);
  eq(amt(r, "tax"), 56_800);
  eq(amt(r, "local"), 5_680);
  assert.ok(r.ok);
  if (r.ok) {
    eq(r.deductions, 334_560);
    eq(r.net, 2_665_440);
  }
}
{
  // 2027: 연금 2,800,000 × 5% = 140,000, 장기요양 100,660 × 13.90% = 13,991 → 13,990 → 공제 342,330, 실수령 2,657,670
  const r = calcNetPay({ ...base, year: 2027 });
  eq(amt(r, "pension"), 140_000);
  eq(amt(r, "ltc"), 13_990);
  if (r.ok) eq(r.net, 2_657_670);
}
{
  // 가족 4명·8~20세 자녀 2명·120%, 과세 4,010,000: 표 91,670 − 45,830 = 45,840 × 120% = 55,008 → 55,000, 지방 5,500
  const r = calcNetPay({ ...base, gross: 4_010_000, nonTax: 0, family: 4, kids: 2, ratio: 120 });
  eq(amt(r, "tax"), 55_000);
  eq(amt(r, "local"), 5_500);
}
{
  // 연금 상한: 과세 7,000,000 → 기준소득월액 6,590,000 × 4.75% = 313,025 → 313,020
  // 연금 하한: 과세 300,000 → 410,000 × 4.75% = 19,475 → 19,470
  eq(amt(calcNetPay({ ...base, gross: 7_000_000, nonTax: 0 }), "pension"), 313_020);
  eq(amt(calcNetPay({ ...base, gross: 300_000, nonTax: 0 }), "pension"), 19_470);
  // 천원 미만 버림: 2,345,678 → 2,345,000 × 4.75% = 111,387 → 111,380
  eq(amt(calcNetPay({ ...base, gross: 2_345_678, nonTax: 0 }), "pension"), 111_380);
}
{
  // 신고 보수월액을 따로 넣으면 4대보험만 그 값, 소득세는 과세 급여
  const r = calcNetPay({ ...base, insBase: 2_500_000, noEmp: true });
  eq(amt(r, "health"), 89_870); // 2,500,000 × 3.595% = 89,875 → 89,870
  eq(amt(r, "emp"), undefined);
  eq(amt(r, "tax"), 56_800);
}
{
  // 소액 부징수(소득세법 제86조 1호): 1,060천원 가족 1명 1,040원 × 80% = 832 → 830 < 1,000 → 0. 1,090천원 1,460 × 80% = 1,168 → 1,160
  eq(amt(calcNetPay({ ...base, gross: 1_060_000, nonTax: 0, ratio: 80 }), "tax"), 0);
  eq(amt(calcNetPay({ ...base, gross: 1_060_000, nonTax: 0, ratio: 80 }), "local"), 0);
  eq(amt(calcNetPay({ ...base, gross: 1_060_000, nonTax: 0 }), "tax"), 1_040);
  eq(amt(calcNetPay({ ...base, gross: 1_090_000, nonTax: 0, ratio: 80 }), "tax"), 1_160);
  // 자녀 공제 뒤: 2,260천원 가족 2명 20,880 − 20,830 = 50 → 0, 2,290천원 21,840 − 20,830 = 1,010
  eq(amt(calcNetPay({ ...base, gross: 2_260_000, nonTax: 0, family: 2, kids: 1 }), "tax"), 0);
  eq(amt(calcNetPay({ ...base, gross: 2_290_000, nonTax: 0, family: 2, kids: 1 }), "tax"), 1_010);
}
{
  // 2026년 1~6월분 상한 637만원 × 4.75% = 302,575 → 302,570, 하한 40만원 × 4.75% = 19,000(고시 제2025-24호)
  const h1 = (gross: number, year: 2026 | 2027 = 2026) => {
    const r = calcNetPay({ ...base, gross, nonTax: 0, year });
    return r.ok ? r.warnings.filter((w) => w.includes("1~6월분")).join() : "";
  };
  assert.ok(h1(7_000_000).includes("302,570원"));
  assert.ok(h1(6_500_000).includes("302,570원"));
  assert.ok(h1(300_000).includes("국민연금 19,000원"));
  eq(h1(6_370_000), "");
  eq(h1(410_000), "");
  eq(h1(7_000_000, 2027), "");
}
assert.equal(calcNetPay({ ...base, kids: 1 }).ok, false); // 가족 1명에 자녀 1명 불가

console.log(`월급 실수령액 점검 통과: ${n}건`);
