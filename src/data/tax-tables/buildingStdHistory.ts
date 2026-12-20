/**
 * 2009~2025년 시행 건물 기준시가 표(양도소득세용).
 * 출처: 국세청 「2026 건물 기준시가 계산방법 해설」(2026.2.) 부록 "연도별 건물 기준시가"(해당 연도 1.1. 시행 고시 내용).
 * 표 값은 building-std-history.json(scripts/building-std-history/extract.py로 책자 본문에서 옮김)에 있다.
 * 근거 법령: 「소득세법」 제99조 제1항 제1호 나목(국세청장이 고시하는 건물 기준시가).
 *
 * 계산식은 2026년과 같다: ㎡당 금액 = 신축가격기준액 × 구조지수 × 용도지수 × 위치지수 × 경과연수별 잔가율
 * (천 원 미만 버림), 기준시가 = ㎡당 금액 × 면적. 상속·증여용 조정률 표는 아직 넣지 않았다(이 파일은 양도소득세만).
 *
 * 구조: 한 구조지수 줄에 내용연수 그룹이 다른 구조가 함께 있어(예: 2014년 4번 줄의 목조·ALC조는 Ⅲ그룹),
 * 구조 하나하나를 고를 수 있게 materials로 나눴다. id = 구조지수 줄 번호 × 100 + 순번.
 * "철골조 중 조립식패널"은 그룹 표에 이름이 없어 철골조와 같은 그룹으로 두었다(2026년 7번과 같은 처리, 확실하지 않음).
 */
import type { Group, StdPart, StdResult, StdPartResult, Factor } from "./buildingStd2026.ts";
import { guessFloorUse, guessStructure } from "./buildingStd2026.ts";

export const HIST_FROM_YEAR = 2009;
export const HIST_TO_YEAR = 2025;

export interface HistMaterial {
  id: number;
  name: string;
  /** 구조지수 표의 줄 번호 */
  row: number;
  index: number;
  group: Group;
  eps?: boolean;
}
export interface HistUse {
  no: number;
  index: number;
  label: string;
  /** 그 번호에 든 대상 건물 전부(검색용) */
  text: string;
}
export interface HistYear {
  year: number;
  base: number;
  structures: { no: number; label: string; index: number }[];
  materials: HistMaterial[];
  uses: HistUse[];
  /** [하한(원/㎡), 지수] — 하한 이상 다음 하한 미만 */
  bands: [number, number][];
  life: Record<Group, number>;
  /** 최종잔존가치율(2009~2015년 Ⅰ·Ⅱ그룹 20%, 그 밖 10%) */
  final: Record<Group, number>;
}

type HistFile = { source: string; years: Record<string, HistYear> };

let cache: Promise<HistFile> | null = null;
/** 표 파일은 크기가 있어(약 300KB) 2025년 이전 날짜를 고를 때만 불러온다. */
export function loadHistYear(year: number): Promise<HistYear | null> {
  if (year < HIST_FROM_YEAR || year > HIST_TO_YEAR) return Promise.resolve(null);
  cache ??= import("./building-std-history.json").then((m) => (m.default ?? m) as unknown as HistFile);
  return cache.then((f) => f.years[String(year)] ?? null);
}

export function histMaterial(y: HistYear, id: number) {
  return y.materials.find((m) => m.id === id);
}
export function histUse(y: HistYear, no: number) {
  return y.uses.find((u) => u.no === no);
}

export function histLocation(y: HistYear, pricePerM2: number): { no: number; index: number } {
  let i = 0;
  while (i + 1 < y.bands.length && pricePerM2 >= y.bands[i + 1][0]) i++;
  return { no: i + 1, index: y.bands[i][1] };
}

/**
 * 잔가율 = 1 − (1 − 최종잔존가치율) / 내용연수 × (고시연도 − 신축연도), 최저 = 최종잔존가치율.
 * 책자의 연도별 "건물 신축연도별 잔가율표"(양도·상속증여 같은 표) 17년치 전부와 같은 값임을 확인했다.
 */
export function histResidual(y: HistYear, group: Group, builtYear: number): number {
  const N = y.life[group];
  const R = y.final[group];
  const n = Math.max(0, y.year - builtYear);
  if (n >= N) return R;
  return Math.max(R, Math.round((1 - ((1 - R) * n) / N) * 10000) / 10000);
}

/** 양도소득세 기준시가(조정률 없음) */
export function calcHistStd(y: HistYear, landPricePerM2: number, parts: StdPart[]): StdResult {
  const location = histLocation(y, landPricePerM2);
  const out: StdPartResult[] = parts.map((p) => {
    const m = histMaterial(y, p.structureNo)!;
    const u = histUse(y, p.useNo)!;
    const rr = histResidual(y, m.group, p.builtYear);
    const factors: Factor[] = [
      { label: "구조지수", value: m.index / 100, basis: `${m.row}. ${m.name}` },
      { label: "용도지수", value: u.index / 100, basis: `${u.no}. ${u.label}` },
      { label: "위치지수", value: location.index / 100, basis: `${location.no}번 구간` },
      { label: "잔가율", value: rr, basis: `${m.group}그룹 ${p.builtYear}년 신축` },
    ];
    let raw = y.base;
    for (const f of factors) raw *= f.value;
    const perM2 = Math.floor(Math.round(raw * 1e6) / 1e6 / 1000) * 1000;
    return { part: p, factors, adjust: 1, adjustBasis: [], perM2, perM2Raw: raw, amount: Math.round(perM2 * p.area) };
  });
  return { parts: out, total: out.reduce((s, r) => s + r.amount, 0), location };
}

const norm = (s: string) => s.replace(/[\s･·․ㆍ()（）,]/g, "").replace(/블럭/g, "블록").replace(/프리케스트/g, "프리캐스트");

/** 2026년 구조 번호 → 그해 구조 이름(이름이 같은 것만 고른다) */
const STRUCTURE_NAME: Record<number, string> = {
  1: "통나무조",
  2: "목구조",
  3: "철골철골철근콘크리트조",
  4: "철근콘크리트조",
  5: "철골조",
  6: "시멘트벽돌조",
  8: "조립식패널조",
  9: "경량철골조",
  104: "목조",
};

/** 건축물대장 구조 이름 → 그해 구조(materials id). 2026년 규칙으로 고른 구조와 이름이 같은 것이 그해 표에 하나 있을 때만. */
export function guessHistStructure(y: HistYear, name: string): number | null {
  const n26 = guessStructure(name);
  if (n26 === null) return null;
  const want = STRUCTURE_NAME[n26];
  if (!want) return null;
  const hit = y.materials.filter((m) => norm(m.name) === want || (want === "철골철골철근콘크리트조" && norm(m.name).startsWith("철골") && norm(m.name).endsWith("콘크리트조") && !norm(m.name).startsWith("철골조")));
  return hit.length === 1 ? hit[0].id : null;
}

/** 2026년 용도 번호 → 그해 표에서 찾을 글자(그 글자로 시작하는 항목이 하나일 때만 고른다) */
const USE_TERM: Record<number, string> = {
  2: "단독주택",
  13: "여객자동차터미널",
  15: "유흥주점",
  40: "풍속영업시설",
  18: "무도학원",
  14: "무도장",
  29: "사무소",
  41: "제1종제2종근린생활시설",
  44: "장례식장",
  48: "기타물품의제조",
  52: "냉동냉장창고외의창고",
};

/**
 * 층별개요 한 줄 → 그해 용도 번호. 기타용도(예: 노래연습장)가 그해 표의 한 항목에만 나오면 그 항목,
 * 아니면 2026년 규칙으로 고른 용도를 그해 표에서 같은 이름으로 찾는다. 하나로 안 정해지면 null(이용자가 고른다).
 */
export function guessHistFloorUse(y: HistYear, purpose: string, etc: string, area: number | null): { useNo: number | null; accessory: boolean; assumed?: boolean; note?: string; alternatives?: number[] } {
  const g = guessFloorUse(purpose, etc, area);
  if (g.accessory) return { useNo: null, accessory: true, ...(g.assumed ? { assumed: true, note: g.note } : {}) };
  const t = norm(etc);
  if (t.length >= 3) {
    const hit = y.uses.filter((u) => norm(u.text).includes(t));
    if (hit.length === 1) return { useNo: hit[0].no, accessory: false };
  }
  const term = g.useNo !== null ? USE_TERM[g.useNo] : undefined;
  if (!term) return { useNo: null, accessory: false };
  const hit = y.uses.filter((u) => u.text.split(" / ").some((b) => norm(b).startsWith(term)));
  return hit.length === 1 ? { useNo: hit[0].no, accessory: false, assumed: g.assumed, ...(g.note ? { note: g.note } : {}) } : { useNo: null, accessory: false };
}

/** 건물 주용도(층별개요 없을 때) → 그해 용도 번호 */
export function guessHistUse(y: HistYear, purpose: string): number | null {
  return guessHistFloorUse(y, purpose, "", null).useNo;
}
