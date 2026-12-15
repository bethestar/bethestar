"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** 즐겨찾기 한 건 지우기 (RLS 로 본인 것만 지워진다) */
export async function removeBookmark(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!/^\d+$/.test(id)) return;
  const supabase = await createClient();
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await supabase.from("bookmarks").delete().eq("id", Number(id)).eq("user_id", data.user.id);
  revalidatePath("/me/bookmarks");
}

/** 조문 메모 한 건 지우기 (RLS 로 본인 것만 지워진다) */
export async function removeMemo(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!/^\d+$/.test(id)) return;
  const supabase = await createClient();
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await supabase.from("article_memos").delete().eq("id", Number(id)).eq("user_id", data.user.id);
  revalidatePath("/me/bookmarks");
}
