"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** 로그인 여부(브라우저 세션 기준). 상단 버튼·폰 메뉴 서랍이 같이 쓴다 */
export function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  // 탈퇴·로그아웃처럼 서버에서 세션을 지운 뒤 화면 이동만 일어나면 브라우저 쪽 상태가 안 바뀐다.
  // 주소가 바뀔 때마다 다시 확인한다.
  const pathname = usePathname();
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(Boolean(session)));
    return () => data.subscription.unsubscribe();
  }, [pathname]);
  return signedIn;
}

/** 내 정보에서 닉네임·하시는 일을 저장했을 때 보내는 브라우저 이벤트 이름 */
export const PROFILE_UPDATED = "semuin:profile-updated";

export interface MeSummary {
  nickname: string;
  role: string;
}

/** 로그인했으면 닉네임·하시는 일, 아니면 null. 폰 메뉴 서랍 위쪽에 쓴다 */
export function useMeSummary(): MeSummary | null {
  const [me, setMe] = useState<MeSummary | null>(null);
  const pathname = usePathname();
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let alive = true;
    const load = async (userId: string | undefined) => {
      if (!userId) return alive && setMe(null);
      const { data } = await supabase.from("profiles").select("nickname, role").eq("id", userId).maybeSingle();
      // 프로필이 없으면(탈퇴 직후 등) 로그인 안 한 것으로 본다
      if (alive) setMe(data ? { nickname: (data.nickname as string) ?? "", role: (data.role as string) ?? "" } : null);
    };
    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      load(session?.user.id);
    });
    const reload = () => supabase.auth.getSession().then(({ data }) => load(data.session?.user.id));
    window.addEventListener(PROFILE_UPDATED, reload);
    return () => {
      alive = false;
      window.removeEventListener(PROFILE_UPDATED, reload);
      data.subscription.unsubscribe();
    };
  }, [pathname]);
  return me;
}

/** 상단 오른쪽: 로그인 전엔 로그인·회원가입, 로그인 뒤엔 내 정보 */
export default function AuthLinks() {
  const signedIn = useSignedIn();

  if (signedIn) {
    return (
      <Link href="/me" className="px-4 py-2 border border-gray-300 font-semibold rounded-lg text-gray-700 hover:bg-gray-50">
        내 정보
      </Link>
    );
  }
  return (
    <>
      <Link href="/login" className="text-gray-600 hover:text-gray-900 transition-colors">
        로그인
      </Link>
      <Link
        href="/signup"
        className="px-4 py-2 bg-brand-600 text-white font-semibold rounded-lg hover:bg-brand-700 transition-colors"
      >
        회원가입
      </Link>
    </>
  );
}
