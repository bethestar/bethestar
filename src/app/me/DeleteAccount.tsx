"use client";

import { useActionState, useState } from "react";
import { deleteAccount, type AuthState } from "@/app/auth/actions";
import Sheet from "./Sheet";

/** 회원 탈퇴. 맨 아래 작은 글자를 누르면 창이 열리고, 실수로 누르지 않게 '탈퇴'를 직접 적어야 한다. */
export default function DeleteAccount() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-gray-400 hover:text-gray-600">
        회원 탈퇴
      </button>
      {open && <DeleteSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(deleteAccount, {});
  return (
    <Sheet title="회원 탈퇴" onClose={onClose}>
      <form action={action} className="space-y-3 text-sm">
        <p className="leading-relaxed text-gray-600">
          탈퇴하면 회원 정보와 내가 쓴 글·댓글·그림·추천이 바로 지워지고 되돌릴 수 없어요. 계속하려면 아래에 <b>탈퇴</b>라고 적어 주세요.
        </p>
        <label htmlFor="confirm" className="sr-only">확인 글자</label>
        <input id="confirm" name="confirm" autoComplete="off" className="h-11 w-full rounded-lg border border-gray-300 px-3 text-base" placeholder="탈퇴" />
        {state.error && <p className="text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="h-12 w-full rounded-lg bg-gray-800 text-[15px] text-white disabled:opacity-50">
          {pending ? "지우는 중…" : "탈퇴하기"}
        </button>
      </form>
    </Sheet>
  );
}
