/**
 * 필지고유번호(PNU) 19자리: 법정동코드(10) + 특수지구분(1: 일반, 2: 산) + 본번(4) + 부번(4).
 * 브이월드 국가중점데이터 API의 pnu 요청변수와 같은 형식.
 */

export function isPnu(v: string): boolean {
  return /^\d{19}$/.test(v);
}

export interface PnuParts {
  /** 법정동코드 10자리 */
  ldCode: string;
  /** 시군구코드 5자리 (건축HUB sigunguCd) */
  sigunguCd: string;
  /** 법정동코드 뒤 5자리 (건축HUB bjdongCd) */
  bjdongCd: string;
  /** 산 번지 여부 */
  mountain: boolean;
  bun: number;
  ji: number;
}

export function parsePnu(pnu: string): PnuParts {
  return {
    ldCode: pnu.slice(0, 10),
    sigunguCd: pnu.slice(0, 5),
    bjdongCd: pnu.slice(5, 10),
    mountain: pnu[10] === "2",
    bun: Number(pnu.slice(11, 15)),
    ji: Number(pnu.slice(15, 19)),
  };
}

/** 번지 표기: 316, 316-1, 산 12-3 */
export function lotLabel(pnu: string): string {
  const p = parsePnu(pnu);
  return `${p.mountain ? "산 " : ""}${p.bun}${p.ji ? `-${p.ji}` : ""}`;
}

/** 법정동코드 + 산 여부 + 본번·부번 → PNU */
export function makePnu(ldCode: string, mountain: boolean, bun: number, ji: number): string {
  return `${ldCode}${mountain ? "2" : "1"}${String(bun).padStart(4, "0")}${String(ji).padStart(4, "0")}`;
}

/**
 * 검색어 끝의 지번을 읽는다. "대치동 316-1" → {mountain:false, bun:316, ji:1, area:"대치동"}.
 * 산 번지는 "산12", "산 12-3" 모두 받는다. 지번이 없으면 null.
 */
export function readLotQuery(q: string): { area: string; mountain: boolean; bun: number; ji: number } | null {
  const m = q.trim().match(/^(.*?)(?:\s*(산)\s*)?(\d{1,4})(?:\s*-\s*(\d{1,4}))?(?:\s*번지)?$/);
  if (!m) return null;
  return { area: m[1].trim(), mountain: Boolean(m[2]), bun: Number(m[3]), ji: m[4] ? Number(m[4]) : 0 };
}
