"use client";

import { useActionState } from "react";
import { signInWithEmail, type AuthState } from "@/app/auth/actions";

export default function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signInWithEmail, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-gray-700">이메일</label>
        <input id="email" name="email" type="email" required autoComplete="email"
          className="h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-700">비밀번호</label>
        <input id="password" name="password" type="password" required autoComplete="current-password"
          className="h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
      </div>
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending}
        className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
        {pending ? "로그인 중…" : "이메일로 로그인"}
      </button>
    </form>
  );
}
