"use client";

import { useActionState, useEffect } from "react";
import { updateProfile, type AuthState } from "@/app/auth/actions";
import { ROLES } from "@/lib/communityShared";
import Toast from "@/components/notice/Toast";
import { PROFILE_UPDATED } from "@/components/auth/AuthLinks";

export default function ProfileForm({ nickname, role }: { nickname: string; role: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(updateProfile, {});
  // 폰 메뉴 서랍의 닉네임은 주소가 바뀔 때만 다시 읽어서, 저장해도 옛 닉네임이 남아 보였다 → 저장 뒤 다시 읽게 알린다
  useEffect(() => {
    if (state.at) window.dispatchEvent(new Event(PROFILE_UPDATED));
  }, [state.at]);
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
      <button type="submit" disabled={pending}
        className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
        {pending ? "저장 중…" : "저장"}
      </button>
      {/* 저장 안내는 버튼 위 작은 글씨로는 잘 안 보여서 화면 아래 토스트로 띄운다 */}
      {state.done && <Toast key={state.at} message={state.done} />}
    </form>
  );
}
