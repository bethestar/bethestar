/**
 * 날짜에 맞는 기준시가 고르기 (양도소득세 계산기의 주소로 가격 채우기).
 * - 새 기준시가가 고시되기 전에 취득·양도하면 직전 기준시가(소득세법 시행령 제164조③).
 *   상속·증여 토지도 평가기준일 현재 고시돼 있는 개별공시지가(상증법 시행령 제50조⑥).
 * - 공시되기 전에 취득한 주택·상업용 건물: 최초 공시가격 × 취득 때 (토지 + 건물 기준시가) ÷ 최초 공시 때 (토지 + 건물 기준시가)
 *   (소득세법 시행령 제164조⑥·⑦).
 */

/** landOnly: 고시가격이 없는 상가·건물. 토지 공시지가만 자동이고 건물 기준시가는 따로 넣는다 */
export type StdKind = "apt" | "house" | "commercial" | "land" | "landOnly";

export interface StdRow {
  /** 기준연도 */
  y: number;
  /** 공시일(상업용은 시행일) YYYY-MM-DD */
  d: string;
  /** 가격(원) */
  p: number;
  /** 자료에 공시일이 없어 법정 기한으로 둔 날 */
  est?: boolean;
}
export interface StdPlace {
  kind: StdKind;
  label: string;
  /** 법정동까지의 주소(조정대상지역 판정용) */
  ldName: string;
  /** 공시일이 이른 순서 */
  rows: StdRow[];
}

export const STD_NAME: Record<StdKind, string> = {
  apt: "공동주택가격",
  house: "개별주택가격",
  commercial: "상업용·오피스텔 기준시가",
  land: "개별공시지가 × 면적",
  landOnly: "토지 개별공시지가 × 면적",
};

/** 공시일이 없는 자료의 법정 기한: 개별주택가격 4월 30일(부동산공시법 시행령 제38조①), 개별공시지가 5월 31일(같은 영 제21조①) */
const DUE: Record<StdKind, string> = { apt: "04-30", house: "04-30", commercial: "01-01", land: "05-31", landOnly: "05-31" };

export function stdRows(kind: StdKind, raw: { year: number; date?: string | null; price: number | null }[]): StdRow[] {
  return raw
    .filter((r): r is typeof r & { price: number } => r.price !== null && r.price > 0 && r.year > 0)
    .map((r) => (r.date ? { y: r.year, d: r.date, p: r.price } : { y: r.year, d: `${r.year}-${DUE[kind]}`, p: r.price, est: true }))
    .sort((a, b) => a.d.localeCompare(b.d) || a.y - b.y);
}

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export type StdPick =
  | {
      row: StdRow;
      /** 공시일을 몰라 이 가격일 수도 있는 다른 해 가격 */
      maybe?: StdRow;
      /** 그날까지 새 가격이 더 고시됐어야 하는데 자료에 없음(아직 오지 않은 양도일, 자료가 끊긴 집) */
      stale: boolean;
    }
  /** 처음 고시되기 전 */
  | { before: StdRow };

/** date 에 적용되는 가격. 자료가 없으면 null */
export function stdAt(rows: StdRow[], date: string): StdPick | null {
  if (!rows.length || !date) return null;
  const at = rows.findLastIndex((r) => r.d <= date);
  if (at < 0) return { before: rows[0] };
  const row = rows[at];
  const next = rows[at + 1];
  // 실제 공시일은 법정 기한보다 며칠 이르기도, 늦기도 하다
  let maybe: StdRow | undefined;
  if (next?.est && shift(next.d, -30) <= date) maybe = next;
  else if (row.est && at > 0 && date < shift(row.d, 30)) maybe = rows[at - 1];
  return { row, ...(maybe && maybe.p !== row.p && { maybe }), stale: shift(row.d, 430) < date };
}

/** 최초 고시 전 취득 때 기준시가. 두 합계는 토지 + 건물 기준시가. 원 미만 버림 */
export function stdBeforeFirst(first: number, sumAcq: number, sumFirst: number): number | null {
  if (![first, sumAcq, sumFirst].every((n) => Number.isSafeInteger(n) && n > 0)) return null;
  return Number((BigInt(first) * BigInt(sumAcq)) / BigInt(sumFirst));
}
