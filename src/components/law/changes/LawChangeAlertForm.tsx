"use client";

import { useActionState } from "react";
import { deleteLawChangeAlert, saveLawChangeAlert } from "@/app/tax/changes/actions";
import type { AlertState } from "@/app/close/actions";

/** 즐겨찾기 조문 개정 알림 (로그인 회원). 접힌 한 줄로 두고 눌렀을 때만 펼친다. 동의 문구는 개인정보 보호법 제15조제2항 네 가지를 알린다. */
export default function LawChangeAlertForm({ current, defaultEmail }: { current: { email: string } | null; defaultEmail: string }) {
  const [state, action, pending] = useActionState<AlertState, FormData>(saveLawChangeAlert, {});
  const [offState, offAction, offPending] = useActionState<AlertState, FormData>(deleteLawChangeAlert, {});
  const on = current !== null;
  return (
    <details className="group mt-6 rounded-2xl border border-gray-200 bg-white" open={Boolean(state.error || state.done || offState.done || offState.error)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-gray-900">즐겨찾기 조문 개정 알림</span>
          <span className="block truncate text-xs text-gray-500">{on ? `받는 중 · ${current.email}` : "즐겨찾기한 조문에 시행예정 개정이 생기면 주 1회 메일"}</span>
        </span>
        <span aria-hidden className="shrink-0 text-xs text-gray-400 transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="border-t border-gray-100 px-4 pb-4 pt-3">
        <form action={action} className="space-y-3">
          <div>
            <label htmlFor="law-alert-email" className="mb-1.5 block text-sm font-medium text-gray-700">받을 이메일</label>
            <input
              id="law-alert-email"
              name="email"
              type="email"
              required
              maxLength={254}
              defaultValue={current?.email ?? defaultEmail}
              className="h-11 w-full rounded-lg border border-gray-300 px-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
          </div>
          <div className="rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
            <p className="font-semibold text-gray-700">개인정보 수집·이용 동의 (선택)</p>
            <ul className="mt-1 list-disc pl-4">
              <li>목적: 즐겨찾기한 법령 조문의 공포·시행예정 개정 알림 메일 발송</li>
              <li>항목: 이메일 주소, 알림을 보낸 조문 기록</li>
              <li>보유 기간: 알림 해지 또는 회원 탈퇴 시까지(해지하면 바로 삭제)</li>
              <li>동의하지 않아도 회원 서비스는 그대로 쓸 수 있고, 알림 메일만 받을 수 없어요.</li>
            </ul>
            <label className="mt-2 flex items-center gap-2 text-sm text-gray-800">
              <input type="checkbox" name="consent" required defaultChecked={on} className="h-4 w-4 accent-brand-600" />
              위 내용에 동의해요
            </label>
          </div>
          {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
          {state.done && <p className="text-sm text-brand-700" role="status">{state.done}</p>}
          <button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
            {on ? "이메일 저장" : "알림 신청"}
          </button>
        </form>
        {on && (
          <form action={offAction} className="mt-2">
            <button type="submit" disabled={offPending} className="h-10 w-full rounded-lg text-sm text-gray-500 hover:bg-gray-50 disabled:opacity-60">
              알림 해지
            </button>
          </form>
        )}
        {offState.error && <p className="mt-1 text-sm text-red-600" role="alert">{offState.error}</p>}
        {offState.done && <p className="mt-1 text-sm text-brand-700" role="status">{offState.done}</p>}
      </div>
    </details>
  );
}
