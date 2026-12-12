/**
 * 종합소득세 기본세율 연혁 (소득세법 제55조 제1항)
 *
 * 출처: 국가법령정보센터 소득세법 제55조의 시점별 시행본을 하나씩 열어 옮김(2026-12-12 확인).
 * 각 줄의 source 는 그 표가 처음 실린 개정법(공포번호·공포일)과 확인한 시행본이에요.
 *
 * 주의
 * - from 은 그 표가 시행된 날(과세기간 첫날)이에요. 2009년분·2010~2011년분은 조문 자체에
 *   "…기간에 발생하는 소득분"이라고 적혀 있어요. 나머지 개정의 부칙 적용례 원문은 아직 대조 전이에요.
 * - 1995.12.31 전 과세기간은 아직 담지 않았어요.
 * - 양도소득세가 이 표를 쓰는지는 양도 당시 소득세법 제104조에 따라요. 양도소득세율 연혁(제104조)은
 *   따로 정리할 예정이라, 이 표만으로 과거 양도분 세율을 판단하면 안 돼요.
 */

export type Bracket = {
  /** 이 구간의 상한(원). 마지막 구간은 null */
  upTo: number | null;
  /** 세율(퍼센트) */
  rate: number;
  /** 조문에 적힌 누진 기본세액(원) */
  base: number;
};

export type RateTable = {
  /** 적용 시작일 (YYYY-MM-DD) */
  from: string;
  brackets: Bracket[];
  source: string;
};

const M = 10_000; // 만원

export const INCOME_TAX_RATES: RateTable[] = [
  {
    from: "1996-01-01",
    brackets: [
      { upTo: 1000 * M, rate: 10, base: 0 },
      { upTo: 4000 * M, rate: 20, base: 100 * M },
      { upTo: 8000 * M, rate: 30, base: 700 * M },
      { upTo: null, rate: 40, base: 1900 * M },
    ],
    source: "법률 제5031호(1995.12.29. 공포, 1996.1.1. 시행본)",
  },
  {
    from: "2002-01-01",
    brackets: [
      { upTo: 1000 * M, rate: 9, base: 0 },
      { upTo: 4000 * M, rate: 18, base: 90 * M },
      { upTo: 8000 * M, rate: 27, base: 630 * M },
      { upTo: null, rate: 36, base: 1710 * M },
    ],
    source: "법률 제6557호(2001.12.31. 공포, 2002.1.1. 시행본)",
  },
  {
    from: "2005-01-01",
    brackets: [
      { upTo: 1000 * M, rate: 8, base: 0 },
      { upTo: 4000 * M, rate: 17, base: 80 * M },
      { upTo: 8000 * M, rate: 26, base: 590 * M },
      { upTo: null, rate: 35, base: 1630 * M },
    ],
    source: "법률 제7319호(2004.12.31. 공포, 2005.1.1. 시행본)",
  },
  {
    from: "2008-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 8, base: 0 },
      { upTo: 4600 * M, rate: 17, base: 96 * M },
      { upTo: 8800 * M, rate: 26, base: 674 * M },
      { upTo: null, rate: 35, base: 1766 * M },
    ],
    source: "법률 제8825호(2007.12.31. 공포, 2008.1.1. 시행본)",
  },
  {
    from: "2009-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 6, base: 0 },
      { upTo: 4600 * M, rate: 16, base: 72 * M },
      { upTo: 8800 * M, rate: 25, base: 616 * M },
      { upTo: null, rate: 35, base: 1666 * M },
    ],
    source: "법률 제9270호(2008.12.26. 공포) 제55조 제1항 제1호: 2009.1.1.~2009.12.31. 발생 소득분",
  },
  {
    from: "2010-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 6, base: 0 },
      { upTo: 4600 * M, rate: 15, base: 72 * M },
      { upTo: 8800 * M, rate: 24, base: 582 * M },
      { upTo: null, rate: 35, base: 1590 * M },
    ],
    source: "법률 제9897호(2009.12.31. 공포) 제55조 제1항 제1호: 2010.1.1.~2011.12.31. 발생 소득분",
  },
  {
    from: "2012-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 6, base: 0 },
      { upTo: 4600 * M, rate: 15, base: 72 * M },
      { upTo: 8800 * M, rate: 24, base: 582 * M },
      { upTo: 30000 * M, rate: 35, base: 1590 * M },
      { upTo: null, rate: 38, base: 9010 * M },
    ],
    source: "법률 제11146호(2012.1.1. 공포·시행본)",
  },
  {
    from: "2014-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 6, base: 0 },
      { upTo: 4600 * M, rate: 15, base: 72 * M },
      { upTo: 8800 * M, rate: 24, base: 582 * M },
      { upTo: 15000 * M, rate: 35, base: 1590 * M },
      { upTo: null, rate: 38, base: 3760 * M },
    ],
    source: "법률 제12169호(2014.1.1. 공포·시행본)",
  },
  {
    from: "2017-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 6, base: 0 },
      { upTo: 4600 * M, rate: 15, base: 72 * M },
      { upTo: 8800 * M, rate: 24, base: 582 * M },
      { upTo: 15000 * M, rate: 35, base: 1590 * M },
      { upTo: 50000 * M, rate: 38, base: 3760 * M },
      { upTo: null, rate: 40, base: 17060 * M },
    ],
    source: "법률 제14389호(2016.12.20. 공포, 2017.1.1. 시행본)",
  },
  {
    from: "2018-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 6, base: 0 },
      { upTo: 4600 * M, rate: 15, base: 72 * M },
      { upTo: 8800 * M, rate: 24, base: 582 * M },
      { upTo: 15000 * M, rate: 35, base: 1590 * M },
      { upTo: 30000 * M, rate: 38, base: 3760 * M },
      { upTo: 50000 * M, rate: 40, base: 9460 * M },
      { upTo: null, rate: 42, base: 17460 * M },
    ],
    source: "법률 제15225호(2017.12.19. 공포, 2018.1.1. 시행본)",
  },
  {
    from: "2021-01-01",
    brackets: [
      { upTo: 1200 * M, rate: 6, base: 0 },
      { upTo: 4600 * M, rate: 15, base: 72 * M },
      { upTo: 8800 * M, rate: 24, base: 582 * M },
      { upTo: 15000 * M, rate: 35, base: 1590 * M },
      { upTo: 30000 * M, rate: 38, base: 3760 * M },
      { upTo: 50000 * M, rate: 40, base: 9460 * M },
      { upTo: 100000 * M, rate: 42, base: 17460 * M },
      { upTo: null, rate: 45, base: 38460 * M },
    ],
    source: "2020.12.29. 개정(2021.1.1. 시행본에서 확인)",
  },
  {
    from: "2023-01-01",
    brackets: [
      { upTo: 1400 * M, rate: 6, base: 0 },
      { upTo: 5000 * M, rate: 15, base: 84 * M },
      { upTo: 8800 * M, rate: 24, base: 624 * M },
      { upTo: 15000 * M, rate: 35, base: 1536 * M },
      { upTo: 30000 * M, rate: 38, base: 3706 * M },
      { upTo: 50000 * M, rate: 40, base: 9406 * M },
      { upTo: 100000 * M, rate: 42, base: 17406 * M },
      { upTo: null, rate: 45, base: 38406 * M },
    ],
    source: "법률 제19196호(2022.12.31. 공포, 2023.1.1. 시행본). 2026.7.1. 시행 현행본도 같음",
  },
];

/** 표가 시작되는 날. 이 날 전은 아직 담지 않았어요. */
export const INCOME_TAX_RATES_FROM = INCOME_TAX_RATES[0].from;

/** 그날 적용되는 세율표. 수록 전 날짜면 null */
export function incomeTaxTableOn(date: string): RateTable | null {
  let hit: RateTable | null = null;
  for (const t of INCOME_TAX_RATES) if (t.from <= date) hit = t;
  return hit;
}

/** 과세표준에 세율표를 적용한 산출세액(원, 원 미만 버림). 수록 전 날짜면 null */
export function incomeTaxOn(date: string, taxBase: number): number | null {
  const t = incomeTaxTableOn(date);
  if (!t) return null;
  if (taxBase <= 0) return 0;
  let lower = 0;
  for (const b of t.brackets) {
    if (b.upTo === null || taxBase <= b.upTo) {
      return Math.floor(b.base + ((taxBase - lower) * b.rate) / 100);
    }
    lower = b.upTo;
  }
  return null;
}
