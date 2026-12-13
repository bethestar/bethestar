"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUpWithEmail, type AuthState } from "@/app/auth/actions";
import { ROLES } from "@/lib/communityShared";

const field =
  "h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200";

export default function SignupForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUpWithEmail, {});
  if (state.done) {
    return <p className="rounded-xl bg-brand-50 p-5 text-sm leading-relaxed text-brand-900">{state.done}</p>;
  }
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="nickname" className="mb-1.5 block text-sm font-medium text-gray-700">닉네임</label>
        <input id="nickname" name="nickname" required minLength={2} maxLength={20} className={field} />
      </div>
      <fieldset>
        <legend className="mb-1.5 block text-sm font-medium text-gray-700">하시는 일</legend>
        <div className="grid grid-cols-2 gap-2">
          {ROLES.map((r) => (
            <label key={r} className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
              <input type="radio" name="role" value={r} required className="accent-brand-600" />
              {r}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-gray-700">이메일</label>
        <input id="email" name="email" type="email" required autoComplete="email" className={field} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-700">비밀번호 (8자 이상)</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </div>
      <div>
        <label htmlFor="password2" className="mb-1.5 block text-sm font-medium text-gray-700">비밀번호 확인</label>
        <input id="password2" name="password2" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-600">
        <input type="checkbox" name="agree" required className="mt-0.5 accent-brand-600" />
        <span>
          <Link href="/terms" target="_blank" className="underline hover:text-gray-900">이용약관</Link>과 개인정보 수집·이용(이메일, 닉네임, 하시는 일)에 동의합니다.
        </span>
      </label>
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending}
        className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
        {pending ? "가입 중…" : "이메일로 가입"}
      </button>
    </form>
  );
}
