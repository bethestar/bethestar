"use client";

import { useActionState } from "react";
import { signUpWithEmail, type AuthState } from "@/app/auth/actions";
import { ROLES } from "@/lib/communityShared";

const field =
  "h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200";

/** agreed: 가입 화면 맨 위 동의 체크(SignupChoices)를 했는지. 서버에서도 agree 값을 다시 확인한다. */
export default function SignupForm({ agreed }: { agreed: boolean }) {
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
      {agreed && <input type="hidden" name="agree" value="on" />}
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending || !agreed}
        className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
        {pending ? "가입 중…" : "이메일로 가입"}
      </button>
    </form>
  );
}
