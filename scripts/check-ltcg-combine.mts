/**
 * 같은 해 양도 합산 점검: npm run ltcg:check 에 이어서 돈다.
 * [공개 정답] 국세청 집행기준 102-167의2-3, 103-0-3, 103-0-4 의 사례(소득금액·과세표준까지 적혀 있음).
 * [조문 대조] 조문을 그대로 옮겨 손으로 푼 것. 같은 해 여러 건을 신고한 사용자 사례는 아직 없다.
 */
import assert from "node:assert/strict";
import { calcLtcg, type LtcgInput } from "../src/lib/calc/ltcg.ts";
import { calcCombined, validateCombine, type CombineItem } from "../src/lib/calc/ltcgCombine.ts";

if (process.argv.includes("--json")) {
  const { readFileSync, writeSync } = await import("node:fs");
  const list = JSON.parse(readFileSync(0, "utf8")) as CombineItem[][];
  const out = Buffer.from(JSON.stringify(list.map((x) => { const r = calcCombined(x); return [r.income, r.taxBase, r.tax, r.localTax, r.reduced, r.ruralTax, r.localReduced, r.total, r.whole, r.byRate, r.apart]; })));
  for (let at = 0; at < out.length; ) at += writeSync(1, out, at);
  process.exit(0);
}

let n = 0;
const eq = (a: unknown, b: unknown, m?: string) => {
  n++;
  assert.deepEqual(a, b, m);
};
const M = 1_000_000;
/** 손으로 푼 식의 소수 오차를 없앤다(원 단위) */
const R = (x: number) => Math.round(x);
let seq = 0;
/** 양도차익이 gain 인 자산. 기본은 2년 넘고 3년 안 된 상가(기본세율, 공제 없음) */
const item = (gain: number, saleDate = "2026-06-30", p: Partial<LtcgInput> = {}, paid = 0): CombineItem => ({
  id: String(++seq), paid,
  input: {
    asset: "building", acqDate: `${Number(saleDate.slice(0, 4)) - 2}-01-02`, saleDate, salePrice: 1000 * M, cost: { kind: "actual", amount: 1000 * M - gain },
    capex: 0, sellingCost: 0, depreciation: 0, share: { num: 1, den: 1 }, unregistered: false, basicUsed: 0, ...p,
  },
});
const short = (asset: "land" | "house", under: 1 | 2) => (gain: number, sale = "2026-06-30") => item(gain, sale, { asset, acqDate: under === 1 ? `${sale.slice(0, 4)}-01-02` : `${Number(sale.slice(0, 4)) - 1}-01-02` });
const [land50, land40, house70, house60] = [short("land", 1), short("land", 2), short("house", 1), short("house", 2)];
const exemptHome = (sale = "2026-06-30") => item(0, sale, { asset: "house", salePrice: 500 * M, cost: { kind: "actual", amount: 200 * M }, oneHouse: true, oneFacts: { adjusted: false }, acqDate: "2010-01-01" });
const nonBiz = { nonBiz: { mode: "all" as const }, asset: "land" as const };

// ── [공개 정답] ──
{
  // 집행기준 102-167의2-3: 누진 100, 40% 200·△400, 50% 500·△100, 70% 300 → 75, 0, 300, 225, 합계 600
  const list = [item(100 * M), land40(200 * M), land40(-400 * M), land50(500 * M), land50(-100 * M), house70(300 * M)];
  const r = calcCombined(list);
  const after = (k: number[]) => k.reduce((s, x) => s + r.rows.find((q) => q.id === list[x].id)!.after, 0) / M;
  eq([after([0]), after([1, 2]), after([3, 4]), after([5]), r.income / M, r.offset / M, r.lost], [75, 0, 300, 225, 600, 500, 0]);
}
{
  // 집행기준 103-0-3: 과세소득 200만, 감면소득 800만 → 과세표준 750만은 모두 감면소득
  const std = { acquired: 100, rentStart: 0, rentEnd: 180, sale: 200 };
  const r = calcCombined([item(10 * M, "2026-06-30", { asset: "house", rental: { kind: "975", rate: 100, std } }), exemptHome()]);
  eq([r.taxBase, r.tax, r.reduced], [7_500_000, 450_000, 450_000]);
}
// 집행기준 103-0-4: 토지·건물 5,000만 → 과세표준 4,750만
eq(calcCombined([item(50 * M), exemptHome()]).taxBase, 47_500_000);

// ── [조문 대조] ──
// 기획 문서의 예: 기본세율 1억씩 → 1억 9,750만 × 38% − 1,994만 = 5,511만
{
  const r = calcCombined([item(100 * M), item(100 * M, "2026-09-30")]);
  eq([r.tax, r.localTax, r.total, r.groups.length], [55_110_000, 5_511_000, 60_621_000, 1]);
  eq(r.rows.map((x) => x.basic), [2_500_000, 0]);
}
// 같은 제3호, 세율 50%·70%: 합쳐서 70%면 1억 3,825만, 토지를 먼저 팔고 따로 하면 1억 1,875만(지방소득세 10% 더함). 제104조⑤2호 단서
{
  const r = calcCombined([land50(100 * M, "2026-03-31"), house70(100 * M, "2026-06-30")]);
  eq([r.tax, r.picked, r.total, r.apart, r.groups.length, r.groups[0].ids.length], [138_250_000, "byRate", 152_075_000, 130_625_000, 1, 2]);
}
// 같은 제2호 40%·60%도 같다. 호가 다르면(50%·60%) 합치지 않는다
eq(calcCombined([land40(100 * M), house60(100 * M, "2026-08-31")]).total, R(197_500_000 * 0.6 * 1.1));
eq(calcCombined([land50(100 * M), house60(100 * M, "2026-08-31")]).apart, null);
// 먼저 판 자산부터: 토지 50%가 먼저면 토지에서
eq(calcCombined([house60(100 * M, "2026-08-31"), land50(100 * M, "2026-07-31")]).tax, R(97_500_000 * 0.5 + 60 * M));
// 합치는 규정의 시행: 소득세 2019.1.1.(법률 제16104호), 지방소득세 2020.1.1.(제16855호). 당시 1년 미만은 토지 50%·주택 40%
for (const [year, tax, localTax, apart] of [[2018, 88_750_000, 8_875_000, null], [2019, 98_750_000, 8_875_000, 97_625_000], [2020, 98_750_000, 9_875_000, 97_625_000]] as const) {
  const r = calcCombined([land50(100 * M, `${year}-03-31`), house70(100 * M, `${year}-06-30`)]);
  eq([r.tax, r.localTax, r.apart], [tax, localTax, apart]);
}
// 다주택 중과: 2021.6.1. 전후로 같은 호의 가산율이 10%p·20%p로 갈리면 합쳐서 20%p
const second = (saleDate: string, acqDate: string) => item(100 * M, saleDate, { asset: "house", acqDate, multi: { adjusted: true, home: { local: false, price: 500 * M }, others: [{ kind: "house", local: false, acquired: "2008-01-01" }] } } as Partial<LtcgInput>);
{
  const r = calcCombined([second("2021-03-31", "2019-01-02"), second("2021-08-31", "2019-01-02")]);
  eq([r.tax, r.apart], [R(197_500_000 * 0.58 - 19_400_000), R((97_500_000 * 0.45 - 14_900_000 + 100 * M * 0.55 - 14_900_000) * 1.1)]);
}
// 가산율이 같아도 호가 다르면 세액은 따로: 2주택 10%p(제7항 제1호)와 비사업용 토지 10%p(제1항 제8호)
{
  const r = calcCombined([second("2021-03-31", "2019-01-02"), item(100 * M, "2021-04-30", { ...nonBiz, acqDate: "2019-01-02" })]);
  eq([r.byRate, r.groups.length], [R(97_500_000 * 0.45 - 14_900_000 + 100 * M * 0.45 - 14_900_000), 2]);
}
// 율이 같은 40%라도 주택 1년 미만은 제3호, 상가 2년 미만은 제2호(2021.5.31.까지). 토지 50%(제3호)와는 주택만 합친다
{
  const shop40 = item(100 * M, "2020-02-28", { acqDate: "2018-06-01" });
  const r = calcCombined([shop40, house70(100 * M, "2020-03-31"), land50(100 * M, "2020-04-30")]);
  eq(r.tax, R(97_500_000 * 0.4 + 200 * M * 0.5));
}
// 2026.5.10.~12.31. 중과 주택을 2027년에 확정신고하면 국세만 5%p(법률 제22151호 부칙 제14조②)
{
  const r = calcCombined([item(100 * M, "2026-05-31"), second("2026-06-30", "2023-01-02")]);
  eq([r.tax, r.total, r.filed2027], [58_245_000, R(58_245_000 * 1.1), 55_110_000 + 5_824_500]);
}
// 먼저 판 자산이 손실이면 다음 자산에서, 소득이 250만원보다 작으면 나머지는 다음 자산에서
eq(calcCombined([item(-10 * M, "2026-01-31"), item(100 * M)]).taxBase, 87_500_000);
eq(calcCombined([land50(1 * M, "2026-01-31"), item(100 * M)]).rows.map((x) => x.basic), [1 * M, 1_500_000]);
// 사업용 5억 + 비사업용 5억(사전-2016-법령해석재산-0025의 비교 대상): ② 각각 ① 합쳐 기본세율 가운데 큰 것
{
  const r = calcCombined([item(500 * M, "2026-01-31", { salePrice: 2000 * M, cost: { kind: "actual", amount: 1500 * M } }), item(500 * M, "2026-06-30", nonBiz)]);
  const a = R(497_500_000 * 0.4 - 25_940_000), b = R(500 * M * 0.5 - 25_940_000), w = R(997_500_000 * 0.42 - 35_940_000);
  eq([r.byRate, r.whole, r.tax, r.picked], [a + b, w, Math.max(a + b, w), a + b >= w ? "byRate" : "whole"]);
  // 지방소득세도 따로 비교
  eq(r.localTax, Math.max(a + b, w) / 10);
}
// 비사업용 두 필지는 제8호로 합산
eq(calcCombined([item(100 * M, "2026-01-31", nonBiz), item(100 * M, "2026-06-30", nonBiz)]).tax, R(197_500_000 * 0.48 - 19_940_000));
// 2년 미만 비사업용이 제8호 세율로 과세되면 다른 비사업용과 제8호로 합산(각 호별 합산)
{
  const big = item(3000 * M, "2026-01-31", { ...nonBiz, acqDate: "2025-06-01", salePrice: 4000 * M, cost: { kind: "actual", amount: 1000 * M } });
  const r = calcCombined([big, item(100 * M, "2026-06-30", nonBiz)]);
  eq([r.groups.length, r.tax], [1, R(3_097_500_000 * 0.55 - 65_940_000)]);
}
// 손실이 소득보다 크면 세액 0, 남은 손실은 없어짐
{
  const r = calcCombined([item(-100 * M), item(30 * M)]);
  eq([r.income, r.basic, r.tax, r.offset, r.lost], [0, 0, 0, 30 * M, 70 * M]);
  eq(calcCombined([item(-1 * M), item(-2 * M)]).total, 0);
}
// 비과세 주택의 손실은 빼지 않고, 고가주택 손실은 과세 비율만큼: 15억에 판 집의 손실 1억 × 3/15 = 2천만
eq(calcCombined([item(100 * M), item(-300 * M, "2026-07-31", { asset: "house", oneHouse: true, oneFacts: { adjusted: false }, acqDate: "2010-01-01" })]).income, 100 * M);
eq(calcCombined([item(100 * M), item(0, "2026-07-31", { asset: "house", oneHouse: true, oneFacts: { adjusted: false }, acqDate: "2010-01-01", salePrice: 1500 * M, cost: { kind: "actual", amount: 1600 * M } })]).income, 80 * M);
// 미등기 소득에서는 기본공제를 빼지 않는다. 등기 자산에서만
{
  const u = item(100 * M, "2026-01-31", { unregistered: true });
  eq(calcCombined([u, item(100 * M)]).rows.map((x) => x.basic), [0, 2_500_000]);
  eq(calcCombined([u, item(100 * M)]).tax, R(70 * M + 97_500_000 * 0.35 - 15_440_000));
}
// 한 건 계산에 넣은 '이미 쓴 기본공제'는 합산에서 무시
eq(calcCombined([item(100 * M, "2026-06-30", { basicUsed: 2_500_000 }), item(100 * M)]).taxBase, 197_500_000);
// 감면: 감면 외 소득에서 기본공제를 먼저 빼므로 감면소득 전부가 감면(제90조①, 제103조②)
{
  const std = { acquired: 100, rentStart: 0, rentEnd: 200, sale: 200 };
  const r = calcCombined([item(100 * M, "2026-01-31", { asset: "house", rental: { kind: "975", rate: 100, std } }), item(100 * M)]);
  eq([r.tax, r.reduced, r.ruralTax], [55_110_000, Math.floor((55_110_000 * 100) / 197.5), Math.floor(Math.floor((55_110_000 * 100) / 197.5) * 0.2)]);
  // 손실 5천만은 감면소득과 다른 소득에 비례해 뺀다(시행령 제167조의2②)
  const q = calcCombined([item(100 * M, "2026-01-31", { asset: "house", rental: { kind: "975", rate: 100, std } }), item(100 * M), item(-50 * M)]);
  eq([q.income, q.reduced], [150 * M, Math.floor((q.tax * 75) / 147.5)]);
}
// 2027년: 장기거주주택 2,500만원 가운데 250만원 넘는 2,250만원은 그 집에서만(제103조①단서)
{
  const home = item(0, "2027-06-30", { asset: "house", oneHouse: true, oneFacts: { adjusted: false }, acqDate: "2010-01-01", residences: [{ from: "2010-01-01", to: null }], salePrice: 2000 * M, cost: { kind: "actual", amount: 1000 * M } });
  const r = calcCombined([home, item(100 * M, "2027-03-31")]);
  eq(r.rows.map((x) => x.basic), [2_500_000, 22_500_000]);
  // 그 집의 과세소득은 10억 × 8/20 × (1 − 80%) = 8천만
  eq(r.income, 180 * M);
  const b = calcCombined([home, item(100 * M, "2027-09-30")]);
  eq(b.rows.map((x) => x.basic), [25 * M, 0]);
}
// 2028년: 주택 공제 한도 20억은 한 사람 한 해 합계(제95조⑤1호). 지분 1/2인 집의 한도는 10억(2호)
{
  const old = { asset: "house" as const, acqDate: "2000-01-01", residences: [{ from: "2000-01-01", to: null }], salePrice: 10_000 * M, cost: { kind: "actual" as const, amount: 0 } };
  const r = calcCombined([item(0, "2028-01-31", old), item(0, "2028-06-30", old)]);
  eq(r.rows.map((x) => x.r.ltd), [2000 * M, 0]);
  const h = calcCombined([item(0, "2028-01-31", { ...old, share: { num: 1, den: 2 } }), item(0, "2028-06-30", old)]);
  eq(h.rows.map((x) => x.r.ltd), [1000 * M, 1000 * M]);
  // 땅은 한도와 상관없음
  eq(calcCombined([item(0, "2028-01-31", old), item(0, "2028-06-30", { ...old, asset: "land" })]).rows[1].r.ltd, 3000 * M);
}
// 이미 낸 세금: 제111조③. 더 냈으면 음수(돌려받음)
eq(calcCombined([item(100 * M, "2026-01-31", {}, 18_685_000), item(100 * M, "2026-06-30", {}, 19_560_000)]).due, 55_110_000 - 38_245_000);
eq(calcCombined([item(100 * M, "2026-01-31", {}, 18_685_000), item(-100 * M)]).due, -18_685_000);
// 신축 가산세는 산출세액이 없어도 더한다(제114조의2②)
{
  const nb = item(0, "2026-06-30", { acqDate: "2024-01-02", cost: { kind: "converted", stdAcq: 100, stdSale: 200 }, newBuilding: { kind: "new", date: "2024-01-02", value: 200 * M } });
  const r = calcCombined([nb, item(-900 * M, "2026-03-31")]);
  eq([r.tax, r.penalty, r.localPenalty, r.total], [0, 10 * M, 1 * M, 11 * M]);
}
// 이월과세를 건별로는 안 하지만 합산하면 세액이 더 커지는지 따로 알린다. 손실이 끼지 않으면 뒤집히지 않는다
{
  const gift = { from: "lineal" as const, dead: false, taken: false, acqDate: "2010-01-01", cost: { kind: "actual" as const, amount: 900 * M }, capex: 0, tax: 0 };
  const g = item(0, "2026-06-30", { asset: "land", acqDate: "2026-01-02", cost: { kind: "actual", amount: 990 * M }, gift });
  const alone = calcLtcg(g.input);
  eq(alone.carry!.applied, true);
  eq(calcCombined([g, item(1000 * M, "2026-03-31", { salePrice: 2000 * M })]).carry, []);
}
// 묶을 수 없는 경우
eq([validateCombine([item(1)]).length, validateCombine([item(1), item(1, "2025-06-30")]).length, validateCombine([item(1), item(1)]).length], [1, 1, 0]);

// ── 같은 날 판 자산의 세율 묶음이 여섯 이상이어도 기본공제를 유리한 순서로 ──
{
  const r = calcCombined([{"id": "0", "paid": 0, "input": {"asset": "house", "acqDate": "2009-11-16", "saleDate": "2029-07-22", "salePrice": 795943725, "cost": {"kind": "actual", "amount": 525512943}, "capex": 0, "sellingCost": 15821307, "depreciation": 0, "share": {"num": 3, "den": 3}, "unregistered": false, "basicUsed": 0, "split": {"saleStd": {"land": 639127280, "building": 366237140}, "land": {"acqDate": "2027-10-30", "cost": {"kind": "actual", "amount": 176025071}, "capex": 0}}, "multi": {"adjusted": true, "home": {"local": false, "price": 500000000}, "others": [{"kind": "house", "local": false, "acquired": "2028-02-09"}]}}}, {"id": "1", "paid": 0, "input": {"asset": "house", "acqDate": "2027-12-13", "saleDate": "2029-07-22", "salePrice": 1512341073, "cost": {"kind": "actual", "amount": 540611911}, "capex": 180346730, "sellingCost": 5870644, "depreciation": 0, "share": {"num": 1, "den": 1}, "unregistered": false, "basicUsed": 0, "split": {"saleStd": {"land": 856125467, "building": 747765750}, "landPrice": 765676716, "land": {"acqDate": "2029-05-28", "cost": {"kind": "converted", "stdAcq": 1005756018, "stdSale": 856125467}, "capex": 117606498}, "excess": {"total": 328, "footprint": 229, "times": 10}}}}, {"id": "2", "paid": 0, "input": {"asset": "building", "acqDate": "2029-03-04", "saleDate": "2029-07-22", "salePrice": 308592525, "cost": {"kind": "actual", "amount": 88898122}, "capex": 0, "sellingCost": 2464380, "depreciation": 0, "share": {"num": 2, "den": 3}, "unregistered": false, "basicUsed": 0, "split": {"saleStd": {"land": 55885414, "building": 67910185}, "acqStd": {"land": 210143152, "building": 5132845}}}}, {"id": "3", "paid": 0, "input": {"asset": "house", "acqDate": "2027-07-21", "saleDate": "2029-07-22", "salePrice": 5008731208, "cost": {"kind": "converted", "stdAcq": 1056287599, "stdSale": 1522673551}, "capex": 0, "sellingCost": 97376066, "depreciation": 0, "share": {"num": 1, "den": 1}, "unregistered": false, "basicUsed": 0, "split": {"saleStd": {"land": 548784917, "building": 342244449}, "landPrice": 3537188595, "land": {"acqDate": "2028-07-24", "cost": {"kind": "converted", "stdAcq": 435898707, "stdSale": 548784917}, "capex": 0}, "excess": {"total": 406, "footprint": 31, "times": 7}}}}] as unknown as CombineItem[]);
  eq([r.tax, r.localTax], [679_016_930, 73_821_954]);
}

// ── 한 건 계산과 같은지: 전부 비과세되는 집과 묶으면 한 건 계산 그대로여야 한다 ──
{
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  let x = 20261223;
  const rand = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  let same = 0;
  for (let k = 0; k < 4000; k++) {
    const y = 2017 + Math.floor(rand() * 14);
    const asset = pick(["land", "building", "house"] as const);
    const acq = `${y - pick([0, 1, 2, 5, 11, 17])}-0${1 + Math.floor(rand() * 5)}-1${Math.floor(rand() * 9)}`;
    const price = Math.floor(rand() * 3000 * M) + 1;
    const input: LtcgInput = {
      ...item(0).input, asset, acqDate: acq, saleDate: `${y}-06-30`, salePrice: price, cost: { kind: "actual", amount: Math.floor(price * rand() * 1.2) }, unregistered: rand() < 0.05,
      ...(asset === "land" && rand() < 0.5 && { nonBiz: { mode: "all" as const, ...(rand() < 0.5 && { area: { total: 300, non: 100 } }) } }),
      ...(asset === "house" && { oneHouse: rand() < 0.4, oneFacts: { adjusted: false }, residences: [{ from: acq, to: null }] }),
      ...(asset === "house" && rand() < 0.3 && { rental: { kind: "975" as const, rate: 100, std: { acquired: 100, rentStart: 0, rentEnd: 100 + Math.floor(rand() * 100), sale: 200 } } }),
      share: { num: 1, den: 1 + Math.floor(rand() * 2) },
    };
    const one = calcLtcg(input);
    const r = calcCombined([{ id: "a", input, paid: 0 }, exemptHome(`${y}-05-01`)]);
    assert.deepEqual([r.taxBase, r.tax, r.reduced, r.ruralTax, r.penalty], [one.taxBase, one.tax, one.rental?.reduced ?? 0, one.rental?.ruralTax ?? 0, one.penalty], JSON.stringify(input));
    assert.ok(Math.abs(r.total - one.total) <= 1, JSON.stringify([r.total, one.total, input]));
    same++;
  }
  n++;
  eq(same, 4000);
}
console.log(`같은 해 합산 점검 통과: ${n}건 (집행기준 사례 3건, 한 건 계산과 4,000건 일치 포함, 사용자 사례 0건)`);
