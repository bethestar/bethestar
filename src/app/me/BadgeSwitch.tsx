"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setSemusaBadge } from "@/app/community/actions";
import SemusaBadge from "@/components/community/SemusaBadge";

/** 확인된 세무사 회원에게만 보이는 "세무사" 표시 켜기(처음에는 꺼져 있다) */
export default function BadgeSwitch({ on, nickname }: { on: boolean; nickname: string }) {
  const [state, flip] = useOptimistic(on);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  return (
    <div className="mt-3 rounded-xl border border-gray-200 px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[15px] text-gray-900" id="badge-label">닉네임 옆에 세무사 표시</p>
        <button
          type="button"
          role="switch"
          aria-checked={state}
          aria-labelledby="badge-label"
          onClick={() =>
            start(async () => {
              flip(!state);
              setFailed(!(await setSemusaBadge(!state)));
            })
          }
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${state ? "bg-brand-600" : "bg-gray-300"}`}
        >
          <span aria-hidden="true" className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${state ? "translate-x-5" : ""}`} />
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-gray-500">
        켜면 <span className="font-semibold text-gray-700">{nickname}</span>
        <SemusaBadge /> 처럼 보여요. 전에 쓴 글·댓글에도 붙고, 로그인하지 않은 방문자도 글 목록에서 볼 수 있어요.
      </p>
      {failed && <p className="mt-1 text-[13px] text-red-600" role="alert">저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.</p>}
    </div>
  );
}
