/** 부동산 정보 메뉴 (상단 메뉴·화면 위 탭이 함께 쓴다) */
export const REALTY_MENU = [
  { id: "all", label: "통합검색", href: "/realty", desc: "주소 하나로 토지·건물 가격을 한 번에" },
  { id: "land", label: "토지정보", href: "/realty/land", desc: "면적·지목·연도별 개별공시지가" },
  { id: "building", label: "건물정보", href: "/realty/building", desc: "건축물대장과 공동주택·개별주택·상업용건물 가격" },
  { id: "std", label: "건물 기준시가", href: "/realty/std", desc: "국세청 계산방법으로 주택 외 건물 기준시가 계산" },
] as const;

/** 건물정보 탭 안의 가격 종류(상세 화면 /realty/{kind}) */
export const BUILDING_KINDS = [
  { kind: "apt", label: "공동주택가격", short: "공동주택" },
  { kind: "house", label: "개별주택가격", short: "개별주택" },
  { kind: "commercial", label: "상업용건물", short: "상업용" },
] as const;
