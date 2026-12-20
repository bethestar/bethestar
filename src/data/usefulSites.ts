/**
 * 콕링크 (/links, 누구나 볼 수 있음, PC·폰). 2026-12-15 목록 v7 기준, 주소는 2026-12-15 접속 확인.
 * - 공공·공익 사이트만 넣는다. 세무인과 겹치는 민간 서비스(세무 정보 포털·언론·채용·강의·업무 프로그램)는 넣지 않는다.
 * - 범주와 범주 안 순서는 실무에서 자주 여는 순서다. PC 화면은 범주마다 전부 펼쳐 보이고, 폰은 범주 접이식이다(2026-12-20).
 */
export type UsefulSite = { name: string; url: string; desc: string };
export type UsefulSiteGroup = { id: string; title: string; note?: string; sites: UsefulSite[] };

export const USEFUL_SITE_GROUPS: UsefulSiteGroup[] = [
  {
    id: "filing",
    title: "신고·납부",
    sites: [
      { name: "홈택스", url: "https://hometax.go.kr", desc: "국세 신고·납부, 전자세금계산서, 오피스텔·상업용건물 기준시가 조회" },
      { name: "위택스", url: "https://www.wetax.go.kr/main.do", desc: "지방세 신고·납부" },
      { name: "서울시 ETAX", url: "https://etax.seoul.go.kr", desc: "서울 지방세 신고·납부" },
      { name: "국세청", url: "https://www.nts.go.kr", desc: "세목별 신고 안내, 개정세법 해설 책자" },
    ],
  },
  {
    id: "law",
    title: "법령·해석·판례",
    sites: [
      { name: "국가법령정보센터", url: "https://www.law.go.kr/main.html", desc: "법·시행령·시행규칙 원문과 연혁" },
      { name: "국세법령정보시스템", url: "https://taxlaw.nts.go.kr/index.do", desc: "예규·심판례·판례, 기본통칙·세목별 집행기준" },
      { name: "지방세 법령정보시스템", url: "https://www.olta.re.kr/main.do", desc: "지방세 법령·해석·심판례 (한국지방세연구원)" },
      { name: "조세심판원", url: "https://www.tt.go.kr", desc: "심판청구, 심판결정례 검색" },
      { name: "사법정보공개포털", url: "https://portal.scourt.go.kr/pgp/index.on", desc: "대법원·하급심 판결문 검색" },
      { name: "감사원", url: "https://www.bai.go.kr", desc: "심사청구 (국세·지방세 불복)" },
      { name: "국회법률정보시스템", url: "https://likms.assembly.go.kr", desc: "세법 개정안 발의·처리 현황" },
      { name: "법제처", url: "https://www.moleg.go.kr", desc: "법령해석 사례" },
      { name: "한국회계기준원", url: "https://www.kasb.or.kr", desc: "K-IFRS·일반기업회계기준 원문" },
      { name: "한국조세재정연구원", url: "https://www.kipf.re.kr", desc: "조세 정책 연구 보고서" },
    ],
  },
  {
    id: "notice",
    title: "고시·공고·입법예고",
    sites: [
      {
        name: "재정경제부 고시·공고·지침",
        url: "https://www.mofe.go.kr/lw/denm/TbDenmList.do?bbsId=MOSFBBS_000000000120&menuNo=7090200",
        desc: "세법 관련 고시·공고·지침, 세법 개정안 발표",
      },
      { name: "국민참여입법센터", url: "https://opinion.lawmaking.go.kr", desc: "세법 시행령·시행규칙 입법예고 확인, 의견 제출" },
      { name: "전자관보", url: "https://gwanbo.go.kr", desc: "모든 부처의 법령 공포·고시·공고 원문" },
      { name: "국가법령정보센터 행정규칙", url: "https://www.law.go.kr/admRulSc.do", desc: "훈령·예규·고시 원문 검색" },
      { name: "행정안전부", url: "https://www.mois.go.kr", desc: "지방세 관련 고시·지침" },
      { name: "국토교통부", url: "https://www.molit.go.kr", desc: "부동산 공시가격·주택 관련 고시" },
      { name: "고용노동부", url: "https://www.moel.go.kr", desc: "최저임금 고시, 노동 관련 고시·지침" },
    ],
  },
  {
    id: "insurance",
    title: "4대보험·인사노무",
    sites: [
      { name: "4대사회보험 정보연계센터", url: "https://www.4insure.or.kr", desc: "취득·상실 신고 한 번에, 보험료 계산" },
      { name: "국민연금 EDI", url: "https://edi.nps.or.kr", desc: "사업장 국민연금 신고" },
      { name: "건강보험 EDI", url: "https://edi.nhis.or.kr", desc: "사업장 건강보험 신고, 고지 내역" },
      { name: "고용·산재보험 토탈서비스", url: "https://total.comwel.or.kr", desc: "고용·산재보험 신고, 보수총액 신고" },
      { name: "최저임금위원회", url: "https://www.minimumwage.go.kr", desc: "연도별 최저임금" },
    ],
  },
  {
    id: "realty",
    title: "재산 평가 (부동산)",
    sites: [
      { name: "부동산공시가격 알리미", url: "https://www.realtyprice.kr/notice/main/main.do", desc: "공동주택·개별주택 공시가격, 개별공시지가" },
      { name: "국토교통부 실거래가 공개시스템", url: "https://rt.molit.go.kr", desc: "매매·전월세 실거래가 (시가 판단, 유사매매사례)" },
      { name: "한국부동산원", url: "https://www.reb.or.kr", desc: "부동산 통계, 시세 동향" },
      { name: "토지이음", url: "https://www.eum.go.kr/web/am/amMain.jsp", desc: "토지이용계획, 용도지역 확인" },
      { name: "씨:리얼", url: "https://seereal.lh.or.kr/main.do", desc: "부동산 종합 정보 (LH)" },
      { name: "서울시 부동산정보광장", url: "https://land.seoul.go.kr/land/", desc: "서울 지역 실거래가·공시가격" },
      { name: "정비사업 정보몽땅", url: "https://cleanup.seoul.go.kr/cleanup/mainPage.do", desc: "서울 재개발·재건축 진행 단계 (입주권·분양권 판단)" },
      {
        name: "국민주택채권 매입대상금액 조회",
        url: "https://nhuf.molit.go.kr/FP/FP07/FP0705/FP070504.jsp",
        desc: "등기할 때 사야 하는 채권 금액",
      },
    ],
  },
  {
    id: "company",
    title: "기업·주식·환율",
    sites: [
      { name: "DART 전자공시", url: "https://dart.fss.or.kr", desc: "감사보고서, 재무제표, 지분 공시" },
      { name: "KRX 정보데이터시스템", url: "https://data.krx.co.kr", desc: "상장주식 일별 시세 (상속·증여 평가기준일 전후 시세)" },
      { name: "서울외국환중개", url: "http://www.smbs.biz", desc: "일별 매매기준율 (외화 환산)" },
      { name: "한국은행 경제통계시스템(ECOS)", url: "https://ecos.bok.or.kr", desc: "금리·환율 통계" },
    ],
  },
  {
    id: "certificate",
    title: "증명서·민원 발급",
    sites: [
      { name: "정부24", url: "https://www.gov.kr", desc: "각종 증명서 발급, 민원 신청" },
      { name: "인터넷등기소", url: "https://www.iros.go.kr", desc: "등기사항증명서 열람·발급" },
      { name: "세움터", url: "https://www.eais.go.kr", desc: "건축물대장 열람·발급" },
      { name: "일사편리", url: "https://www.kras.go.kr/mainView.do", desc: "토지·건축물 정보가 한 장에 담긴 부동산종합증명서 발급" },
    ],
  },
  {
    id: "association",
    title: "세무사 단체·교육",
    sites: [
      { name: "한국세무사회", url: "https://www.kacta.or.kr", desc: "회원 소식, 세무사 찾기, 회칙·지침" },
      { name: "한국세무사회 세무연수원", url: "https://edu.kacpta.or.kr", desc: "세무사·직원 보수교육, 실무 강의" },
      { name: "한국세무사고시회", url: "https://www.gosihoi.co.kr", desc: "고시회 소식, 구인구직 게시판" },
      { name: "세무사회 자격시험", url: "http://license.kacpta.or.kr", desc: "전산세무회계·세무회계 자격시험" },
      { name: "한국공인회계사회", url: "https://www.kicpa.or.kr", desc: "회계사회 소식, 회계 실무 자료" },
    ],
  },
  {
    id: "support",
    title: "창업·기업지원",
    note: "고객 상담용",
    sites: [
      { name: "기업마당", url: "https://www.bizinfo.go.kr", desc: "정부 지원사업 공고 통합 검색" },
      { name: "K-스타트업", url: "https://www.k-startup.go.kr", desc: "정부 창업지원사업 공고" },
      { name: "모두의 창업", url: "https://www.modoo.or.kr", desc: "창업 지원 프로그램" },
      { name: "중소벤처기업진흥공단", url: "https://www.kosmes.or.kr", desc: "정책자금, 중소기업 지원사업" },
      { name: "소상공인시장진흥공단", url: "https://www.semas.or.kr", desc: "소상공인 정책자금·지원사업" },
      { name: "소상공인24", url: "https://www.sbiz24.kr", desc: "소상공인 정책자금·지원사업 온라인 신청" },
      { name: "신용보증기금", url: "https://www.kodit.co.kr/index.do", desc: "중소기업 신용보증" },
      { name: "기술보증기금", url: "https://www.kibo.or.kr", desc: "기술력 기반 중소기업 보증" },
      { name: "보증드림 (지역신용보증재단)", url: "https://untact.koreg.or.kr/web/index.do", desc: "소상공인 지역신용보증 비대면 신청" },
      { name: "중소벤처기업부", url: "https://www.mss.go.kr/site/smba/main.do", desc: "정책자금·지원사업 통합공고 원문" },
      { name: "고용24", url: "https://www.work24.go.kr", desc: "고용 지원금 (고용 관련 세액공제와 함께 상담)" },
    ],
  },
];
