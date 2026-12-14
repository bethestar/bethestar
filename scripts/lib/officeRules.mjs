// 사이트에 싣는 국세청 사무처리규정(훈령)과 붙일 법 (메뉴 법령 id).
// 목록: 국세법령정보시스템 훈령 화면(/st/USESTG001M.do) 147건 중 이름이 "사무처리규정"인 것 (2026-12-13 확인).
// 범위(사용자 결정 2026-12-13): 세목별 규정은 그 세법, 조사·불복·납세자보호 같은 절차 규정은 국세기본법.
// 민원·법령사무·통계·정보화·상담센터·우편물·감정·소송 같은 내부 운영 규정은 싣지 않는다.
// 법 이름이 규정에 적혀 있지 않은 것이 대부분이라(제1조 목적에 법 이름 없음) 규정 이름·국세청 분류로 붙였다.
//   원천징수: 원천징수 의무는 소득세법(제127조 이하)·법인세법(제73조 이하)에 함께 있어 두 법에 붙인다.
//   근로·자녀장려세제: 조세특례제한법 제100조의2 이하·제100조의27 이하.
//   연구·인력개발비 세액공제: 조세특례제한법 제10조.
//   글로벌최저한세: 국제조세조정에 관한 법률 제5장.

export const OFFICE_RULES = [
  { ntarBscId: "100000000000021037", name: "소득세 사무처리규정", sites: ["income-tax"] },
  { ntarBscId: "100000000000021064", name: "양도소득세 사무처리규정", sites: ["income-tax"] },
  { ntarBscId: "100000000000021086", name: "법인세 사무처리규정", sites: ["corporate-tax"] },
  { ntarBscId: "100000000000038139", name: "법인세 공제·감면 컨설팅 사무처리규정", sites: ["corporate-tax"] },
  { ntarBscId: "100000000000000242", name: "성실납세 협약제도 사무처리규정", sites: ["corporate-tax"] },
  { ntarBscId: "100000000000037184", name: "원천징수사무처리규정", sites: ["income-tax", "corporate-tax"] },
  // 제2조: 소득자료 = 소득세법 제164조·제164조의3·제173조 자료
  { ntarBscId: "100000000000083501", name: "소득자료 사무처리규정", sites: ["income-tax"] },
  { ntarBscId: "100000000000037090", name: "부가가치세 사무처리규정", sites: ["vat"] },
  { ntarBscId: "100000000000037077", name: "상속세 및 증여세 사무처리규정", sites: ["inheritance-gift-tax"] },
  { ntarBscId: "100000000000084142", name: "공익법인 특수관계인 해당여부 사전상담제 사무처리규정", sites: ["inheritance-gift-tax"] },
  { ntarBscId: "100000000000034030", name: "종합부동산세 사무처리규정", sites: ["comprehensive-real-estate-tax"] },
  { ntarBscId: "100000000000021067", name: "개별소비세 사무처리규정", sites: ["individual-consumption-tax"] },
  { ntarBscId: "100000000000021065", name: "인지세 사무처리규정", sites: ["stamp-tax"] },
  { ntarBscId: "100000000000021094", name: "주세사무처리규정", sites: ["liquor-tax"] },
  { ntarBscId: "100000000000021066", name: "증권거래세 사무처리규정", sites: ["securities-transaction-tax"] },
  { ntarBscId: "100000000000037145", name: "국세징수사무처리규정", sites: ["national-tax-collection"] },
  { ntarBscId: "100000000000021050", name: "국제조세사무처리규정", sites: ["international-tax"] },
  { ntarBscId: "100000000000000293", name: "글로벌최저한세 사무처리규정", sites: ["international-tax"] },
  { ntarBscId: "100000000000037137", name: "근로장려세제·자녀장려세제 사무처리규정", sites: ["tax-incentive"] },
  { ntarBscId: "100000000000070478", name: "연구·인력개발비 세액공제 사전심사 사무처리규정", sites: ["tax-incentive"] },
  { ntarBscId: "100000000000037091", name: "조사사무처리규정", sites: ["national-tax-basic"] },
  { ntarBscId: "100000000000021063", name: "국세심사사무처리규정", sites: ["national-tax-basic"] },
  { ntarBscId: "100000000000021059", name: "과세전적부심사사무처리규정", sites: ["national-tax-basic"] },
  { ntarBscId: "100000000000034634", name: "국세심판 사무처리규정", sites: ["national-tax-basic"] },
  { ntarBscId: "100000000000035533", name: "납세자보호사무처리규정", sites: ["national-tax-basic"] },
  { ntarBscId: "100000000000034942", name: "과세사실판단자문사무처리규정", sites: ["national-tax-basic"] },
];

// 「세법해석 사전답변에 관한 사무처리규정」(100000000000032211)은 국세청 화면 목록에는 있으나 본문이
// 「법령사무처리규정」 부칙(제1803호, 2009.12.15.)으로 폐지되었다는 문장뿐이라 싣지 않는다 (2026-12-14 받은 원자료 확인).

/** 이름은 사무처리규정이지만 붙일 법이 분명하지 않아 사용자 확인 전까지 받기만 하고 싣지 않는 것 */
export const OFFICE_RULES_PENDING = [
  { ntarBscId: "100000000000021023", name: "세무대리업무에관한사무처리규정" },
  { ntarBscId: "100000000000038468", name: "취업 후 학자금 상환 사무처리규정" },
];
