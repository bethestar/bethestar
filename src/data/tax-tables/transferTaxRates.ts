/**
 * 양도소득세 일반 누진세율 연혁 (소득세법 제104조 제1항 제1호)
 *
 * 토지·건물, 부동산에 관한 권리, 기타자산에 적용되는 "기본" 세율만 담았어요.
 * 단기 보유, 미등기, 비사업용 토지, 다주택 중과, 주식 세율은 아직 담지 않았어요.
 *
 * 출처: 국가법령정보센터 소득세법 제104조의 1996·1999·2000·2001·2002·2004·2005·2007·2008·2009·2014년
 * 각 1월 1일 시행본과 2026.7.1. 시행 현행본을 열어 확인(2026-12-12).
 *
 * 주의
 * - 제104조는 어떤 때는 자체 세율표를 두고, 어떤 때는 제55조 제1항(종합소득세율)을 따랐어요.
 *   2005~2008년에는 제55조가 8·17·26·35%였지만 제104조는 자체 표(9·18·27·36%)였어요.
 * - from 은 그 조문이 시행된 날이에요. 개정별 부칙 적용례 원문은 아직 대조 전이에요.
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
