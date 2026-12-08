"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** 상단 오른쪽: 로그인 전엔 로그인·회원가입, 로그인 뒤엔 내 정보 */
export default function AuthLinks() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(Boolean(session)));
    return () => data.subscription.unsubscribe();
  }, []);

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
