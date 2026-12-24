"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const KEY = "semuin:viewed";

/** 글을 열면 조회수를 하나 더한다(DB 0026 add_post_view). 같은 브라우저에서 하루 안에 다시 열면 세지 않는다. 읽은 기록은 이 브라우저에만 남는다 */
export default function ViewCounter({ postId }: { postId: string }) {
  useEffect(() => {
    try {
      const now = Date.now();
      const old = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
      const seen = Object.fromEntries(Object.entries(old).filter(([, at]) => now - at < 86400000));
      if (seen[postId]) return;
      localStorage.setItem(KEY, JSON.stringify({ ...seen, [postId]: now }));
    } catch {
      // 저장소가 막혀 있으면 열 때마다 센다
    }
    void createClient()?.rpc("add_post_view", { p_post: Number(postId) }).then(({ error }) => {
      if (error) console.error("[community] view count failed:", error.code, error.message);
    });
  }, [postId]);
  return null;
}
