"use server";

import { createClient } from "@/lib/supabase/server";

/** 내 알림 모두 읽음(알림 화면을 열 때 부른다). 화면은 다시 그리지 않아 방금 온 알림 표시는 이번엔 남는다 */
export async function markAllRead() {
  const supabase = await createClient();
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", data.user.id).is("read_at", null);
}
