"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// 방문자 통계(Vercel Web Analytics). 쿠키 없이 페이지 주소·유입 경로·기기·나라만 모아 합계로 본다.
// 주소의 ? 뒤(검색어·주소 검색값·로그인 코드 등)는 개인정보가 섞일 수 있어 보내지 않는다.
function stripQuery(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = new URL(event.url);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}

export default function SiteAnalytics() {
  return <Analytics beforeSend={stripQuery} />;
}
