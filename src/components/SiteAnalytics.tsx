"use client";

import { useEffect } from "react";
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { createClient } from "@/lib/supabase/client";

// 방문자 통계(Vercel Web Analytics). 쿠키 없이 페이지 주소·유입 경로·기기·나라만 모아 합계로 본다.
// 주소의 ? 뒤(검색어·주소 검색값·로그인 코드 등)는 개인정보가 섞일 수 있어 보내지 않는다.
//
// 운영자 본인 기기와 화면 점검 방문은 통계에서 뺀다. 이 브라우저에 "통계 제외" 표시가 있으면 보내지 않는다.
// 표시가 생기는 경우:
//  1) 운영자 계정(NEXT_PUBLIC_STATS_EXCLUDE_USER_IDS, 쉼표로 구분한 회원 id)으로 로그인한 적이 있는 브라우저
//  2) 주소에 ?nostats=1 을 붙여 한 번 들어온 브라우저(화면 점검용)
// 표시는 이 브라우저의 localStorage에만 남고 서버로 보내지 않는다. 시크릿 창·브라우저 데이터 삭제 뒤에는 다시 필요하다.
const NO_STATS_KEY = "semuin:no-stats";

function excludedUserIds(): string[] {
  return (process.env.NEXT_PUBLIC_STATS_EXCLUDE_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function markNoStats() {
  try {
    window.localStorage.setItem(NO_STATS_KEY, "1");
  } catch {
    // 저장소를 못 쓰는 브라우저면 표시 없이 넘어간다
  }
}

function hasNoStats(): boolean {
  try {
    return window.localStorage.getItem(NO_STATS_KEY) === "1";
  } catch {
    return false;
  }
}

function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = new URL(event.url);
  if (url.searchParams.get("nostats") === "1") markNoStats();
  if (hasNoStats()) return null;
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}

export default function SiteAnalytics() {
  useEffect(() => {
    const ids = excludedUserIds();
    if (ids.length === 0) return;
    const supabase = createClient();
    if (!supabase) return;
    const check = (userId: string | undefined) => {
      if (userId && ids.includes(userId)) markNoStats();
    };
    supabase.auth.getSession().then(({ data }) => check(data.session?.user.id));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => check(session?.user.id));
    return () => data.subscription.unsubscribe();
  }, []);
  return <Analytics beforeSend={beforeSend} />;
}
