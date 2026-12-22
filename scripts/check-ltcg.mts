/**
 * 양도세 계산 엔진 1단계 점검: npm run ltcg:check
 *
 * [공개 정답] 국세청 집행기준·심판례에 결과가 적힌 것만 정답으로 쓴다.
 * [조문 대조] 조문·부칙의 경계(시행일, 세율 구간, 단서)를 그대로 옮긴 것.
 * 사용자 제공 신고 사례는 아직 없다(받으면 [사용자 사례]로 넣는다).
 */
import assert from "node:assert/strict";
import { calcCapitalGains, type Asset } from "../src/lib/calc/capitalGains.ts";
import { calcLtcg, giftCarry, holdFullDate, holdYears, validateLtcg, valuationPeriod, type Gift, type LtcgInput } from "../src/lib/calc/ltcg.ts";
import { judgeOneHouse, type OneHouseFacts } from "../src/lib/calc/oneHouse.ts";
import { stdAt, stdBeforeFirst, stdRows } from "../src/lib/realty/stdAt.ts";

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
const bad = (p: Partial<LtcgInput>) => validateLtcg({ ...base, ...p }).length;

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

// ── 2027년 이후 양도 (법률 제22151호) ──
{
  // 주택 100억, 취득 10억(차익 90억), 2005년 취득·계속 거주 → 30% = 27억. 2027 한도 없음, 2028 한도 20억, 2029 한도 10억
  const big: Partial<LtcgInput> = { asset: "house", acqDate: "2005-01-01", salePrice: 10_000_000_000, cost: { kind: "actual", amount: 1_000_000_000 }, residences: [{ from: "2005-01-01", to: null }] };
  const at = (saleDate: string, p: Partial<LtcgInput> = {}) => { const r = run({ ...big, saleDate, ...p }); return [r.ltdRate, r.ltd, r.ltdCapped]; };
  eq([at("2027-12-31"), at("2028-01-01"), at("2028-12-31"), at("2029-01-01")], [[30, 2_700_000_000, null], [30, 2_000_000_000, 2_000_000_000], [30, 2_000_000_000, 2_000_000_000], [30, 1_000_000_000, 1_000_000_000]]);
  // 공동소유는 한도도 지분만큼(제95조⑤2호)
  eq([at("2028-06-30", { share: { num: 1, den: 4 } })[1], at("2029-06-30", { share: { num: 1, den: 4 } })[1]], [500_000_000, 250_000_000]);
  // 상가·토지는 한도 없음(제95조③), 미등기는 공제 없음(④1호)
  eq([at("2029-06-30", { asset: "building" }), at("2029-06-30", { asset: "land" }), at("2029-06-30", { unregistered: true })], [[30, 2_700_000_000, null], [30, 2_700_000_000, null], [0, 0, null]]);
  // 한도와 똑같으면 걸리지 않은 것: 차익 100억 × 20%(거주 10년) = 20억
  eq(at("2028-06-30", { salePrice: 11_000_000_000, residences: [{ from: "2010-01-01", to: "2019-12-31" }] }), [20, 2_000_000_000, null]);
}
{
  // 2028년 표 1: 거주 2년 4%와 보유 10년 10% 중 높은 것. 2029년부터 거주만. 살지 않았으면 2029년부터 0%
  const h = (saleDate: string, p?: { from: string; to: string | null }) => run({ asset: "house", acqDate: "2018-06-01", saleDate, residences: p ? [p] : [] }).ltdRate;
  const two = { from: "2018-06-01", to: "2020-05-31" }; // 첫날을 넣어 딱 2년
  eq([h("2027-12-31", two), h("2028-05-31", two), h("2028-05-30", two), h("2029-01-01", two), h("2029-01-01", { ...two, to: "2020-05-30" }), h("2028-05-31"), h("2029-01-01")], [18, 10, 9, 4, 0, 10, 0]);
  eq([h("2028-06-30", { from: "2018-06-01", to: "2024-05-31" }), h("2029-06-30", { from: "2010-01-01", to: null })], [12, 22]); // 거주 6년 12% > 보유 10%, 취득 전 거주는 빼고 11년
  // 보유 3년 미만이면 거주 2년이어도 없음
  eq(run({ asset: "house", acqDate: "2026-07-01", saleDate: "2029-06-29", residences: [{ from: "2026-07-01", to: null }] }).ltdRate, 0);
}
{
  // 상속: 단기 세율은 피상속인 취득일부터(제104조②1호), 공제용 보유기간은 상속개시일부터
  const r = run({ acqDate: "2025-08-01", inheritAcq: "2010-01-01" });
  eq([r.rateLabel, r.ltdRate, run({ acqDate: "2025-08-01" }).rateLabel], ["기본세율 40% 구간", 0, "보유 1년 미만 50%"]);
}
{
  // 두 계산기 전수 대조: 같은 거래면 양도 시점 비교와 세액이 같아야 한다
  const D = ["2027-01-01", "2027-12-31", "2028-01-01", "2028-02-29", "2028-12-31", "2029-01-01", "2033-07-15"];
  const lives = [[], [["2013-01-01", "2015-12-31"]], [["2013-05-01", null]], [["2024-02-29", "2026-02-28"]], [["2014-03-01", "2015-02-10"], ["2017-06-05", "2025-01-20"]]] as const;
  let same = 0;
  for (const saleDate of D) for (const acqDate of ["2003-02-28", "2013-01-01", "2024-02-29", "2025-12-31", "2026-12-30"])
    for (const asset of ["house1", "house", "land", "building"] as const) for (const live of lives)
      for (const [salePrice, cost] of [[900_000_000, 400_000_000], [1_200_000_000, 1], [1_200_000_001, 1], [3_000_000_000, 700_000_000], [9_876_543_211, 123_456_789], [500_000_000, 600_000_000]])
        for (const [pct, spouseCo] of [[100, false], [50, true], [50, false], [5, false]] as const) for (const inheritAcq of [undefined, "2001-05-05"]) {
          const residences = live.map(([from, to]) => ({ from, to }));
          const a = run({ asset: asset === "house1" ? "house" : asset, oneHouse: asset === "house1", acqDate, saleDate, salePrice, cost: { kind: "actual", amount: cost }, share: { num: pct, den: 100 }, spouseCo, inheritAcq, residences });
          const b = calcCapitalGains({ asset: (asset === "building" ? "land" : asset === "house1" && holdYears(acqDate, saleDate) < 2 ? "house" : asset) as Asset, // 보유 2년 미만은 비과세가 아님
             price: salePrice, cost, expense: 0, acq: acqDate, residences, sharePct: pct, spouseCo, inheritAcq }, saleDate);
          assert.deepEqual([a.exempt, a.ltd, a.taxBase, a.tax, a.localTax], [b.exempt, b.ded, b.base, b.tax, b.local], `${asset} ${acqDate} ${saleDate} ${live} ${salePrice} ${pct}`);
          same++;
        }
  eq(same, 7 * 5 * 4 * 5 * 6 * 4 * 2);
}

// ── 1세대 1주택 ──
const one = (p: Partial<LtcgInput>) => run({ asset: "house", oneHouse: true, ...p });
{
  // [공개 정답] 집행기준 100-160-1: 2007.1.1. 취득, 2022.2.1. 양도, 15억 − 6억 − 1억 = 8억 → 과세 양도차익 1.6억
  const r = one({ acqDate: "2007-01-01", saleDate: "2022-02-01", salePrice: 1_500_000_000, cost: { kind: "actual", amount: 600_000_000 }, capex: 100_000_000 });
  eq([r.gain, r.high], [800_000_000, { limit: 1_200_000_000, gain: 160_000_000 }]);
}
{
  // [공개 정답] 재정경제부 「2026년 세제개편안 문답자료」(2026.8.3.) 37쪽: 공제액·산출세액(억원)
  const eok = (x: number) => Math.round(x / 1_000_000) / 100;
  const moef = (salePrice: number, cost: number, lived: number, y: number) => {
    const r = one({ salePrice, cost: { kind: "actual", amount: cost }, acqDate: `${y - 10}-06-01`, saleDate: `${y}-12-31`, residences: [{ from: `${y - lived}-06-01`, to: null }] });
    return [r.ltdRate, eok(r.ltd), eok(r.tax)];
  };
  eq([2027, 2028, 2029].map((y) => moef(3_200_000_000, 1_200_000_000, 2, y)), [[48, 6, 2.36], [32, 4, 3.2], [16, 2, 4.05]]);
  eq([2027, 2028, 2029].map((y) => moef(7_500_000_000, 2_500_000_000, 10, y)), [[80, 33.6, 3.16], [80, 20, 9.23], [80, 10, 13.73]]);
}
{
  // 기준금액: 2021.12.7.까지 9억, 12.8. 양도부터 12억. 딱 기준금액이면 비과세. 공동소유도 주택 전체 금액으로 판단
  const ex = (saleDate: string, salePrice: number, p: Partial<LtcgInput> = {}) => { const r = one({ saleDate, salePrice, ...p }); return [r.exempt, r.high?.limit ?? null]; };
  eq([ex("2021-12-07", 900_000_000), ex("2021-12-07", 900_000_001), ex("2021-12-08", 900_000_001), ex("2021-12-08", 1_200_000_000), ex("2026-06-30", 1_200_000_001)], [[true, null], [false, 900_000_000], [true, null], [true, null], [false, 1_200_000_000]]);
  eq(ex("2026-06-30", 1_600_000_000, { share: { num: 1, den: 2 } }), [false, 1_200_000_000]);
  const z = one({ salePrice: 1_100_000_000 });
  eq([z.taxBase, z.basic, z.tax, z.localTax, z.total], [0, 0, 0, 0, 0]);
  // 미등기는 비과세 없음(제91조①)
  eq([one({ unregistered: true }).exempt, one({ unregistered: true }).tax], [false, 280_000_000]);
}
{
  // 표 2: 2019년까지 보유만 연 8%, 2020년부터 거주 2년 이상일 때만, 2021년부터 보유 4% + 거주 4%
  const rate = (saleDate: string, residences: LtcgInput["residences"] = []) => one({ acqDate: "2010-01-01", saleDate, salePrice: 2_000_000_000, residences }).ltdRate;
  const two = [{ from: "2010-01-01", to: "2011-12-31" }], short = [{ from: "2010-01-01", to: "2011-12-30" }];
  eq([rate("2019-12-31"), rate("2020-01-01"), rate("2020-01-01", short), rate("2020-01-01", two), rate("2020-12-31", two), rate("2021-01-01", two), rate("2021-01-01"), rate("2026-06-30", [{ from: "2010-01-01", to: null }])], [80, 20, 20, 80, 80, 48, 22, 80]);
}
{
  // 장기거주주택 기본공제 2,500만원: 2027년 양도부터, 30억 이하, 특수관계인 제외. 이미 쓴 공제는 뺀다
  const b = (p: Partial<LtcgInput>) => one({ acqDate: "2010-01-01", saleDate: "2027-01-01", salePrice: 3_000_000_000, residences: [{ from: "2010-01-01", to: null }], ...p }).basic;
  eq([b({}), b({ saleDate: "2026-12-31" }), b({ salePrice: 3_000_000_001 }), b({ relatedBuyer: true }), b({ basicUsed: 2_500_000 }), b({ oneHouse: false }), b({ residences: [{ from: "2010-01-01", to: "2019-12-30" }] }), b({ residences: [{ from: "2010-01-01", to: "2019-12-31" }] })], [25_000_000, 2_500_000, 2_500_000, 2_500_000, 22_500_000, 2_500_000, 2_500_000, 25_000_000]);
  eq([b({ share: { num: 1, den: 2 } }), b({ share: { num: 1, den: 2 }, spouseCo: true })], [12_500_000, 25_000_000]);
}
{
  // 고가주택의 신축 가산세는 환산취득가액 전체의 5%(재산세제과-939), 전부 비과세면 0(계산기 기준)
  const hp = { cost: conv, newBuilding: { kind: "new", date: "2022-01-10", value: 100_000_000 } } as const;
  eq([one({ ...hp, salePrice: 2_000_000_000 }).penalty, one(hp).penalty], [5_000_000, 0]);
}

// ── 1세대 1주택 보유·거주 요건(시행령 제154조) ──
{
  const adj: OneHouseFacts = { adjusted: true };
  const two = (from: string, to: string | null = null) => [{ from, to }];
  const v = (acqDate: string, saleDate: string, f: OneHouseFacts = adj, residences: LtcgInput["residences"] = []) => { const x = judgeOneHouse({ acqDate, saleDate, residences }, f); return [x.ok, x.hold, x.needLive, x.live]; };
  // 보유 2년: 초일 산입, 2년째 되는 날의 전날에 꽉 찬다
  eq([v("2024-07-01", "2026-06-29", { adjusted: false }), v("2024-07-01", "2026-06-30", { adjusted: false })], [[false, 1, false, 0], [true, 2, false, 0]]);
  // 거주 2년: 2017.8.3. 이후 조정대상지역에서 취득하고 2017.9.19. 이후 양도할 때만
  eq([v("2017-08-02", "2026-06-30"), v("2017-08-03", "2026-06-30"), v("2015-01-01", "2017-09-18"), v("2020-01-01", "2026-06-30", { adjusted: null }), v("2017-08-02", "2026-06-30", { adjusted: null })], [[true, 8, false, 0], [false, 8, true, 0], [true, 2, false, 0], [true, 6, null, 0], [true, 8, false, 0]]);
  eq([v("2020-01-01", "2026-06-30", adj, two("2024-07-01")), v("2020-01-01", "2026-06-30", adj, two("2024-07-02")), v("2020-01-01", "2026-06-30", adj, two("2017-01-01", "2020-12-31"))], [[true, 6, true, 2], [false, 6, true, 1], [false, 6, true, 1]]);
  // 예외: 수용 등은 보유·거주 모두, 지정 전 계약·상생임대·임대등록은 거주만. 부득이한 사유는 1년 거주가 있어야
  const w = (waiver: OneHouseFacts["waiver"], acq: string, live: LtcgInput["residences"] = []) => v(acq, "2026-06-30", { adjusted: true, waiver }, live)[0];
  eq((["taken", "abroad", "rental5", "hardship", "contract", "winwin", "registered"] as const).map((k) => [w(k, "2020-01-01"), w(k, "2025-01-01")]), [[true, true], [true, true], [true, true], [false, false], [true, false], [true, false], [true, false]]);
  eq([w("hardship", "2025-01-01", two("2025-07-01")), w("hardship", "2025-01-01", two("2025-07-02"))], [true, false]);
  // 상생임대는 2022.8.2.~2029.12.31. 양도만
  eq([v("2019-01-01", "2022-08-01", { adjusted: true, waiver: "winwin" })[0], v("2019-01-01", "2022-08-02", { adjusted: true, waiver: "winwin" })[0], v("2019-01-01", "2030-01-01", { adjusted: true, waiver: "winwin" })[0]], [false, true, false]);
  // 같은 세대 상속(제154조⑧3호): 기간을 더하고, 거주 요건은 처음 취득일 기준(사전-2020-법령해석재산-0836)
  eq([v("2025-10-01", "2026-06-30", { adjusted: true, family: { acqDate: "2006-11-01" } }), v("2025-10-01", "2026-06-30", { adjusted: true, family: { acqDate: "2020-01-01", from: "2024-07-01" } }, two("2020-01-01")), v("2025-10-01", "2026-06-30")], [[true, 19, false, 0], [true, 2, true, 2], [false, 0, true, 0]]);
  // 재기산(2021.1.1.~2022.5.9. 양도): 다른 집을 판 날부터 보유·거주를 다시 센다
  eq([v("2010-01-01", "2022-05-09", { adjusted: false, lastSold: "2021-03-01" }), v("2010-01-01", "2022-05-10", { adjusted: false, lastSold: "2021-03-01" }), v("2010-01-01", "2022-05-09", { adjusted: false, lastSold: "2020-12-31" })], [[false, 1, false, 0], [true, 12, false, 0], [true, 12, false, 0]]);
}
{
  // 요건을 못 갖추면 12억원 이하도, 고가주택 비율도 없이 전액 과세. 다주택 중과 안내는 붙지 않는다
  const f = one({ acqDate: "2020-01-01", oneFacts: { adjusted: true }, salePrice: 1_100_000_000 }), o = run({ asset: "house", acqDate: "2020-01-01", salePrice: 1_100_000_000 });
  eq([f.exempt, f.high, f.tax, f.one?.fails, f.cautions.some((c) => c.includes("다주택"))], [false, null, o.tax, ["거주 0년"], false]);
  // 상생임대주택은 표 2의 거주 2년도 제한 없음(제155조의3①): 보유 10년 40%, 거주 0%
  const hp = { acqDate: "2018-01-01", saleDate: "2028-01-01", salePrice: 2_000_000_000 };
  eq([one({ ...hp, saleDate: "2027-12-31", oneFacts: { adjusted: true, waiver: "winwin" } }).ltdRate, one({ ...hp, saleDate: "2027-12-31", oneFacts: { adjusted: true, waiver: "contract" } }).ltdRate, one({ ...hp, oneFacts: { adjusted: true, waiver: "winwin" } }).ltdRate], [40, 20, 20]);
  // 재기산으로 과세돼도 표 2는 제159조의4 요건(1주택, 거주 2년)만 본다: 보유 40% + 거주 40%
  eq(one({ acqDate: "2010-01-01", saleDate: "2022-05-09", salePrice: 2_000_000_000, residences: [{ from: "2010-01-01", to: null }], oneFacts: { adjusted: false, lastSold: "2021-03-01" } }).ltdRate, 80);
}

// ── 증여 이월과세(제97조의2) ──
const giver = (p: Partial<Gift> = {}): Gift => ({ from: "lineal", dead: false, taken: false, acqDate: "2010-01-01", cost: { kind: "actual", amount: 100_000_000 }, capex: 0, tax: 0, ...p });
const gift = (g: Partial<Gift> = {}, p: Partial<LtcgInput> = {}) => run({ acqDate: "2023-03-02", gift: giver(g), ...p });
{
  // 증여자 취득가액 1억, 취득일 2010.1.1. → 보유 16년 30%. 양도차익 9억 − 증여세 5천만
  const r = gift({ tax: 50_000_000 });
  eq([r.carry?.applied, r.giftTax, r.gain, r.ltdRate], [true, 50_000_000, 850_000_000, 30]);
  // 증여세는 잔액까지만(시행령 제163조의2②)
  const z = gift({ tax: 2_000_000_000 }, { cost: { kind: "actual", amount: 1_000_000_000 } });
  eq([z.carry?.applied, z.giftTax, z.gain, z.tax], [true, 900_000_000, 0, 0]);
  // 세액이 더 적으면 적용하지 않음(②3호): 증여자가 더 비싸게 삼
  const h = gift({ cost: { kind: "actual", amount: 900_000_000 } });
  eq([h.carry?.applied, h.acquisition, h.ltdRate, h.tax], [false, 600_000_000, 6, run({ acqDate: "2023-03-02" }).tax]);
  // 지분은 취득가액에만 곱하고 증여세는 낸 금액 그대로
  const half = gift({ tax: 50_000_000 }, { share: { num: 1, den: 2 } });
  eq([half.acquisition, half.giftTax, half.gain], [50_000_000, 50_000_000, 400_000_000]);
  // 증여자의 자본적지출액은 2024년 양도부터
  eq([gift({ capex: 30_000_000 }).gain, gift({ capex: 30_000_000 }, { saleDate: "2023-12-31" }).gain], [870_000_000, 900_000_000]);
  // 단기세율도 증여자 취득일부터(제104조②2호). 비교하는 일반 계산은 증여일부터
  eq([gift({}, { acqDate: "2026-01-02" }).rateLabel, gift({ from: "other" }, { acqDate: "2026-01-02" }).rateLabel], ["기본세율 42% 구간", "보유 1년 미만 50%"]);
}
{
  const why = (p: Partial<Gift>, giftDate: string, sale: string) => giftCarry(giver(p), giftDate, sale).carry;
  // 10년(2023년 증여부터), 그 전은 5년
  eq([why({}, "2023-01-01", "2033-01-01"), why({}, "2023-01-01", "2033-01-02"), why({}, "2022-12-31", "2027-12-31"), why({}, "2022-12-31", "2028-01-01"), why({}, "2020-02-29", "2025-02-28"), why({}, "2020-02-29", "2025-03-01")], [true, false, true, false, true, false]);
  // 사망: 배우자는 언제나, 직계존비속은 2026년 양도부터 제외
  eq([why({ from: "spouse", dead: true }, "2023-03-02", "2024-01-01"), why({ dead: true }, "2023-03-02", "2025-12-31"), why({ dead: true }, "2023-03-02", "2026-01-01")], [false, true, false]);
  eq([why({ from: "other" }, "2023-03-02", "2026-01-01"), why({ taken: true }, "2023-03-02", "2026-01-01")], [false, false]);
  eq([bad({ acqDate: "2023-03-02", gift: giver({ acqDate: "" }) }), bad({ acqDate: "2023-03-02", gift: giver({ acqDate: "2023-03-03" }) }), bad({ acqDate: "2023-03-02", gift: giver({ from: "other", acqDate: "" }) }), bad({ acqDate: "2023-03-02", cost: conv, gift: giver() })], [1, 1, 0, 1]);
}
{
  // 1세대 1주택과 이월과세: 이월과세 없이도 고가주택 비과세면 비교하고(사전-2025-법규재산-1006), 이월과세를 해야만 요건이 차면 하지 않는다(②2호)
  const h = (acqDate: string, p: Partial<LtcgInput> = {}, g: Partial<Gift> = {}) => one({ acqDate, salePrice: 1_850_000_000, cost: { kind: "actual", amount: 1_400_000_000 }, gift: giver(g), oneFacts: { adjusted: false }, ...p });
  const a = h("2022-09-06");
  eq([a.carry?.applied, a.high?.gain, a.one?.hold], [true, 614_864_864, 16]);
  const b = h("2025-01-02");
  eq([b.carry, b.one?.ok, b.high, b.rateLabel], [null, false, null, "보유 2년 미만 60%"]);
  // 12억원 이하도 따로 사는 부모에게 받아 2년이 안 되면 과세, 2년이 지나면 비과세
  eq([h("2025-01-02", { salePrice: 1_200_000_000 }).exempt, h("2022-09-06", { salePrice: 1_200_000_000 }).exempt], [false, true]);
  // 같은 세대에게 받으면 기간을 더해 비과세
  eq(h("2025-01-02", { salePrice: 1_200_000_000, oneFacts: { adjusted: false, family: { acqDate: "2010-01-01" } } }).exempt, true);
  // 이혼한 배우자(같은 세대 아님): ②2호를 쓰지 않고 세액으로 비교해, 이월과세(비과세 0원)가 적으므로 적용하지 않는다
  const c = h("2025-01-02", { salePrice: 1_500_000_000 }, { from: "spouse" });
  eq([c.carry?.applied, c.one?.ok], [false, false]);
}
eq([valuationPeriod("inherit", "2024-08-31"), valuationPeriod("gift", "2019-02-12"), valuationPeriod("gift", "2019-02-11"), valuationPeriod("gift", "2018-03-31")], [{ from: "2024-02-29", to: "2025-02-28" }, { from: "2018-08-12", to: "2019-05-12" }, { from: "2018-11-11", to: "2019-05-11" }, null]);

// ── 날짜에 맞는 공시가격(시행령 제164조③) ──
{
  const apt = stdRows("apt", [{ year: 2026, date: "2026-04-30", price: 30 }, { year: 2024, date: "2024-04-30", price: 10 }, { year: 2025, date: "2025-04-30", price: 20 }, { year: 2023, date: "2023-04-28", price: null }]);
  const at = (rows: typeof apt, d: string) => { const r = stdAt(rows, d); return r === null ? null : "before" in r ? `전 ${r.before.y}` : [r.row.p, r.maybe?.p ?? 0, r.stale]; };
  eq([at(apt, "2025-04-29"), at(apt, "2025-04-30"), at(apt, "2026-12-22"), at(apt, "2027-08-01"), at(apt, "2024-04-29"), at([], "2025-01-01"), at(apt, "")], [[10, 0, false], [20, 0, false], [30, 0, false], [30, 0, true], "전 2024", null, null]);
  const house = stdRows("house", [{ year: 2024, price: 10 }, { year: 2025, price: 20 }]);
  eq([at(house, "2025-03-30"), at(house, "2025-04-10"), at(house, "2025-05-10"), at(house, "2025-06-01")], [[10, 0, false], [10, 20, false], [20, 10, false], [20, 0, false]]);
}
eq([stdBeforeFirst(300_000_000, 100_000_000, 150_000_001), stdBeforeFirst(300_000_000, 0, 1)], [199_999_998, null]);

// ── 받지 않는 입력 ──
eq([bad({ asset: "house", saleDate: "2028-01-01", residences: [{ from: "", to: null }] }), bad({ asset: "house", saleDate: "2028-01-01", residences: [{ from: "2020-01-02", to: "2020-01-01" }] }), bad({ inheritAcq: "2016-03-03" }), bad({ inheritAcq: "2010-01-01", cost: conv })], [1, 1, 1, 1]);
eq([bad({}), bad({ saleDate: "2016-12-31" }) > 0, bad({ saleDate: "2100-01-01" }), bad({ acqDate: "1984-12-31" }), bad({ acqDate: "2025-02-30" }), bad({ acqDate: "2026-07-01" })], [0, true, 1, 1, 1, 1]);
eq([bad({ share: { num: 3, den: 2 } }), bad({ salePrice: 0 }), bad({ cost: { kind: "converted", stdAcq: 1, stdSale: 0 } }), bad({ capex: -1 }), bad({ salePrice: 1.5 })], [1, 1, 1, 1, 1]);
assert.throws(() => run({ salePrice: 0 }));

if (process.argv.includes("--json")) {
  // 독립 구현 대조용: 표준입력의 입력 배열을 계산해 내보낸다
  const { readFileSync } = await import("node:fs");
  const list = JSON.parse(readFileSync(0, "utf8")) as LtcgInput[];
  console.log(JSON.stringify(list.map((x) => { const r = calcLtcg(x); return [r.gain, r.ltd, r.taxBase, r.tax, r.localTax, r.penalty, r.localPenalty, r.total]; })));
} else console.log(`양도세 엔진 1단계 점검 통과: ${n}건 (공개 정답 7건 포함, 사용자 사례 0건)`);
