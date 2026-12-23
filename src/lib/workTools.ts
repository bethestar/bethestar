/** 실무 도구 목록. "계산기·도구" 메뉴 묶음(src/lib/calcTools.ts)·통합검색이 같이 쓴다. /tools 주소는 /calculator로 넘긴다. */
export const WORK_TOOLS = [
  { href: "/close", short: "월 마감", label: "월 마감 도우미", desc: "이번 달 신고·납부·제출 기한과 알림 메일" },
  { href: "/yearend", short: "연말정산", label: "연말정산 도우미", desc: "직원별 동의·공제신고서·서류 체크와 기한 D-day" },
  { href: "/biz-status", short: "사업자 상태조회", label: "사업자 상태 일괄조회", desc: "거래처 계속·휴업·폐업과 과세유형 (회원)" },
  { href: "/accounting/accounts", short: "계정과목 사전", label: "계정과목·코드 사전", desc: "표준재무상태표·표준손익계산서 코드 검색" },
] as const;
