import type { BuildingInfo, FloorInfo } from "./types";

/** 이 건물(표제부 한 줄)의 층별개요. 관리번호가 있으면 그것으로, 없으면 동 이름으로 잇는다. 건물이 하나면 전부. */
export function floorsOf(b: BuildingInfo, floors: FloorInfo[], count: number): FloorInfo[] {
  if (b.pk && floors.some((f) => f.pk)) return floors.filter((f) => f.pk === b.pk);
  if (count === 1) return floors;
  return floors.filter((f) => f.dong === b.dong && f.mainOrSub === b.mainOrSub);
}

export const isUnderFloor = (f: FloorInfo) => /지하/.test(f.floorKind) || /^지/.test(f.floorName);
const isRoofFloor = (f: FloorInfo) => /옥탑/.test(f.floorKind) || /옥탑/.test(f.floorName);
/** 연면적에서 빠지는 층: 대장의 면적제외여부, 또는 용도 글자에 "연면적제외" */
export const isAreaExcluded = (f: FloorInfo) => Boolean(f.areaExcluded) || /연면적\s*제외/.test(`${f.purpose} ${f.etcPurpose}`);
export const floorLabel = (f: FloorInfo) => f.floorName || `${isUnderFloor(f) ? "지하" : ""}${f.floorNo ?? ""}층`;

/** 건축물대장과 같은 순서: 지하 깊은 층 → 지상 낮은 층 → 옥탑. 같은 층은 받은 순서 그대로. */
export function sortFloors(floors: FloorInfo[]): FloorInfo[] {
  const rank = (f: FloorInfo) => (isUnderFloor(f) ? 0 : isRoofFloor(f) ? 2 : 1);
  return floors
    .map((f, i) => ({ f, i }))
    .sort((a, b) => {
      const ra = rank(a.f);
      const rb = rank(b.f);
      if (ra !== rb) return ra - rb;
      const na = a.f.floorNo ?? 0;
      const nb = b.f.floorNo ?? 0;
      return (ra === 0 ? nb - na : na - nb) || a.i - b.i;
    })
    .map((x) => x.f);
}
