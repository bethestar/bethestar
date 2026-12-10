import type { AddressCandidate, AptPrice, BuildingInfo, HousePrice, LandLedger, LandYear } from "./types";

/**
 * 예시 자료: 브이월드 인증키(VWORLD_API_KEY)가 없을 때 화면·동작을 보이기 위한 값이다.
 * 실제 공시가격이 아니다. 화면에는 "예시 자료" 표시가 함께 나간다.
 */

const APT = "1168010600103160000"; // 예시: 공동주택이 있는 필지
const LAND = "1168010600103160001"; // 예시: 토지만 있는 필지
const HOUSE = "1168010100101230000"; // 예시: 단독주택 필지

const CANDS: AddressCandidate[] = [
  { pnu: APT, jibun: "서울특별시 강남구 대치동 316", road: "서울특별시 강남구 삼성로 212", building: "예시아파트", exact: false },
  { pnu: LAND, jibun: "서울특별시 강남구 대치동 316-1", road: "", building: "", exact: false },
  { pnu: "1168010600103160003", jibun: "서울특별시 강남구 대치동 316-3", road: "", building: "", exact: false },
  { pnu: HOUSE, jibun: "서울특별시 강남구 역삼동 123", road: "서울특별시 강남구 예시로 1", building: "", exact: false },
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
    return ["101", "102"].map((dong) => ({ name: "예시아파트", dong: `${dong}동`, mainOrSub: "주건축물", purpose: "공동주택", structure: "철근콘크리트구조", platArea: 1000, archArea: 250, totalArea: 1200, floorsUp: 2, floorsDown: 1, approvalDate: "2015-06-30" }));
  if (pnu === HOUSE) return [{ name: "", dong: "", mainOrSub: "주건축물", purpose: "단독주택", structure: "벽돌구조", platArea: 200, archArea: 90, totalArea: 150, floorsUp: 2, floorsDown: 0, approvalDate: "1998-03-02" }];
  return [];
}
