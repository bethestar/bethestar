"use client";

import Link from "next/link";
import { useActionState } from "react";
import { updatePassword, type AuthState } from "@/app/auth/actions";

const field =
  "h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200";

/** askCurrent: 재설정 메일로 들어온 경우가 아니면 현재 비밀번호를 먼저 받는다(서버에서도 다시 확인) */
export default function PasswordForm({ askCurrent }: { askCurrent: boolean }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(updatePassword, {});
  return (
    <form action={action} className="space-y-4">
      {askCurrent && (
        <div>
          <label htmlFor="current" className="mb-1.5 block text-sm font-medium text-gray-700">현재 비밀번호</label>
          <input id="current" name="current" type="password" required autoComplete="current-password" className={field} />
          <p className="mt-1.5 text-right text-[13px]">
            <Link href="/login/reset" className="text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline">
              현재 비밀번호를 잊으셨나요?
            </Link>
          </p>
        </div>
      )}
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-700">새 비밀번호 (8자 이상)</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </div>
      <div>
        <label htmlFor="password2" className="mb-1.5 block text-sm font-medium text-gray-700">새 비밀번호 확인</label>
        <input id="password2" name="password2" type="password" required minLength={8} autoComplete="new-password" className={field} />
      </div>
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending}
        className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
        {pending ? "저장 중…" : "비밀번호 저장"}
      </button>
    </form>
  );
}
