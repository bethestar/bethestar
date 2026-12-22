// 회계 메뉴(/accounting)에 원문을 싣는 회계기준·회계 법령.
// 원문은 국가법령정보센터 Open API 로 서버가 받아 하루 캐시한다(현행본 자동 반영, 파일 저장 없음).
//
// 원문 게재 근거: 저작권법 제7조 — 법령(제1호), 국가의 고시(제2호)는 보호받지 않는다.
// K-IFRS·일반기업회계기준·비영리조직회계기준·질의회신은 한국회계기준원(민간 사단법인)·IFRS 재단 저작물이라 여기 넣지 않는다.
//
// 법령ID·행정규칙ID와 근거 조문은 2026-12-20 korean-law 도구(국가법령정보센터 현행본)로 확인했다.
//   - 중소기업회계기준: 상법 시행령 제15조제3호(외부감사 대상·공공기관이 아닌 회사), 법무부고시, 행정규칙ID 41522
//   - 공익법인회계기준: 상속세 및 증여세법 제50조의4, 기획재정부고시, 행정규칙ID 61007
//   - 공동주택 회계처리기준: 공동주택관리법 시행령 제27조제2항, 국토교통부고시, 행정규칙ID 54853
//   - 공기업ㆍ준정부기관 회계사무규칙: 공공기관의 운영에 관한 법률 제39조제3항(규칙 제1조), 법령ID 010470
//   - 의료기관 회계기준 규칙: 의료법 제62조(규칙 제1조), 법령ID 009552
//   - 사회복지법인 및 사회복지시설 재무ㆍ회계 규칙: 사회복지사업법 제23조제4항 등(규칙 제1조), 법령ID 007338
//   - 사학기관 재무ㆍ회계 규칙: 사립학교법 제32조ㆍ제33조ㆍ제51조(규칙 제1조), 법령ID 007332
//   - 외부감사 및 회계 등에 관한 규정: 외부감사법·같은 법 시행령·시행규칙 위임(규정 제1조), 금융위원회고시, 행정규칙ID 21840
//     (같은 이름의 시행세칙은 금융감독원세칙이라 "국가의 고시"인지 확실하지 않아 넣지 않는다.)
// 법인세법 시행령 제79조는 이 중 공기업ㆍ준정부기관 회계규칙(제3호)·상법 시행령 제15조제3호 기준(제4호)을 기업회계기준으로 본다.

export type AccountingDocKind = "admrul" | "law";

export interface AccountingDoc {
  /** 주소에 쓰는 이름 (/accounting/<slug>) */
  slug: string;
  kind: AccountingDocKind;
  /** 고시는 행정규칙ID(개정해도 같은 계보 번호), 부령은 법령ID */
  id: string;
  name: string;
  /** 목록에 쓰는 짧은 이름 */
  short: string;
  /** 누가 쓰는지 한 줄 */
  who: string;
  /** 근거 조문 */
  basis: string;
  /**
   * 본문의 "법 제n조"·"영 제n조"가 가리키는 상위 법령. 각 문서의 정의 조문(이하 "법"·"영"이라 한다)으로 확인한 것만 넣는다.
   * href 는 사이트에 그 법령 화면이 있을 때만 (없으면 펼친 상자만 보인다).
   */
  parent?: { law: AccountingParentLaw; decree?: AccountingParentLaw };
}

export interface AccountingParentLaw {
  id: string;
  name: string;
  href?: string;
}

/** 원문 게재 허락을 받기 전이라 내용 없이 목록에만 "검토 중"으로 보이는 항목 */
export interface PendingAccountingDoc {
  slug: string;
  pending: true;
  short: string;
  basis: string;
  /** 지금 원문을 볼 수 있는 공식 사이트(링크만 건다: 대법원 2015. 3. 12. 선고 2012도13748 판결, 링크는 복제·전송 아님) */
  href: string;
}

export type AccountingEntry = AccountingDoc | PendingAccountingDoc;

export function isPendingDoc(d: AccountingEntry): d is PendingAccountingDoc {
  return "pending" in d;
}

export interface AccountingGroup {
  id: string;
  label: string;
  docs: AccountingEntry[];
}

/** 한국회계기준원 회계기준열람 */
export const KASB_STANDARD_URL = "https://db.kasb.or.kr/standard/";

export const ACCOUNTING_GROUPS: AccountingGroup[] = [
  // 법인세법 시행령 제79조가 기업회계기준으로 정한 것, 중소기업회계기준(4호)을 맨 앞에 둔다(사용자 결정 2026-12-20), 그다음 1호 K-IFRS·1의2호 일반기업회계기준(원문 게재 허락 전이라 "검토 중"으로 목록에만, 사용자 결정 2026-12-20), 3호 공기업ㆍ준정부기관 회계규칙
  {
    id: "corporate",
    label: "기업회계기준",
    docs: [
      {
        slug: "sme",
        kind: "admrul",
        id: "41522",
        name: "중소기업회계기준",
        short: "중소기업회계기준",
        who: "외부감사를 받지 않는 주식회사",
        basis: "상법 시행령 제15조제3호",
      },
      { slug: "k-ifrs", pending: true, short: "한국채택국제회계기준(K-IFRS)", basis: "법인세법 시행령 제79조제1호", href: KASB_STANDARD_URL },
      { slug: "k-gaap", pending: true, short: "일반기업회계기준", basis: "법인세법 시행령 제79조제1호의2", href: KASB_STANDARD_URL },
      {
        slug: "public-corp",
        kind: "law",
        id: "010470",
        name: "공기업ㆍ준정부기관 회계사무규칙",
        short: "공기업·준정부기관 회계사무규칙",
        who: "공기업·준정부기관",
        basis: "공공기관의 운영에 관한 법률 제39조제3항",
        // 규칙 제2조①: 「공공기관의 운영에 관한 법률」(이하 "법"이라 한다)
        parent: { law: { id: "010375", name: "공공기관의 운영에 관한 법률" } },
      },
    ],
  },
  // 외부감사법 위임 고시
  {
    id: "audit",
    label: "외부감사",
    docs: [
      {
        slug: "external-audit",
        kind: "admrul",
        id: "21840",
        name: "외부감사 및 회계 등에 관한 규정",
        short: "외부감사 및 회계 등에 관한 규정",
        who: "외부감사 대상 회사·감사인",
        basis: "주식회사 등의 외부감사에 관한 법률·시행령 위임",
        // 규정 제2조: 「주식회사 등의 외부감사에 관한 법률」(이하 "법"), 같은 법 시행령(이하 "영")
        parent: {
          law: { id: "001701", name: "주식회사 등의 외부감사에 관한 법률", href: "/other-laws/commercial-law/external-audit" },
          decree: { id: "004940", name: "주식회사 등의 외부감사에 관한 법률 시행령", href: "/other-laws/commercial-law/external-audit?tab=decree" },
        },
      },
    ],
  },
  // 세법이 직접 근거인 것(상속세 및 증여세법 제50조의4) 먼저, 나머지는 가나다순
  {
    id: "institutions",
    label: "기관별 회계",
    docs: [
      {
        slug: "public-interest",
        kind: "admrul",
        id: "61007",
        name: "공익법인회계기준",
        short: "공익법인회계기준",
        who: "회계감사·결산서류 공시를 하는 공익법인",
        basis: "상속세 및 증여세법 제50조의4",
      },
      {
        slug: "apartment",
        kind: "admrul",
        id: "54853",
        name: "공동주택 회계처리기준",
        short: "공동주택 회계처리기준",
        who: "회계감사를 받는 공동주택 관리주체",
        basis: "공동주택관리법 시행령 제27조제2항",
        // 기준 제2조: 「공동주택관리법」(이하 "법"), 같은 법 시행령(이하 "영")
        parent: { law: { id: "012345", name: "공동주택관리법" }, decree: { id: "012644", name: "공동주택관리법 시행령" } },
      },
      {
        slug: "private-school",
        kind: "law",
        id: "007332",
        name: "사학기관 재무ㆍ회계 규칙",
        short: "사학기관 재무·회계 규칙",
        who: "학교법인·사립학교",
        basis: "사립학교법 제32조·제33조·제51조",
        // 규칙 제1조: 「사립학교법」(이하 "법"이라 한다)
        parent: { law: { id: "000888", name: "사립학교법" } },
      },
      {
        slug: "social-welfare",
        kind: "law",
        id: "007338",
        name: "사회복지법인 및 사회복지시설 재무ㆍ회계 규칙",
        short: "사회복지법인·시설 재무·회계 규칙",
        who: "사회복지법인·사회복지시설",
        basis: "사회복지사업법 제23조제4항 등",
      },
      {
        slug: "medical",
        kind: "law",
        id: "009552",
        name: "의료기관 회계기준 규칙",
        short: "의료기관 회계기준 규칙",
        who: "의료기관 개설자",
        basis: "의료법 제62조",
      },
    ],
  },
];

export const ACCOUNTING_DOCS: AccountingDoc[] = ACCOUNTING_GROUPS.flatMap((g) => g.docs.filter((d): d is AccountingDoc => !isPendingDoc(d)));

export function findAccountingDoc(slug: string): AccountingDoc | undefined {
  return ACCOUNTING_DOCS.find((d) => d.slug === slug);
}
