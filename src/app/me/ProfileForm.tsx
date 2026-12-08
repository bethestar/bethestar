"use client";

import { useActionState } from "react";
import { updateProfile, type AuthState } from "@/app/auth/actions";
import { ROLES } from "@/lib/communityShared";

export default function ProfileForm({ nickname, role }: { nickname: string; role: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(updateProfile, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="nickname" className="mb-1.5 block text-sm font-medium text-gray-700">닉네임</label>
        <input id="nickname" name="nickname" defaultValue={nickname} required minLength={2} maxLength={20}
          className="h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
      </div>
      <fieldset>
        <legend className="mb-1.5 block text-sm font-medium text-gray-700">하시는 일</legend>
        <div className="grid grid-cols-2 gap-2">
          {ROLES.map((r) => (
            <label key={r} className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
              <input type="radio" name="role" value={r} defaultChecked={r === role} required className="accent-brand-600" />
              {r}
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      {state.done && <p className="text-sm text-brand-700" role="status">{state.done}</p>}
      <button type="submit" disabled={pending}
        className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
        저장
      </button>
    </form>
  );
}
