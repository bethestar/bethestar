"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { updateProfile, type AuthState } from "@/app/auth/actions";
import { ROLES } from "@/lib/communityShared";
import Toast from "@/components/notice/Toast";
import { PROFILE_UPDATED } from "@/components/auth/AuthLinks";
import Sheet from "./Sheet";

type Field = "nickname" | "role";

/**
 * 가입 정보: 처음엔 값만 보이고, 항목 옆 [변경]을 눌러야 입력 창이 열린다.
 * 저장은 기존 updateProfile을 그대로 쓰고, 바꾸지 않는 항목은 숨은 칸으로 함께 보낸다.
 */
export default function ProfileInfo({
  nickname, role, login, hasPassword = false,
}: { nickname: string; role: string; login: string; /** 이메일로 가입한 회원만 비밀번호 줄을 보인다(카카오는 비밀번호 없음) */ hasPassword?: boolean }) {
  const [editing, setEditing] = useState<Field | null>(null);
  const [toast, setToast] = useState<{ msg: string; at: number } | null>(null);
  const rows: { key: Field | "login"; label: string; value: string }[] = [
    { key: "nickname", label: "닉네임", value: nickname || "정하지 않음" },
    { key: "role", label: "하시는 일", value: role || "고르지 않음" },
    { key: "login", label: "로그인", value: login },
  ];
  return (
    <>
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
        {rows.map((r) => (
          <li key={r.key} className="flex min-h-14 items-center gap-3 px-4 py-3">
            <span className="w-20 shrink-0 text-sm text-gray-500">{r.label}</span>
            <span className="min-w-0 flex-1 truncate text-[15px] text-gray-900">{r.value}</span>
            {r.key !== "login" && (
              <button
                type="button"
                onClick={() => setEditing(r.key as Field)}
                className="shrink-0 rounded-md bg-gray-100 px-3 py-1.5 text-[13px] font-medium text-gray-700 hover:bg-gray-200"
              >
                변경
              </button>
            )}
          </li>
        ))}
        {hasPassword && (
          <li className="flex min-h-14 items-center gap-3 px-4 py-3">
            <span className="w-20 shrink-0 text-sm text-gray-500">비밀번호</span>
            <span className="min-w-0 flex-1 truncate text-[15px] text-gray-900" aria-hidden="true">••••••••</span>
            <Link href="/me/password" className="shrink-0 rounded-md bg-gray-100 px-3 py-1.5 text-[13px] font-medium text-gray-700 hover:bg-gray-200">
              변경
            </Link>
          </li>
        )}
      </ul>
      {editing && (
        <EditSheet
          field={editing}
          nickname={nickname}
          role={role}
          onClose={() => setEditing(null)}
          onDone={(msg) => {
            setEditing(null);
            setToast({ msg, at: Date.now() });
          }}
        />
      )}
      {toast && <Toast key={toast.at} message={toast.msg} />}
    </>
  );
}

function EditSheet({
  field, nickname, role, onClose, onDone,
}: { field: Field; nickname: string; role: string; onClose: () => void; onDone: (msg: string) => void }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<AuthState, FormData>(updateProfile, {});
  useEffect(() => {
    if (!state.at) return;
    // 폰 메뉴 서랍의 닉네임도 다시 읽게 알리고, 이 화면의 값도 새로 받는다
    window.dispatchEvent(new Event(PROFILE_UPDATED));
    router.refresh();
    onDone(state.done ?? "저장되었습니다.");
  }, [state.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet title={field === "nickname" ? "닉네임 변경" : "하시는 일 변경"} onClose={onClose}>
      <form action={action} className="space-y-4">
        {field === "nickname" ? (
          <>
            <input type="hidden" name="role" value={role} />
            <label htmlFor="nickname" className="sr-only">닉네임</label>
            <input id="nickname" name="nickname" defaultValue={nickname} required minLength={2} maxLength={20} autoFocus
              className="h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
            <p className="text-[13px] text-gray-500">2~20자. 커뮤니티 글·댓글에 이 이름으로 보여요.</p>
          </>
        ) : (
          <>
            <input type="hidden" name="nickname" value={nickname} />
            <fieldset>
              <legend className="sr-only">하시는 일</legend>
              <div className="grid grid-cols-2 gap-2">
                {ROLES.map((r) => (
                  <label key={r} className="flex h-12 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 text-[15px] has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                    <input type="radio" name="role" value={r} defaultChecked={r === role} required className="accent-brand-600" />
                    {r}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}
        {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-12 flex-1 rounded-lg border border-gray-300 text-[15px] text-gray-700 hover:bg-gray-50">
            취소
          </button>
          <button type="submit" disabled={pending} className="h-12 flex-[2] rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
            {pending ? "저장 중…" : "저장"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
