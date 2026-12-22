/**
 * 양도소득세 다주택·비사업용 토지 중과 세율 연혁 (소득세법 제104조)
 *
 * 양도일 기준으로 법률 조문에 적힌 세율만 담았어요.
 *
 * 출처: 국가법령정보센터 소득세법 제104조의 2004.1.1., 2006.1.1., 2007.1.1., 2009.1.1., 2009.5.21.,
 * 2010.1.1., 2011.1.1., 2013.1.1., 2014.1.1., 2016.1.1., 2017.1.1., 2018.4.1., 2021.1.1., 2021.6.1.
 * 시행본과 2026.7.1. 시행 현행본, 그리고 법률 제7006호·제7837호·제9270호·제9672호·제12169호·제15225호·
 * 제16104호·제17477호·제17757호 부칙을 열어 확인(2026-12-12).
 * 2027.1.1.·2028.1.1. 시행본과 부칙은 법률 제22151호(2026.12.22. 공포) 원문으로 확인(2026-12-22).
 *
 * 주의
 * - "1세대 3주택 이상", "1세대 2주택", 중과에서 빠지는 주택은 모두 대통령령(시행령 제167조의3 등)으로
 *   정해요. 이 표에는 그 요건이 없어요. 시행령이 한시로 중과를 배제한 기간은 아래 SURCHARGE_EXCLUSION 에 있어요.
 * - 지정지역(제104조의2)·조정대상지역(주택법 제63조의2) 안에 있는지는 따로 판정해야 해요.
 * - 2004.1.1.~2008.12.31. 당시 제104조 제4항의 탄력세율(시행령으로 ±15%p 조정)은 담지 않았어요.
 * - 2021.6.1. 세율은 법률 제17477호 부칙 제1조 단서·제3조(2021.6.1. 이후 양도분)로 확인했어요.
 *   제7항 제2호·제4호의 분양권은 2021.1.1. 이후 취득한 분양권부터 주택 수에 넣어요(같은 부칙 제4조).
 * - 조정대상지역 분양권 50%(당시 제1항 제4호)의 무주택자 등 제외 단서 개정은 2018.8.28. 이후 양도분부터
 *   적용돼요(법률 제16104호 부칙 제12조).
 */

export type SurchargeKind =
  /** 1세대 3주택 이상(2006.1.1.부터 주택+조합원입주권 합 3 이상, 2021.1.1. 이후 취득한 분양권 포함) */
  | "threeHouses"
  /** 1세대 2주택(주택+조합원입주권 각 1개 포함, 2021.1.1. 이후 취득한 분양권 포함) */
  | "twoHouses"
  /** 비사업용 토지(제104조의3)와 비사업용 토지 과다 보유 법인 주식 */
  | "nonBusinessLand";

export type SurchargeRate =
  /** 과세표준에 곧바로 곱하는 단일 세율(퍼센트) */
  | { type: "flat"; rate: number }
  /** 그때의 기본세율(제55조 제1항)에 plus 퍼센트포인트를 더함. plus 0 이면 기본세율 */
  | { type: "basicPlus"; plus: number };

export type SurchargeRule = {
  kind: SurchargeKind;
  /** 양도일 기준 적용 시작일 */
  from: string;
  /** 양도일 기준 적용 마지막 날. null 이면 다음 개정 전까지 계속 */
  to: string | null;
  /** 어디에 있는 자산인지. all=지역 무관, designated=지정지역, adjusted=조정대상지역 */
  scope: "all" | "designated" | "adjusted";
  rate: SurchargeRate;
  /** 보유 2년 미만이면 단기 보유 세율(로 계산한 세액)과 비교해 큰 쪽을 쓰는지 */
  compareShortTerm: boolean;
  note?: string;
  source: string;
};

export const SURCHARGE_RULES: SurchargeRule[] = [
  // ── 1세대 3주택 이상
  {
    kind: "threeHouses",
    from: "2004-01-01",
    to: "2008-12-31",
    scope: "all",
    rate: { type: "flat", rate: 60 },
    compareShortTerm: false,
    note:
      "시행 전에 취득한 주택을 2004.12.31.까지 양도하면 적용하지 않음(2004.1.1. 이후 다른 주택을 새로 취득한 경우는 적용). " +
      "주택과 조합원입주권 합이 3 이상인 경우는 2006.1.1.부터(2006.1.1. 이후 관리처분계획 인가분).",
    source: "법률 제7006호 제104조 제1항 제2호의3, 부칙 제16조 / 법률 제7837호 제2호의4, 부칙 제1조·제12조",
  },
  {
    kind: "threeHouses",
    from: "2009-01-01",
    to: "2009-03-15",
    scope: "all",
    rate: { type: "flat", rate: 45 },
    compareShortTerm: false,
    note: "보유 1년 미만이면 단기 보유 세율(50%).",
    source: "법률 제9270호 제104조 제6항 제1호",
  },
  {
    kind: "threeHouses",
    from: "2009-03-16",
    to: "2013-12-31",
    scope: "all",
    rate: { type: "basicPlus", plus: 0 },
    compareShortTerm: true,
    note: "기한은 2010.12.31. → 2012.12.31.(법률 제10408호) → 2013.12.31.(법률 제11611호)로 연장.",
    source: "법률 제9672호 제104조 제6항, 부칙 제2항(2009.3.16. 이후 양도분)",
  },
  {
    kind: "threeHouses",
    from: "2009-03-16",
    to: "2013-12-31",
    scope: "designated",
    rate: { type: "basicPlus", plus: 10 },
    compareShortTerm: true,
    source: "법률 제9672호 제104조 제4항 제1호·제2호, 부칙 제2항",
  },
  {
    kind: "threeHouses",
    from: "2014-01-01",
    to: "2018-03-31",
    scope: "designated",
    rate: { type: "basicPlus", plus: 10 },
    compareShortTerm: true,
    note: "제1항의 다주택 중과 호(제4호~제7호)는 2014.1.1. 삭제. 지정지역 밖은 중과 없음.",
    source: "법률 제12169호 제104조 제4항 제1호·제2호",
  },
  {
    kind: "threeHouses",
    from: "2018-04-01",
    to: "2021-05-31",
    scope: "adjusted",
    rate: { type: "basicPlus", plus: 20 },
    compareShortTerm: true,
    note: "보유 1년 미만일 때 단기 보유 세율로 계산한 세액과 비교.",
    source: "법률 제15225호 제104조 제7항 제3호·제4호, 부칙 제1조 제1호(2018.4.1. 시행)",
  },
  {
    kind: "threeHouses",
    from: "2021-06-01",
    to: null,
    scope: "adjusted",
    rate: { type: "basicPlus", plus: 30 },
    compareShortTerm: true,
    note: "2027·2028년 양도분은 대통령령으로 정하는 주택이면 더 낮은 세율(SURCHARGE_RELIEF).",
    source: "소득세법 제104조 제7항 제3호·제4호(2021.6.1. 시행본·현행본·2027.1.1. 시행본)",
  },

  // ── 1세대 2주택
  {
    kind: "twoHouses",
    from: "2007-01-01",
    to: "2008-12-31",
    scope: "all",
    rate: { type: "flat", rate: 50 },
    compareShortTerm: false,
    source: "법률 제7837호 제104조 제1항 제2호의5·제2호의6, 부칙 제1조(2007.1.1. 시행)",
  },
  {
    kind: "twoHouses",
    from: "2009-01-01",
    to: "2013-12-31",
    scope: "all",
    rate: { type: "basicPlus", plus: 0 },
    compareShortTerm: true,
    source: "법률 제9270호 제104조 제6항 제2호 / 법률 제9672호 제104조 제6항",
  },
  {
    kind: "twoHouses",
    from: "2018-04-01",
    to: "2021-05-31",
    scope: "adjusted",
    rate: { type: "basicPlus", plus: 10 },
    compareShortTerm: true,
    note: "보유 1년 미만일 때 단기 보유 세율로 계산한 세액과 비교.",
    source: "법률 제15225호 제104조 제7항 제1호·제2호, 부칙 제1조 제1호(2018.4.1. 시행)",
  },
  {
    kind: "twoHouses",
    from: "2021-06-01",
    to: null,
    scope: "adjusted",
    rate: { type: "basicPlus", plus: 20 },
    compareShortTerm: true,
    note: "2027·2028년 양도분은 대통령령으로 정하는 주택이면 더 낮은 세율(SURCHARGE_RELIEF).",
    source: "소득세법 제104조 제7항 제1호·제2호(2021.6.1. 시행본·현행본·2027.1.1. 시행본)",
  },

  // ── 비사업용 토지
  {
    kind: "nonBusinessLand",
    from: "2007-01-01",
    to: "2009-03-15",
    scope: "all",
    rate: { type: "flat", rate: 60 },
    compareShortTerm: false,
    source: "법률 제7837호 제104조 제1항 제2호의7·제2호의8, 부칙 제1조(2007.1.1. 시행)",
  },
  {
    kind: "nonBusinessLand",
    from: "2009-03-16",
    to: "2015-12-31",
    scope: "all",
    rate: { type: "basicPlus", plus: 0 },
    compareShortTerm: true,
    note:
      "2013.12.31.까지는 당시 제104조 제6항, 2014.1.1.~2015.12.31.은 법률 제12169호 부칙 제20조(지정지역 밖만)에 따라 기본세율. " +
      "2009.3.16.~2012.12.31.에 취득한 자산은 양도 시기와 상관없이 기본세율(법률 제9270호 부칙 제14조).",
    source: "법률 제9672호 제104조 제6항, 부칙 제2항 / 법률 제12169호 부칙 제20조(2014.12.23. 개정)",
  },
  {
    kind: "nonBusinessLand",
    from: "2009-03-16",
    to: "2017-12-31",
    scope: "designated",
    rate: { type: "basicPlus", plus: 10 },
    compareShortTerm: true,
    source: "법률 제9672호 제104조 제4항 제3호 / 법률 제12169호 제104조 제1항 제8호·제4항 제3호",
  },
  {
    kind: "nonBusinessLand",
    from: "2016-01-01",
    to: "2027-12-31",
    scope: "all",
    rate: { type: "basicPlus", plus: 10 },
    compareShortTerm: true,
    note:
      "조문은 자체 세율표(제8호·제9호)로 적혀 있고, 그 표는 그때의 제55조 제1항 세율에 10%p를 더한 값과 같아요. " +
      "2009.3.16.~2012.12.31.에 취득한 자산은 기본세율(법률 제9270호 부칙 제14조).",
    source: "법률 제13558호 제104조 제1항 제8호·제9호(2016.1.1. 시행본), 2017·2018·2021년 시행본, 현행본",
  },
  {
    kind: "nonBusinessLand",
    from: "2018-01-01",
    to: "2027-12-31",
    scope: "designated",
    rate: { type: "basicPlus", plus: 20 },
    compareShortTerm: true,
    note: "제1항 제8호 세율(기본세율+10%p)에 다시 10%p를 더함.",
    source: "법률 제15225호 제104조 제4항 제3호(2018.1.1. 시행), 현행본",
  },
  {
    kind: "nonBusinessLand",
    from: "2028-01-01",
    to: null,
    scope: "all",
    rate: { type: "basicPlus", plus: 20 },
    compareShortTerm: true,
    note:
      "조문은 자체 세율표(제8호, 26~65%)로 적혀 있고, 그 표는 제55조 제1항 세율에 20%p를 더한 값과 같아요. 2028.1.1.부터 장기보유 소득공제도 없어요(제95조 제4항 제3호). " +
      "2009.3.16.~2012.12.31.에 취득한 자산의 기본세율 특례(법률 제9270호 부칙 제14조)와의 관계는 쓰기 전에 확인이 필요해요.",
    source: "법률 제22151호 제104조 제1항 제8호·제9호, 부칙 제1조 제1호·제23조(2028.1.1. 이후 양도분)",
  },
  {
    kind: "nonBusinessLand",
    from: "2028-01-01",
    to: null,
    scope: "designated",
    rate: { type: "basicPlus", plus: 30 },
    compareShortTerm: true,
    note: "제1항 제8호 세율(기본세율+20%p)에 다시 10%p를 더함.",
    source: "소득세법 제104조 제4항 제3호, 법률 제22151호 제104조 제1항 제8호(2028.1.1. 시행)",
  },
];

/**
 * 다주택 중과 한시 완화 (소득세법 제104조 제8항, 법률 제22151호 부칙 제14조)
 *
 * 제7항 중과 주택 가운데 "보유기간 등을 고려하여 대통령령으로 정하는 주택"에만 적용돼요.
 * 대상 주택은 시행령이 아직 없어(2026-12-23 기준, 입법예고도 못 찾음) surchargeRuleOn 에 자동으로 넣지 않고 따로 뒀어요.
 * 재정경제부 「2026년 세제개편안」(2026.8.3.) 21쪽은 "2년 이상 보유한 조정대상지역 주택"이에요 → SURCHARGE_RELIEF_MIN_HOLD_YEARS.
 * TODO: 시행령이 공포되면 보유기간과 그 밖의 요건을 확인해 고치기.
 * plus 는 기본세율(제55조 제1항)에 더하는 퍼센트포인트예요.
 */
export type SurchargeRelief = {
  from: string;
  to: string;
  plus: { twoHouses: number; threeHouses: number };
  /** 이 날 이후 예정신고(제105조)나 확정신고(제110조)를 하는 경우에만 적용. null 이면 조건 없음 */
  filedFrom: string | null;
  source: string;
};

export const SURCHARGE_RELIEF: SurchargeRelief[] = [
  {
    from: "2026-05-10",
    to: "2026-12-31",
    plus: { twoHouses: 5, threeHouses: 10 },
    filedFrom: "2027-01-01",
    source: "법률 제22151호 부칙 제14조 제2항",
  },
  {
    from: "2027-01-01",
    to: "2027-12-31",
    plus: { twoHouses: 5, threeHouses: 10 },
    filedFrom: null,
    source: "법률 제22151호 제104조 제8항 제1호, 부칙 제14조 제1항",
  },
  {
    from: "2028-01-01",
    to: "2028-12-31",
    plus: { twoHouses: 10, threeHouses: 15 },
    filedFrom: null,
    source: "법률 제22151호 제104조 제8항 제2호",
  },
];

/** 한시 완화 대상 주택의 최소 보유기간(년). 정부안 기준이며 시행령으로 확정되기 전 값 */
export const SURCHARGE_RELIEF_MIN_HOLD_YEARS = 2;

/** 양도일에 걸리는 한시 완화. 없으면 null. 신고일 조건(filedFrom)은 호출하는 쪽에서 확인하고, 시행령 전에는 "정부안 기준"이라고 밝혀야 해요 */
export function surchargeReliefOn(date: string, holdYears: number): SurchargeRelief | null {
  if (holdYears < SURCHARGE_RELIEF_MIN_HOLD_YEARS) return null;
  return SURCHARGE_RELIEF.find((r) => r.from <= date && date <= r.to) ?? null;
}

/** 조정대상지역 분양권(조합원입주권 제외) 세율: 2018.1.1.~2021.5.31. 양도분 50% (당시 제104조 제1항 제4호) */
export const ADJUSTED_AREA_PRESALE_RIGHT = {
  from: "2018-01-01",
  to: "2021-05-31",
  rate: 50,
  note: "2021.6.1.부터는 지역과 상관없이 분양권 60%(보유 1년 미만 70%)로 바뀜(제1항 제1호~제3호).",
  source: "법률 제15225호 제104조 제1항 제4호(2018.1.1. 시행), 2020.8.18. 삭제",
} as const;

/**
 * 다주택 중과 한시 배제 (소득세법 시행령 제167조의3 제1항 제12호의2, 제167조의10 제1항 제12호의2)
 *
 * 보유기간 2년 이상인 주택을 이 기간에 양도하면 "1세대 3주택 이상"·"1세대 2주택"에 해당하는 주택에서 빠져요
 * (주택+조합원입주권·분양권 쪽은 제167조의4 제3항 제6호의2, 제167조의11 제1항 제12호).
 *
 * - 시작: 2022.5.10. 이후 양도분부터(대통령령 제32654호 부칙 제4조).
 * - 끝: 2026.5.9.까지 양도(2026.12.3. 시행본 가목). 기한은 2023.5.9. → 2024.5.9. → 2025.5.9. → 2026.5.9.로 연장됐고 끊긴 날은 없어요.
 * - 2026.5.10. 이후 양도라도 2026.5.9.까지 매매계약을 맺고 계약금을 받았거나(다목), 토지거래허가를 신청해 허가받은
 *   경우(나목)는 계약일부터 4개월(같은 호 표의 서울 21개 구·경기 12곳은 6개월) 안에 양도하면 빠져요.
 *   나목에서 2026.5.10. 이후 계약한 경우는 2026.9.9.(표의 지역은 2026.11.9.)까지 양도해야 해요.
 */
export const SURCHARGE_EXCLUSION = {
  from: "2022-05-10",
  to: "2026-05-09",
  minHoldYears: 2,
  kinds: ["threeHouses", "twoHouses"] as SurchargeKind[],
  source:
    "소득세법 시행령 제167조의3 제1항 제12호의2·제167조의10 제1항 제12호의2(2026.12.3. 시행본), 대통령령 제32654호 부칙 제4조",
} as const;

/** 양도일·보유기간으로 본 한시 배제 해당 여부(계약일 기준 경과 특례는 판정하지 않음) */
export function surchargeExcludedOn(date: string, kind: SurchargeKind, holdYears: number): boolean {
  return (
    SURCHARGE_EXCLUSION.kinds.includes(kind) &&
    SURCHARGE_EXCLUSION.from <= date &&
    date <= SURCHARGE_EXCLUSION.to &&
    holdYears >= SURCHARGE_EXCLUSION.minHoldYears
  );
}

/**
 * 양도일·자산 종류·소재지에 맞는 중과 규칙. 없으면 null(그때 법률상 중과 없음).
 * 지정지역·조정대상지역 규칙이 있으면 그쪽을 먼저 돌려줘요. 한시 배제(surchargeExcludedOn)는 따로 확인해야 해요.
 */
export function surchargeRuleOn(
  date: string,
  kind: SurchargeKind,
  where: { designated?: boolean; adjusted?: boolean } = {},
): SurchargeRule | null {
  const live = SURCHARGE_RULES.filter(
    (r) => r.kind === kind && r.from <= date && (r.to === null || date <= r.to),
  );
  const pick = (scope: SurchargeRule["scope"]) => live.find((r) => r.scope === scope) ?? null;
  return (
    (where.designated ? pick("designated") : null) ??
    (where.adjusted ? pick("adjusted") : null) ??
    pick("all")
  );
}
