import type { CommercialPrice } from "./types";

/**
 * 필지 하나의 전 연도 상업용건물·오피스텔 기준시가 묶음(realty_commercial_lots.data 를 gzip 푼 JSON).
 * u: 동·층·호 목록, y: 연도별 { d: 고시일자, n: 건물명들, b?: 호별 건물명 번호, p: ㎡당 가격, a: 전용면적, s: 공유면적 } (u 와 같은 순서, 없는 호는 null)
 * 만드는 쪽: scripts/import-nts-commercial.mjs
 */
export interface CommercialLot {
  v: 1;
  u: [string, string, string][];
  y: Record<string, { d: string; n: string[]; b?: (number | null)[]; p: (number | null)[]; a: (number | null)[]; s: (number | null)[] }>;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** 연도마다 적는 법이 조금씩 달라 비교할 때만 맞춘다: 호 끝의 "호", 동의 "(단일)"·"동"·"-" */
const normHo = (s: string) => s.replace(/\s+/g, "").replace(/호$/, "");
const normDong = (s: string) => {
  const t = s.replace(/\s+/g, "").replace(/\(단일\)/g, "").replace(/동$/, "");
  return t === "-" || t === "단일" ? "" : t;
};

function row(lot: CommercialLot, year: string, i: number): CommercialPrice | null {
  const e = lot.y[year];
  const price = num(e.p[i]);
  if (price === null && num(e.a[i]) === null) return null;
  const [dong, floor, ho] = lot.u[i];
  const bi = e.b ? e.b[i] : 0;
  return {
    year: Number(year),
    noticeDate: e.d ?? "",
    building: e.n[bi ?? 0] ?? "",
    dong,
    floor,
    ho,
    pricePerM2: price,
    privateArea: num(e.a[i]),
    sharedArea: num(e.s[i]),
  };
}

/** 가장 최근 고시연도에 있는 호 전부 (호 고르기용) */
export function latestUnits(lot: CommercialLot): CommercialPrice[] {
  const years = Object.keys(lot.y).sort();
  const last = years[years.length - 1];
  if (!last) return [];
  const out: CommercialPrice[] = [];
  for (let i = 0; i < lot.u.length; i++) {
    const r = row(lot, last, i);
    if (r) out.push(r);
  }
  return out;
}

/**
 * 고른 동·층·호의 연도별 가격.
 * 같은 동·층·호가 그해에 없으면, 그해 같은 층에 호 번호(끝의 "호" 무시)가 같은 호가 하나뿐이고
 * 동 이름이 (단일·- 표기를 빼고) 같거나 그해 동이 하나뿐일 때 그 호로 본다. 둘 이상이면 보이지 않는다.
 */
export function unitHistory(lot: CommercialLot, dong: string, floor: string, ho: string): CommercialPrice[] {
  const exact = lot.u.findIndex(([d, f, h]) => d === dong && f === floor && h === ho);
  const out: CommercialPrice[] = [];
  for (const year of Object.keys(lot.y).sort().reverse()) {
    let r = exact >= 0 ? row(lot, year, exact) : null;
    if (!r) {
      const present = lot.u.map((_, i) => i).filter((i) => row(lot, year, i) !== null);
      const dongs = new Set(present.map((i) => normDong(lot.u[i][0])));
      const cand = present.filter((i) => lot.u[i][1] === floor && normHo(lot.u[i][2]) === normHo(ho) && (normDong(lot.u[i][0]) === normDong(dong) || dongs.size === 1));
      if (cand.length === 1) r = row(lot, year, cand[0]);
      if (r) r = { ...r, dong, floor, ho };
    }
    if (r) out.push(r);
  }
  return out;
}
