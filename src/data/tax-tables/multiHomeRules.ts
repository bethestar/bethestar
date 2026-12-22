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
 * 2025.2.28. 이후 양도분에만 써요. 그 전 양도는 배제 주택 목록이 달라요.
 */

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

/** 가액 3억원 이하이면 수에서 빼는 지역인지. 동·읍·면이 없어 가릴 수 없으면 null */
export function isLocalZone(ldName: string): boolean | null {
  const t = ldName.trim().split(/\s+/);
  const [sido, second] = t;
  if (!sido) return null;
  if (sido === "서울특별시") return false;
  // 읍·면은 광역시·특별자치시·경기도 안에서도 이 지역으로 본다. "~시·~구" 다음 첫 단위만 본다
  const town = t.slice(1).find((x) => /[읍면동가로]$/.test(x));
  if (sido === "경기도") return second?.endsWith("군") ? true : town ? /[읍면]$/.test(town) : null;
  if (sido === "세종특별자치시") return second ? /[읍면]$/.test(second) : null;
  if (sido.endsWith("광역시")) return second ? second.endsWith("군") : null;
  // 자치구는 광역시, 시·군은 도에 적용되는 규정을 따른다(전남광주통합특별시 설치를 위한 특별법 제11조 제10항)
  if (sido === "전남광주통합특별시") return second ? !second.endsWith("구") : null;
  return /(도|특별자치도)$/.test(sido) ? true : null;
}

/** 한시 배제 나목4)의 표에 있는 지역인지 */
export const isGraceListed = (ldName: string): boolean => EXCLUSION_GRACE.listed.some((a) => `${ldName.trim()} `.startsWith(`${a} `));
