/**
 * 장기임대주택 규칙 표 — 양도소득세 중과 배제(소득세법 시행령 제167조의3·제167조의10)와
 * 거주주택 비과세 특례(같은 영 제155조 제20항~제23항), 직전거주주택보유주택 금액 계산(제161조).
 *
 * 출처: 국가법령정보센터 소득세법 시행령 2026.12.3. 시행본과 제167조의3·제155조의 2018년 이후 시행본 전부,
 * 제161조의 2011.10.14. 이후 시행본 전부, 아래 줄마다 적은 부칙을 열어 확인(2026-12-22).
 *
 * 주의
 * - 기준이 되는 날이 규정마다 달라요. 등록일(registered) / 등록 신청일(applied) / 양도일(sold) / 말소일(cancelled).
 * - 나목(2003.10.29. 이전 등록)·라목(2008.6.11.~2009.6.30. 미분양)은 담지 않았어요.
 * - 가·다목의 등록 기한은 법문이 2018.3.31.이지만 토요일이라 2018.4.2.까지고, 신청한 날이 아니라 등록된 날로 본다(서면-2021-법규재산-3280).
 * - 2018.4.1. 전 양도분은 가·다목에 등록 기한이 없었고 마·바목은 없었어요. 그 전에 판 집은 등록도 2018.3.31. 이전이라 표를 그대로 써요.
 */

const D = "소득세법 시행령";

/** 제167조의3 제1항 제2호의 목 */
export type RentalClause = "가" | "다" | "마" | "바" | "아" | "자";

export interface RentalClauseRule {
  clause: RentalClause;
  label: string;
  /** 매입(buy) / 건설(build) */
  supply: "buy" | "build";
  /** 이 목이 적용되는 양도일 시작 */
  soldFrom: string;
  /** 등록 기간. 가·다목은 사업자등록과 임대사업자 등록을 모두 이 날까지 */
  registeredFrom: string | null;
  registeredTo: string | null;
  /** 의무로 임대할 햇수. 등록 신청일로 갈린다(먼저 맞는 줄) */
  years: { appliedBefore: string | null; years: number }[];
  /** 기준시가 상한(원). 등록일로 갈린다(먼저 맞는 줄). other = 수도권 밖. at = 임대개시일 당시(rent) / 취득 당시(acquired) */
  price: { registeredBefore: string | null; capital: number; other: number; at?: "acquired" }[];
  /** 최소 호수 */
  units: number;
  /** 대지 298㎡·연면적(공동주택은 전용) 149㎡ 이하 */
  areaLimit: boolean;
  source: string;
}

const EOK = 100_000_000;

export const RENTAL_CLAUSES: RentalClauseRule[] = [
  {
    clause: "가",
    label: "2018.3.31.까지 등록한 매입임대",
    supply: "buy",
    soldFrom: "2018-04-01",
    registeredFrom: null,
    registeredTo: "2018-04-02",
    years: [{ appliedBefore: null, years: 5 }],
    // 대통령령 제23218호 부칙 제3조: 임대개시일 가액은 2011.10.14. 이후 임대주택법에 따라 등록한 주택부터, 그 전 등록은 취득 당시
    price: [
      { registeredBefore: "2011-10-14", capital: 6 * EOK, other: 3 * EOK, at: "acquired" },
      { registeredBefore: null, capital: 6 * EOK, other: 3 * EOK },
    ],
    units: 1,
    areaLimit: false,
    source: `${D} 제167조의3 제1항 제2호 가목(등록 기한은 대통령령 제28637호, 2018.4.1. 시행), 대통령령 제23218호 부칙 제3조`,
  },
  {
    clause: "다",
    label: "2018.3.31.까지 등록한 건설임대",
    supply: "build",
    soldFrom: "2018-04-01",
    registeredFrom: null,
    registeredTo: "2018-04-02",
    years: [{ appliedBefore: null, years: 5 }],
    // 가목과 같은 부칙(대통령령 제23218호 부칙 제3조)
    price: [
      { registeredBefore: "2011-10-14", capital: 6 * EOK, other: 6 * EOK, at: "acquired" },
      { registeredBefore: null, capital: 6 * EOK, other: 6 * EOK },
    ],
    units: 2,
    areaLimit: true,
    source: `${D} 제167조의3 제1항 제2호 다목(등록 기한은 대통령령 제28637호, 2018.4.1. 시행), 대통령령 제23218호 부칙 제3조`,
  },
  {
    clause: "마",
    label: "장기일반 매입임대",
    supply: "buy",
    soldFrom: "2018-04-01",
    registeredFrom: null,
    registeredTo: null,
    // 대통령령 제31083호 부칙 제4조 제2항·제5조: 2020.8.18. 전 등록 신청분은 8년
    years: [
      { appliedBefore: "2020-08-18", years: 8 },
      { appliedBefore: null, years: 10 },
    ],
    price: [{ registeredBefore: null, capital: 6 * EOK, other: 3 * EOK }],
    units: 1,
    areaLimit: false,
    source: `${D} 제167조의3 제1항 제2호 마목, 대통령령 제31083호 부칙 제4조 제2항·제5조`,
  },
  {
    clause: "바",
    label: "장기일반 건설임대",
    supply: "build",
    soldFrom: "2018-04-01",
    registeredFrom: null,
    registeredTo: null,
    years: [
      { appliedBefore: "2020-08-18", years: 8 },
      { appliedBefore: null, years: 10 },
    ],
    // 대통령령 제35349호 부칙 제15조 제1항: 9억원은 2025.2.28. 이후 등록한 주택부터
    price: [
      { registeredBefore: "2025-02-28", capital: 6 * EOK, other: 6 * EOK },
      { registeredBefore: null, capital: 9 * EOK, other: 9 * EOK },
    ],
    units: 2,
    areaLimit: true,
    source: `${D} 제167조의3 제1항 제2호 바목, 대통령령 제35349호 부칙 제15조 제1항, 제31083호 부칙 제4조 제2항·제5조`,
  },
  {
    clause: "아",
    label: "6년 단기 매입임대",
    supply: "buy",
    soldFrom: "2025-06-04",
    registeredFrom: "2025-06-04",
    registeredTo: null,
    years: [{ appliedBefore: null, years: 6 }],
    price: [{ registeredBefore: null, capital: 4 * EOK, other: 2 * EOK }],
    units: 1,
    areaLimit: false,
    source: `${D} 제167조의3 제1항 제2호 아목, 대통령령 제35349호 부칙 제15조 제2항`,
  },
  {
    clause: "자",
    label: "6년 단기 건설임대",
    supply: "build",
    soldFrom: "2025-06-04",
    registeredFrom: "2025-06-04",
    registeredTo: null,
    years: [{ appliedBefore: null, years: 6 }],
    price: [{ registeredBefore: null, capital: 6 * EOK, other: 6 * EOK }],
    units: 2,
    areaLimit: true,
    source: `${D} 제167조의3 제1항 제2호 자목, 대통령령 제35349호 부칙 제15조 제2항`,
  },
];

/**
 * 2005.5.31. 전에 사용승인(사용검사)을 받은 건설임대의 다목. 대통령령 제18850호 부칙 제3항이 새 문언(2호·면적·가액)을
 * 2005.5.31. 이후 사용승인분부터 적용해, 그 전 집은 종전 문언(국민주택규모 5호 이상 5년, 가액 요건 없음)으로 본다.
 */
export const OLD_BUILD = { builtBefore: "2005-05-31", units: 5, source: "대통령령 제18850호 부칙 제3항" } as const;

/**
 * 임대사업자 등록의 의무기간(년). 등록할 때의 법으로 정하고 나중에 바뀌어도 그대로다
 * (법률 제13499호 부칙 제3조③, 제15356호 부칙 제5조, 제17482호 부칙 제5조·제7조).
 */
export const DUTY = {
  /** 매입 단기: 이날까지 등록은 3년(옛 임대주택법 시행령 제9조①5호, 대통령령 제20849호 부칙 제8조) */
  buy3To: "2005-09-16",
  /** 그 뒤 2015.12.28.까지 매입·건설 단기 5년(옛 임대주택법 시행령 제13조①2호), 준공공·10년 신고 건설임대 10년(같은 항 1호) */
  newLawFrom: "2015-12-29",
  /** 2015.12.29. 전 단기 → 준공공: 바꾼 날부터 10년. 이날부터는 단기로 임대한 기간의 절반(5년까지)을 넣는다(대통령령 제25483호) */
  halfCreditFrom: "2014-07-16",
  /** 단기 → 장기: 의무기간 안이면 처음부터, 끝난 뒤면 단기 의무기간만큼 거슬러 센다(민간임대주택법 시행령 제34조①3호, 대통령령 제28323호 부칙 제3조) */
  convertRuleFrom: "2017-09-19",
} as const;

/** 단기(옛 매입·건설임대)의 의무기간(년) */
export const shortDutyYears = (supply: "buy" | "build", applied: string) => (applied >= DUTY.newLawFrom ? 4 : supply === "buy" && applied <= DUTY.buy3To ? 3 : 5);

/** 목과 상관없이 쓰는 기준 날짜 */
export const RENTAL_DATES = {
  /** 임대료 5% 요건: 이 날 이후 체결·갱신한 계약부터 (대통령령 제29523호 부칙 제6조) */
  rentCapFrom: "2019-02-12",
  /** 증액 뒤 1년 안 재증액 금지·전환율: 이 날 이후 체결·갱신·전환분부터 (제30395호 부칙 제16조) */
  rentCapYearlyFrom: "2020-02-11",
  /** 조정대상지역 신규 취득 제외(마목 1))를 안 받는 취득·계약의 마지막 날 (제29242호 부칙 제4조 제2항, 아목 4) 단서) */
  adjustedExemptTo: "2018-09-13",
  /** 마목 1) 적용이 시작된 양도일 (제29242호 부칙 제4조 제1항) */
  adjustedRuleSoldFrom: "2018-10-23",
  /** 이 날 이후 신청한 아파트 장기 매입임대(마목 2))와 단기→장기 변경 신고(마목 3)·바목 단서)는 제외 */
  abolishedFrom: "2020-07-11",
  /** 위 제외가 적용된 첫 양도일 (제31083호 부칙 제1조·제2조) */
  abolishedSoldFrom: "2020-10-07",
  /** 거주주택 특례에서 가·다목 주택의 등록 신청 기한 (제155조 제20항) */
  homeAppliedTo: "2020-07-10",
  /** 폐지유형 자동·자진 말소가 시작된 날. 의무기간이 이미 끝났으면 이 날 말소로 본다 (법률 제17482호 부칙 제5조·제7조) */
  cancelFrom: "2020-08-18",
  /** 자진 말소 뒤 임대주택 양도 기한(개월) — 제167조의3 제1항 제2호 사목 */
  selfCancelMonths: 12,
  /** 말소 뒤 거주주택 양도 기한(개월) — 제155조 제23항 */
  homeAfterCancelMonths: 60,
  /** 폐지유형 아파트 매입임대의 중과 배제 양도 기한 (제167조의3 제11항, 대통령령 제36737호 2026.10.1. 시행) */
  aptDeadline: "2027-12-31",
  aptDeadlineFrom: "2026-10-01",
  /** 의무기간이 이 날 이후 끝나면 말소일부터 1년과 비교해 늦은 날 (같은 항 제1호) */
  aptLateTermFrom: "2027-01-01",
} as const;

/**
 * 거주주택 특례(제155조 제20항) 요건이 바뀐 기록. 양도일 기준. 양도세 계산기에서 옛 양도분을 볼 때 쓴다.
 * once = 장기임대주택을 보유한 상태에서 평생 한 번만(2019.2.12. 이후 취득한 주택부터,
 * 그때 거주 중이던 주택·계약금을 낸 주택은 빼고 — 제29523호 부칙 제7조). 2025.2.28. 양도분부터 없어짐(제35349호 부칙 제14조).
 */
export const HOME_RULE_PERIODS: { from: string; to: string | null; once: boolean; cancelledWithin5y: boolean; source: string }[] = [
  { from: "2011-10-14", to: "2019-02-11", once: false, cancelledWithin5y: false, source: "대통령령 제23218호 부칙 제2조" },
  { from: "2019-02-12", to: "2020-08-17", once: true, cancelledWithin5y: false, source: "대통령령 제29523호 부칙 제7조" },
  { from: "2020-08-18", to: "2025-02-27", once: true, cancelledWithin5y: true, source: "대통령령 제31083호 부칙 제3조" },
  { from: "2025-02-28", to: null, once: false, cancelledWithin5y: true, source: "대통령령 제35349호 부칙 제14조" },
];

/** 직전거주주택보유주택 고가주택 기준(제161조 제2항). 양도일 기준 */
export const PREV_HOME_HIGH_PRICE: { from: string; to: string | null; amount: number; source: string }[] = [
  { from: "2013-02-15", to: "2021-12-07", amount: 9 * EOK, source: "대통령령 제24356호 부칙 제2조 제2항" },
  { from: "2021-12-08", to: null, amount: 12 * EOK, source: "대통령령 제32420호 부칙 제8조" },
];

export const clauseYears = (r: RentalClauseRule, applied: string) => r.years.find((y) => y.appliedBefore === null || applied < y.appliedBefore)!.years;
export const clausePrice = (r: RentalClauseRule, registered: string, capital: boolean) => {
  const p = r.price.find((x) => x.registeredBefore === null || registered < x.registeredBefore)!;
  return { cap: capital ? p.capital : p.other, at: p.at ?? ("rent" as const) };
};
export const homeRuleOn = (sold: string) => HOME_RULE_PERIODS.find((p) => p.from <= sold && (p.to === null || sold <= p.to)) ?? null;
export const prevHomeHighPriceOn = (sold: string) => PREV_HOME_HIGH_PRICE.find((p) => p.from <= sold && (p.to === null || sold <= p.to)) ?? null;
