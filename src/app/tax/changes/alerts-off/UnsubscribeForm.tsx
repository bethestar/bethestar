"use client";

import { useActionState } from "react";
import type { AlertState } from "@/app/close/actions";
import { unsubscribeLawChangeByToken } from "@/app/tax/changes/actions";

export default function UnsubscribeForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<AlertState, FormData>(unsubscribeLawChangeByToken, {});
  if (state.done) return <p className="mt-6 text-sm text-brand-700" role="status">{state.done}</p>;
  return (
    <form action={action} className="mt-6">
      <input type="hidden" name="t" value={token} />
      {state.error && <p className="mb-2 text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
        알림 그만 받기
      </button>
    </form>
  );
}
