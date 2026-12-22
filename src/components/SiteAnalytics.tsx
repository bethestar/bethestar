"use client";

import { useEffect } from "react";
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { createClient } from "@/lib/supabase/client";
import { FIRST_UTM_KEY, parseStoredUtm, readUtm, type StoredUtm } from "@/lib/utm";

// 방문자 통계(Vercel Web Analytics). 쿠키 없이 페이지 주소·유입 경로·기기·나라만 모아 합계로 본다.
// 주소의 ? 뒤(검색어·주소 검색값·로그인 코드 등)는 개인정보가 섞일 수 있어 보내지 않는다.
//
// 운영자 본인 기기와 화면 점검 방문은 통계에서 뺀다. 이 브라우저에 "통계 제외" 표시가 있으면 보내지 않는다.
// 표시가 생기는 경우:
//  1) 운영자 계정(NEXT_PUBLIC_STATS_EXCLUDE_USER_IDS, 쉼표로 구분한 회원 id)으로 로그인한 적이 있는 브라우저
//  2) 주소에 ?nostats=1 을 붙여 한 번 들어온 브라우저(화면 점검용)
// 표시는 이 브라우저의 localStorage에만 남고 서버로 보내지 않는다. 시크릿 창·브라우저 데이터 삭제 뒤에는 다시 필요하다.
//
// 홍보 유입 경로(UTM): Vercel 무료 통계에는 UTM 보고가 없어 세무인 DB(0021)에 직접 센다.
// 주소에 utm_source 가 있으면 탭마다 한 번 방문 1건(꼬리표·처음 본 화면 경로만, 회원 id 없음)을 남기고,
// 첫 꼬리표를 이 브라우저에 30일 보관했다가 가입한 지 24시간 안에 로그인하면 가입 경로로 한 번 남긴다.
// "통계 제외" 브라우저는 둘 다 보내지 않는다.
const NO_STATS_KEY = "semuin:no-stats";
const VISIT_LOGGED_KEY = "semuin:utm-logged";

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

/** 꼬리표 주소로 들어왔으면 방문 1건 남기고 첫 꼬리표를 보관한다. 보관된 첫 꼬리표를 돌려준다 */
function trackUtmVisit(supabase: ReturnType<typeof createClient>): StoredUtm | null {
  let stored: StoredUtm | null = null;
  try {
    stored = parseStoredUtm(window.localStorage.getItem(FIRST_UTM_KEY), Date.now());
    const utm = readUtm(window.location.search);
    if (utm) {
      if (!stored) {
        stored = { ...utm, at: Date.now() };
        window.localStorage.setItem(FIRST_UTM_KEY, JSON.stringify(stored));
      }
      // 같은 탭에서 새로 고치거나 돌아와도 한 번만 센다
      const key = `${utm.source}|${utm.medium ?? ""}|${utm.campaign ?? ""}`;
      if (supabase && window.sessionStorage.getItem(VISIT_LOGGED_KEY) !== key) {
        window.sessionStorage.setItem(VISIT_LOGGED_KEY, key);
        // supabase 요청은 then을 불러야 실제로 나간다(void만 쓰면 안 보냄)
        supabase
          .rpc("log_visit_source", {
            p_source: utm.source,
            p_medium: utm.medium,
            p_campaign: utm.campaign,
            p_path: window.location.pathname.slice(0, 200),
          })
          .then(
            () => {},
            () => {},
          );
      }
    }
  } catch {
    // 저장소를 못 쓰는 브라우저면 세지 않는다
  }
  return stored;
}

export default function SiteAnalytics() {
  useEffect(() => {
    const ids = excludedUserIds();
    const supabase = createClient();
    if (!supabase) return;
    if (new URLSearchParams(window.location.search).get("nostats") === "1") markNoStats();
    let firstUtm = hasNoStats() ? null : trackUtmVisit(supabase);
    const check = (userId: string | undefined) => {
      if (!userId) return;
      if (ids.includes(userId)) {
        markNoStats();
        return;
      }
      if (!firstUtm || hasNoStats()) return;
      const utm = firstUtm;
      firstUtm = null;
      // DB가 가입 24시간 안·처음 한 번인지 확인한다. 남겼거나 대상이 아니면 보관한 꼬리표를 지운다.
      void supabase
        .rpc("set_my_signup_source", { p_source: utm.source, p_medium: utm.medium, p_campaign: utm.campaign })
        .then(({ error }) => {
          if (error) return;
          try {
            window.localStorage.removeItem(FIRST_UTM_KEY);
          } catch {}
        });
    };
    supabase.auth.getSession().then(({ data }) => check(data.session?.user.id));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => check(session?.user.id));
    return () => data.subscription.unsubscribe();
  }, []);
  return <Analytics beforeSend={beforeSend} />;
}
