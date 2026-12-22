// 건물 기준시가(2026) 점검: node --experimental-strip-types --no-warnings scripts/check-building-std.mts
// 국세청 「2026 건물 기준시가 계산방법 해설」 계산 사례(54~72쪽)를 다시 계산해 책자 값과 맞춰 본다.
import assert from "node:assert/strict";
import {
  autoPosition,
  calcBuildingStd,
  guessFloorUse,
  locationIndex,
  residualRate,
  splitAccessory,
  areaLimitAlerts,
  ACCESSORY_USE,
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
assert.deepEqual(guessFloorUse("기타위락시설", "위락시설", 61.06), { useNo: 15, accessory: false, assumed: true, alternatives: [14, 17, 40] });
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

// ── 2009~2025년 표(양도소득세) ──────────────────────────────────────────────
// 표 값은 책자 부록에서 옮긴 JSON. 여기서는 (1) 모양이 맞는지 (2) 잔가율 산식이 책자 잔가율표와 같은지
// (3) 2026 해설 54~58쪽 "2026.1.1. 시행 조정사항"에 적힌 2025년 값과 같은지 (4) 손으로 셈한 표본과 같은지 본다.
{
  const { readFileSync } = await import("node:fs");
  const H = await import("../src/data/tax-tables/buildingStdHistory.ts");
  const file = JSON.parse(readFileSync(new URL("../src/data/tax-tables/building-std-history.json", import.meta.url), "utf8"));
  const Y = (y: number) => file.years[String(y)] as import("../src/data/tax-tables/buildingStdHistory.ts").HistYear;
  const BASE: Record<number, number> = { 2009: 510_000, 2010: 540_000, 2011: 580_000, 2012: 610_000, 2013: 620_000, 2014: 640_000, 2015: 650_000, 2016: 660_000, 2017: 670_000, 2018: 690_000, 2019: 710_000, 2020: 730_000, 2021: 740_000, 2022: 780_000, 2023: 820_000, 2024: 830_000, 2025: 850_000 };
  for (let y = 2009; y <= 2025; y++) {
    const t = Y(y);
    assert.equal(t.base, BASE[y], `${y} 신축가격기준액`);
    assert.deepEqual(t.uses.map((u) => u.no), t.uses.map((_, i) => i + 1), `${y} 용도 번호`);
    assert.ok(t.materials.every((m) => ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ"].includes(m.group) && m.index > 0), `${y} 구조 그룹`);
    assert.ok(t.bands.every((b, i) => i === 0 ? b[0] === 0 : b[0] > t.bands[i - 1][0] && b[1] >= t.bands[i - 1][1]), `${y} 위치 구간`);
    assert.equal(t.bands.length, y <= 2013 ? 13 : y === 2014 ? 25 : 45, `${y} 위치 구간 수`);
  }
  // 잔가율: 2009~2015 Ⅰ·Ⅱ그룹 최종잔존가치율 20%, 2016~ 10%
  assert.equal(H.histResidual(Y(2009), "Ⅰ", 1985), 0.616); // 1 − 0.8/50 × 24
  assert.equal(H.histResidual(Y(2009), "Ⅱ", 1960), 0.2);
  assert.equal(H.histResidual(Y(2025), "Ⅱ", 1998), 0.3925); // 1 − 0.9/40 × 27
  assert.equal(H.histResidual(Y(2025), "Ⅰ", 1975), 0.1);
  assert.equal(H.histResidual(Y(2015), "Ⅳ", 2015), 1);
  // 2026 해설 조정사항에 적힌 2025년 값: 목구조 120, 직업훈련소(33번) 100, 양로원·경로당(35번) 83, 위치 100만~120만 105, 120만~160만 108, 160만~200만 111
  const t25 = Y(2025);
  assert.equal(t25.materials.find((m) => m.name === "목구조")!.index, 120);
  assert.equal(H.histUse(t25, 33)!.index, 100);
  assert.equal(H.histUse(t25, 35)!.index, 83);
  assert.deepEqual([1_000_000, 1_200_000, 1_600_000].map((p) => H.histLocation(t25, p).index), [105, 108, 111]);
  // 손으로 셈한 표본: 2025년 시멘트벽돌조(90) 직업훈련소(100) 위치 350만원(120) 1998년 Ⅱ그룹(0.3925)
  // 850,000 × 0.9 × 1.0 × 1.2 × 0.3925 = 360,315 → 360,000원, × 518.82㎡ = 186,775,200원
  {
    const brick = t25.materials.find((m) => m.name === "시멘트벽돌조")!;
    const r = H.calcHistStd(t25, 3_500_000, [{ structureNo: brick.id, useNo: 33, area: 518.82, builtYear: 1998 }]);
    assert.deepEqual([r.parts[0].perM2, r.total], [360_000, 186_775_200]);
  }
  // 2009년 철근콘크리트조(100, Ⅱ그룹) 근생(32번 90) 위치 500만원(120) 1993년: 510,000 × 1 × 0.9 × 1.2 × (1 − 0.8/40 × 16 = 0.68) = 374,544 → 374,000원
  {
    const t = Y(2009);
    const rc = t.materials.find((m) => m.name === "철근콘크리트조")!;
    assert.equal(rc.group, "Ⅱ");
    const r = H.calcHistStd(t, 5_000_000, [{ structureNo: rc.id, useNo: 32, area: 100, builtYear: 1993 }]);
    assert.deepEqual([r.parts[0].perM2, r.total], [374_000, 37_400_000]);
  }
  // 대장 이름으로 고르기: 그해 표에 같은 이름이 하나뿐일 때만
  assert.equal(H.histMaterial(Y(2014), H.guessHistStructure(Y(2014), "철근콘크리트구조")!)!.name, "철근콘크리트조");
  assert.equal(H.histMaterial(Y(2009), H.guessHistStructure(Y(2009), "철골철근콘크리트구조")!)!.index, 110);
  assert.equal(H.guessHistFloorUse(Y(2009), "제2종근린생활시설", "노래연습장", 61).useNo, 32); // 2009년엔 노래연습장이 근생(32번)에
  assert.equal(H.guessHistFloorUse(Y(2025), "제2종근린생활시설", "노래연습장", 61).useNo, 40); // 2025년엔 풍속영업시설(40번)
  assert.equal(H.guessHistFloorUse(Y(2015), "제1종근린생활시설", "소매점", 60).useNo, H.histUse(Y(2015), 42)!.label.startsWith("제1종") ? 42 : -1);
  console.log("ok 2009~2025년 표(17년): 기준액·용도 번호·구조 그룹·위치 구간·잔가율·2025 조정사항·표본 계산");
}

// 부속시설(주용도 따름) 자동 안분 — 고시 용도지수 적용요령 (4)(해설 16쪽), 계산서 작성요령 Ⅴ(85쪽)
{
  // 71~72쪽 사례: 지하 주차장·보일러실 90㎡를 부속시설로 두면 슈퍼 100㎡ : 주택 200㎡ 비율로 30㎡·60㎡가 되고 책자 값과 같아야 한다
  const parts: StdPart[] = [
    { label: "1층 슈퍼", structureNo: 4, useNo: 41, area: 100, builtYear: 2000, positionNo: 20 },
    { label: "2~3층 주택", structureNo: 4, useNo: 2, area: 200, builtYear: 2000 },
    { label: "지하", structureNo: 4, useNo: ACCESSORY_USE, area: 90, builtYear: 2000, positionNo: 24 },
  ];
  const sp = splitAccessory(parts)!;
  assert.deepEqual(sp.map((p) => [p.useNo, p.area]), [[41, 100], [2, 200], [41, 30], [2, 60]]);
  const r = calcBuildingStd({ tax: "gift", landPricePerM2: 2_500_000, floorsUp: 3, totalArea: 390 }, sp);
  assert.deepEqual(r.parts.map((p) => p.perM2), [544_000, 530_000, 272_000, 318_000]);
  assert.equal(r.total, 187_640_000);
  // 85쪽 예시: 지수 120인 1,000㎡ : 100인 2,000㎡ → 주차장 300 → 100·200, 옥탑 100 → 33.3·66.7, 기계실 500 → 166.5·333.5(책자는 비율 33.3%·66.7%로 적음)
  const ex = splitAccessory([
    { useNo: 3, area: 1000 }, { useNo: 2, area: 2000 },
    { useNo: ACCESSORY_USE, area: 300 }, { useNo: ACCESSORY_USE, area: 100 }, { useNo: ACCESSORY_USE, area: 500 },
  ])!;
  assert.deepEqual(ex.slice(2).map((p) => p.area), [100, 200, 33.33, 66.67, 166.67, 333.33]);
  // 주용도가 하나면 나누지 않고 그 용도, 부속시설이 없으면 그대로, 주용도가 없으면 계산 불가
  assert.deepEqual(splitAccessory([{ useNo: 41, area: 50 }, { useNo: ACCESSORY_USE, area: 7.77 }])!.map((p) => [p.useNo, p.area]), [[41, 50], [41, 7.77]]);
  const same = [{ useNo: 41, area: 50 }];
  assert.equal(splitAccessory(same), same);
  assert.equal(splitAccessory([{ useNo: ACCESSORY_USE, area: 10 }, { useNo: 0, area: 10 }]), null);
  // 끝수: 나눈 면적 합계 = 원래 면적 (1㎡ 미만·3등분 등 1,000가지)
  let n = 0;
  for (let i = 1; i <= 1000; i++) {
    const area = Math.round(i * 7.31 * 100) / 100;
    const out = splitAccessory([{ useNo: 41, area: 33.3 + i }, { useNo: 2, area: 71.17 }, { useNo: 15, area: i / 3 }, { useNo: ACCESSORY_USE, area }])!.slice(3);
    assert.equal(Math.round(out.reduce((s, p) => s + p.area, 0) * 100) / 100, area, `안분 합계 ${area}`);
    assert.ok(out.every((p) => p.area > 0));
    n++;
  }
  // 층 용도 판정: 계단실·전기실은 부속시설
  for (const t of ["계단실", "전기실", "기계실", "주차장", "계단실, 전기실", "공조실", "물탱크실"]) assert.equal(guessFloorUse("제2종근린생활시설", t, 10).accessory, true, t);
  console.log(`ok 부속시설 안분: 71쪽 사례 187,640,000원, 85쪽 예시, 합계 보존 ${n}건`);
}

// 지하실·병원 기본값(사용자 결정 2026-12-20): 노란 칸으로 확인받는 값
{
  const b = guessFloorUse("기타의료시설", "지하실", 342.64);
  assert.equal(b.accessory, true); assert.equal(b.assumed, true); assert.equal(b.useNo, null);
  const h = guessFloorUse("병원", "병원", 163.34);
  assert.equal(h.useNo, 27); assert.equal(h.assumed, true); assert.equal(h.accessory, false);
  assert.equal(guessFloorUse("병원", "", 10).useNo, 27);
  // 다른 글자가 섞이면 기본값을 넣지 않는다
  assert.equal(guessFloorUse("종합병원", "종합병원", 10).useNo, null);
  assert.equal(guessFloorUse("사무소", "사무실,의원", 10).useNo, null);
  assert.equal(guessFloorUse("제2종근린생활시설", "지하실", 10).assumed, true);
  // 지하실 부속(기본값)은 조정률 24번을 자동으로 넣지 않는다: 7층 건물 지하 1층 → 해당 없음
  assert.equal(autoPosition({ underground: true, floorNo: 1, floorsUp: 7, useNo: -1, accessory: false }), 0);
  console.log("ok 지하실·병원 기본값");
}

// 면적 기준 확인(용도표 41번, 해설 13~14쪽): 같은 용도 층별 면적 합계가 기준 이상이면 알린다
{
  const fl = (purpose: string, etc: string, area: number) => ({ purpose, etc, area });
  // 역삼동 718-35 실자료: 학원 392.69㎡, 사무소 495.79㎡(7층 "사무실,의원" 포함) → 둘 다 500㎡ 미만, 알림 없음
  const real = [fl("학원", "제2종근린생활시설(학원)", 117.3), fl("학원", "제2종근린생활시설(학원)", 275.39), fl("사무소", "제2종근린생활시설(사무소)", 117.57), fl("사무소", "제2종근린생활시설(사무소)", 117.57), fl("사무소", "제2종근린생활시설(사무소)", 46.27), fl("사무소", "사무실,의원", 214.38), fl("의원", "제1종근린생활시설(의원)", 97.45), fl("병원", "병원", 163.34)];
  assert.deepEqual(areaLimitAlerts(real), real.map(() => null));
  // 경계: 499.99 → 없음, 500 → 업무시설 29번
  assert.deepEqual(areaLimitAlerts([fl("제2종근린생활시설", "사무소", 250), fl("제2종근린생활시설", "사무소", 249.99)]), [null, null]);
  const over = areaLimitAlerts([fl("제2종근린생활시설", "사무소", 250), fl("제2종근린생활시설", "사무소", 250), fl("제1종근린생활시설", "의원", 900)]);
  assert.deepEqual(over, [{ name: "사무소 등 일반업무시설", sum: 500, limit: 500, over: 29 }, { name: "사무소 등 일반업무시설", sum: 500, limit: 500, over: 29 }, null]);
  // 학원 500㎡ 이상 → 32번, 무도학원·자동차학원은 대상 아님
  assert.equal(areaLimitAlerts([fl("제2종근린생활시설", "학원", 600)])[0]?.over, 32);
  assert.equal(areaLimitAlerts([fl("위락시설", "무도학원", 600)])[0], null);
  assert.equal(areaLimitAlerts([fl("자동차관련시설", "자동차학원", 600)])[0], null);
  // 소매점 1,000㎡ 이상 → 11번, 3,000㎡ 이상 → 10번
  assert.equal(areaLimitAlerts([fl("제1종근린생활시설", "소매점", 999.99)])[0], null);
  assert.equal(areaLimitAlerts([fl("제1종근린생활시설", "소매점", 600), fl("제1종근린생활시설", "소매점", 400)])[0]?.over, 11);
  assert.equal(areaLimitAlerts([fl("제1종근린생활시설", "소매점", 3000)])[0]?.over, 10);
  assert.equal(areaLimitAlerts([fl("제2종근린생활시설", "종교집회장", 500)])[0]?.over, 23);
  assert.equal(areaLimitAlerts([fl("제2종근린생활시설", "다중생활시설", 500)])[0]?.over, 7);
  assert.equal(areaLimitAlerts([fl("제2종근린생활시설", "제조업소", 500)])[0]?.over, 48);
  assert.equal(areaLimitAlerts([fl("제2종근린생활시설", "직업훈련소", 500)])[0]?.over, 33);
  assert.equal(areaLimitAlerts([fl("제2종근린생활시설", "공연장", 500)])[0]?.over, 20);
  console.log("ok 면적 기준 확인: 역삼동 718-35 알림 0, 경계값·용도 8종");
}
