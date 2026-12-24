/**
 * 임대주택 유형을 가르는 날짜와 조세특례제한법 특례의 숫자 (임대주택 유형 찾기에서 쓴다).
 *
 * 확인(2026-12-23): 국가법령정보센터 현행본·연혁본·부칙과 2027.1.1. 시행 예정본(법률 제22152호, 2026.12.22. 공포).
 * 소득세법 시행령 제167조의3①2호 가·다·마·바·아·자목의 숫자는 rentalHousingRules.ts에 있다.
 */
const L = "조세특례제한법";
const D = "조세특례제한법 시행령";

/** 준공공임대주택 등록 시작일(옛 임대주택법 제6조의2, 법률 제11870호 2013.12.5. 시행) */
export const LONG_FROM = "2013-12-05";

/** 제97조의3: 장기보유특별공제 50%·70% */
export const DEDUCTION_97_3 = {
  /** 등록 기한. 매입은 2020.12.31., 건설은 2022.12.31.까지 등록하면 50%·70%(법률 제19199호 부칙 제38조로 종전 규정) */
  buyTo: "2020-12-31",
  buildOldTo: "2022-12-31",
  /** 2023년부터 등록한 건설임대는 10년 70%만(법률 제20617호로 2027.12.31.까지 연장) */
  buildTo: "2027-12-31",
  /** 이 날 이후 신청한 아파트 매입임대와 단기 → 장기 변경 신고분 제외 */
  abolishedFrom: "2020-07-11",
  /** 임대개시일 기준시가 6억(수도권 밖 3억) 요건을 안 보는 취득·계약의 마지막 날 (대통령령 제29241호 부칙 제2조) */
  priceExemptTo: "2018-09-13",
  price: { capital: 600_000_000, other: 300_000_000 },
  /**
   * 단기 → 장기로 바꾼 집의 임대 시작일을 세는 법이 바뀐 날(대통령령 제29527호 부칙 제29조).
   * 그 전에 바꿨거나 이날 단기 임대가 8년을 넘었으면 단기 기간의 절반(5년까지)을 더하고, 그 밖에는 민간임대주택법 시행령 제34조①3호.
   */
  convertRuleFrom: "2019-02-12",
  convertHalfCapMonths: 60,
  half: { months: 96, rate: 50 },
  full: { months: 120, rate: 70 },
  source: `${L} 제97조의3, ${D} 제97조의3`,
} as const;

/** 제97조의4: 보유기간별 공제율에 더하는 비율(%p). 긴 기간부터 */
export const EXTRA_97_4 = {
  rates: [
    { months: 120, add: 10 },
    { months: 108, add: 8 },
    { months: 96, add: 6 },
    { months: 84, add: 4 },
    { months: 72, add: 2 },
  ],
  source: `${L} 제97조의4, ${D} 제97조의4(소득세법 시행령 제167조의3①2호 가목·다목 주택만)`,
} as const;

/** 제97조의5: 임대기간분 양도소득세 100% 감면 */
export const EXEMPT_97_5 = {
  /** 이날 이후 취득분부터 (법률 제12853호 부칙 제34조) */
  acquiredFrom: "2015-01-01",
  /** 이날까지 취득(계약하고 계약금을 낸 경우 포함) */
  acquiredTo: "2018-12-31",
  registerMonths: 3,
  months: 120,
  /** 이보다 앞서 등록한 준공공은 의무기간이 10년(법률 제13499호 부칙 제3조③, 옛 임대주택법 시행령). 아파트도 10년을 채울 수 있다 */
  oldDutyBefore: "2015-12-29",
  source: `${L} 제97조의5, ${D} 제97조의5`,
} as const;

export interface LegacyType {
  id: string;
  name: string;
  law: string;
  /** 받을 수 있는 혜택 한 줄 */
  gain: string;
  supply: "buy" | "both";
  /** 계약·취득 기간이 없는 유형: 날짜 대신 이용자가 고른 답으로 후보가 된다 */
  byChoice?: "builderRented";
  /** 취득 기간. contract = 계약일로 봄, acquired = 그때까지 임대도 시작해야 해 취득일로 봄, either = 둘 다 됨 */
  windows: { from: string | null; to: string; by: "contract" | "acquired" | "either" }[];
  /** 계약일을 안 넣었을 때, 기간이 끝나고 몇 개월 안에 취득했으면 계약일을 확인하게 할지. 준공된 집은 잔금까지가 짧다. 기본 36 */
  nearMonths?: number;
  /** 등록 기한(두 등록 가운데 늦은 날) */
  registeredTo?: string;
  nonCapital?: boolean;
  needs85?: boolean;
  deadline?: { capitalApt: string; other: string };
  /** 기간 밖일 때 이유 */
  outside: string;
  source: string;
}

/** 옛 유형. 날짜로 후보를 가린 뒤 legacyRental.ts가 요건을 하나씩 판정한다 */
export const LEGACY_TYPES: LegacyType[] = [
  {
    id: "97",
    name: "옛 장기임대주택",
    law: "조특법 §97",
    gain: "양도세 50% 감면 또는 면제",
    supply: "both",
    windows: [{ from: null, to: "2000-12-31", by: "acquired" }],
    needs85: true,
    deadline: { capitalApt: "2029-12-31", other: "2031-12-31" },
    outside: "2000년까지 임대를 시작한 집만 돼요",
    source: `${L} 제97조, ${D} 제97조`,
  },
  {
    id: "97-2",
    name: "신축임대주택",
    law: "조특법 §97의2",
    gain: "양도세 면제",
    supply: "both",
    windows: [{ from: "1999-08-20", to: "2001-12-31", by: "contract" }],
    needs85: true,
    deadline: { capitalApt: "2029-12-31", other: "2031-12-31" },
    outside: "1999.8.20.~2001.12.31.에 짓거나 계약한 집만 돼요",
    source: `${L} 제97조의2, ${D} 제97조의2`,
  },
  {
    id: "98",
    name: "옛 미분양 국민주택",
    law: "조특법 §98",
    gain: "양도세율 20%와 종합소득세 방식 중 선택",
    supply: "buy",
    windows: [
      { from: "1995-11-01", to: "1997-12-31", by: "either" },
      { from: "1998-03-01", to: "1998-12-31", by: "either" },
    ],
    needs85: true,
    deadline: { capitalApt: "2029-12-31", other: "2031-12-31" },
    outside: "1995.11.1.~1997.12.31. 또는 1998.3.1.~12.31.에 취득한 집만 돼요",
    source: `${L} 제98조, ${D} 제98조`,
  },
  {
    id: "na",
    name: "2003년 이전 등록 매입임대",
    law: "소득세법 시행령 §167의3 ①2호 나목",
    gain: "다주택 중과 배제",
    supply: "buy",
    windows: [{ from: null, to: "2003-10-29", by: "acquired" }],
    registeredTo: "2003-10-29",
    needs85: true,
    outside: "2003.10.29.까지 등록한 집만 돼요",
    source: "소득세법 시행령 제167조의3 제1항 제2호 나목",
  },
  {
    id: "ra",
    name: "지방 미분양 매입임대",
    law: "소득세법 시행령 §167의3 ①2호 라목",
    gain: "다주택 중과 배제",
    supply: "buy",
    windows: [{ from: "2008-06-11", to: "2009-06-30", by: "contract" }],
    nonCapital: true,
    outside: "2008.6.11.~2009.6.30.에 최초로 분양계약한 집만 돼요",
    source: "소득세법 시행령 제167조의3 제1항 제2호 라목",
  },
  {
    id: "98-6",
    name: "2011년 준공 후 미분양",
    law: "조특법 §98의6",
    gain: "취득 후 5년간 양도소득의 50% 공제",
    supply: "buy",
    windows: [{ from: "2011-03-29", to: "2011-12-31", by: "contract" }],
    nearMonths: 12,
    outside: "2011.3.29.~12.31.에 계약한 준공 후 미분양만 돼요",
    source: `${L} 제98조의6 제1항 제2호, ${D} 제98조의5`,
  },
  {
    id: "98-6-1",
    name: "건설사가 임대하던 2011년 미분양",
    law: "조특법 §98의6",
    gain: "취득 후 5년간 양도소득의 50% 공제",
    supply: "buy",
    byChoice: "builderRented",
    windows: [],
    outside: "건설사가 2011년까지 임대계약을 맺어 2년 이상 임대한 미분양을 처음 산 집만 돼요",
    source: `${L} 제98조의6 제1항 제1호, ${D} 제98조의5`,
  },
  {
    id: "98-8",
    name: "2015년 준공 후 미분양",
    law: "조특법 §98의8",
    gain: "취득 후 5년간 양도소득의 50% 공제",
    supply: "buy",
    windows: [{ from: "2015-01-01", to: "2015-12-31", by: "contract" }],
    nearMonths: 12,
    outside: "2015년에 최초로 계약한 준공 후 미분양만 돼요",
    source: `${L} 제98조의8, ${D} 제98조의7`,
  },
];

/** 옛 유형을 판정하는 양도일의 시작. 그 뒤 조문의 요건은 같고 양도 기한만 늘었다(연혁본 대조). 중과 배제 판정 범위와 같다 */
export const LEGACY_SOLD_FROM = "2017-01-01";

/** 옛 유형의 요건 숫자. 근거는 각 줄의 조문 */
export const LEGACY_LIMITS = {
  /** 임대기간 5년(제97조 등), 제97조는 10년이면 면제 */
  term: 60,
  exemptTerm: 120,
  /** 제97조①: 신축 시기와 임대 개시 기한, 단서의 매입임대 취득·임대 개시일 */
  a97: { builtFrom: "1986-01-01", builtTo: "2000-12-31", startTo: "2000-12-31", buyFrom: "1995-01-01", /** 이날까지 임대를 시작했으면 종전 조세감면규제법 제67조(법률 제5584호 부칙 제14조③) */ oldLawTo: "1994-12-31" },
  /** 제97조의2①: 이날부터 신축했거나, 그 전 신축 공동주택으로 이날 아무도 입주하지 않은 집 */
  a97_2: { builtFrom: "1999-08-20", builtTo: "2001-12-31" },
  /** 제98조①·③: 1998.3.1. 이후 취득분은 영 제98조⑤ */
  a98: { firstTo: "1997-12-31", secondFrom: "1998-03-01" },
  /** 소득세법 시행령 제167조의3①2호 나목·라목 */
  na: { startTo: "2003-10-29", price: 300_000_000 },
  ra: { price: 300_000_000 },
  /** 조특령 제98조의5②, 제98조의7②1호. builderFrom = 2011.3.29.까지 입주한 적 없는 집을 건설사가 2년 임대한 뒤 팔 수 있는 가장 이른 날 */
  a98_6: { leaseTo: "2011-12-31", builderFrom: "2013-03-29", price: 600_000_000, area: 149 },
  a98_8: { leaseTo: "2015-12-31", price: 600_000_000, area: 135 },
  /** 제98조의6·제98조의8 주택이 중과에서 빠지는 첫 양도일(영 제167조의3①5호, 대통령령 제28637호 부칙 제1조 제1호·제2조②) */
  surchargeFrom: "2018-04-01",
  /** 농어촌특별세법 제5조①1호 */
  farmTax: 20,
} as const;
