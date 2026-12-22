"use client";

// 가입 동의 체크: 나이·이용약관·개인정보 처리방침을 따로 체크한다(「개인정보 보호법」 제22조제1항: 동의 사항을 구분해 알림).
// 셋 다 체크하면 name="agree" value="on" 숨은 칸을 함께 보낸다(서버 auth/actions.ts 가 그 값을 확인한다).

import Link from "next/link";
import { useState } from "react";

const ITEMS = [
  { id: "age", text: <>만 14세 이상입니다.</> },
  { id: "terms", text: <><Link href="/terms" target="_blank" className="underline">이용약관</Link>에 동의합니다.</> },
  { id: "privacy", text: <><Link href="/privacy" target="_blank" className="underline">개인정보 처리방침</Link>에 동의합니다.</> },
] as const;

export default function AgreeChecks({ onChange, required = false }: { onChange?: (all: boolean) => void; required?: boolean }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const all = ITEMS.every((i) => checked[i.id]);
  const set = (next: Record<string, boolean>) => {
    setChecked(next);
    onChange?.(ITEMS.every((i) => next[i.id]));
  };
  return (
    <fieldset className="rounded-lg border border-gray-200 text-sm text-gray-700">
      <legend className="sr-only">가입 동의</legend>
      <label className="flex cursor-pointer items-center gap-2.5 border-b border-gray-200 px-3.5 py-3 font-semibold text-gray-900 has-[:checked]:bg-brand-50">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => set(Object.fromEntries(ITEMS.map((i) => [i.id, e.target.checked])))}
          className="h-4 w-4 accent-brand-600"
        />
        모두 동의
      </label>
      <div className="space-y-2.5 px-3.5 py-3">
        {ITEMS.map((i) => (
          <label key={i.id} className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              required={required}
              checked={Boolean(checked[i.id])}
              onChange={(e) => set({ ...checked, [i.id]: e.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            />
            <span>
              <span className="font-semibold text-gray-900">(필수)</span> {i.text}
            </span>
          </label>
        ))}
      </div>
      {all && <input type="hidden" name="agree" value="on" />}
    </fieldset>
  );
}
