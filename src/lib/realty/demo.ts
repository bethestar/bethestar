import type { AddressCandidate, AptPrice, BuildingInfo, FloorInfo, HousePrice, LandLedger, LandYear } from "./types";

/**
 * 예시 자료: 브이월드 인증키(VWORLD_API_KEY)가 없을 때 화면·동작을 보이기 위한 값이다.
 * 실제 공시가격이 아니다. 화면에는 "예시 자료" 표시가 함께 나간다.
 */

const APT = "1168010600103160000"; // 예시: 공동주택이 있는 필지
const LAND = "1168010600103160001"; // 예시: 토지만 있는 필지
const HOUSE = "1168010100101230000"; // 예시: 단독주택 필지
const MIXED = "1168010100101240000"; // 예시: 층마다 용도가 다른 근린생활시설

const CANDS: AddressCandidate[] = [
  { pnu: APT, jibun: "서울특별시 강남구 대치동 316", road: "서울특별시 강남구 삼성로 212", building: "예시아파트", exact: false },
  { pnu: LAND, jibun: "서울특별시 강남구 대치동 316-1", road: "", building: "", exact: false },
  { pnu: "1168010600103160003", jibun: "서울특별시 강남구 대치동 316-3", road: "", building: "", exact: false },
  { pnu: HOUSE, jibun: "서울특별시 강남구 역삼동 123", road: "서울특별시 강남구 예시로 1", building: "", exact: false },
  { pnu: MIXED, jibun: "서울특별시 강남구 역삼동 124", road: "", building: "예시빌딩", exact: false },
];

export function candidates(q: string): AddressCandidate[] {
  // 검색어의 글자 부분(예: "대치동", "삼성로")이 주소에 들어 있으면 후보로 낸다.
  const words = q.match(/[가-힣]+/g) ?? [];
  if (!words.length) return [];
  return CANDS.filter((c) => words.every((w) => c.jibun.includes(w) || c.road.includes(w)));
}

const LD: Record<string, string> = { "1168010600": "서울특별시 강남구 대치동", "1168010100": "서울특별시 강남구 역삼동" };

export function landPrices(pnu: string): { years: LandYear[]; ldName: string } {
  const ldName = LD[pnu.slice(0, 10)] ?? "";
  if (!ldName) return { years: [], ldName };
  const years: LandYear[] = [];
  for (let y = 2026; y >= 2016; y--) years.push({ year: y, pricePerM2: 10_000_000 + (y - 2016) * 1_000_000, noticeDate: `${y}-04-30` });
  return { years, ldName };
}

export function landLedger(pnu: string): LandLedger | null {
  const ldName = LD[pnu.slice(0, 10)];
  if (!ldName) return null;
  return { category: "대", area: pnu === HOUSE ? 330 : 1000, ownership: "개인", ldName };
}

export function aptPrices(pnu: string, opt: { dong?: string; ho?: string; year?: number }): AptPrice[] {
  if (pnu !== APT) return [];
  const out: AptPrice[] = [];
  for (let y = 2026; y >= 2016; y--)
    for (const dong of ["101", "102"])
      for (const ho of ["101", "102", "201", "202"])
        out.push({ year: y, complex: "예시아파트", dong, ho, floor: ho.slice(0, 1), area: ho.endsWith("1") ? 84.9 : 59.9, price: (ho.endsWith("1") ? 1_000_000_000 : 700_000_000) + (y - 2016) * 50_000_000 });
  return out.filter((r) => (!opt.dong || r.dong === opt.dong) && (!opt.ho || r.ho === opt.ho) && (!opt.year || r.year === opt.year));
}

export function housePrices(pnu: string): HousePrice[] {
  if (pnu !== HOUSE) return [];
  const out: HousePrice[] = [];
  for (let y = 2026; y >= 2016; y--) out.push({ year: y, price: 800_000_000 + (y - 2016) * 40_000_000, landArea: 330, plotArea: 330, buildingArea: 200, calcBuildingArea: 200 });
  return out;
}

/** 예시 건물 정보 (건축물대장 표제부 모양) */
export function buildings(pnu: string): BuildingInfo[] {
  if (pnu === APT)
    return ["101", "102"].map((dong) => ({ name: "예시아파트", dong: `${dong}동`, mainOrSub: "주건축물", purpose: "공동주택", structure: "철근콘크리트구조", platArea: 1000, archArea: 250, totalArea: 2200, floorsUp: 4, floorsDown: 1, approvalDate: "2015-06-30" }));
  if (pnu === HOUSE) return [{ name: "", dong: "", mainOrSub: "주건축물", purpose: "단독주택", structure: "벽돌구조", platArea: 200, archArea: 90, totalArea: 150, floorsUp: 2, floorsDown: 0, approvalDate: "1998-03-02" }];
  if (pnu === MIXED) return [{ name: "예시빌딩", dong: "", mainOrSub: "주건축물", purpose: "제2종근린생활시설", structure: "철근콘크리트구조", platArea: 126, archArea: 70, totalArea: 299.54, floorsUp: 4, floorsDown: 1, approvalDate: "1993-06-17", pk: "DEMO-1", roof: "(철근)콘크리트" }];
  return [];
}

/** 예시 층별개요 (예시 근린생활시설 필지만) */
export function floors(pnu: string): FloorInfo[] {
  if (pnu === HOUSE)
    return [
      { pk: "", dong: "", mainOrSub: "주건축물", floorKind: "지상", floorNo: 1, floorName: "1층", structure: "벽돌구조", purpose: "단독주택", etcPurpose: "단독주택", area: 90, etcStructure: "연와조" },
      { pk: "", dong: "", mainOrSub: "주건축물", floorKind: "지상", floorNo: 2, floorName: "2층", structure: "벽돌구조", purpose: "단독주택", etcPurpose: "단독주택", area: 60, etcStructure: "연와조" },
    ];
  if (pnu === APT)
    return ["101동", "102동"].flatMap((dong) =>
      (
        [
          ["지하", 1, "지1층", "주차장", 200],
          ["지상", 1, "1층", "공동주택(아파트)", 500],
          ["지상", 2, "2층", "공동주택(아파트)", 500],
          ["지상", 3, "3층", "공동주택(아파트)", 500],
          ["지상", 4, "4층", "공동주택(아파트)", 500],
        ] as const
      ).map(([kind, no, name, etc, area]) => ({ pk: "", dong, mainOrSub: "주건축물", floorKind: kind, floorNo: no, floorName: name, structure: "철근콘크리트구조", purpose: "공동주택", etcPurpose: etc, area, etcStructure: "철근콘크리트구조" })),
    );
  if (pnu !== MIXED) return [];
  const f = (kind: string, no: number, etc: string, area: number): FloorInfo => ({ pk: "DEMO-1", dong: "", mainOrSub: "주건축물", floorKind: kind, floorNo: no, floorName: kind === "지하" ? `지${no}층` : `${no}층`, structure: "철근콘크리트구조", purpose: "제2종근린생활시설", etcPurpose: etc, area });
  // 실제 대장처럼 위락시설(용도 하나로 안 정해짐)·연면적 제외 옥탑을 넣어 둔다
  return [{ ...f("지하", 1, "위락시설", 61.06), purpose: "기타위락시설" }, f("지상", 1, "소매점", 61.06), { ...f("옥탑", 1, "물탱크(연면적제외)", 7.2), floorName: "옥탑층" }, f("지상", 2, "일반음식점", 61.06), f("지상", 3, "사무소", 58.18), f("지상", 4, "사무소", 58.18)];
}
