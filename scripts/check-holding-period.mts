/**
 * 부동산 통합검색의 보유기간(첫날 산입) 점검: npm run hold:check
 * 근거: 재산46014-205(2002.12.18.), 국심1994경6005(1990.1.10. 취득 → 1년 만료 1991.1.9.)
 */
import assert from "node:assert/strict";
import { holdingPeriod, transferRateView } from "../src/lib/realty/transferRates.ts";

const cases: [string, string, number, number][] = [
  ["1990-01-10", "1991-01-08", 0, 11],
  ["1990-01-10", "1991-01-09", 1, 0],
  ["2020-03-02", "2022-02-28", 1, 11],
  ["2020-03-02", "2022-03-01", 2, 0],
  ["2020-03-01", "2022-02-28", 2, 0],
  ["2020-01-01", "2022-12-31", 3, 0],
  ["2020-02-29", "2023-02-27", 2, 11],
  ["2020-02-29", "2023-02-28", 3, 0],
  ["2020-02-29", "2024-02-28", 4, 0],
  ["2023-01-31", "2023-02-28", 0, 1],
  ["2023-01-31", "2023-03-30", 0, 2],
  ["2025-06-15", "2025-06-16", 0, 0],
];
for (const [a, s, y, m] of cases) assert.deepEqual(holdingPeriod(a, s), { years: y, months: m }, `${a} ~ ${s}`);
assert.equal(holdingPeriod("2025-06-15", "2025-06-15"), null);

// 만료일 당일 양도: 주택 단기세율(60%)이 붙지 않고, 3년째는 장기보유특별공제 6%
const at = (acq: string, sale: string) => transferRateView({ acq, sale, housing: true });
assert.match(at("2024-03-02", "2026-02-28")?.rate?.text ?? "", /^60%/);
assert.match(at("2024-03-02", "2026-03-01")?.rate?.text ?? "", /^기본세율/);
assert.equal(at("2023-03-02", "2026-02-28")?.ltdGeneral, 0);
assert.equal(at("2023-03-02", "2026-03-01")?.ltdGeneral, 6);
console.log(`보유기간 점검 통과: 기간 ${cases.length + 1}건, 세율·공제율 4건`);
