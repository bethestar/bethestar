/**
 * 종합부동산세 합산배제 임대주택(종합부동산세법 시행령 제3조 제1항)의 날짜·금액·기간.
 *
 * 확인(2026-12-23): 국가법령정보센터 현행본(대통령령 제36132호, 2026.2.27.)·연혁본·부칙.
 * 2027.1.1. 시행 예정인 종합부동산세법(법률 제22153호)은 항 번호만 옮기고 합산배제 임대주택의 내용은 같다.
 */
const D = "종합부동산세법 시행령";

/** 판정하는 과세연도. 2021년 이전은 요건이 달라 판정하지 않는다 */
export const CRT_YEARS = [2022, 2023, 2024, 2025, 2026, 2027] as const;

export type CrtClauseNo = 1 | 2 | 3 | 4 | 6 | 7 | 8 | 10 | 11;
export interface CrtClause {
  no: CrtClauseNo;
  name: string;
  /** 계속 임대해야 하는 햇수. 제4호는 임대 전이라 없음 */
  years: number | null;
  /** 2호 이상이어야 하는지(제1·7·10호는 같은 시·도에서, 제3조 제5항) */
  two: boolean;
  /** 임대료 5% 요건 */
  rentCap: boolean;
}
export const CRT_CLAUSES: Record<CrtClauseNo, CrtClause> = {
  1: { no: 1, name: "건설임대", years: 5, two: true, rentCap: true },
  2: { no: 2, name: "매입임대", years: 5, two: false, rentCap: true },
  3: { no: 3, name: "2005.1.5. 이전부터 임대한 집", years: 5, two: true, rentCap: false },
  4: { no: 4, name: "아직 세놓지 않은 건설임대", years: null, two: false, rentCap: false },
  6: { no: 6, name: "지방 미분양 매입임대", years: 5, two: false, rentCap: false },
  7: { no: 7, name: "장기일반 건설임대", years: 10, two: true, rentCap: true },
  8: { no: 8, name: "장기일반 매입임대", years: 10, two: false, rentCap: true },
  10: { no: 10, name: "6년 단기 건설임대", years: 6, two: true, rentCap: true },
  11: { no: 11, name: "6년 단기 매입임대", years: 6, two: false, rentCap: true },
};

const EOK = 100_000_000;
/** 공시가격 한도(원). big = 30호 이상 임대(2025년 납세의무 성립분부터, 제35352호 부칙 제2조①) */
export const CRT_PRICE = {
  build: { few: 9 * EOK, big: 12 * EOK },
  /** 2021.2.17. 전에 사용승인을 받은 건설임대(제31447호 부칙 제2조로 종전 한도) */
  buildOld: 6 * EOK,
  buy: { capital: { few: 6 * EOK, big: 9 * EOK }, other: { few: 3 * EOK, big: 6 * EOK } },
  short6Build: 6 * EOK,
  short6Buy: { capital: 4 * EOK, other: 2 * EOK },
  before2005: 3 * EOK,
  unsold: 3 * EOK,
  source: `${D} 제3조 제1항 제1호·제2호·제3호·제4호·제6호·제7호·제8호·제10호·제11호`,
} as const;

export const CRT_DATES = {
  /** 제1호·제2호 민간임대주택의 등록 기한. 법문은 2018.3.31.이지만 토요일이라 2018.4.2.까지 인정(서면-2020-법규재산-3534) */
  oldRegTo: "2018-04-02",
  /** 제3호: 이날 이전부터 임대사업자로 임대 */
  before2005: "2005-01-05",
  /** 제6호: 미분양주택의 최초 분양계약 기간 */
  unsoldFrom: "2008-06-11",
  unsoldTo: "2009-06-30",
  /** 임대료 5% 요건: 이날 이후 체결·갱신한 계약부터(제29524호 부칙 제3조) */
  rentCapFrom: "2019-02-12",
  /** 이날까지 취득(계약)했으면 조정대상지역 제외를 받지 않음(제29243호 부칙 제2조②, 제11호 나목1)) */
  adjustedExemptTo: "2018-09-13",
  /** 법인: 이날까지 등록을 신청했으면 조정대상지역 제외를 받지 않음(제8호 나목2), 제11호 나목2)) */
  corpExemptTo: "2020-06-17",
  /** 이날 이후 신청한 아파트 장기 매입임대와 단기에서 장기로 바꾼 집 제외(제6·7·8호) */
  abolishedFrom: "2020-07-11",
  /** 이날 전에 등록을 신청한 장기일반은 8년(제31085호 부칙 제3조·제4조) */
  tenYearsFrom: "2020-08-18",
  /** 건설임대 공시가격 한도 9억원: 이날 이후 사용승인분(제31447호 부칙 제2조, 2022.8.2. 개정) */
  buildCapFrom: "2021-02-17",
} as const;

/** 30호 이상 임대의 높은 한도와 6년 단기(제10·11호)가 시작된 과세연도 */
export const CRT_BIG_FROM_YEAR = 2025;
/** 세입자가 나간 뒤 이 개월 안에 다시 임대하면 계속 임대로 봄(제3조 제7항 제4호) */
export const CRT_VACANT_MONTHS = 24;
/** 세놓지 않은 건설임대: 사용승인 뒤 이 개월까지(제1항 제4호 다목) */
export const CRT_NEVER_MONTHS = 24;

/** 보유현황 신고기간 종료일(법 제8조 제3항). 2023년은 9.30.~10.3.이 주말과 공휴일이라 다음 날(국세기본법 제5조) */
export const crtDeadline = (year: number) => (year === 2023 ? "2023-10-04" : `${year}-09-30`);
