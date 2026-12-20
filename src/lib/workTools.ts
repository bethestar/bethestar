/** 실무 도구 목록. 상단 메뉴·폰 서랍·/tools 화면이 같이 쓴다. */
export const WORK_TOOLS = [
  { href: "/close", short: "월 마감", label: "월 마감 도우미", desc: "이번 달 신고·납부·제출 기한과 알림 메일" },
  { href: "/yearend", short: "연말정산", label: "연말정산 도우미", desc: "직원별 동의·공제신고서·서류 체크와 기한 D-day" },
  { href: "/biz-status", short: "사업자 상태조회", label: "사업자 상태 일괄조회", desc: "거래처 계속·휴업·폐업과 과세유형 (회원)" },
  { href: "/support/match", short: "지원사업 찾기", label: "받을 수 있는 지원사업", desc: "지역·업력·대표자 나이로 안 맞는 공고 빼고 보기" },
  { href: "/accounting/accounts", short: "계정과목 사전", label: "계정과목·코드 사전", desc: "표준재무상태표·표준손익계산서 코드 검색" },
] as const;
