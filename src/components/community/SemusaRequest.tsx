"use client";

import { useActionState } from "react";
import { requestSemusaCheck, type FormState } from "@/app/community/actions";

const input =
  "mt-1 block h-11 w-full rounded-lg border border-gray-300 px-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200";

/** 세무사 확인 요청 칸(DB 0022 request_semusa_check). 성명·사무소명은 확인이 끝나면 지운다(처리방침) */
export default function SemusaRequest() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestSemusaCheck, {});
  if (state.ok) {
    return <p className="mt-5 rounded-lg bg-brand-50 px-3 py-3 text-sm text-gray-800" role="status">요청을 보냈어요. 운영자가 확인하면 알림으로 알려 드려요.</p>;
  }
  return (
    <form action={action} className="mx-auto mt-5 max-w-xs space-y-3 text-left">
      <label className="block text-sm text-gray-700">
        성명
        <input name="name" required minLength={2} maxLength={30} autoComplete="name" className={input} />
      </label>
      <label className="block text-sm text-gray-700">
        사무소명
        <input name="office" required minLength={2} maxLength={60} autoComplete="organization" placeholder="예: ○○세무회계" className={input} />
      </label>
      <label className="block text-sm text-gray-700">
        사무소 전화 <span className="text-gray-400">(선택)</span>
        <input name="phone" type="tel" maxLength={20} autoComplete="tel" className={input} />
      </label>
      <p className="text-xs leading-relaxed text-gray-500">세무사 확인에만 쓰고, 확인이 끝나면 성명·전화는 바로 지워요(사무소명만 남김). <a href="/privacy" className="underline">개인정보 처리방침</a></p>
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-ink text-sm font-semibold text-white hover:bg-black disabled:opacity-60">
        {pending ? "보내는 중…" : "세무사 확인 요청"}
      </button>
    </form>
  );
}
