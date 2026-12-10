/** 부동산 정보 메뉴 (상단 메뉴·화면 위 탭이 함께 쓴다) */
export const REALTY_MENU = [
  { id: "all", label: "통합검색", href: "/realty", desc: "주소 하나로 토지·주택·상업용 가격을 한 번에" },
  { id: "land", label: "토지정보", href: "/realty/land", desc: "면적·지목·연도별 개별공시지가" },
  { id: "apt", label: "공동주택가격", href: "/realty/apt", desc: "아파트·연립·다세대 연도별 공시가격" },
  { id: "house", label: "개별주택가격", href: "/realty/house", desc: "단독·다가구 연도별 공시가격" },
  { id: "commercial", label: "상업용건물", href: "/realty/commercial", desc: "오피스텔·상업용건물 기준시가" },
] as const;
