/** 외화 환산 점검(npm run fx:check): 환산·붙여넣기·API 응답 읽기. 환율 숫자는 계산 확인용 예시이며 실제 고시값이 아니다(명세 예시 1건 제외). */
import assert from "node:assert/strict";
import { FX_USES, addDays, cellText, commaNum, currencyCode, isWeekend, parseDate, parseEcos, parseEximRows, parsePaste, rateOf, defaultUnit, toKrw, typeNum } from "../src/lib/calc/fx.ts";

let n = 0;
const eq = (a: unknown, b: unknown) => {
  assert.deepEqual(a, b);
  n++;
};

// 환산: 원 미만 버림, 100단위 통화, 소수 오차 없음
eq(toKrw("12500.00", "1421.3", 1), BigInt(17766250));
eq(toKrw("12,500.55", "1,421.30", 1), BigInt(17767031)); // 17,767,031.715
eq(toKrw("100", "14.57", 1), BigInt(1457));
eq(toKrw("1000000", "912.35", 100), BigInt(9123500));
eq(toKrw("1", "912.35", 100), BigInt(9));
eq(toKrw("999999999999.99", "1421.35", 1), BigInt("1421349999999985"));
for (const bad of ["", "0", "-5", "abc", "1.2.3", "1e5"]) eq(toKrw(bad, "1400", 1), null);
eq(toKrw("1", "0", 1), null);
// 독립 검산: 정수로 만든 무작위 5,000건을 다른 식(몫·나머지)으로 대조
let seed = 20261223;
const rnd = (m: number) => (seed = (seed * 48271) % 2147483647) % m;
for (let i = 0; i < 5000; i++) {
  const cents = 1 + rnd(9_000_000);
  const r100 = 1 + rnd(300_000);
  const unit = rnd(2) ? 1 : 100;
  const denom = 10_000 * unit;
  const p = cents * r100; // 2.7e12 이하라 정확
  assert.equal(toKrw((cents / 100).toFixed(2), (r100 / 100).toFixed(2), unit), BigInt((p - (p % denom)) / denom));
}
n++;

// API 응답: 명세 예시(2018-01-02) USD는 두 값이 다르다. 서울외국환중개 값(1,071.4)을 읽어야 한다
const row = { result: 1, cur_unit: "USD", cur_nm: "미국 달러", deal_bas_r: "1,066.9", kftc_deal_bas_r: "1,071.4" };
eq(parseEximRows([row, { cur_unit: "JPY(100)", kftc_deal_bas_r: "949.11" }, { cur_unit: "KRW", kftc_deal_bas_r: "1" }]), { USD: { rate: "1071.4", unit: 1 }, JPY: { rate: "949.11", unit: 100 } });
eq(parseEximRows([{ CUR_UNIT: "EUR", KFTC_DEAL_BAS_R: "1,280.50" }]), { EUR: { rate: "1280.50", unit: 1 } });
for (const empty of [null, [], {}, [{ cur_unit: "USD", deal_bas_r: "1,066.9", kftc_deal_bas_r: "0" }], [{ cur_unit: "USD", deal_bas_r: "1,066.9" }]]) eq(parseEximRows(empty), null);

// 한국은행 ECOS 응답(2026-12-21 실제 값). 필요한 네 통화만 읽고, 다른 날짜·오류 응답은 쓰지 않는다
const ecos = (time: string) => ({ StatisticSearch: { row: [["0000001", "1340.9"], ["0000031", "40.49"], ["0000034", "20.9"], ["0000035", "5.15"], ["0000037", "14.53"]].map(([ITEM_CODE1, DATA_VALUE]) => ({ ITEM_CODE1, DATA_VALUE, TIME: time })) } });
eq(parseEcos(ecos("20261221"), "2026-12-21"), { TWD: { rate: "40.49", unit: 1, src: "bok" }, PHP: { rate: "20.9", unit: 1, src: "bok" }, VND: { rate: "5.15", unit: 100, src: "bok" }, INR: { rate: "14.53", unit: 1, src: "bok" } });
eq([parseEcos(ecos("20261218"), "2026-12-21"), parseEcos({ RESULT: { CODE: "INFO-200" } }, "2026-12-21"), parseEcos({ RESULT: { CODE: "INFO-100" } }, "2026-12-21"), parseEcos(null, "2026-12-21")], [null, null, undefined, undefined]);

// 위안: 2016년 전 자료는 CNY. 둘 다 있으면 CNH
eq([rateOf({ CNY: { rate: "179.1", unit: 1 } }, "CNH")?.rate, rateOf({ CNY: { rate: "1", unit: 1 }, CNH: { rate: "2", unit: 1 } }, "CNH")?.rate, rateOf({}, "USD")], ["179.1", "2", undefined]);
eq(["USD", "JPY", "IDR", "VND"].map(defaultUnit), [1, 100, 100, 100]);

// 날짜·통화 읽기
for (const d of ["2026-12-09", "2026.12.9", "2026. 12. 9.", "20261209", "2026/12/9", "2026년 12월 9일"]) eq(parseDate(d), "2026-12-09");
for (const d of ["2026-02-30", "12/9/2026", "46365", ""]) eq(parseDate(d), null);
eq([currencyCode("usd"), currencyCode("JPY(100)"), currencyCode("CNY"), currencyCode("엔화"), currencyCode("XYZ")], ["USD", "JPY", "CNH", "JPY", null]);
eq([isWeekend("2026-12-19"), isWeekend("2026-12-20"), isWeekend("2026-12-21"), addDays("2026-03-01", -1)], [true, true, false, "2026-02-28"]);

// 붙여넣기: 제목 줄은 건너뛰고, 못 읽은 줄은 번호로 알린다
const p = parsePaste("날짜\t통화\t금액\t메모\r\n2024-03-11\tUSD\t8,200.00\t취득\r\n\r\n2026.11.20\t달러\t11900\r\n2026-13-01\tUSD\t5\r\n2026-11-20\tUSD\t-3");
eq(p.rows.map((r) => [r.date, r.cur, r.amount, r.memo]), [["2024-03-11", "USD", "8200.00", "취득"], ["2026-11-20", "USD", "11900", ""]]);
eq(p.bad, [5, 6]);

// 입력칸
eq([typeNum("0012a3.4.56", 6), typeNum(".5", 6), typeNum("1.1234567", 6), commaNum("1234567.50"), commaNum("12."), commaNum("")], ["123.456", "0.5", "1.123456", "1,234,567.50", "12.", ""]);
// 서식 파일 칸 값: 날짜 셀·숫자·수식·서식 있는 글자
eq([cellText(new Date("2026-12-21T00:00:00Z")), cellText(20261221), cellText(0.1 + 0.2), cellText({ formula: "A1*2", result: 12500.5 }), cellText({ richText: [{ text: "US" }, { text: "D" }] }), cellText("취득\t1차\n"), cellText(null), cellText({ error: "#REF!" })], ["2026-12-21", "20261221", "0.3", "12500.5", "USD", "취득 1차", "", ""]);
eq(cellText(new Date((20261221 - 25569) * 86_400_000)), "20261221");
eq(new Set(FX_USES.map((u) => u.id)).size, FX_USES.length);

console.log(`외화 환산 점검 통과: ${n}건(무작위 5,000건 대조 포함)`);
