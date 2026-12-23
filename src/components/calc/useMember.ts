"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** 로그인한 회원의 번호. 확인 중이면 undefined, 로그인하지 않았으면 null */
export function useMember(): string | null | undefined {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 설정이 없으면 비회원으로 본다
      setUid(null);
      return;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => alive && setUid(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => alive && setUid(session?.user.id ?? null));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return uid;
}
