"use client";

// 가입 동의는 카카오·이메일 공통으로 한 번만 받는다(「약관의 규제에 관한 법률」 제3조제2항: 계약 체결 때 약관을 분명하게 밝힘).
// 카카오 첫 로그인도 곧 가입이므로 동의 전에는 카카오 버튼을 누를 수 없게 한다.

import Link from "next/link";
import { useState } from "react";
import KakaoButton from "@/components/auth/KakaoButton";
import SignupForm from "./SignupForm";

export default function SignupChoices() {
  const [agreed, setAgreed] = useState(false);
  return (
    <>
      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-gray-200 p-3.5 text-sm text-gray-700 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-brand-600"
        />
        <span>
          <span className="font-semibold text-gray-900">(필수)</span> 만 14세 이상이며,{" "}
          <Link href="/terms" target="_blank" className="underline">이용약관</Link>과{" "}
          <Link href="/privacy" target="_blank" className="underline">개인정보 처리방침</Link>에 동의합니다.
        </span>
      </label>
      <KakaoButton disabled={!agreed} agreed={agreed} />
      <p className="-mt-3 text-xs text-gray-400">카카오로 가입하면 닉네임은 카카오 별명으로 시작하고, 내 정보에서 바꿀 수 있어요.</p>
      <div className="flex items-center gap-3 text-xs text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />또는 이메일로<span className="h-px flex-1 bg-gray-200" />
      </div>
      <SignupForm agreed={agreed} />
    </>
  );
}
