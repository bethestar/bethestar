/** 상장주식 평가 점검(npm run stock:check): 평가기간·기간 줄이기·평균·할증·응답 읽기·붙여넣기.
 *  날짜 정답은 집행기준·국세청 회신·대법원 판결의 예시이고, 종가는 계산 확인용으로 만든 숫자다(사용자 제공 정답 사례 아님). */
import assert from "node:assert/strict";
import { addDays, isWeekend } from "../src/lib/calc/fx.ts";
import { baseDay, blankItem, cutWindow, evaluateStock, fullWindow, parseApi, parseStockPaste, perShare, searchHits, toHits, toPriceRows, type PriceRow, type StockEvent, type StockItem, type StockSeries } from "../src/lib/calc/listedStock.ts";

let n = 0;
const eq = (a: unknown, b: unknown) => {
  assert.deepEqual(a, b);
  n++;
};
const span = (b: string, ev: StockEvent[] = []) => {
  const p = cutWindow(b, ev);
  return [p.from, p.to];
};

// 1. 평가기간: 공개 예시 4건
eq(span("2024-09-01"), ["2024-07-02", "2024-10-31"]); // 집행기준 63-52의2-2
eq(span("2001-12-28"), ["2001-10-29", "2002-02-27"]); // 서일46014-10598
eq(span("2004-12-31")[0], "2004-11-01"); // 대법원 2013두23058 구주의 시작일
eq(span("2005-03-15")[1], "2005-05-14"); // 같은 판결 신주의 끝날(5.14. 토요일이라 5.13.까지의 종가)
// 월말: 해당일이 없으면 말일, 다른 셈법은 altTo
eq(fullWindow("2024-12-31"), { from: "2024-11-01", to: "2025-02-28", altTo: "2025-02-27" });
eq(fullWindow("2023-12-31"), { from: "2023-11-01", to: "2024-02-29", altTo: "2024-02-28" });
eq(fullWindow("2024-07-31"), { from: "2024-06-01", to: "2024-09-30", altTo: "2024-09-29" });
eq(fullWindow("2024-08-31"), { from: "2024-07-01", to: "2024-10-30" });
eq(fullWindow("2024-04-30"), { from: "2024-03-01", to: "2024-06-29" });

// 2. 기간 줄이기
const R = (date: string): StockEvent => ({ kind: "rights", date });
eq(span("2004-12-31", [R("2005-02-07")]), ["2004-11-01", "2005-02-06"]); // 대법원 2013두23058: 이후 권리락은 전날까지
eq(span("2005-03-15", [R("2005-02-07")]), ["2005-02-07", "2005-05-14"]); // 이전 권리락은 권리락일부터
eq(span("2011-10-07", [R("2011-10-07")]), ["2011-10-07", "2011-12-06"]); // 재산세과-23: 기준일이 권리락일
eq(span("2002-02-05", [{ kind: "split", date: "2002-01-25" }]), ["2002-01-25", "2002-04-04"]); // 서일46014-10382 갑설: 액면분할 뒤 거래개시일부터
eq(span("2005-08-01", [{ kind: "third", date: "2005-06-09" }, { kind: "split", date: "2005-08-03" }]), ["2005-06-10", "2005-08-02"]); // 수원지법 2012구합3324
eq(span("2024-09-02", [{ kind: "merger", date: "2024-08-01" }]), ["2024-08-02", "2024-11-01"]);
eq(span("2024-09-02", [R("2024-07-10"), R("2024-08-20"), R("2024-10-10"), R("2024-09-20")]), ["2024-08-20", "2024-09-19"]); // 가장 가까운 날
eq([cutWindow("2024-09-02", [R("2024-01-10")]).outside, span("2024-09-02", [R("2024-01-10"), R("")])], [1, ["2024-07-03", "2024-11-01"]]);
eq(cutWindow("2024-12-31", [R("2025-01-10")]).altTo, undefined);

// 3. 기준일: 증시가 열린 날 집합으로 판정
const holidays = new Set(["2023-12-25", "2023-12-29", "2024-01-01", "2024-02-09", "2024-02-12", "2024-03-01", "2024-05-01", "2024-05-06", "2024-05-15"]);
const weekdays = (from: string, to: string, skip: ReadonlySet<string> = holidays) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (!isWeekend(d) && !skip.has(d)) out.push(d);
  return out;
};
const open = weekdays("2023-10-02", "2024-06-28");
const B = (d: string, set: ReadonlySet<string> = new Set(open)) => {
  const x = baseDay(d, set);
  return [x.base, x.moved, x.closing ?? ""];
};
eq(B("2024-03-05"), ["2024-03-05", false, ""]);
eq(B("2024-03-03"), ["2024-02-29", true, ""]); // 일요일 → 토 → 3·1절 → 2.29.
eq(B("2024-02-12"), ["2024-02-08", true, ""]); // 설 연휴
eq(B("2024-05-01"), ["2024-04-30", true, "2024-05-01"]); // 2025년까지 노동절은 공휴일이 아니지만 홈택스처럼 직전 거래일로
eq(B("2023-12-31"), ["2023-12-28", true, "2023-12-29"]); // 일요일 → 연말 휴장일(금) → 직전 거래일
eq(B("2026-05-01", new Set(["2026-04-30"])), ["2026-04-30", true, ""]); // 2026년부터 공휴일
// 홈택스 "상속·증여재산 평가하기" 2026-12-24 조회와 금액이 맞은 6개 기준일의 평가기간(19건)
const HT: [string, string[], string, string, string][] = [
  ["2025-10-06", ["2025-10-02"], "2025-10-02", "2025-08-03", "2025-12-01"],
  ["2026-04-30", ["2026-04-30"], "2026-04-30", "2026-03-01", "2026-06-29"],
  ["2025-07-31", ["2025-07-31"], "2025-07-31", "2025-06-01", "2025-09-30"],
  ["2026-01-10", ["2026-01-09"], "2026-01-09", "2025-11-10", "2026-03-08"],
  ["2025-12-31", ["2025-12-30"], "2025-12-30", "2025-10-31", "2026-02-28"],
  ["2025-05-01", ["2025-04-30"], "2025-04-30", "2025-03-01", "2025-06-29"],
];
for (const [d, days, b, from, to] of HT) eq([B(d, new Set(days))[0], ...span(b)], [b, from, to]);

// 4. 평가액: 시안의 예시와 다른 식(BigInt 아닌 분수)으로 무작위 대조
let seed = 20261224;
const rnd = (m: number) => (seed = (seed * 48271) % 2147483647) % m;
const series = (rows: PriceRow[], days = rows.map((r) => r[0]), market = "KOSPI", asOf = "2024-07-01"): StockSeries => ({ code: "000000", name: "예시", market, rows, days, asOf });
const make = (): PriceRow[] => {
  let c = 10_000 + rnd(9_000) * 10; // 5로 나눠도 정수
  return open.map((d) => {
    const v = rnd(400) * 10 - 2000;
    c = Math.max(1000, c + v);
    return [d, c, v, 1 + rnd(9999)] as PriceRow;
  });
};
const item = (p: Partial<StockItem>): StockItem => ({ ...blankItem(1), code: "000000", ...p });
for (let i = 0; i < 2000; i++) {
  const rows = make();
  const date = open[60 + rnd(60)];
  const qty = 1 + rnd(500_000);
  const major = rnd(2) === 1;
  const r = evaluateStock(date, item({ qty: String(qty), major }), series(rows));
  assert.ok(r.ok);
  // 독립 검산: 날짜를 하루씩 세어 더하고, 몫과 나머지로 나눈다
  const p = fullWindow(date);
  let [sum, cnt] = [0, 0];
  const byDay = new Map(rows.map((x) => [x[0], x[1]]));
  for (let d = p.from; d <= p.to; d = addDays(d, 1)) if (byDay.has(d)) [sum, cnt] = [sum + byDay.get(d)!, cnt + 1];
  assert.deepEqual([r.avg.sum, r.avg.n], [sum, cnt]);
  const mean = (sum - (sum % cnt)) / cnt; // 홈택스: 원 미만을 버린 뒤 주식 수를 곱한다
  const unit = major ? (mean * 6 - ((mean * 6) % 5)) / 5 : mean;
  assert.deepEqual([r.avg.unit, r.avg.value], [BigInt(unit), BigInt(unit) * BigInt(qty)]);
}
n++;
const base = make();
const E = (d: string, p: Partial<StockItem>, s = series(base)) => evaluateStock(d, item({ qty: "10", ...p }), s);
const ok = (r: ReturnType<typeof E>) => {
  assert.ok(r.ok);
  return r;
};
eq([ok(E("2024-03-05", { major: true })).premium, ok(E("2024-03-05", { major: true, exempt: "9" })).premium, ok(E("2024-03-05", { exempt: "9" })).premium], [20, 0, 0]);
eq([perShare({ sum: 4523200, n: 79 }), perShare({ sum: 5, n: 100 }), perShare({ sum: 1999, n: 1000 })], ["57,255.69", "0.05", "1.99"]);
// 홈택스 화면의 삼성전자 2025.5.1. 1,500주 = 56,869 × 1,500. 평균 56,869.5원이 되게 만든 종가다
const ht = evaluateStock("2024-03-05", item({ qty: "1500" }), series([["2024-03-05", 56_869, 0, 1], ["2024-03-06", 56_870, 1, 1]]));
assert.ok(ht.ok);
eq([ht.avg.unit, ht.avg.value], [BigInt(56_869), BigInt(85_303_500)]);
// 두 해석을 함께 내는 경우와 아닌 경우
eq(ok(E("2023-12-31", {})).alts.map((a) => [a.why, a.avg.from, a.avg.to]), [["closing", "2023-10-30", "2024-02-28"]]);
eq(ok(E("2024-03-05", {})).alts, []);
eq(ok(E("2024-03-05", { qty: "" })).avg.value, null);
// 끝날 전, 신규 상장, 거래 없는 날, 기준가가 바뀐 날
eq(ok(E("2024-05-20", {})).until, "2024-06-28");
// 끝날이 휴장일이면 마지막 종가가 끝날보다 앞이어도 확정(12/24 실제 자료에서 찾은 3건의 날짜, 종가는 만든 숫자)
const until = (date: string, last: string, asOf: string) => ok(E(date, {}, series([[date, 100, 0, 1], [last, 100, 0, 1]], undefined, "KOSPI", asOf))).until;
eq([until("2026-10-14", "2026-12-11", "2026-12-24"), until("2020-04-01", "2020-05-29", "2026-12-24"), until("2022-01-10", "2022-03-08", "2026-12-24")], [undefined, undefined, undefined]);
eq([until("2026-10-14", "2026-12-10", "2026-12-12"), until("2026-12-10", "2026-12-23", "2026-12-24"), until("2026-10-24", "2026-12-21", "2026-12-23")], ["2026-12-10", "2026-12-23", "2026-12-21"]);
eq(E("2024-07-03", {}).ok, false);
eq(ok(E("2024-06-30", {})).day.base, "2024-06-28");
const late = base.filter((r) => r[0] >= "2024-02-20");
eq([ok(E("2024-03-05", {}, series(late, open))).short, ok(E("2024-03-05", {})).short], [true, false]);
const halted = base.map((r): PriceRow => (r[0] === "2024-03-12" ? [r[0], r[1], r[2], 0] : r)).filter((r) => r[0] !== "2024-03-13");
eq(ok(E("2024-03-05", {}, series(halted, open))).idle, ["2024-03-12", "2024-03-13"]);
const ref = ok(E("2024-03-05", {})).jumps; // 만든 종가는 최저가에 걸린 날만 어긋난다
const split = base.map((r): PriceRow => (r[0] >= "2024-03-20" ? [r[0], r[1] / 5, r[0] === "2024-03-20" ? 0 : r[2] / 5, r[3]] : r));
eq(ok(E("2024-03-05", {}, series(split))).jumps.filter((d) => !ref.includes(d)), ["2024-03-20"]);
eq(ok(E("2024-03-05", { events: [{ kind: "split", date: "2024-03-20" }] }, series(split))).jumps.includes("2024-03-20"), false);
// 기준가가 바뀐 날이 하루뿐이면 그날을 권리락일로 넣은 결과를 함께 낸다
const once = base.map((r, i): PriceRow => (i ? [r[0], r[1], r[0] === "2024-03-20" ? r[1] : r[1] - base[i - 1][1], r[3]] : r));
const jumpAlt = ok(E("2024-03-05", {}, series(once)));
eq([jumpAlt.jumps, jumpAlt.alts.map((a) => a.why)], [["2024-03-20"], ["jump"]]);
eq(jumpAlt.alts[0].avg, ok(E("2024-03-05", { events: [R("2024-03-20")] }, series(once))).avg);
// 계산하지 않는 경우
eq([E("2024-03-05", {}, series(base, undefined, "KONEX")).ok, E("2024-03-05", {}, series([], open)).ok, E("2024-03-05", {}, series([], [])).ok, E("2024-03-05", { events: [R("2024-03-05"), { kind: "third", date: "2024-03-05" }] }).ok], [false, false, false, true]);
eq(E("2020-02-20", {}, series([["2020-02-20", 100, 0, 1]])).ok, false);

// 5. 응답 읽기: 빈 결과·한 건·오류
const row = { basDt: "20241220", srtnCd: "005930", itmsNm: "예시전자", mrktCtg: "KOSPI", clpr: "53000", vs: "-100", trqu: "24674774" };
const api = (items: unknown, code = "00") => ({ response: { header: { resultCode: code }, body: { totalCount: 1, items } } });
eq([parseApi(api({ item: [row] }))?.rows.length, parseApi(api({ item: row }))?.rows.length, parseApi(api(""))?.rows.length, parseApi(api("", "22")), parseApi(null)], [1, 1, 0, null, null]);
eq(toPriceRows([row]), [["2024-12-20", 53000, -100, 24674774]]);
eq([toPriceRows([{ ...row, clpr: "" }]), toPriceRows([{ ...row, clpr: "0" }]), toPriceRows([row, row])], [null, null, null]);
eq(toHits([row, { ...row, srtnCd: "A005935" }, { ...row, srtnCd: "" }]).map((h) => h.code), ["005930", "005935"]);
const H = ["예시전자우", "한예시전자", "예시전자", "다른회사"].map((name, i) => ({ code: `00000${i}`, name, market: "KOSPI" }));
eq([searchHits(H, "예시 전자").map((h) => h.name), searchHits(H, "000003").map((h) => h.name), searchHits(H, " ")], [["예시전자", "예시전자우", "한예시전자"], ["다른회사"], []]);

// 6. 붙여넣기
const p = parseStockPaste("종목\t주식 수\t최대주주등\r\n예시전자\t12,000\t예\r\n5930\t800주\t\r\n\r\n가나\t0\t아니오\r\n가나\t10\t글쎄");
eq(p, { rows: [{ query: "예시전자", qty: "12000", major: true }, { query: "005930", qty: "800", major: false }], bad: [5, 6] });

console.log(`상장주식 평가 점검 통과: ${n}건(무작위 2,000건 대조 포함)`);
