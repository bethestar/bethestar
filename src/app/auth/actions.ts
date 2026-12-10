"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ROLES } from "@/lib/community";

export interface AuthState {
  error?: string;
  done?: string;
}

/** 로그인 뒤 돌아갈 주소. 사이트 안의 경로만 허용 */
function safeNext(v: FormDataEntryValue | null): string {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/community";
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "www.semuin.co.kr";
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

export async function signInWithEmail(_prev: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.message.toLowerCase().includes("email not confirmed"))
      return { error: "메일함의 인증 링크를 먼저 눌러 주세요." };
    return { error: "이메일 또는 비밀번호가 맞지 않아요." };
  }
  redirect(safeNext(form.get("next")));
}

export async function signUpWithEmail(_prev: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const password2 = String(form.get("password2") ?? "");
  const nickname = String(form.get("nickname") ?? "").trim();
  const role = String(form.get("role") ?? "");
  if (nickname.length < 2 || nickname.length > 20) return { error: "닉네임은 2~20자로 정해 주세요." };
  if (!(ROLES as readonly string[]).includes(role)) return { error: "하시는 일을 골라 주세요." };
  if (password.length < 8) return { error: "비밀번호는 8자 이상이어야 해요." };
  if (password !== password2) return { error: "비밀번호 확인이 맞지 않아요." };
  if (form.get("agree") !== "on") return { error: "이용약관·개인정보 수집에 동의해 주세요." };

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { nickname, role },
      emailRedirectTo: `${await origin()}/auth/callback?next=/community`,
    },
  });
  if (error) {
    if (error.message.toLowerCase().includes("registered")) return { error: "이미 가입된 이메일이에요." };
    return { error: "가입하지 못했어요. 이메일 주소를 확인해 주세요." };
  }
  if (data.session) redirect("/community");
  return { done: `${email} 로 인증 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요.` };
}

export async function signInWithKakao(form: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const next = safeNext(form.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "kakao",
    options: { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?error=kakao");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}

export async function updateProfile(_prev: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/me");
  const nickname = String(form.get("nickname") ?? "").trim();
  const role = String(form.get("role") ?? "");
  if (nickname.length < 2 || nickname.length > 20) return { error: "닉네임은 2~20자로 정해 주세요." };
  if (!(ROLES as readonly string[]).includes(role)) return { error: "하시는 일을 골라 주세요." };
  const { error } = await supabase.from("profiles").update({ nickname, role }).eq("id", data.user.id);
  if (error) return { error: "저장하지 못했어요." };
  return { done: "저장했어요." };
}

/** 회원 탈퇴: 본인 계정과 글·댓글·추천을 모두 지운다 (supabase/migrations/0002_delete_account.sql). */
export async function deleteAccount(_prev: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/me");
  if (String(form.get("confirm") ?? "") !== "탈퇴") return { error: "확인란에 '탈퇴'라고 적어 주세요." };
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: "탈퇴하지 못했어요. 잠시 뒤 다시 해 주세요." };
  await supabase.auth.signOut();
  redirect("/?bye=1");
}
