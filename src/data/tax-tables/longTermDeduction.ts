/**
 * 장기보유특별공제율 연혁 (소득세법 제95조 제2항)
 *
 * 출처: 국가법령정보센터 소득세법 제95조의 시점별 시행본을 열어 옮김(2026-12-12 확인).
 * 확인한 시행본: 1996.1.1., 2001.1.1., 2002.12.18., 2005.1.1., 2006.1.1., 2008.1.1., 2008.3.21.,
 * 2009.1.1., 2010.1.1., 2012.7.1., 2016.7.1., 2018.7.1., 2019.1.1., 2020.7.1., 2020.8.28., 2021.1.1.,
 * 2021.7.1., 2026.7.1.(현행), 2028.1.1.(법률 제22151호, 2026.12.22. 공포본. 2026-12-22 확인).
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
 *
 * 2028.1.1. 이후 양도분(법률 제22151호 부칙 제1조 제1호·제11조)
 * - 주택은 "장기거주 소득공제"(제95조 제2항), 주택 외 토지·건물은 "장기보유 소득공제"(제3항)로 나뉘어요.
 *   그래서 주택인지(housing)를 알려 줘야 공제율을 고를 수 있어요.
 * - 비사업용 토지(제104조의3)는 공제가 없어요(제4항 제3호). 호출하는 쪽에서 0으로 봐야 해요.
 * - 주택 공제액에는 한도가 있어요(제5항). LtdPeriod.cap 참고.
 * - 등록임대주택·어린이집(제7항)은 rentYears 로 넣어요. 임대기간에도 표 1 거주기간별 공제율을 따로 찾아 더하고, 합계는
 *   1세대 1주택 80%·그 밖의 주택 30%까지예요. 대상 주택은 시행령에 맡겨졌는데 아직 없어요(2026-12-23 기준).
 *   재정경제부 「2026년 세제개편안」(2026.8.3.)은 등록임대주택 중 건설임대주택과 매입임대주택(조정대상지역 아파트 제외)이에요.
 *   TODO: 시행령이 공포되면 대상 요건을 확인해 고치기.
 * - 거주기간에 넣어 주는 기간(제6항), 재건축 공사기간(제8항) 특례는 담지 않았어요.
 * - "대통령령으로 정하는 1세대 1주택"의 2028년 이후 요건은 개정 시행령이 나오면 다시 확인해야 해요.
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
  /**
   * 1세대 1주택이 아닌 주택의 공제율(2028.1.1.부터). 보유기간별과 거주기간별 중 높은 것. 없으면 general 과 같음.
   * 이때 general 은 주택 외 토지·건물 공제율이에요.
   */
  house?: { hold: Steps; live: Steps };
  /** 주택 공제액 한도(원). 납세자별 연간이면서 양도 주택별 한도(제95조 제5항, 공동소유는 지분만큼 나눔). 없으면 한도 없음 */
  cap?: number;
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
    source: "2020.8.18. 개정 표 2(2020.8.28. 시행본은 옛 표, 2021.1.1. 시행본부터 새 표). 2027.12.31. 양도분까지",
  },
  {
    from: "2028-01-01",
    general: yearly(3, 6, 2, 15),
    oneHouseHold: yearly(3, 6, 2, 10),
    oneHouseLive: yearly(2, 12, 6, 10),
    smallHighPriced: null,
    house: { hold: yearly(3, 3, 1, 15), live: yearly(2, 4, 2, 15) },
    cap: 2_000_000_000,
    source: "법률 제22151호(2026.12.22. 공포, 2028.1.1. 시행) 제95조 제2항 표 1·표 2(양도일 2028.1.1.~2028.12.31.)·제3항·제5항, 부칙 제11조",
  },
  {
    from: "2029-01-01",
    general: yearly(3, 6, 2, 15),
    oneHouseHold: [],
    oneHouseLive: yearly(2, 16, 8, 10),
    smallHighPriced: null,
    house: { hold: [], live: yearly(2, 4, 2, 15) },
    cap: 1_000_000_000,
    source: "법률 제22151호 제95조 제2항 표 1·표 2(양도일 2029.1.1. 이후)·제3항·제5항",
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
 * 장기보유특별공제율(퍼센트). 2028.1.1. 이후 주택은 장기거주 소득공제율. 수록 전 날짜면 null.
 * rentYears: 제95조 제7항 대상 주택의 임대기간(어린이집 사용기간) 햇수. 2028.1.1. 이후 주택에만 쓰여요.
 *   2028년 표 1(보유·거주 중 높은 것)에서는 "보유" 와 "거주+임대" 를 비교해요(해석: 제7항은 거주기간 공제율에 더한다고만 적음).
 * 2028.1.1. 이후는 주택과 그 밖의 부동산 공제율이 달라서, housing 을 넘기지 않으면 null 을 돌려줘요(1세대 1주택은 제외).
 * holdYears·liveYears 는 꽉 채운 햇수(예: 9년 11개월 → 9).
 */
export function ltdRateOn(
  date: string,
  opt: { holdYears: number; oneHouse?: boolean; liveYears?: number; housing?: boolean; rentYears?: number },
): number | null {
  const p = ltdPeriodOn(date);
  if (!p) return null;
  if (opt.holdYears < 3) return 0;
  const rent = p.house ? pick(p.house.live, opt.rentYears ?? 0) : 0; // 제95조 제7항: 임대기간도 표 1 거주기간별 공제율
  if (!opt.oneHouse) {
    if (!p.house) return pick(p.general, opt.holdYears);
    if (opt.housing === undefined) return null;
    if (!opt.housing) return pick(p.general, opt.holdYears);
    return Math.max(pick(p.house.hold, opt.holdYears), Math.min(30, pick(p.house.live, opt.liveYears ?? 0) + rent));
  }
  const hold = pick(p.oneHouseHold ?? p.general, opt.holdYears);
  const live = p.oneHouseLive ? pick(p.oneHouseLive, opt.liveYears ?? 0) : 0;
  return Math.min(80, hold + live + rent);
}
