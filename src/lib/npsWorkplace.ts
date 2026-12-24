/**
 * 국민연금 가입 사업장 찾기(브라우저·서버 공통 타입과 변환).
 * 자료: 국민연금공단 「국민연금 가입 사업장 내역」(공공데이터포털 3046071, 이용허락범위 제한 없음).
 * 제공 범위: 가입자 3명 이상 법인사업장, 10명 이상 개인사업장(2025.7. 이후). 당월고지금액 뜻은 포털 항목 설명 그대로.
 * 사업자등록번호는 앞 6자리만 주고받는다(공단 자료가 앞 6자리만 담는다).
 */

export interface NpsWorkplace {
  seq: string;
  name: string;
  /** 1 법인, 2 개인 */
  kind: "법인" | "개인" | "";
  address: string;
  /** 사업자등록번호 앞 6자리 */
  bNo6: string;
  /** 등록·탈퇴 */
  joined: boolean;
  /** 자료생성년월 YYYYMM */
  ym: string;
  /** 아래는 상세 조회 값. 상세를 못 받으면 null */
  members: number | null;
  billed: number | null;
  industry: string;
  industryCode: string;
  since: string;
  leftOn: string;
}

export interface NpsSearchResult {
  data: NpsWorkplace[];
  /** 이름으로 찾은 전체 수(보인 것보다 많을 수 있음) */
  total: number;
  /** 지역으로 거를 때 살펴본 수(이름으로 찾은 곳이 많으면 앞에서부터 일부만 살핀다) */
  scanned?: number;
  /** 상세를 못 받은 곳이 있으면 안내 */
  message?: string;
}

export const NPS_MAX_SHOWN = 20;

export const SIDO = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"] as const;

/** 도로명 주소 맨 앞 낱말이 고른 시도인지(예: "서울특별시", "강원특별자치도", "충청북도") */
export function inSido(address: string, sido: string): boolean {
  if (!sido) return true;
  const head = address.trim().split(/\s+/)[0] ?? "";
  const full: Record<string, string[]> = {
    충북: ["충청북도"],
    충남: ["충청남도"],
    전북: ["전라북도", "전북특별자치도"],
    전남: ["전라남도"],
    경북: ["경상북도"],
    경남: ["경상남도"],
  };
  return head.startsWith(sido) || (full[sido] ?? []).some((f) => head.startsWith(f));
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const numOrNull = (v: unknown) => {
  const s = str(v).replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
/** YYYYMMDD → YYYY.MM.DD */
/** 공단 자료는 날짜가 없을 때 00010101을 넣는다 */
const realDate = (v: unknown) => {
  const s = str(v);
  return /^\d{8}$/.test(s) && !s.startsWith("0001") ? s : "";
};
export const dot = (d: string) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}` : d);

export function toWorkplace(base: Record<string, unknown>, detail: Record<string, unknown> | null): NpsWorkplace {
  const styl = str(base.wkplStylDvcd);
  return {
    seq: str(base.seq),
    name: str(base.wkplNm),
    kind: styl === "1" ? "법인" : styl === "2" ? "개인" : "",
    address: str(base.wkplRoadNmDtlAddr),
    bNo6: str(base.bzowrRgstNo).replace(/\D/g, "").slice(0, 6),
    joined: str(detail?.wkplJnngStcd ?? base.wkplJnngStcd) !== "2",
    ym: str(base.dataCrtYm),
    members: detail ? numOrNull(detail.jnngpCnt) : null,
    billed: detail ? numOrNull(detail.crrmmNtcAmt) : null,
    industry: str(detail?.vldtVlKrnNm),
    industryCode: str(detail?.wkplIntpCd),
    since: realDate(detail?.adptDt),
    leftOn: realDate(detail?.scsnDt),
  };
}
