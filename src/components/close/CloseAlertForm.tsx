"use client";

import { useActionState } from "react";
import { deleteCloseAlert, saveCloseAlert, type AlertState } from "@/app/close/actions";
import { WHO_LABEL, type Who } from "@/lib/monthClose";

export interface AlertSettings {
  email: string;
  who: Who[];
  days_before: number;
}

const WHO_OPTIONS: Who[] = ["employer", "corp", "individual", "realty"];

/** 기한 알림 메일 신청 (로그인 회원). 동의 문구는 개인정보 보호법 제15조제2항 네 가지를 알린다. */
export default function CloseAlertForm({ current, defaultEmail }: { current: AlertSettings | null; defaultEmail: string }) {
  const [state, action, pending] = useActionState<AlertState, FormData>(saveCloseAlert, {});
  const [offState, offAction, offPending] = useActionState<AlertState, FormData>(deleteCloseAlert, {});
  const on = current !== null;

  return (
    <section className="mt-8 rounded-2xl border border-gray-200 bg-white p-5">
      <h2 className="text-base font-bold text-gray-900">기한 알림 메일</h2>
      <p className="mt-1 text-sm text-gray-500">
        {on ? `받는 중이에요: ${current.email}, 기한 ${current.days_before}일 전 아침` : "기한 며칠 전 아침에 해당 항목을 메일로 알려 드려요."}
      </p>
      <form action={action} className="mt-4 space-y-4">
        <div>
          <label htmlFor="alert-email" className="mb-1.5 block text-sm font-medium text-gray-700">받을 이메일</label>
          <input
            id="alert-email"
            name="email"
            type="email"
            required
            maxLength={254}
            defaultValue={current?.email ?? defaultEmail}
            className="h-11 w-full rounded-lg border border-gray-300 px-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-gray-700">받을 항목 <span className="font-normal text-gray-400">(안 고르면 전체)</span></legend>
          <div className="flex flex-wrap gap-2">
            {WHO_OPTIONS.map((w) => (
              <label key={w} className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="checkbox" name="who" value={w} defaultChecked={current?.who.includes(w)} className="accent-brand-600" />
                {WHO_LABEL[w]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-gray-700">언제 받을까요</legend>
          <div className="flex gap-2">
            {[1, 3, 7].map((d) => (
              <label key={d} className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name="days_before" value={d} required defaultChecked={(current?.days_before ?? 3) === d} className="accent-brand-600" />
                {d}일 전
              </label>
            ))}
          </div>
        </fieldset>
        <div className="rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
          <p className="font-semibold text-gray-700">개인정보 수집·이용 동의 (선택)</p>
          <ul className="mt-1 list-disc pl-4">
            <li>목적: 월 마감 도우미 기한 알림 메일 발송</li>
            <li>항목: 이메일 주소, 받을 항목, 알림 시점</li>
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
          {on ? "알림 설정 저장" : "알림 신청"}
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
    </section>
  );
}
