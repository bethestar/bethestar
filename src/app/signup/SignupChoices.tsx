"use client";

// 가입 동의(나이·약관·처리방침을 따로 체크, AgreeChecks)는 카카오·이메일 공통으로 한 번만 받는다(「약관의 규제에 관한 법률」 제3조제2항: 계약 체결 때 약관을 분명하게 밝힘).
// 카카오 첫 로그인도 곧 가입이므로 동의 전에는 카카오 버튼을 누를 수 없게 한다.

import { useState } from "react";
import KakaoButton from "@/components/auth/KakaoButton";
import AgreeChecks from "@/components/auth/AgreeChecks";
import SignupForm from "./SignupForm";

export default function SignupChoices() {
  const [agreed, setAgreed] = useState(false);
  return (
    <>
      <AgreeChecks onChange={setAgreed} />
      <KakaoButton disabled={!agreed} agreed={agreed} />
      <p className="-mt-3 text-xs text-gray-400">카카오로 가입하면 닉네임은 카카오 별명으로 시작하고, 내 정보에서 바꿀 수 있어요.</p>
      <div className="flex items-center gap-3 text-xs text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />또는 이메일로<span className="h-px flex-1 bg-gray-200" />
      </div>
      <SignupForm agreed={agreed} />
    </>
  );
}
