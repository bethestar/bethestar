// 기타법 메뉴(menuData.otherLawCategories)의 법령 id → 국가법령정보센터 법령ID.
// 2026-12-08 법제처 법령검색(현행)으로 하나씩 확인했다. 없는 시행령·시행규칙은 넣지 않았다.
// 시행령·시행규칙 대신 대법원규칙이 있는 법(민사소송법 등)은 그 규칙을 "규칙" 탭으로 둔다.

export interface OtherLawDoc {
  key: "law" | "decree" | "rule";
  label: string; // 탭 이름
  id: string;
  name: string;
}

export const OTHER_LAW_DOCS: Record<string, OtherLawDoc[]> = {
  "civil-code": [
    { key: "law", label: "법", id: "001706", name: "민법" },
  ],
  "civil-procedure": [
    { key: "law", label: "법", id: "001700", name: "민사소송법" },
    { key: "rule", label: "규칙", id: "005770", name: "민사소송규칙" },
  ],
  "civil-execution": [
    { key: "law", label: "법", id: "009290", name: "민사집행법" },
    { key: "decree", label: "시행령", id: "010014", name: "민사집행법 시행령" },
    { key: "rule", label: "규칙", id: "009325", name: "민사집행규칙" },
  ],
  "commercial-code": [
    { key: "law", label: "법", id: "001702", name: "상법" },
    { key: "decree", label: "시행령", id: "003811", name: "상법 시행령" },
  ],
  "external-audit": [
    { key: "law", label: "법", id: "001701", name: "주식회사 등의 외부감사에 관한 법률" },
    { key: "decree", label: "시행령", id: "004940", name: "주식회사 등의 외부감사에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "008234", name: "주식회사 등의 외부감사에 관한 법률 시행규칙" },
  ],
  "capital-market": [
    { key: "law", label: "법", id: "010513", name: "자본시장과 금융투자업에 관한 법률" },
    { key: "decree", label: "시행령", id: "010817", name: "자본시장과 금융투자업에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "010820", name: "자본시장과 금융투자업에 관한 법률 시행규칙" },
  ],
  "fair-trade": [
    { key: "law", label: "법", id: "001591", name: "독점규제 및 공정거래에 관한 법률" },
    { key: "decree", label: "시행령", id: "003440", name: "독점규제 및 공정거래에 관한 법률 시행령" },
  ],
  "real-estate-registration": [
    { key: "law", label: "법", id: "001697", name: "부동산등기법" },
    { key: "rule", label: "규칙", id: "005868", name: "부동산등기규칙" },
  ],
  "real-estate-registration-special": [
    { key: "law", label: "법", id: "001185", name: "부동산등기 특별조치법" },
    { key: "rule", label: "규칙", id: "005870", name: "부동산등기특별조치법에따른대법원규칙" },
  ],
  "real-estate-transaction-report": [
    { key: "law", label: "법", id: "012480", name: "부동산 거래신고 등에 관한 법률" },
    { key: "decree", label: "시행령", id: "012790", name: "부동산 거래신고 등에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "012794", name: "부동산 거래신고 등에 관한 법률 시행규칙" },
  ],
  "real-estate-price-disclosure": [
    { key: "law", label: "법", id: "001827", name: "부동산 가격공시에 관한 법률" },
    { key: "decree", label: "시행령", id: "005036", name: "부동산 가격공시에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "008306", name: "부동산 가격공시에 관한 법률 시행규칙" },
  ],
  "licensed-agent": [
    { key: "law", label: "법", id: "001654", name: "공인중개사법" },
    { key: "decree", label: "시행령", id: "003673", name: "공인중개사법 시행령" },
    { key: "rule", label: "시행규칙", id: "007292", name: "공인중개사법 시행규칙" },
  ],
  "housing": [
    { key: "law", label: "법", id: "001809", name: "주택법" },
    { key: "decree", label: "시행령", id: "004949", name: "주택법 시행령" },
    { key: "rule", label: "시행규칙", id: "008242", name: "주택법 시행규칙" },
  ],
  "building": [
    { key: "law", label: "법", id: "001823", name: "건축법" },
    { key: "decree", label: "시행령", id: "002118", name: "건축법 시행령" },
    { key: "rule", label: "시행규칙", id: "006191", name: "건축법 시행규칙" },
  ],
  "urban-renewal": [
    { key: "law", label: "법", id: "009410", name: "도시 및 주거환경정비법" },
    { key: "decree", label: "시행령", id: "009521", name: "도시 및 주거환경정비법 시행령" },
    { key: "rule", label: "시행규칙", id: "009524", name: "도시 및 주거환경정비법 시행규칙" },
  ],
  "reconstruction-excess-profit": [
    { key: "law", label: "법", id: "010209", name: "재건축초과이익 환수에 관한 법률" },
    { key: "decree", label: "시행령", id: "010291", name: "재건축초과이익 환수에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "010292", name: "재건축초과이익 환수에 관한 법률 시행규칙" },
  ],
  "housing-lease-protection": [
    { key: "law", label: "법", id: "001248", name: "주택임대차보호법" },
    { key: "decree", label: "시행령", id: "004950", name: "주택임대차보호법 시행령" },
  ],
  "commercial-lease-protection": [
    { key: "law", label: "법", id: "009276", name: "상가건물 임대차보호법" },
    { key: "decree", label: "시행령", id: "009361", name: "상가건물 임대차보호법 시행령" },
  ],
  "land-compensation": [
    { key: "law", label: "법", id: "009295", name: "공익사업을 위한 토지 등의 취득 및 보상에 관한 법률" },
    { key: "decree", label: "시행령", id: "009451", name: "공익사업을 위한 토지 등의 취득 및 보상에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "009471", name: "공익사업을 위한 토지 등의 취득 및 보상에 관한 법률 시행규칙" },
  ],
  "farmland": [
    { key: "law", label: "법", id: "000479", name: "농지법" },
    { key: "decree", label: "시행령", id: "003263", name: "농지법 시행령" },
    { key: "rule", label: "시행규칙", id: "007009", name: "농지법 시행규칙" },
  ],
  "forest-land": [
    { key: "law", label: "법", id: "009412", name: "산지관리법" },
    { key: "decree", label: "시행령", id: "009556", name: "산지관리법 시행령" },
    { key: "rule", label: "시행규칙", id: "009560", name: "산지관리법 시행규칙" },
  ],
  "national-land-planning": [
    { key: "law", label: "법", id: "009294", name: "국토의 계획 및 이용에 관한 법률" },
    { key: "decree", label: "시행령", id: "009419", name: "국토의 계획 및 이용에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "009469", name: "국토의 계획 및 이용에 관한 법률 시행규칙" },
  ],
  "rental-business": [
    { key: "law", label: "법", id: "000243", name: "민간임대주택에 관한 특별법" },
    { key: "decree", label: "시행령", id: "004552", name: "민간임대주택에 관한 특별법 시행령" },
    { key: "rule", label: "시행규칙", id: "007899", name: "민간임대주택에 관한 특별법 시행규칙" },
  ],
  "urban-development": [
    { key: "law", label: "법", id: "002024", name: "도시개발법" },
    { key: "decree", label: "시행령", id: "003421", name: "도시개발법 시행령" },
    { key: "rule", label: "시행규칙", id: "007096", name: "도시개발법 시행규칙" },
  ],
  "appraisal": [
    { key: "law", label: "법", id: "012481", name: "감정평가 및 감정평가사에 관한 법률" },
    { key: "decree", label: "시행령", id: "012651", name: "감정평가 및 감정평가사에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "012655", name: "감정평가 및 감정평가사에 관한 법률 시행규칙" },
  ],
  "administrative-basic": [
    { key: "law", label: "법", id: "014041", name: "행정기본법" },
    { key: "decree", label: "시행령", id: "014156", name: "행정기본법 시행령" },
  ],
  "administrative-procedure": [
    { key: "law", label: "법", id: "001362", name: "행정절차법" },
    { key: "decree", label: "시행령", id: "005625", name: "행정절차법 시행령" },
    { key: "rule", label: "시행규칙", id: "008720", name: "행정절차법 시행규칙" },
  ],
  "administrative-litigation": [
    { key: "law", label: "법", id: "001218", name: "행정소송법" },
    { key: "rule", label: "규칙", id: "014499", name: "행정소송규칙" },
  ],
  "administrative-appeal": [
    { key: "law", label: "법", id: "001363", name: "행정심판법" },
    { key: "decree", label: "시행령", id: "005621", name: "행정심판법 시행령" },
    { key: "rule", label: "시행규칙", id: "008712", name: "행정심판법 시행규칙" },
  ],
  "national-tax-collection": [
    { key: "law", label: "법", id: "001585", name: "국세징수법" },
    { key: "decree", label: "시행령", id: "002891", name: "국세징수법 시행령" },
    { key: "rule", label: "시행규칙", id: "006742", name: "국세징수법 시행규칙" },
  ],
  "tax-crime-punishment": [
    { key: "law", label: "법", id: "001583", name: "조세범 처벌법" },
  ],
  "tax-crime-procedure": [
    { key: "law", label: "법", id: "000641", name: "조세범 처벌절차법" },
    { key: "decree", label: "시행령", id: "004914", name: "조세범 처벌절차법 시행령" },
  ],
  "local-tax-basic": [
    { key: "law", label: "법", id: "011177", name: "지방세기본법" },
    { key: "decree", label: "시행령", id: "011277", name: "지방세기본법 시행령" },
    { key: "rule", label: "시행규칙", id: "011312", name: "지방세기본법 시행규칙" },
  ],
  "local-tax-collection": [
    { key: "law", label: "법", id: "012708", name: "지방세징수법" },
    { key: "decree", label: "시행령", id: "012834", name: "지방세징수법 시행령" },
    { key: "rule", label: "시행규칙", id: "012839", name: "지방세징수법 시행규칙" },
  ],
  "local-tax-incentive": [
    { key: "law", label: "법", id: "011178", name: "지방세특례제한법" },
    { key: "decree", label: "시행령", id: "011278", name: "지방세특례제한법 시행령" },
    { key: "rule", label: "시행규칙", id: "011311", name: "지방세특례제한법 시행규칙" },
  ],
  "foreign-exchange": [
    { key: "law", label: "법", id: "001525", name: "외국환거래법" },
    { key: "decree", label: "시행령", id: "004273", name: "외국환거래법 시행령" },
  ],
  "specific-financial-transaction": [
    { key: "law", label: "법", id: "009244", name: "특정 금융거래정보의 보고 및 이용 등에 관한 법률" },
    { key: "decree", label: "시행령", id: "009256", name: "특정 금융거래정보의 보고 및 이용 등에 관한 법률 시행령" },
  ],
  "financial-real-name": [
    { key: "law", label: "법", id: "000549", name: "금융실명거래 및 비밀보장에 관한 법률" },
    { key: "decree", label: "시행령", id: "003086", name: "금융실명거래 및 비밀보장에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "006871", name: "금융실명거래 및 비밀보장에 관한 법률 시행규칙" },
  ],
  "electronic-financial-transaction": [
    { key: "law", label: "법", id: "010199", name: "전자금융거래법" },
    { key: "decree", label: "시행령", id: "010366", name: "전자금융거래법 시행령" },
  ],
  "credit-specialized-finance": [
    { key: "law", label: "법", id: "000536", name: "여신전문금융업법" },
    { key: "decree", label: "시행령", id: "004186", name: "여신전문금융업법 시행령" },
    { key: "rule", label: "시행규칙", id: "007717", name: "여신전문금융업법 시행규칙" },
  ],
  "labor-standards": [
    { key: "law", label: "법", id: "001872", name: "근로기준법" },
    { key: "decree", label: "시행령", id: "003058", name: "근로기준법 시행령" },
    { key: "rule", label: "시행규칙", id: "006859", name: "근로기준법 시행규칙" },
  ],
  "retirement-benefit": [
    { key: "law", label: "법", id: "009883", name: "근로자퇴직급여 보장법" },
    { key: "decree", label: "시행령", id: "010035", name: "근로자퇴직급여 보장법 시행령" },
    { key: "rule", label: "시행규칙", id: "010043", name: "근로자퇴직급여 보장법 시행규칙" },
  ],
  "employment-insurance": [
    { key: "law", label: "법", id: "001761", name: "고용보험법" },
    { key: "decree", label: "시행령", id: "002249", name: "고용보험법 시행령" },
    { key: "rule", label: "시행규칙", id: "006288", name: "고용보험법 시행규칙" },
  ],
  "industrial-accident": [
    { key: "law", label: "법", id: "001760", name: "산업재해보상보험법" },
    { key: "decree", label: "시행령", id: "003793", name: "산업재해보상보험법 시행령" },
    { key: "rule", label: "시행규칙", id: "007373", name: "산업재해보상보험법 시행규칙" },
  ],
  "public-interest-corporation": [
    { key: "law", label: "법", id: "001263", name: "공익법인의 설립ㆍ운영에 관한 법률" },
    { key: "decree", label: "시행령", id: "002365", name: "공익법인의 설립ㆍ운영에 관한 법률 시행령" },
  ],
  "social-enterprise": [
    { key: "law", label: "법", id: "010365", name: "사회적기업 육성법" },
    { key: "decree", label: "시행령", id: "010472", name: "사회적기업 육성법 시행령" },
    { key: "rule", label: "시행규칙", id: "010480", name: "사회적기업 육성법 시행규칙" },
  ],
  "cooperative": [
    { key: "law", label: "법", id: "011528", name: "협동조합 기본법" },
    { key: "decree", label: "시행령", id: "011709", name: "협동조합 기본법 시행령" },
    { key: "rule", label: "시행규칙", id: "011718", name: "협동조합 기본법 시행규칙" },
  ],
  "sme-basic": [
    { key: "law", label: "법", id: "001477", name: "중소기업기본법" },
    { key: "decree", label: "시행령", id: "004958", name: "중소기업기본법 시행령" },
  ],
  "venture-business": [
    { key: "law", label: "법", id: "001471", name: "벤처기업육성에 관한 특별법" },
    { key: "decree", label: "시행령", id: "003617", name: "벤처기업육성에 관한 특별법 시행령" },
    { key: "rule", label: "시행규칙", id: "007234", name: "벤처기업육성에 관한 특별법 시행규칙" },
  ],
  "debtor-rehabilitation": [
    { key: "law", label: "법", id: "009930", name: "채무자 회생 및 파산에 관한 법률" },
    { key: "decree", label: "시행령", id: "010188", name: "채무자 회생 및 파산에 관한 법률 시행령" },
  ],
  "small-business-promotion": [
    { key: "law", label: "법", id: "000360", name: "소상공인 보호 및 지원에 관한 법률" },
    { key: "decree", label: "시행령", id: "003945", name: "소상공인 보호 및 지원에 관한 법률 시행령" },
    { key: "rule", label: "시행규칙", id: "011657", name: "소상공인 보호 및 지원에 관한 법률 시행규칙" },
  ],
  "customs": [
    { key: "law", label: "법", id: "001556", name: "관세법" },
    { key: "decree", label: "시행령", id: "002421", name: "관세법 시행령" },
    { key: "rule", label: "시행규칙", id: "006392", name: "관세법 시행규칙" },
  ],
  "foreign-trade": [
    { key: "law", label: "법", id: "001467", name: "대외무역법" },
    { key: "decree", label: "시행령", id: "003313", name: "대외무역법 시행령" },
  ],
  "foreign-investment-promotion": [
    { key: "law", label: "법", id: "000660", name: "외국인투자 촉진법" },
    { key: "decree", label: "시행령", id: "004270", name: "외국인투자 촉진법 시행령" },
    { key: "rule", label: "시행규칙", id: "007778", name: "외국인투자 촉진법 시행규칙" },
  ],
  "individual-consumption-tax": [
    { key: "law", label: "법", id: "001570", name: "개별소비세법" },
    { key: "decree", label: "시행령", id: "005308", name: "개별소비세법 시행령" },
    { key: "rule", label: "시행규칙", id: "008542", name: "개별소비세법 시행규칙" },
  ],
  "education-tax": [
    { key: "law", label: "법", id: "001729", name: "교육세법" },
    { key: "decree", label: "시행령", id: "002599", name: "교육세법 시행령" },
  ],
  "transportation-energy-environment-tax": [
    { key: "law", label: "법", id: "000623", name: "교통ㆍ에너지ㆍ환경세법" },
    { key: "decree", label: "시행령", id: "002619", name: "교통ㆍ에너지ㆍ환경세법 시행령" },
    { key: "rule", label: "시행규칙", id: "006574", name: "교통ㆍ에너지ㆍ환경세법 시행규칙" },
  ],
  "rural-special-tax": [
    { key: "law", label: "법", id: "001569", name: "농어촌특별세법" },
    { key: "decree", label: "시행령", id: "003233", name: "농어촌특별세법 시행령" },
  ],
  "liquor-tax": [
    { key: "law", label: "법", id: "001566", name: "주세법" },
    { key: "decree", label: "시행령", id: "004938", name: "주세법 시행령" },
    { key: "rule", label: "시행규칙", id: "008233", name: "주세법 시행규칙" },
  ],
  "stamp-tax": [
    { key: "law", label: "법", id: "001568", name: "인지세법" },
    { key: "decree", label: "시행령", id: "004530", name: "인지세법 시행령" },
    { key: "rule", label: "시행규칙", id: "007895", name: "인지세법 시행규칙" },
  ],
  "securities-transaction-tax": [
    { key: "law", label: "법", id: "000621", name: "증권거래세법" },
    { key: "decree", label: "시행령", id: "005028", name: "증권거래세법 시행령" },
    { key: "rule", label: "시행규칙", id: "008301", name: "증권거래세법 시행규칙" },
  ],
};
