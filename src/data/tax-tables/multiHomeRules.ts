/**
 * 다주택 중과 대상·주택 수·배제 주택 기준 (소득세법 제104조 제7항, 같은 법 시행령 제167조의3·제167조의4·제167조의10·제167조의11)
 *
 * 세율(+20·+30%p, 한시 완화)과 한시 배제 시작일은 transferSurcharge.ts 에 있고, 여기에는 "어떤 집이 걸리는지"를 정하는 값만 담았어요.
 *
 * 출처(2026-12-23 국가법령정보센터 원문 확인)
 * - 시행령 제167조의3은 2026.12.3. 시행본(대통령령 제36878호), 제167조의4·10·11은 2026.4.23. 시행본(제36276호)
 * - 시행규칙 제82조(2026.7.1. 시행본), 대통령령 제31442호 부칙 제10조, 제34265호 부칙 제11조, 제36129호 부칙 제11조
 * - 법률 제9270호 부칙 제14조, 전남광주통합특별시 설치를 위한 특별법 제11조 제10항
 *
 * - 2018.4.1.~2025.2.27. 시행본(제167조의3 17개 판, 제167조의4·10·11 각 8개 판)과 그 부칙, 2016.8.12.~2018.2.9. 시행본
 * - 법률 제15225호·제17477호·제18578호 부칙
 *
 * 2017.1.1. 이후 양도분에 써요. 호마다 언제 양도분부터 있었는지는 MULTI_HOME_PERIODS 에 있어요.
 */

/** 호·목마다 적용되는 양도일. 시작·끝을 모두 포함해요. to 가 null 이면 지금도 있어요 */
export const MULTI_HOME_PERIODS = {
  /** 판정하는 첫 양도일 */
  first: { from: "2017-01-01", to: null, source: "소득세법 제104조 제4항 제1호·제2호(2017.1.1. 시행본)" },
  /** 조정대상지역 중과. 그 전에는 지정지역의 3주택 이상만 +10%p */
  adjusted: { from: "2018-04-01", to: null, source: "법률 제15225호 부칙 제1조 제1호" },
  /** 단기 세율과 비교하는 보유기간이 1년 미만에서 2년 미만으로 */
  shortUnder2: { from: "2021-06-01", to: null, source: "법률 제17477호 부칙 제1조 단서·제3조" },
  /** 공고일까지 계약하고 계약금을 받은 집 */
  notice: { from: "2018-08-28", to: null, source: "대통령령 제29242호 부칙 제5조" },
  /** 10년 이상 보유한 집 */
  hold10: { from: "2019-12-17", to: "2020-06-30", source: "대통령령 제30395호 부칙 제18조" },
  /** 주택 수에서 빼는 새 주택 */
  newHome: { from: "2024-02-29", to: null, source: "대통령령 제34265호 부칙 제11조" },
  /** 특례로 1세대 1주택이 되고 비과세 요건을 갖춘 집: 3주택 이상(제13호), 합이 3 이상(제7호) */
  oneHomeMany: { from: "2021-02-17", to: null, source: "대통령령 제31442호 부칙 제2조 제2항" },
  /** 같은 집: 2주택(제15호), 1주택+권리(제13호) */
  oneHomePair: { from: "2023-02-28", to: null, source: "대통령령 제33267호(2023.2.28. 시행)" },
  /** 제15호로 합쳐지기 전의 합가·혼인·일시적 2주택(제167조의10 제1항 제5호·제6호·제8호, 제167조의11 제1항 제1호·제6호·제7호) */
  oldPair: { from: "2018-04-01", to: "2023-02-27", source: "제167조의10·제167조의11 2018.4.1.~2022.5.31. 시행본" },
  /** 상속주택·장기임대주택과 함께 가진 일반주택(제167조의10 제1항 제13호·제14호) */
  oldPairHome: { from: "2021-02-17", to: "2023-02-27", source: "대통령령 제31442호 부칙 제2조 제2항" },
  /** 조특법 제77조 감면주택 */
  reduced77: { from: "2021-02-17", to: null, source: "대통령령 제31442호 부칙 제2조 제2항" },
  /** 가정어린이집이 아닌 어린이집 */
  daycareAll: { from: "2022-02-15", to: null, source: "대통령령 제32420호 부칙 제2조 제2항" },
} as const;

export const periodOn = (k: keyof typeof MULTI_HOME_PERIODS, sold: string): boolean => {
  const { from, to } = MULTI_HOME_PERIODS[k];
  return from <= sold && (to === null || sold <= to);
};

export const MULTI_HOME = {
  /** 지방 주택·입주권·분양권을 수에서 빼는 가액 한도(각 조 제1호) */
  localPriceMax: 300_000_000,
  /** 제167조의10 제1항 제9호, 제167조의11 제1항 제9호 */
  smallPriceMax: 100_000_000,
  /** 주택 수에 넣는 분양권 취득일(대통령령 제31442호 부칙 제10조, 법률 제17477호 부칙 제4조) */
  presaleFrom: "2021-01-01",
  inheritYears: 5,
  foreclosureYears: 3,
  lawsuitYears: 3,
  studyYears: 3,
  marriageYears: 5,
  daycareMonths: 6,
  /** 2022.1.1.부터 입주권에 들어간 자율주택정비·가로주택정비·소규모재개발사업(법률 제18578호 부칙 제7조 제1항) */
  smallProjectRightFrom: "2022-01-01",
  /** 2023.2.27.까지 양도: 동거봉양 합가, 일시적 2주택, 10년 보유 */
  eldersYears: 10,
  tempYears: 3,
  hold10Years: 10,
  /** 2018.3.31.까지 양도: 소형주택(시행규칙 제82조 제1항, 2018.3.21. 삭제) */
  oldSmall: { acquiredTo: "2003-12-31", price: 40_000_000 },
  source: "소득세법 시행령 제167조의3·제167조의4·제167조의10·제167조의11",
} as const;

/**
 * 한시 배제(제167조의3 제1항 제12호의2)의 나목·다목. 가목(2026.5.9.까지 양도)은 transferSurcharge.ts 의 SURCHARGE_EXCLUSION.
 * 나목: 토지거래허가를 by 까지 신청해 허가받고 계약. 다목: by 까지 계약하고 계약금을 받음. 둘 다 계약일부터 months 안에 양도.
 */
export const EXCLUSION_GRACE = {
  by: "2026-05-09",
  months: 4,
  monthsListed: 6,
  /** 나목에서 by 뒤에 계약했을 때의 양도 기한 */
  lateContractUntil: "2026-09-09",
  lateContractUntilListed: "2026-11-09",
  /** 나목4)의 표 */
  listed: [
    ...["성동구", "마포구", "강동구", "영등포구", "양천구", "동작구", "광진구", "중구", "종로구", "서대문구", "강서구", "노원구", "성북구", "구로구", "동대문구", "관악구", "은평구", "중랑구", "금천구", "강북구", "도봉구"].map((g) => `서울특별시 ${g}`),
    ...["수원시 장안구", "수원시 팔달구", "수원시 영통구", "성남시 수정구", "성남시 중원구", "성남시 분당구", "안양시 동안구", "과천시", "용인시 수지구", "광명시", "하남시", "의왕시"].map((g) => `경기도 ${g}`),
  ],
} as const;

/**
 * 주택 수에 넣지 않는 새 주택(제167조의3 제1항 제12호). 취득기간과 한도.
 * 다목·라목은 2026.2.27. 시행(대통령령 제36129호)이고, 그 전 양도에 적용하는 규정은 부칙에 없어요.
 */
export const NEW_HOME = {
  small: { clause: "가", acquiredFrom: "2024-01-10", acquiredTo: "2027-12-31", area: 60, price: 600_000_000, priceOutside: 300_000_000 },
  /** 취득가액 7억원은 2026.2.27. 이후 취득분부터(대통령령 제36129호 부칙 제11조), 그 전 취득은 6억원 */
  unsold: { clause: "나", acquiredFrom: "2024-01-10", acquiredTo: "2027-12-31", area: 85, price: 700_000_000, priceRaisedFrom: "2026-02-27", priceBefore: 600_000_000 },
  decline: { clause: "다", acquiredFrom: "2026-01-01", soldFrom: "2026-02-27", price: 400_000_000, priceOutside: 900_000_000 },
  watch: { clause: "라", acquiredFrom: "2026-01-01", soldFrom: "2026-02-27", price: 400_000_000 },
} as const;

/**
 * 이 기간에 취득한 주택은 언제 팔아도 기본세율(보유 2년 미만이면 단기 세율)이에요(법률 제9270호 부칙 제14조 제1항).
 * 장기보유특별공제 배제는 그대로예요(기획재정부 재산세제과-1422, 대법원 2025두33460).
 */
export const CRISIS_ACQUISITION = {
  from: "2009-03-16",
  to: "2012-12-31",
  source: "법률 제9270호 부칙 제14조 제1항, 기획재정부 재산세제과-1422(2023.12.26.)",
} as const;

/** 가액 3억원 이하이면 수에서 빼는 지역인지. 동·읍·면이 없어 가릴 수 없으면 null. sold 는 양도일(비우면 지금 규정) */
export function isLocalZone(ldName: string, sold?: string): boolean | null {
  const t = ldName.trim().split(/\s+/);
  const [sido, second] = t;
  if (!sido) return null;
  if (sido === "서울특별시") return false;
  // 읍·면은 광역시·특별자치시·경기도 안에서도 이 지역으로 본다. "~시·~구" 다음 첫 단위만 본다
  const town = t.slice(1).find((x) => /[읍면동가로]$/.test(x));
  if (sido === "경기도") return second?.endsWith("군") ? true : town ? /[읍면]$/.test(town) : null;
  // 2018.4.1. 전에는 "수도권 및 광역시 외"라 세종시 전부가 들어간다
  if (sido === "세종특별자치시" && sold && !periodOn("adjusted", sold)) return true;
  if (sido === "세종특별자치시") return second ? /[읍면]$/.test(second) : null;
  if (sido.endsWith("광역시")) return second ? second.endsWith("군") : null;
  // 자치구는 광역시, 시·군은 도에 적용되는 규정을 따른다(전남광주통합특별시 설치를 위한 특별법 제11조 제10항)
  if (sido === "전남광주통합특별시") return second ? !second.endsWith("구") : null;
  return /(도|특별자치도)$/.test(sido) ? true : null;
}

/** 한시 배제 나목4)의 표에 있는 지역인지 */
export const isGraceListed = (ldName: string): boolean => EXCLUSION_GRACE.listed.some((a) => `${ldName.trim()} `.startsWith(`${a} `));
