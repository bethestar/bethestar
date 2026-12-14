"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ROLES } from "@/lib/community";
import { KEEP_COOKIE, SEEN_COOKIE } from "@/lib/supabase/session";

/** 로그아웃·탈퇴 때 로그인 유지 선택과 마지막 활동 기록도 지운다(다음 로그인은 다시 기본값=유지 안 함) */
async function clearSessionPrefs() {
  const store = await cookies();
  store.delete(KEEP_COOKIE);
  store.delete(SEEN_COOKIE);
}

export interface AuthState {
  error?: string;
  done?: string;
  /** 같은 안내를 연달아 띄울 때 구분하는 값(저장 시각) */
  at?: number;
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
      data: { nickname, role, terms_agreed_at: new Date().toISOString() },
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
  // 가입 화면에서 약관 동의 체크를 하고 누른 경우: 콜백에서 동의 일시를 남긴다
  const agreed = form.get("agreed") === "1" ? "&agreed=1" : "";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "kakao",
    options: { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}${agreed}` },
  });
  if (error || !data.url) redirect("/login?error=kakao");
  redirect(await kakaoUrlWithoutEmail(data.url));
}

// Supabase는 카카오 인증 요청의 scope에 account_email을 항상 넣는다. 이메일 동의항목은 비즈 앱만 쓸 수 있어서
// 일반 앱은 카카오가 KOE205("설정하지 않은 동의항목") 오류를 낸다. 세무인은 카카오에서 닉네임·프로필 사진만
// 받으므로(개인정보 처리방침 2항) Supabase가 돌려주는 카카오 주소에서 account_email을 뺀다.
// Supabase Kakao 설정의 "Allow users without an email"이 켜져 있어야 한다.
// 카카오 주소를 못 받으면 원래 주소로 보낸다.
async function kakaoUrlWithoutEmail(supabaseAuthorizeUrl: string): Promise<string> {
  try {
    const res = await fetch(supabaseAuthorizeUrl, { redirect: "manual", cache: "no-store" });
    const location = res.headers.get("location");
    if (!location) return supabaseAuthorizeUrl;
    const u = new URL(location);
    if (u.hostname !== "kauth.kakao.com") return supabaseAuthorizeUrl;
    const scope = u.searchParams.get("scope");
    if (scope) {
      const kept = scope.split(/[\s+]+/).filter((s) => s && s !== "account_email");
      u.searchParams.set("scope", kept.join(" "));
    }
    return u.toString();
  } catch {
    return supabaseAuthorizeUrl;
  }
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  await clearSessionPrefs();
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
  // .select()로 실제 바뀐 줄을 받아, 오류 없이 0줄만 바뀐 경우도 실패로 알린다
  const { data: rows, error } = await supabase
    .from("profiles")
    .update({ nickname, role })
    .eq("id", data.user.id)
    .select("id");
  if (error || !rows?.length) {
    if (error) console.error("[updateProfile] failed:", error.code, error.message);
    return { error: "저장하지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  return { done: "저장되었습니다.", at: Date.now() };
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
  await clearSessionPrefs();
  redirect("/?notice=bye");
}

/**
 * 이용약관·개인정보 처리방침 동의(/agree 화면). 동의 일시는 로그인 계정 정보(user_metadata.terms_agreed_at)에 남긴다.
 * 약관 시행(2026-12-14) 전에 가입한 회원과, 로그인 화면에서 카카오로 처음 들어와 동의 절차 없이 계정이 생긴 회원이 대상.
 */
export async function agreeTerms(form: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const next = safeNext(form.get("next"));
  if (form.get("agree") !== "on") redirect(`/agree?next=${encodeURIComponent(next)}&error=1`);
  const { error } = await supabase.auth.updateUser({ data: { terms_agreed_at: new Date().toISOString() } });
  if (error) redirect(`/agree?next=${encodeURIComponent(next)}&error=2`);
  redirect(next);
}
