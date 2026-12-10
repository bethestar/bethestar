"use client";

import { useActionState } from "react";
import { deleteAccount, type AuthState } from "@/app/auth/actions";

/** 회원 탈퇴. 실수로 누르지 않게 '탈퇴'를 직접 적어야 한다. */
export default function DeleteAccount() {
  const [state, action, pending] = useActionState<AuthState, FormData>(deleteAccount, {});
  return (
    <details className="mt-8 border-t border-gray-100 pt-6 text-sm">
      <summary className="cursor-pointer text-gray-400 hover:text-gray-600">회원 탈퇴</summary>
      <form action={action} className="mt-3 space-y-3">
        <p className="leading-relaxed text-gray-600">
          탈퇴하면 회원 정보와 내가 쓴 글·댓글·추천이 바로 지워지고 되돌릴 수 없어요. 계속하려면 아래에 <b>탈퇴</b>라고 적어 주세요.
        </p>
        <label htmlFor="confirm" className="sr-only">확인 글자</label>
        <input id="confirm" name="confirm" autoComplete="off" className="h-11 w-full rounded-lg border border-gray-300 px-3" placeholder="탈퇴" />
        {state.error && <p className="text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-gray-800 text-white disabled:opacity-50">
          {pending ? "지우는 중…" : "탈퇴하기"}
        </button>
      </form>
    </details>
  );
}
