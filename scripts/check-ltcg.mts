/**
 * 양도세 계산 엔진 1단계 점검: npm run ltcg:check
 *
 * [공개 정답] 국세청 집행기준·심판례에 결과가 적힌 것만 정답으로 쓴다.
 * [조문 대조] 조문·부칙의 경계(시행일, 세율 구간, 단서)를 그대로 옮긴 것.
 * 사용자 제공 신고 사례는 아직 없다(받으면 [사용자 사례]로 넣는다).
 */
import assert from "node:assert/strict";
import { calcLtcg, holdFullDate, holdYears, validateLtcg, type LtcgInput } from "../src/lib/calc/ltcg.ts";

let n = 0;
const eq = (a: unknown, b: unknown, m?: string) => {
  n++;
  assert.deepEqual(a, b, m);
};
const base: LtcgInput = {
  asset: "building", acqDate: "2016-03-02", saleDate: "2026-06-30", salePrice: 1_000_000_000,
  cost: { kind: "actual", amount: 600_000_000 }, capex: 0, sellingCost: 0, depreciation: 0,
  share: { num: 1, den: 1 }, unregistered: false, basicUsed: 0,
};
const run = (p: Partial<LtcgInput>) => calcLtcg({ ...base, ...p });

// ── [공개 정답] ──
// 국심1994경6005: 1990.1.10. 취득 → 1년 만료일 1991.1.9., 1991.1.10. 양도는 1년 초과
eq(holdFullDate("1990-01-10", 1), "1991-01-09");
eq([holdYears("1990-01-10", "1991-01-08"), holdYears("1990-01-10", "1991-01-09"), holdYears("1990-01-10", "1991-01-10")], [0, 1, 1]);
// 집행기준 99-164-12 사례의 환산취득가액: 5억원 × 5천원 ÷ 1만원 = 2억 5천만원
eq(run({ asset: "land", salePrice: 500_000_000, cost: { kind: "converted", stdAcq: 5_000, stdSale: 10_000 } }).acquisition, 250_000_000);
// 집행기준 100-160-1 사례의 전체 양도차익: 15억 − 6억 − 1억 = 8억
eq(run({ salePrice: 1_500_000_000, cost: { kind: "actual", amount: 600_000_000 }, capex: 100_000_000 }).gain, 800_000_000);

// ── [조문 대조] 보유기간 ──
eq([holdFullDate("2020-02-29", 1), holdFullDate("2020-02-29", 4), holdFullDate("2020-03-01", 1), holdFullDate("2023-03-01", 1)], ["2021-02-28", "2024-02-28", "2021-02-28", "2024-02-29"]);
eq(holdYears("2024-06-01", "2024-06-01"), 0);

// ── 장기보유특별공제 표 1 ──
const ltd = (acq: string, sale: string) => run({ acqDate: acq, saleDate: sale }).ltdRate;
eq([ltd("2023-07-01", "2026-06-29"), ltd("2023-07-01", "2026-06-30"), ltd("2016-07-01", "2026-06-30"), ltd("2000-01-01", "2026-06-30")], [0, 6, 20, 30]);
eq([ltd("2014-12-31", "2018-12-31"), ltd("2015-01-01", "2019-01-01")], [12, 8]);

// ── 세율 ──
const short = (asset: LtcgInput["asset"], acq: string, sale: string) => run({ asset, acqDate: acq, saleDate: sale }).rateLabel;
eq([short("house", "2025-07-01", "2026-06-29"), short("house", "2025-07-01", "2026-06-30"), short("house", "2024-07-01", "2026-06-30")], ["보유 1년 미만 70%", "보유 2년 미만 60%", "기본세율 40% 구간"]);
eq([short("land", "2025-07-01", "2026-06-29"), short("land", "2025-07-01", "2026-06-30")], ["보유 1년 미만 50%", "보유 2년 미만 40%"]);
// 2021.6.1. 전 주택: 1년 미만 40%, 1~2년은 기본세율
eq([short("house", "2020-08-01", "2021-05-31"), short("house", "2020-08-01", "2021-06-01"), short("house", "2020-01-01", "2021-05-31")], ["보유 1년 미만 40%", "보유 1년 미만 70%", "기본세율 40% 구간"]);
// 과세표준이 크면 40% 단일세율보다 기본세율이 크다(제104조①후단)
eq(run({ acqDate: "2025-01-02", salePrice: 10_000_000_000, cost: { kind: "actual", amount: 0 } }).rateLabel, "기본세율 45% 구간");
// 기본세율 구간 끝(제55조①, 2023년~): 과세표준 5,000만 → 624만, 8,800만 → 1,536만, 1.5억 → 3,706만, 10억 → 3억 8,406만
for (const [tb, tax] of [[14_000_000, 840_000], [50_000_000, 6_240_000], [88_000_000, 15_360_000], [150_000_000, 37_060_000], [300_000_000, 94_060_000], [500_000_000, 174_060_000], [1_000_000_000, 384_060_000]]) {
  const r = run({ acqDate: "2024-01-02", salePrice: tb + 2_500_000, cost: { kind: "actual", amount: 0 } });
  eq([r.taxBase, r.tax, r.localTax], [tb, tax, tax / 10]);
}

// ── 필요경비 ──
const conv = { kind: "converted", stdAcq: 100_000_000, stdSale: 400_000_000 } as const;
{
  const r = run({ cost: conv, capex: 100_000_000, sellingCost: 10_000_000 });
  eq([r.acquisition, r.otherExpense, r.usedActualExpense], [250_000_000, 3_000_000, false]);
  // 단서: 환산 + 개산공제 2억 5,300만과 같으면 바꾸지 않고, 1원이라도 크면 자본적지출액 + 양도비
  eq([run({ cost: conv, capex: 253_000_000 }).usedActualExpense, run({ cost: conv, capex: 253_000_001 }).usedActualExpense], [false, true]);
  eq(run({ cost: conv, capex: 300_000_000 }).gain, 700_000_000);
  // 단서는 환산취득가액에만
  eq(run({ cost: { kind: "appraisal", amount: 100_000_000, stdAcq: 100_000_000 }, capex: 300_000_000 }).gain, 897_000_000);
}
eq(run({ depreciation: 50_000_000 }).acquisition, 550_000_000);
eq(run({ cost: conv, depreciation: 50_000_000 }).acquisition, 200_000_000);

// ── 미등기: 공제 없음, 기본공제 없음, 70%, 개산공제 0.3% ──
{
  const r = run({ unregistered: true });
  eq([r.ltd, r.basic, r.taxBase, r.tax, r.localTax], [0, 0, 400_000_000, 280_000_000, 28_000_000]);
  eq(run({ unregistered: true, cost: conv }).otherExpense, 300_000);
}

// ── 공동소유: 각자 지분 금액으로, 기본공제는 각자 250만원 ──
{
  const r = run({ share: { num: 1, den: 2 } });
  eq([r.sale, r.acquisition, r.gain, r.basic], [500_000_000, 300_000_000, 200_000_000, 2_500_000]);
  eq(run({ share: { num: 1, den: 3 } }).sale, 333_333_333);
}
eq([run({ basicUsed: 2_500_000 }).basic, run({ basicUsed: 1_000_000 }).basic], [0, 1_500_000]);

// ── 제114조의2 가산세 ──
const nb = (p: Partial<NonNullable<LtcgInput["newBuilding"]>>, o: Partial<LtcgInput> = {}) =>
  run({ cost: conv, newBuilding: { kind: "new", date: "2022-01-10", value: 100_000_000, ...p }, ...o });
eq([nb({}).penalty, nb({}).localPenalty], [5_000_000, 500_000]);
eq([nb({}, { saleDate: "2026-12-31" }).penalty, nb({ date: "2021-06-30" }).penalty, nb({ date: "2021-06-29" }).penalty], [5_000_000, 5_000_000, 0]);
eq([nb({ kind: "extension" }).penalty, nb({ kind: "extension", over85: true }).penalty], [0, 5_000_000]);
eq(nb({}, { cost: { kind: "actual", amount: 1 } }).penalty, 0);
eq(nb({}, { cost: { kind: "comparable", amount: 1, stdAcq: 1 } }).penalty, 0);
{
  const ap = { kind: "appraisal", amount: 200_000_000, stdAcq: 100_000_000 } as const;
  const at = (saleDate: string, p = {}) => nb({ date: "2016-06-01", ...p }, { saleDate, cost: ap }).penalty;
  eq([at("2019-12-31"), at("2020-01-01"), at("2020-01-01", { contractBefore2020: true })], [0, 5_000_000, 0]);
  const cv = (saleDate: string) => nb({ date: "2016-06-01" }, { saleDate }).penalty;
  eq([cv("2017-12-31"), cv("2018-01-01")], [0, 5_000_000]);
}
// 산출세액이 없어도 가산세(제114조의2②)
{
  const r = nb({}, { cost: { kind: "converted", stdAcq: 500_000_000, stdSale: 400_000_000 } });
  eq([r.gain < 0, r.tax, r.penalty], [true, 0, 5_000_000]);
}

// ── 받지 않는 입력 ──
const bad = (p: Partial<LtcgInput>) => validateLtcg({ ...base, ...p }).length;
eq([bad({}), bad({ saleDate: "2016-12-31" }) > 0, bad({ saleDate: "2027-01-01" }), bad({ acqDate: "1984-12-31" }), bad({ acqDate: "2025-02-30" }), bad({ acqDate: "2026-07-01" })], [0, true, 1, 1, 1, 1]);
eq([bad({ share: { num: 3, den: 2 } }), bad({ salePrice: 0 }), bad({ cost: { kind: "converted", stdAcq: 1, stdSale: 0 } }), bad({ capex: -1 }), bad({ salePrice: 1.5 })], [1, 1, 1, 1, 1]);
assert.throws(() => run({ salePrice: 0 }));

if (process.argv.includes("--json")) {
  // 독립 구현 대조용: 표준입력의 입력 배열을 계산해 내보낸다
  const { readFileSync } = await import("node:fs");
  const list = JSON.parse(readFileSync(0, "utf8")) as LtcgInput[];
  console.log(JSON.stringify(list.map((x) => { const r = calcLtcg(x); return [r.gain, r.ltd, r.taxBase, r.tax, r.localTax, r.penalty, r.localPenalty, r.total]; })));
} else console.log(`양도세 엔진 1단계 점검 통과: ${n}건 (공개 정답 4건 포함, 사용자 사례 0건)`);
