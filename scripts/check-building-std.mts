// 건물 기준시가(2026) 점검: node --experimental-strip-types --no-warnings scripts/check-building-std.mts
// 국세청 「2026 건물 기준시가 계산방법 해설」 계산 사례(54~72쪽)를 다시 계산해 책자 값과 맞춰 본다.
import assert from "node:assert/strict";
import {
  autoPosition,
  calcBuildingStd,
  guessFloorUse,
  locationIndex,
  residualRate,
  weightedLandPrice,
  LOCATION_BANDS,
  type StdBuilding,
  type StdPart,
} from "../src/data/tax-tables/buildingStd2026.ts";

type Case = { page: number; name: string; b: StdBuilding; parts: StdPart[]; perM2: number[]; total: number; adjust?: number[] };

const CASES: Case[] = [
  // 54쪽 목구조 1층 95㎡, 근생, 964,000원, 2009, 상속, 패널지붕(구조지수 115라 지붕 미적용)
  { page: 54, name: "목구조", b: { tax: "gift", landPricePerM2: 964_000, floorsUp: 1, totalArea: 95, roofNo: 2 }, parts: [{ structureNo: 2, useNo: 41, area: 95, builtYear: 2009 }], perM2: [598_000], total: 56_810_000, adjust: [0.9] },
  // 55쪽 직업훈련소 양도
  { page: 55, name: "직업훈련소", b: { tax: "transfer", landPricePerM2: 3_500_000, floorsUp: 2, totalArea: 518.82 }, parts: [{ structureNo: 6, useNo: 33, area: 518.82, builtYear: 1998 }], perM2: [350_000], total: 181_587_000 },
  // 56쪽 노인주거복지시설 양도
  { page: 56, name: "노인주거복지시설", b: { tax: "transfer", landPricePerM2: 1_115_000, floorsUp: 7, totalArea: 850.72 }, parts: [{ structureNo: 4, useNo: 35, area: 850.72, builtYear: 2004 }], perM2: [459_000], total: 390_480_480 },
  // 57쪽 경로당 상속 1층 75.3㎡
  { page: 57, name: "경로당", b: { tax: "gift", landPricePerM2: 1_450_000, floorsUp: 1, totalArea: 75.3, roofNo: 2 }, parts: [{ structureNo: 4, useNo: 35, area: 75.3, builtYear: 2004 }], perM2: [421_000], total: 31_701_300, adjust: [0.9] },
  // 58쪽 유흥주점: 상속 사례인데 책자는 조정률을 "양도세 계산시 미적용"으로 적고 빼고 계산했다 → 양도로 맞춘다
  { page: 58, name: "유흥주점", b: { tax: "transfer", landPricePerM2: 1_730_000, floorsUp: 3, totalArea: 1200.34 }, parts: [{ structureNo: 9, useNo: 15, area: 1200.34, builtYear: 2001 }], perM2: [238_000], total: 285_680_920 },
  // 59쪽 자원순환관련시설 양도
  { page: 59, name: "자원순환관련시설", b: { tax: "transfer", landPricePerM2: 47_300, floorsUp: 5, totalArea: 660 }, parts: [{ structureNo: 5, useNo: 54, area: 660, builtYear: 2009 }], perM2: [343_000], total: 226_380_000 },
  // 67쪽 리모델링 단독주택(통나무조) 상속, 2008 대수선 → 767,000원 × 342㎡ = 262,314,000
  { page: 67, name: "리모델링 단독주택", b: { tax: "gift", landPricePerM2: 152_000, floorsUp: 1, totalArea: 342 }, parts: [{ structureNo: 1, useNo: 2, area: 342, builtYear: 1996, remodelYear: 2008 }], perM2: [767_000], total: 262_314_000, adjust: [1.4] },
  // 68쪽 층별 구조가 다른 공장(1층 RC 공장 2,100㎡, 2층 경량철골 부속창고 2,100+1,300=3,400㎡ 연면적), 상속, 패널지붕
  { page: 68, name: "층별 구조가 다른 공장", b: { tax: "gift", landPricePerM2: 560_000, floorsUp: 2, totalArea: 3400, roofNo: 2 }, parts: [{ structureNo: 4, useNo: 48, area: 2100, builtYear: 1998 }, { structureNo: 9, useNo: 48, area: 1300, builtYear: 1998 }], perM2: [322_000, 65_000], total: 760_700_000, adjust: [1, 0.8] },
  // 70쪽 위치지수 바뀌는 단독주택(시멘트벽돌조, 슬래브) 상속 — 2026.5.31 이후 공시지가 2,690,000원
  { page: 70, name: "단독주택(새 공시지가)", b: { tax: "gift", landPricePerM2: 2_690_000, floorsUp: 2, totalArea: 115.16, roofNo: 1 }, parts: [{ structureNo: 6, useNo: 2, area: 115.16, builtYear: 1991 }], perM2: [190_000], total: 21_880_400, adjust: [1] },
  { page: 70, name: "단독주택(전 공시지가)", b: { tax: "gift", landPricePerM2: 2_430_000, floorsUp: 2, totalArea: 115.16, roofNo: 1 }, parts: [{ structureNo: 6, useNo: 2, area: 115.16, builtYear: 1991 }], perM2: [187_000], total: 21_534_920, adjust: [1] },
  // 71~72쪽 주거·상가 복합(지상3·지하1, 연면적 390㎡), 상속. 지하 주차장·보일러실 90㎡를 주용도 면적 1:2로 나눔
  {
    page: 71,
    name: "주거·상가 복합",
    b: { tax: "gift", landPricePerM2: 2_500_000, floorsUp: 3, totalArea: 390 },
    parts: [
      { label: "1층 슈퍼", structureNo: 4, useNo: 41, area: 100, builtYear: 2000, positionNo: 20 },
      { label: "2~3층 주택", structureNo: 4, useNo: 2, area: 200, builtYear: 2000 },
      { label: "지하(슈퍼 귀속)", structureNo: 4, useNo: 41, area: 30, builtYear: 2000, positionNo: 24 },
      { label: "지하(주택 귀속)", structureNo: 4, useNo: 2, area: 60, builtYear: 2000, positionNo: 24 },
    ],
    perM2: [544_000, 530_000, 272_000, 318_000],
    total: 187_640_000,
    adjust: [1.08, 1, 0.54, 0.6],
  },
];

for (const c of CASES) {
  const r = calcBuildingStd(c.b, c.parts);
  assert.deepEqual(r.parts.map((p) => p.perM2), c.perM2, `${c.page}쪽 ${c.name} ㎡당 금액`);
  assert.equal(r.total, c.total, `${c.page}쪽 ${c.name} 기준시가`);
  if (c.adjust) assert.deepEqual(r.parts.map((p) => p.adjust), c.adjust, `${c.page}쪽 ${c.name} 조정률`);
  console.log(`ok ${c.page}쪽 ${c.name}: ${r.parts.map((p) => p.perM2.toLocaleString()).join(" / ")} → ${r.total.toLocaleString()}원`);
}

// 69쪽 여러 필지 부속토지: 1,000㎡×2,500,000 + 2,000㎡×3,000,000 + 3,000㎡×1,500,000 → 가중평균 → 19번 114
const avg = weightedLandPrice([
  { area: 1000, pricePerM2: 2_500_000 },
  { area: 2000, pricePerM2: 3_000_000 },
  { area: 3000, pricePerM2: 1_500_000 },
])!;
assert.deepEqual(locationIndex(avg), { no: 19, index: 114 });
// 69쪽 지상부(사무소 6,000㎡, 연면적 8,000㎡ → Ⅱ 11번 110) ㎡당 592,000원
const office = calcBuildingStd({ tax: "gift", landPricePerM2: avg, floorsUp: 5, totalArea: 8000 }, [{ structureNo: 4, useNo: 29, area: 6000, builtYear: 1997 }]);
assert.equal(office.parts[0].perM2, 592_000);
console.log(`ok 69쪽 여러 필지: 가중평균 ${Math.round(avg).toLocaleString()}원 → 19번 114, 지상부 592,000원`);
// 69쪽 지하 주차장 2,000㎡: 책자는 Ⅱ를 "10. 1천~5천㎡"(그 부분 면적 기준)로 적어 0.60, ㎡당 323,000원.
// 해설 44쪽 (4)는 연면적을 "지하층·옥탑 포함 전체면적" 기준이라 해 8,000㎡ → 110이 되어 0.66, ㎡당 355,000원. 책자 안에서 서로 다르다.
const garage = calcBuildingStd({ tax: "gift", landPricePerM2: avg, floorsUp: 5, totalArea: 8000 }, [{ structureNo: 4, useNo: 29, area: 2000, builtYear: 1997, positionNo: 24 }]);
assert.equal(garage.parts[0].perM2, 355_000);
console.log("참고 69쪽 지하 주차장: 전체 연면적 기준 355,000원 (책자 사례 323,000원은 그 부분 면적 기준)");

// 위치지수 구간: 경계값
assert.deepEqual(locationIndex(19_999), { no: 1, index: 78 });
assert.deepEqual(locationIndex(20_000), { no: 2, index: 83 });
assert.deepEqual(locationIndex(1_600_000), { no: 18, index: 108 });
assert.deepEqual(locationIndex(80_000_000), { no: 45, index: 182 });
assert.equal(LOCATION_BANDS.length, 45);

// 잔가율표(37~38쪽) 표본
const R: [Parameters<typeof residualRate>[0], number, number][] = [
  ["Ⅰ", 2026, 1], ["Ⅰ", 2025, 0.982], ["Ⅰ", 2009, 0.694], ["Ⅰ", 1977, 0.118], ["Ⅰ", 1976, 0.1], ["Ⅰ", 1950, 0.1],
  ["Ⅱ", 2025, 0.9775], ["Ⅱ", 1998, 0.37], ["Ⅱ", 1987, 0.1225], ["Ⅱ", 1986, 0.1],
  ["Ⅲ", 2001, 0.25], ["Ⅲ", 1997, 0.13], ["Ⅲ", 1996, 0.1],
  ["Ⅳ", 2007, 0.145], ["Ⅳ", 2006, 0.1],
];
for (const [g, y, v] of R) assert.equal(residualRate(g, y), v, `잔가율 ${g} ${y}`);
// 리모델링 할증 (67쪽): 0.46 + 0.0648 = 0.5248
assert.equal(residualRate("Ⅰ", 1996, 2008), 0.5248);
console.log("ok 위치지수 구간·잔가율표 표본·리모델링 할증");

// 실제 사례: 서울 동작구 사당동 144-7 (양도, 2026.12.14). 사용자가 받은 양코 계산서 값 141,978,500원과 맞춘다.
// 철근콘크리트조 1993년 사용승인, 부속토지 ㎡당 11,260,000원(위치 140), 지하1층 풍속영업시설(105), 지상1~4층 근린생활시설(95).
{
  const fl = (useNo: number, area: number, label: string): StdPart => ({ label, structureNo: 4, useNo, area, builtYear: 1993 });
  const r = calcBuildingStd({ tax: "transfer", landPricePerM2: 11_260_000, floorsUp: 4, totalArea: 299.54 }, [
    fl(40, 61.06, "지하1"), fl(41, 61.06, "지상1"), fl(41, 61.06, "지상2"), fl(41, 58.18, "지상3"), fl(41, 58.18, "지상4"),
  ]);
  assert.deepEqual(r.parts.map((p) => p.perM2), [513_000, 464_000, 464_000, 464_000, 464_000]);
  assert.deepEqual(r.parts.map((p) => p.amount), [31_323_780, 28_331_840, 28_331_840, 26_995_520, 26_995_520]);
  assert.equal(r.total, 141_978_500);
  console.log(`ok 사당동 144-7(층별): ${r.total.toLocaleString()}원 (양코 계산서와 같음)`);
}

// 층별 용도 고르기
assert.deepEqual(guessFloorUse("제2종근린생활시설", "노래연습장", 61.06), { useNo: 40, accessory: false });
assert.deepEqual(guessFloorUse("제2종근린생활시설", "단란주점", 120), { useNo: 40, accessory: false });
assert.deepEqual(guessFloorUse("위락시설", "단란주점", 200), { useNo: 17, accessory: false });
assert.deepEqual(guessFloorUse("기타위락시설", "위락시설", 61.06), { useNo: 15, accessory: false, assumed: true });
assert.deepEqual(guessFloorUse("기타제2종근린생활시설", "물탱크(연면적제외)", 7.2), { useNo: null, accessory: true });
assert.deepEqual(guessFloorUse("제1종근린생활시설", "목욕장", 1500), { useNo: 38, accessory: false });
assert.deepEqual(guessFloorUse("제1종근린생활시설", "소매점", 60), { useNo: 41, accessory: false });
assert.deepEqual(guessFloorUse("업무시설", "주차장", 300), { useNo: null, accessory: true });
assert.deepEqual(guessFloorUse("업무시설", "", 300), { useNo: 29, accessory: false });
assert.equal(autoPosition({ underground: false, floorNo: 1, floorsUp: 3, useNo: 41, accessory: false }), 20);
assert.equal(autoPosition({ underground: false, floorNo: 2, floorsUp: 3, useNo: 2, accessory: false }), 0);
assert.equal(autoPosition({ underground: true, floorNo: 1, floorsUp: 4, useNo: 40, accessory: false }), 22);
assert.equal(autoPosition({ underground: true, floorNo: 2, floorsUp: 4, useNo: 41, accessory: false }), 23);
assert.equal(autoPosition({ underground: true, floorNo: 1, floorsUp: 8, useNo: 41, accessory: false }), 0);
assert.equal(autoPosition({ underground: true, floorNo: 1, floorsUp: 3, useNo: 41, accessory: true }), 24);
console.log("ok 층별 용도·위치 자동 고르기");
