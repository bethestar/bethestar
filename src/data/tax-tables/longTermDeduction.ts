/**
 * 장기보유특별공제율 연혁 (소득세법 제95조 제2항)
 *
 * 출처: 국가법령정보센터 소득세법 제95조의 시점별 시행본을 열어 옮김(2026-12-12 확인).
 * 확인한 시행본: 1996.1.1., 2001.1.1., 2002.12.18., 2005.1.1., 2006.1.1., 2008.1.1., 2008.3.21.,
 * 2009.1.1., 2010.1.1., 2012.7.1., 2016.7.1., 2018.7.1., 2019.1.1., 2020.7.1., 2020.8.28., 2021.1.1.,
 * 2021.7.1., 2026.7.1.(현행).
 *
 * 주의
 * - 공제율 표만 담았어요. 공제 대상에서 빠지는 자산(미등기, 시기별 다주택·비사업용 토지 중과 대상,
 *   현행 제104조 제7항 자산 등)과 조합원입주권, 보유기간 기산 특례, 고가주택 계산(제3항),
 *   현행 제5항(주택 아닌 건물을 주택으로 바꾼 경우)은 담지 않았어요.
 * - "1세대 1주택"은 양도세가 과세되는 대통령령으로 정한 1세대 1주택이에요. 요건(거주기간 등)은
 *   시행령에 있고 이 표에 없어요.
 * - from 은 그 표가 실린 조문이 시행된 날이에요. 2017년까지의 개정은 부칙 시행일·적용례 원문과 대조했어요
 *   (시행 후 양도분부터 적용). 2018년 뒤는 법률 제15225호·제17477호(2021.1.1. 시행, 시행 이후 양도분) 부칙을 대조했어요.
 * - 1995.12.31. 전은 아직 담지 않았어요.
 */

/** [몇 년 이상, 공제율(퍼센트)] 을 오름차순으로 */
export type Steps = [years: number, rate: number][];

export type LtdPeriod = {
  /** 적용 시작일 (YYYY-MM-DD) */
  from: string;
  /** 일반 자산(표 1) */
  general: Steps;
  /** 1세대 1주택 보유기간별. null 이면 일반과 같음 */
  oneHouseHold: Steps | null;
  /** 1세대 1주택 거주기간별(보유 3년 이상일 때). null 이면 거주기간 공제 없음 */
  oneHouseLive: Steps | null;
  /** 기준면적 미만 고가주택 특례(2003.1.1.~2005.12.31.). 없으면 null */
  smallHighPriced: Steps | null;
  source: string;
};

/** start 년에 startRate, 해마다 step 씩 올라 last 년까지 */
function yearly(start: number, startRate: number, step: number, last: number): Steps {
  const out: Steps = [];
  for (let y = start; y <= last; y++) out.push([y, startRate + step * (y - start)]);
  return out;
}

const OLD_GENERAL: Steps = [
  [3, 10],
  [5, 15],
  [10, 30],
];
/** 3년 10, 4년 12, 5년 15, 이후 해마다 3 */
const G2008: Steps = [[3, 10], [4, 12], ...yearly(5, 15, 3, 10)];

export const LONG_TERM_DEDUCTION: LtdPeriod[] = [
  {
    from: "1996-01-01",
    general: OLD_GENERAL,
    oneHouseHold: null,
    oneHouseLive: null,
    smallHighPriced: null,
    source: "법률 제5031호(1996.1.1. 시행본) 제95조 제2항 각 호",
  },
  {
    from: "2003-01-01",
    general: OLD_GENERAL,
    oneHouseHold: null,
    oneHouseLive: null,
    smallHighPriced: [
      [3, 10],
      [5, 25],
      [10, 50],
    ],
    source: "법률 제6781호(2002.12.18. 공포) 제95조 제2항 제2호·제3호 괄호, 부칙 제1조 단서(제95조는 2003.1.1. 시행)",
  },
  {
    from: "2006-01-01",
    general: OLD_GENERAL,
    oneHouseHold: [...OLD_GENERAL, [15, 45]],
    oneHouseLive: null,
    smallHighPriced: null,
    source: "법률 제7837호(2005.12.31. 공포, 2006.1.1. 시행본) 제95조 제2항 제3호 단서",
  },
  {
    from: "2008-01-01",
    general: G2008,
    oneHouseHold: [[3, 10], [4, 12], ...yearly(5, 15, 3, 15)],
    oneHouseLive: null,
    smallHighPriced: null,
    source: "법률 제8825호(2007.12.31. 공포, 2008.1.1. 시행본): 1세대 1주택이 아니면 30% 한도",
  },
  {
    from: "2008-03-21",
    general: G2008,
    oneHouseHold: yearly(3, 12, 4, 20),
    oneHouseLive: null,
    smallHighPriced: null,
    source: "법률 제8911호(2008.3.21. 공포·시행본) 표 1·표 2",
  },
  {
    from: "2009-01-01",
    general: G2008,
    oneHouseHold: yearly(3, 24, 8, 10),
    oneHouseLive: null,
    smallHighPriced: null,
    source: "법률 제9270호(2008.12.26. 공포, 2009.1.1. 시행본) 표 2",
  },
  {
    from: "2019-01-01",
    general: yearly(3, 6, 2, 15),
    oneHouseHold: yearly(3, 24, 8, 10),
    oneHouseLive: null,
    smallHighPriced: null,
    source: "2017.12.19. 개정 표 1(2018.7.1. 시행본은 옛 표, 2019.1.1. 시행본부터 새 표)",
  },
  {
    from: "2021-01-01",
    general: yearly(3, 6, 2, 15),
    oneHouseHold: yearly(3, 12, 4, 10),
    oneHouseLive: [[2, 8], ...yearly(3, 12, 4, 10)],
    smallHighPriced: null,
    source: "2020.8.18. 개정 표 2(2020.8.28. 시행본은 옛 표, 2021.1.1. 시행본부터 새 표). 현행본도 같음",
  },
];

export const LONG_TERM_DEDUCTION_FROM = LONG_TERM_DEDUCTION[0].from;

function pick(steps: Steps, years: number): number {
  let rate = 0;
  for (const [y, r] of steps) if (years >= y) rate = r;
  return rate;
}

/** 그날 양도분에 적용되는 공제율 표. 수록 전 날짜면 null */
export function ltdPeriodOn(date: string): LtdPeriod | null {
  let hit: LtdPeriod | null = null;
  for (const p of LONG_TERM_DEDUCTION) if (p.from <= date) hit = p;
  return hit;
}

/**
 * 장기보유특별공제율(퍼센트). 수록 전 날짜면 null.
 * holdYears·liveYears 는 꽉 채운 햇수(예: 9년 11개월 → 9).
 */
export function ltdRateOn(
  date: string,
  opt: { holdYears: number; oneHouse?: boolean; liveYears?: number },
): number | null {
  const p = ltdPeriodOn(date);
  if (!p) return null;
  if (opt.holdYears < 3) return 0;
  if (!opt.oneHouse) return pick(p.general, opt.holdYears);
  const hold = pick(p.oneHouseHold ?? p.general, opt.holdYears);
  const live = p.oneHouseLive ? pick(p.oneHouseLive, opt.liveYears ?? 0) : 0;
  return hold + live;
}
