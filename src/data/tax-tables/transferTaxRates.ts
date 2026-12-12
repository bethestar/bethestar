/**
 * 양도소득세 일반 누진세율 연혁 (소득세법 제104조 제1항 제1호)
 *
 * 토지·건물, 부동산에 관한 권리, 기타자산에 적용되는 "기본" 세율만 담았어요.
 * 단기 보유·미등기는 아래에, 다주택·비사업용 토지 중과는 transferSurcharge.ts 에 있어요. 주식 세율은 아직 없어요.
 *
 * 출처: 국가법령정보센터 소득세법 제104조의 1996·1999·2000·2001·2002·2004·2005·2007·2008·2009·2014년
 * 각 1월 1일 시행본과 2026.7.1. 시행 현행본을 열어 확인(2026-12-12).
 *
 * 주의
 * - 제104조는 어떤 때는 자체 세율표를 두고, 어떤 때는 제55조 제1항(종합소득세율)을 따랐어요.
 *   2005~2008년에는 제55조가 8·17·26·35%였지만 제104조는 자체 표(9·18·27·36%)였어요.
 * - from 은 그 조문이 시행된 날이에요. 2017년까지의 개정은 부칙 시행일·적용례 원문과 대조했어요
 *   (시행 후 양도분부터 적용). 2021.6.1. 단기 보유 세율은 법률 제17477호 부칙 제1조 단서·제3조로 확인했어요.
 * - 2009.1.1. 이후는 2009·2014년 시행본과 현행본에서 제55조 준용을 확인했고, 그 사이 판은 하나씩 열어 보지 않았어요.
 * - 현행 제1호 괄호의 분양권 60% 등 자산별 예외는 이 표에 없어요.
 * - 1995.12.31. 전은 아직 담지 않았어요.
 */
import { incomeTaxTableOn, type Bracket } from "./incomeTaxRates.ts";

export type GeneralTransferRate = {
  /** 적용 시작일 (YYYY-MM-DD) */
  from: string;
  /** 자체 세율표. null 이면 그때의 제55조 제1항 세율표를 따름 */
  brackets: Bracket[] | null;
  source: string;
};

const M = 10_000; // 만원

export const GENERAL_TRANSFER_RATES: GeneralTransferRate[] = [
  {
    from: "1996-01-01",
    brackets: [
      { upTo: 3000 * M, rate: 30, base: 0 },
      { upTo: 6000 * M, rate: 40, base: 900 * M },
      { upTo: null, rate: 50, base: 2100 * M },
    ],
    source: "법률 제5031호(1996.1.1. 시행본) 제104조 제1항 제1호",
  },
  {
    from: "1999-01-01",
    brackets: [
      { upTo: 3000 * M, rate: 20, base: 0 },
      { upTo: 6000 * M, rate: 30, base: 600 * M },
      { upTo: null, rate: 40, base: 1500 * M },
    ],
    source: "법률 제5580호(1998.12.28. 공포, 1999.1.1. 시행본) 제104조 제1항 제1호",
  },
  {
    from: "2002-01-01",
    brackets: null,
    source: "법률 제6557호(2001.12.31. 공포, 2002.1.1. 시행본): 제55조 제1항의 세율",
  },
  {
    from: "2005-01-01",
    brackets: [
      { upTo: 1000 * M, rate: 9, base: 0 },
      { upTo: 4000 * M, rate: 18, base: 90 * M },
      { upTo: 8000 * M, rate: 27, base: 630 * M },
      { upTo: null, rate: 36, base: 1710 * M },
    ],
    source: "법률 제7319호(2004.12.31. 공포, 2005.1.1. 시행본) 제104조 제1항 제1호",
  },
  {
    from: "2009-01-01",
    brackets: null,
    source: "법률 제9270호(2008.12.26. 공포, 2009.1.1. 시행본): 제55조 제1항에 따른 세율",
  },
];

/** 그날 양도분의 일반 누진세율표. 수록 전 날짜면 null */
export function generalTransferBracketsOn(date: string): Bracket[] | null {
  let hit: GeneralTransferRate | null = null;
  for (const t of GENERAL_TRANSFER_RATES) if (t.from <= date) hit = t;
  if (!hit) return null;
  return hit.brackets ?? incomeTaxTableOn(date)?.brackets ?? null;
}

/** 일반 누진세율로 계산한 양도소득 산출세액(원, 원 미만 버림). 수록 전 날짜면 null */
export function generalTransferTaxOn(date: string, taxBase: number): number | null {
  const brackets = generalTransferBracketsOn(date);
  if (!brackets) return null;
  if (taxBase <= 0) return 0;
  let lower = 0;
  for (const b of brackets) {
    if (b.upTo === null || taxBase <= b.upTo) {
      return Math.floor(b.base + ((taxBase - lower) * b.rate) / 100);
    }
    lower = b.upTo;
  }
  return null;
}

/**
 * 단기 보유 세율 연혁 (소득세법 제104조 제1항 중 보유기간별 호)
 *
 * 토지·건물과 부동산에 관한 권리(제94조 제1항 제1호·제2호 자산)의 보유기간별 단일세율(퍼센트)이에요.
 * null 은 그 구간에 단기 세율이 따로 없어 일반 누진세율을 따른다는 뜻이에요.
 *
 * 출처: 제104조의 1996.1.1., 1999.1.1., 2000.1.1., 2001.1.1., 2002.1.1., 2002.12.18., 2004.1.1., 2005.1.1.,
 * 2006.1.1., 2007.1.1., 2008.1.1., 2009.1.1., 2010.1.1., 2011.1.1., 2013.1.1., 2014.1.1., 2021.1.1.,
 * 2021.6.1. 시행본과 현행본(2026-12-12 확인).
 *
 * 주의
 * - 둘 이상의 세율에 해당하면 높은 쪽을 적용하는 규정, 다주택·비사업용 토지 중과, 2009~2013년 한시 특례
 *   (당시 제104조 제6항), 분양권의 일반 세율 60%(현행 제1호 괄호)는 여기에 없어요.
 * - 2014.1.1.과 2021.1.1. 시행본의 해당 호가 같은 것을 확인했고, 그 사이 판은 하나씩 열어 보지 않았어요.
 * - 개정별 부칙 적용례 원문은 아직 대조 전이에요.
 */
export type ShortTermRate = {
  from: string;
  /** 보유 1년 미만 */
  under1: { housing: number | null; other: number | null };
  /** 보유 1년 이상 2년 미만 */
  from1to2: { housing: number | null; other: number | null };
  /** housing 에 들어가는 자산 */
  housingMeans: string;
  source: string;
};

export const SHORT_TERM_RATES: ShortTermRate[] = [
  {
    from: "1996-01-01",
    under1: { housing: 50, other: 50 },
    from1to2: { housing: 50, other: 50 },
    housingMeans: "구분 없음",
    source: "1996.1.1. 시행본 제104조 제1항 제2호: 2년 미만 50%",
  },
  {
    from: "1999-01-01",
    under1: { housing: 40, other: 40 },
    from1to2: { housing: 40, other: 40 },
    housingMeans: "구분 없음",
    source: "1999.1.1. 시행본 제2호: 2년 미만 40%",
  },
  {
    from: "2002-01-01",
    under1: { housing: 36, other: 36 },
    from1to2: { housing: null, other: null },
    housingMeans: "구분 없음",
    source: "2002.1.1. 시행본 제2호: 1년 미만 36%",
  },
  {
    from: "2004-01-01",
    under1: { housing: 50, other: 50 },
    from1to2: { housing: 40, other: 40 },
    housingMeans: "구분 없음",
    source: "2004.1.1. 시행본 제2호·제2호의2: 1~2년 40%, 1년 미만 50%",
  },
  {
    from: "2014-01-01",
    under1: { housing: 40, other: 50 },
    from1to2: { housing: null, other: 40 },
    housingMeans: "주택(딸린 토지 포함)·조합원입주권",
    source: "2014.1.1. 시행본 제2호·제3호",
  },
  {
    from: "2021-06-01",
    under1: { housing: 70, other: 50 },
    from1to2: { housing: 60, other: 40 },
    housingMeans: "주택(딸린 토지 포함)·조합원입주권·분양권",
    source: "2021.6.1. 시행본 제2호·제3호(2020.8.18. 개정). 현행본도 같음",
  },
];

/** 미등기양도자산 세율(퍼센트) 연혁 */
export const UNREGISTERED_RATES: { from: string; rate: number; source: string }[] = [
  { from: "1996-01-01", rate: 75, source: "1996.1.1. 시행본 제104조 제1항 제3호" },
  { from: "1999-01-01", rate: 65, source: "1999.1.1. 시행본 제3호" },
  { from: "2002-01-01", rate: 60, source: "2002.1.1. 시행본 제3호" },
  { from: "2004-01-01", rate: 70, source: "2004.1.1. 시행본 제3호. 현행 제10호도 70%" },
];

function latest<T extends { from: string }>(table: T[], date: string): T | null {
  let hit: T | null = null;
  for (const t of table) if (t.from <= date) hit = t;
  return hit;
}

/**
 * 단기 보유 단일세율(퍼센트). 단기 세율이 없으면(2년 이상 포함) null, 수록 전 날짜면 undefined.
 * holdYears 는 꽉 채운 햇수(11개월 → 0, 1년 6개월 → 1).
 */
export function shortTermRateOn(
  date: string,
  opt: { holdYears: number; housing: boolean },
): number | null | undefined {
  const t = latest(SHORT_TERM_RATES, date);
  if (!t) return undefined;
  if (opt.holdYears >= 2) return null;
  const band = opt.holdYears < 1 ? t.under1 : t.from1to2;
  return opt.housing ? band.housing : band.other;
}

/** 미등기양도자산 세율(퍼센트). 수록 전 날짜면 null */
export function unregisteredRateOn(date: string): number | null {
  return latest(UNREGISTERED_RATES, date)?.rate ?? null;
}
