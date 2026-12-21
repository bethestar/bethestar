// 업종코드 → 표준산업분류 → 중진공 융자제외 판정 점검: npm run bizcode:check
// 1) 세 표 JSON이 받아 온 원표와 같은지(검사값) 2) 연계가 끊긴 코드가 없는지 3) 판정 사례 4) 전체 분포를 센다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createBizCode, type BizCodeData } from "../src/lib/bizCodeCore.ts";

const read = (f: string) => JSON.parse(readFileSync(new URL(`../src/data/biz-code/${f}`, import.meta.url), "utf8"));
const nts = read("nts-ksic10.json");
const k11 = read("ksic10-11.json");
const kosmes = read("kosmes-exclude.json");
const data: BizCodeData = { nts, k11, kosmes };
const b = createBizCode(data);

/** 원표를 받을 때 브라우저에서 잰 값과 같은 셈법 */
const sum = (s: string) => {
  let c = 0;
  for (const ch of s) c = (c * 131 + ch.codePointAt(0)!) % 1000000007;
  return c;
};
const unpad = (c: string) => c.replace(/^0+(?=\d{4})/, "");

// 1. 원표 검사값(2026-12-21 노트북 크롬에서 원표를 읽어 잰 값)
const names = Object.entries(nts.ksic10Names as Record<string, string>).sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
assert.equal(names.length, 1237, "KSIC 10차 이름 수");
assert.equal(sum(names.map(([k, v]) => `${k}|${v}\n`).join("")), 36256491, "KSIC 10차 이름 검사값(국세청 연계표 V열)");
assert.equal(nts.rows.length, 1726, "국세청 연계표 행 수");
assert.equal(sum(k11.same.map(unpad).join(",")), 145678248, "11차 연계표(같은 코드) 검사값");
assert.equal(sum(k11.diff.map((r: string[]) => [unpad(r[0]), r[1], unpad(r[2]), r[3]].join("|")).join("\n")), 400875872, "11차 연계표(바뀐 코드) 검사값");
assert.equal(k11.same.length + k11.diff.length, 1231, "11차 연계표 세세분류 행 수");
assert.equal(kosmes.rows.length, 33, "중진공 융자제외 표 행 수");

// 2. 연계 끊김
const codes = b.allBizCodes();
assert.equal(codes.length, 1601, "업종코드 수");
const k10Used = new Set<string>();
for (const c of codes) for (const l of b.lookupBizCode(c).links) if (l.code) k10Used.add(l.code);
const noK11 = [...k10Used].filter((c) => b.ksic10To11(c).length === 0);
assert.deepEqual(noK11, [], "11차로 못 잇는 10차 코드");
const k11Codes = new Set<string>([...k11.same, ...k11.diff.map((r: string[]) => r[0])]);
for (const row of kosmes.rows as { code: string; codes: string[]; except?: string[] }[]) {
  for (const p of [...row.codes, ...(row.except ?? [])]) {
    assert.ok([...k11Codes].some((c) => c.startsWith(p)), `융자제외 표 ${row.code}의 ${p}에 해당하는 11차 코드가 없음`);
  }
}

// 3. 판정 사례
const lv = (c: string) => b.judgeKsic11(c).level;
assert.equal(lv("56111"), "none"); // 한식 일반 음식점업
assert.equal(lv("56211"), "all"); // 주점업(5621)
assert.equal(lv("41221"), "all"); // 건설업
assert.equal(lv("41225"), "none"); // 산업 생산시설 종합 건설업(지원가능 예외)
assert.equal(lv("42311"), "none"); // 전기 및 통신공사업(423 예외)
assert.equal(lv("66191"), "all");
assert.equal(lv("66199"), "none"); // 핀테크 예외
assert.equal(lv("46331"), "all"); // 주류 도매업
assert.equal(lv("46332"), "part"); // 46~47 中
assert.equal(lv("71202"), "all"); // 세무사업(711~2)
assert.equal(lv("71310"), "none");
assert.equal(lv("85501"), "part"); // 855~856 中
assert.equal(lv("63992"), "all");
assert.equal(lv("63999"), "part");
assert.deepEqual(b.ksic10To11("63999").map(([c]) => c).sort(), ["63992", "63999"]);

const pick = (k10: string) => codes.find((c) => b.lookupBizCode(c).links.some((l) => l.code === k10))!;
const r1 = b.lookupBizCode(pick("63999"));
assert.equal(r1.level, "part"); // 63992 해당·63999 일부로 갈림
assert.equal(r1.mixed, true);
const r2 = b.lookupBizCode(pick("56111"));
assert.equal(r2.level, "none");
assert.equal(b.lookupBizCode("741201").level, "all"); // 세무사업
assert.equal(b.lookupBizCode("701201").level, "all"); // 비주거용 건물 임대업
assert.equal(b.lookupBizCode("940306").level, "unknown"); // 1인미디어: 연계표에 표준산업분류 없음
assert.equal(b.lookupBizCode("000000").found, false);

// 4. 분포
const dist: Record<string, number> = {};
let mixed = 0;
for (const c of codes) {
  const r = b.lookupBizCode(c);
  dist[r.level] = (dist[r.level] ?? 0) + 1;
  if (r.mixed) mixed++;
}
const multi = codes.filter((c) => b.lookupBizCode(c).links.length > 1).length;
console.log(`[bizcode] 업종코드 ${codes.length} · 여러 KSIC ${multi} · 10차 코드 ${k10Used.size}(11차로 못 잇는 것 ${noK11.length})`);
console.log(`[bizcode] 판정 해당 ${dist.all ?? 0} · 일부 ${dist.part ?? 0} · 아님 ${dist.none ?? 0} · 판정 불가 ${dist.unknown ?? 0} · 11차 코드별로 다름 ${mixed}`);
console.log("[bizcode] 통과");
