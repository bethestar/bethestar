/** 실무 도구 목록. 상단 메뉴·폰 서랍·/tools 화면이 같이 쓴다. pcOnly 는 PC(lg 이상)에서만 보여 준다. */
type WorkTool = { href: string; short: string; label: string; desc: string; pcOnly?: boolean };

export const WORK_TOOLS: readonly WorkTool[] = [
  { href: "/close", short: "월 마감", label: "월 마감 도우미", desc: "이번 달 신고·납부·제출 기한과 알림 메일" },
  { href: "/biz-status", short: "사업자 상태조회", label: "사업자 상태 일괄조회", desc: "거래처 계속·휴업·폐업과 과세유형 (회원)" },
  { href: "/accounting/accounts", short: "계정과목 사전", label: "계정과목·코드 사전", desc: "표준재무상태표·표준손익계산서 코드 검색" },
  { href: "/links", short: "유용한 사이트", label: "유용한 사이트 모음", desc: "홈택스·법령·고시·4대보험 등 공공 사이트 바로가기", pcOnly: true },
];
