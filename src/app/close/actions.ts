"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/closeAlerts";

export interface AlertState {
  error?: string;
  done?: string;
}

const WHO = ["employer", "corp", "individual", "realty"] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 기한 알림 신청·수정 (본인 줄만, RLS) */
export async function saveCloseAlert(_prev: AlertState, form: FormData): Promise<AlertState> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "로그인해 주세요." };

  const email = String(form.get("email") ?? "").trim();
  const days = Number(form.get("days_before"));
  const who = form.getAll("who").map(String).filter((w): w is (typeof WHO)[number] => (WHO as readonly string[]).includes(w));
  if (!EMAIL_RE.test(email) || email.length > 254) return { error: "이메일 주소를 확인해 주세요." };
  if (![1, 3, 7].includes(days)) return { error: "며칠 전에 받을지 골라 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 수집·이용에 동의해야 알림을 받을 수 있어요." };

  const { error } = await supabase
    .from("close_alert_subs")
    .upsert({ user_id: data.user.id, email, who, days_before: days, consent_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    console.error("[close alerts] save failed:", error.message);
    return { error: "저장하지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  revalidatePath("/close");
  return { done: `저장했어요. 기한 ${days}일 전 아침에 메일로 알려 드릴게요.` };
}

/** 기한 알림 해지 (로그인 회원 본인) — 줄을 지우면 이메일도 함께 지워진다 */
export async function deleteCloseAlert(): Promise<AlertState> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "로그인해 주세요." };
  const { error } = await supabase.from("close_alert_subs").delete().eq("user_id", data.user.id);
  if (error) return { error: "해지하지 못했어요. 잠시 뒤 다시 해 주세요." };
  revalidatePath("/close");
  return { done: "알림을 해지하고 이메일을 지웠어요." };
}

/** 메일 속 '알림 그만 받기' 링크 (로그인 없이 토큰으로) */
export async function unsubscribeByToken(_prev: AlertState, form: FormData): Promise<AlertState> {
  const token = String(form.get("t") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { error: "링크가 올바르지 않아요." };
  const db = adminClient();
  if (!db) return { error: "지금은 처리할 수 없어요. 내 정보 화면이나 월 마감 도우미에서 해지해 주세요." };
  const { error } = await db.from("close_alert_subs").delete().eq("unsub_token", token);
  if (error) return { error: "처리하지 못했어요. 잠시 뒤 다시 해 주세요." };
  return { done: "알림을 그만 보내고 이메일을 지웠어요." };
}
