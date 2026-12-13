"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AvatarResult = { error?: string; ok?: boolean };

/** 본인 폴더의 사진 중 keep 말고는 모두 지운다(예전 사진이 쌓이지 않게) */
async function cleanFolder(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, uid: string, keep?: string) {
  const { data: files } = await supabase.storage.from("avatars").list(uid, { limit: 100 });
  const old = (files ?? []).map((f) => `${uid}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await supabase.storage.from("avatars").remove(old);
}

/** 브라우저가 Storage 에 올린 사진 경로를 프로필에 적는다 (supabase/migrations/0012_avatars.sql) */
export async function setAvatar(path: string): Promise<AvatarResult> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/me");
  const uid = data.user.id;
  if (!/^[0-9a-f-]{36}\/[\w.-]{1,100}$/.test(path) || !path.startsWith(`${uid}/`)) return { error: "사진을 저장하지 못했어요." };
  const { data: rows, error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", uid).select("id");
  if (error || !rows?.length) {
    if (error) console.error("[setAvatar] failed:", error.code, error.message);
    return { error: "사진을 저장하지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  await cleanFolder(supabase, uid, path);
  return { ok: true };
}

/** 프로필 사진을 지우고 첫 글자 표시로 돌아간다 */
export async function removeAvatar(): Promise<AvatarResult> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/me");
  const uid = data.user.id;
  const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", uid);
  if (error) {
    console.error("[removeAvatar] failed:", error.code, error.message);
    return { error: "사진을 지우지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  await cleanFolder(supabase, uid);
  return { ok: true };
}
