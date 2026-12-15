import type { Detail } from "@/lib/realty/detail";
import { fmt } from "@/lib/realty/regions";

export type Pick = { rows: { year: number; tag: string }[]; note: string };

/**
 * 통합검색에 보일 연도: 최근 연도 + (기준일을 고른 때) 기준일 당시 적용되던 연도.
 * 새 기준시가가 고시되기 전에 취득·양도하면 직전 기준시가에 의한다(소득세법 시행령 제164조 제3항).
 * 그래서 공시일자가 기준일 이전인 것 중 가장 늦은 연도를 고른다.
 * 공시일자가 없는 자료는 어느 쪽인지 정할 수 없어 기준일이 속한 연도와 직전 연도를 함께 보인다.
 */
export function pickYears(d: Detail, asOf?: string): Pick {
  const latest = d.years[0];
  if (latest === undefined) return { rows: [], note: "" };
  const rows = [{ year: latest, tag: "최근" }];
  if (!asOf) return { rows, note: "" };
  const add = (year: number, tag: string) => {
    const same = rows.find((r) => r.year === year);
    if (same) same.tag = `${same.tag}·${tag}`;
    else rows.push({ year, tag });
  };
  const basis = "새 가격이 고시되기 전이면 직전 가격을 씁니다(소득세법 시행령 제164조 제3항).";
  const dated = d.rows.length > 0 && d.rows.every((r) => typeof r.noticeDate === "string" && r.noticeDate !== "");
  if (dated) {
    const hit = d.rows
      .filter((r) => (r.noticeDate as string) <= asOf)
      .map((r) => Number(r.year))
      .sort((a, b) => b - a)[0];
    if (hit === undefined) return { rows, note: `기준일(${fmt(asOf)})에는 고시된 가격이 없습니다.` };
    add(hit, "기준일 적용");
    return { rows, note: `기준일(${fmt(asOf)}) 이전에 고시된 가격 중 가장 최근 것을 골랐습니다. ${basis}` };
  }
  const y = Number(asOf.slice(0, 4));
  add(y, "기준일 연도");
  add(y - 1, "직전 연도");
  return { rows, note: `이 자료에는 공시일자가 없어 기준일이 속한 연도와 직전 연도를 함께 보여 줍니다. 기준일이 그 해 공시일 전이면 직전 연도 가격입니다. ${basis}` };
}

