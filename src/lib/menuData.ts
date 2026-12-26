export interface SubLawSection {
  id: string;
  label: string;
}

export interface TaxLaw {
  id: string;
  label: string;
  shortLabel?: string;
  sections: SubLawSection[];
}

export interface OtherLawCategory {
  id: string;
  label: string;
  laws: { id: string; label: string }[];
}

export interface CalculatorItem {
  id: string;
  label: string;
  description: string;
  /** 이름과 다른 말로 찾아도 검색에 나오게 하는 말(예: 바뀌기 전 이름) */
  alias?: string;
  /** 실제로 계산되는 계산기. 없으면 아직 화면만 있는 준비 중 계산기. */
  ready?: boolean;
}

export interface CommunityCategory {
  id: string;
  label: string;
  description: string;
}

export const lawSubSections: SubLawSection[] = [
  { id: "law", label: "법" },
  { id: "enforcement-decree", label: "시행령" },
  { id: "enforcement-rules", label: "시행규칙" },
  { id: "general-rules", label: "통칙" },
  { id: "rulings", label: "예규·판례" },
  { id: "execution-standards", label: "집행기준" },
  // 국세청 사무처리규정이 붙은 법에만 보인다 (src/lib/officeRules.ts hasOfficeRules)
  { id: "office-rules", label: "사무처리규정" },
  { id: "appendix", label: "별표" },
  { id: "forms", label: "서식" },
];

export const taxLaws: TaxLaw[] = [
  {
    id: "corporate-tax",
    label: "법인세법",
    shortLabel: "법인세",
    sections: lawSubSections,
  },
  {
    id: "income-tax",
    label: "소득세법",
    shortLabel: "소득세",
    sections: lawSubSections,
  },
  {
    id: "vat",
    label: "부가가치세법",
    shortLabel: "부가세",
    sections: lawSubSections,
  },
  {
    id: "inheritance-gift-tax",
    label: "상속세 및 증여세법",
    shortLabel: "상증세",
    sections: lawSubSections,
  },
  {
    id: "comprehensive-real-estate-tax",
    label: "종합부동산세법",
    shortLabel: "종부세",
    sections: lawSubSections,
  },
  {
    id: "tax-incentive",
    label: "조세특례제한법",
    shortLabel: "조특법",
    sections: lawSubSections,
  },
  {
    id: "national-tax-basic",
    label: "국세기본법",
    shortLabel: "국기법",
    sections: lawSubSections,
  },
  {
    id: "international-tax",
    label: "국제조세조정에 관한 법률",
    shortLabel: "국조법",
    sections: lawSubSections,
  },
  // 지방세법은 국세가 아니라 맨 뒤 (법령 첫 화면에서는 '지방세' 칩에 나온다)
  {
    id: "local-tax",
    label: "지방세법",
    shortLabel: "지방세",
    // 지방세법 해석 기준은 국세청 통칙이 아니라 행정안전부 「지방세관계법 운영 예규」라 이름을 바꿔 보여 준다
    sections: lawSubSections.map((s) => (s.id === "general-rules" ? { ...s, label: "운영예규" } : s)),
  },
];

export const otherLawCategories: OtherLawCategory[] = [
  {
    id: "local-tax",
    label: "지방세",
    laws: [
      { id: "local-tax-basic", label: "지방세기본법" },
      { id: "local-tax-collection", label: "지방세징수법" },
      { id: "local-tax-incentive", label: "지방세특례제한법" },
    ],
  },
  {
    id: "other-tax-related",
    // 국세기본법 제2조 제1호의 국세 가운데 세법 칩 8개 외 세목 (같은 호 순서). 관세는 국세가 아니라 국제거래법에 둔다.
    label: "기타 국세",
    laws: [
      { id: "individual-consumption-tax", label: "개별소비세법" },
      { id: "transportation-energy-environment-tax", label: "교통·에너지·환경세법" },
      { id: "liquor-tax", label: "주세법" },
      { id: "stamp-tax", label: "인지세법" },
      { id: "securities-transaction-tax", label: "증권거래세법" },
      { id: "education-tax", label: "교육세법" },
      { id: "rural-special-tax", label: "농어촌특별세법" },
    ],
  },
  {
    id: "tax-procedure-law",
    label: "조세절차·처벌법",
    laws: [
      { id: "national-tax-collection", label: "국세징수법" },
      { id: "tax-crime-punishment", label: "조세범 처벌법" },
      { id: "tax-crime-procedure", label: "조세범 처벌절차법" },
    ],
  },
  {
    id: "civil-law",
    label: "민사법",
    laws: [
      { id: "civil-code", label: "민법" },
      { id: "civil-procedure", label: "민사소송법" },
      { id: "civil-execution", label: "민사집행법" },
    ],
  },
  {
    id: "commercial-law",
    label: "상사법",
    laws: [
      { id: "commercial-code", label: "상법" },
      { id: "external-audit", label: "주식회사 등의 외부감사에 관한 법률" },
      { id: "capital-market", label: "자본시장과 금융투자업에 관한 법률" },
      { id: "fair-trade", label: "독점규제 및 공정거래에 관한 법률" },
    ],
  },
  {
    id: "real-estate-law",
    label: "부동산법",
    laws: [
      { id: "real-estate-registration", label: "부동산등기법" },
      { id: "real-estate-registration-special", label: "부동산등기 특별조치법" },
      { id: "real-estate-transaction-report", label: "부동산 거래신고 등에 관한 법률" },
      { id: "real-estate-price-disclosure", label: "부동산 가격공시에 관한 법률" },
      { id: "licensed-agent", label: "공인중개사법" },
      { id: "housing", label: "주택법" },
      { id: "building", label: "건축법" },
      { id: "urban-renewal", label: "도시 및 주거환경정비법" },
      { id: "reconstruction-excess-profit", label: "재건축초과이익 환수에 관한 법률" },
      { id: "housing-lease-protection", label: "주택임대차보호법" },
      { id: "commercial-lease-protection", label: "상가건물 임대차보호법" },
      { id: "land-compensation", label: "공익사업을 위한 토지 등의 취득 및 보상에 관한 법률" },
      { id: "farmland", label: "농지법" },
      { id: "forest-land", label: "산지관리법" },
      { id: "national-land-planning", label: "국토의 계획 및 이용에 관한 법률" },
      { id: "urban-development", label: "도시개발법" },
      { id: "appraisal", label: "감정평가 및 감정평가사에 관한 법률" },
      { id: "rental-business", label: "민간임대주택에 관한 특별법" },
    ],
  },
  {
    id: "administrative-law",
    label: "행정법",
    laws: [
      { id: "administrative-basic", label: "행정기본법" },
      { id: "administrative-procedure", label: "행정절차법" },
      { id: "administrative-litigation", label: "행정소송법" },
      { id: "administrative-appeal", label: "행정심판법" },
    ],
  },
  {
    id: "finance-forex-law",
    label: "금융·외환법",
    laws: [
      { id: "foreign-exchange", label: "외국환거래법" },
      { id: "specific-financial-transaction", label: "특정 금융거래정보의 보고 및 이용 등에 관한 법률" },
      { id: "financial-real-name", label: "금융실명거래 및 비밀보장에 관한 법률" },
      { id: "electronic-financial-transaction", label: "전자금융거래법" },
      { id: "credit-specialized-finance", label: "여신전문금융업법" },
    ],
  },
  {
    id: "labor-law",
    label: "노동법",
    laws: [
      { id: "labor-standards", label: "근로기준법" },
      { id: "retirement-benefit", label: "근로자퇴직급여 보장법" },
      { id: "employment-insurance", label: "고용보험법" },
      { id: "industrial-accident", label: "산업재해보상보험법" },
    ],
  },
  {
    id: "public-interest-nonprofit",
    label: "공익법인·비영리법",
    laws: [
      { id: "public-interest-corporation", label: "공익법인의 설립·운영에 관한 법률" },
      { id: "nonprofit-corporation", label: "비영리법인의 설립 및 감독에 관한 규칙" },
      { id: "social-enterprise", label: "사회적기업 육성법" },
      { id: "cooperative", label: "협동조합 기본법" },
    ],
  },
  {
    id: "corporate-related",
    label: "기업관련법",
    laws: [
      { id: "sme-basic", label: "중소기업기본법" },
      { id: "venture-business", label: "벤처기업육성에 관한 특별법" },
      { id: "debtor-rehabilitation", label: "채무자 회생 및 파산에 관한 법률" },
      { id: "small-business-promotion", label: "소상공인 보호 및 지원에 관한 법률" },
    ],
  },
  {
    id: "international-trade",
    label: "국제거래법",
    laws: [
      { id: "foreign-trade", label: "대외무역법" },
      { id: "customs", label: "관세법" },
      { id: "foreign-investment-promotion", label: "외국인투자 촉진법" },
    ],
  },
];

export const calculatorCategories: CalculatorItem[] = [
  { id: "car-expense", label: "업무용승용차 비용 계산기", description: "매입·리스·렌트별 올해 경비 인정액 비교", ready: true },
  { id: "retire-settle", label: "4대보험 퇴직정산 계산기", description: "퇴사자 건강·장기요양·고용보험 정산액", ready: true },
  { id: "net-pay", label: "월급 실수령액 계산기", description: "세전 월급에서 4대보험·소득세 빼고 받는 돈", ready: true },
  { id: "bookkeeping-duty", label: "장부 의무 판정", description: "간편장부대상자·복식부기의무자 판정(겸영 환산)", ready: true },
  { id: "simple-vat", label: "간이과세 판정", description: "간이과세 가능 여부·배제 사유·적용 기간", ready: true },
  { id: "rental-type", label: "임대주택 유형 찾기", description: "임대주택 유형 10가지와 중과 배제·비과세·공제·감면·종부세 합산배제", ready: true },
  { id: "win-win-rental", label: "상생임대주택 판정", description: "거주요건 면제 여부·5% 증가율·양도 기한", ready: true },
  { id: "fx", label: "외화 환산", description: "세목별 기준일 환율로 원화 환산(매매기준율)·여러 건 엑셀 받기", ready: true },
  { id: "listed-stock", label: "상장주식 평가", description: "상속·증여 주식의 전후 2개월 종가 평균·최대주주 할증, 여러 종목 합계", ready: true },
  { id: "income-tax-calc", label: "종합소득세 계산기", description: "종합소득세 산출세액 계산" },
  { id: "corporate-tax-calc", label: "법인세 계산기", description: "법인세 산출세액 계산" },
  { id: "vat-calc", label: "부가가치세 계산기", description: "부가가치세 납부세액 계산" },
  { id: "capital-gains", label: "양도소득세 계산기", description: "주택(1세대 1주택 12억원 비과세)·상가·토지 한 건의 양도세", ready: true },
  { id: "capital-gains-calc", label: "양도소득세 시점별 비교계산기", description: "양도소득세: 주택·비사업용 토지를 2027·2028·2029년에 팔 때 비교(장기보유특별공제 개편 반영)", ready: true },
  { id: "inheritance-tax-calc", label: "상속세 계산기", description: "상속세 산출세액 계산" },
  { id: "gift-tax-calc", label: "증여세 계산기", description: "증여세 산출세액 계산" },
  { id: "comprehensive-real-estate-tax-calc", label: "종합부동산세 계산기", description: "주택·토지 종부세, 재산세 공제·세액공제·세부담 상한·부부 공동명의 비교", ready: true },
  { id: "retirement-income-calc", label: "퇴직소득세 계산기", description: "직원·임원 퇴직금에서 떼는 세금, IRP로 미루는 세금, 임원 한도", ready: true },
  { id: "earned-income-calc", label: "근로소득세 계산기", description: "간이세액표 기반 근로소득세 계산" },
  { id: "local-income-tax-calc", label: "지방소득세 계산기", description: "지방소득세 산출세액 계산" },
  { id: "acquisition-tax-calc", label: "취득세 계산기", description: "매매·상속·증여·신축 부동산 취득세", ready: true },
  { id: "registration-tax-calc", label: "등록면허세 계산기", description: "등기·등록 시 등록면허세 계산" },
  { id: "withholding-tax-calc", label: "원천징수세액 계산기", description: "사업소득·기타소득 원천세, 간이지급명세서 기한·가산세 (2027년 2%·매월 제출 반영)", ready: true },
  { id: "depreciation-calc", label: "감가상각비 계산기", description: "정액법·정률법 감가상각비 계산" },
  { id: "interest-calc", label: "가산세·가산금 계산기", description: "각종 가산세 및 가산금 계산" },
  { id: "tax-refund-calc", label: "환급세액 계산기", description: "부가세·소득세 환급세액 계산" },
];

/** 목록·메뉴·검색 제안에 보여 줄 계산기(실제로 계산되는 것만). 준비 중인 계산기는 주소(/calculator/{id})로만 열린다.
 *  사업자 상태 일괄조회는 계산기가 아니라 실무 도구(src/lib/workTools.ts, /biz-status)에 있다. 옛 주소 /calculator/biz-status 는 그쪽으로 넘긴다. */
export const readyCalculators: CalculatorItem[] = calculatorCategories.filter((c) => c.ready);

/** 계산기 목록 끝에 "준비 중"으로만 알릴 계산기(누를 수 없음). 2026-12-22 사용자 결정: 양도세 계산기는 오픈 뒤 따로 검증해 낸다 */
export const comingSoonCalculators: CalculatorItem[] = calculatorCategories.filter((c) => c.id === "capital-gains-calc" && !c.ready);

/** 커뮤니티 게시판. 글 종류로만 나누고 주제는 말머리(communityShared BOARD_TAGS)로 나눈다(2026-12-24 게시판 기획).
 *  닫은 게시판(사무소 운영 office·경리 실무 bookkeeping)의 옛 주소는 communityShared CLOSED_BOARDS 의 새 자리로 넘긴다. 세무사·세무사무소 직원·경리 실무자가 함께 쓴다. 세무사 전용(semusa)은 세무사 회원만 본문·댓글을 읽고 쓴다. */
export const communityCategories: CommunityCategory[] = [
  { id: "qna", label: "세무·회계 Q&A", description: "세목·급여·증빙·결산까지 실무 질문과 답변" },
  { id: "knowhow", label: "실무 노하우", description: "신고 준비·업무 팁·엑셀 서식 나눔" },
  { id: "ai", label: "AI 활용", description: "세무·경리 업무에 AI를 쓰는 방법과 프롬프트" },
  { id: "free", label: "자유", description: "사무소 운영·직장 생활·잡담까지 자유롭게" },
  { id: "semusa", label: "세무사 전용", description: "세무사 회원만 읽고 쓰는 게시판" },
];

/**
 * 숨기는 게시판. 메뉴·탭·글쓰기 게시판 고르기에 없고, 목록·인기글·검색·내 글·알림에서 빠지며, 주소로 들어와도 404 다. 글은 DB에 그대로 둔다.
 * 구인·구직: 직업정보제공사업 신고 전까지 숨긴다(2026-12-26 사용자 결정. 2026-12-14 숨김 → 12-15 회원 전용으로 다시 열었던 것).
 * (쟁점: 「직업안정법」 제2조의2제8호·제23조제1항 직업정보제공사업 신고, 고용노동부 해석 노동시장기구과-157, 2004.2.18)
 * 다시 열려면 이 줄을 communityCategories 의 세무사 전용(semusa) 앞으로 옮긴다. 회원 전용(communityShared MEMBERS_ONLY_BOARDS)은 그대로 남아 있다.
 */
export const hiddenCommunityCategories: CommunityCategory[] = [
  { id: "jobs", label: "구인·구직", description: "세무사무소·경리 채용과 구직" },
];

/** 숨긴 게시판 id. Supabase or()/not() 필터용 "(a,b)" 문자열도 함께 둔다. */
export const HIDDEN_BOARD_IDS: readonly string[] = hiddenCommunityCategories.map((c) => c.id);
export const HIDDEN_BOARDS_FILTER = `(${HIDDEN_BOARD_IDS.join(",")})`;

export interface MenuItem {
  id: string;
  label: string;
  href: string;
}

/**
 * 상단 메뉴 순서(PC 메뉴 줄·폰 메뉴 서랍·바닥글 "서비스"가 이 순서를 따른다).
 * 커뮤니티가 사이트의 중심이라 맨 앞. 회계는 세법과 같은 "기준·법령" 묶음이라 세법 바로 뒤(사용자 결정 12/20).
 * 계산기와 실무 도구는 "계산기·도구" 한 메뉴로 합쳤다(사용자 결정 12/22). 묶음은 src/lib/calcTools.ts.
 * 콕링크는 성격이 같은 계산기·도구 바로 뒤에 둔다.
 */
export const mainMenuItems: MenuItem[] = [
  { id: "community", label: "커뮤니티", href: "/community" },
  { id: "tax", label: "세법", href: "/tax" },
  { id: "accounting", label: "회계", href: "/accounting" },
  { id: "other-laws", label: "기타법", href: "/other-laws" },
  // 부동산 정보는 실무에서 가장 많이 쓰는 조회라 기타법 바로 뒤(사용자 결정 12/15)
  { id: "realty", label: "부동산 정보", href: "/realty" },
  { id: "calculator", label: "계산기·도구", href: "/calculator" },
  // 콕링크(/links)는 폰에서도 보인다(사용자 결정 12/20). 폰 서랍은 범주 이름만, 화면은 범주 접이식.
  { id: "links", label: "콕링크", href: "/links" },
  { id: "forms", label: "양식", href: "/forms" },
  { id: "support", label: "지원사업", href: "/support" },
];
