"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sheet from "@/app/me/Sheet";
import { adminAct, type AdminOp, type AdminState } from "./actions";

const TEXT: Record<AdminOp, { title: string; ok: string; help: string }> = {
  hide: { title: "가리기", ok: "가리기", help: "글쓴이와 신고한 회원에게 알림이 가고, 자리에는 ‘운영 정책에 따라 가려진 글’ 안내가 남아요. 가리는 기간은 30일 이내입니다." },
  delete: { title: "삭제", ok: "삭제", help: "되돌릴 수 없어요. 글쓴이에게 사유와 함께 알림이 가요." },
  restore: { title: "다시 보이게", ok: "다시 보이게", help: "원래 내용으로 되돌리고 글쓴이에게 알려요." },
  dismiss: { title: "문제 없음", ok: "신고 닫기", help: "조치하지 않고 신고를 닫아요. 신고한 회원에게 결과를 알려요." },
  warn: { title: "경고", ok: "경고 보내기", help: "기록이 남고 회원에게 사유와 함께 알림이 가요. 글쓰기는 그대로 할 수 있어요." },
  write_ban: { title: "글쓰기 제한", ok: "제한하기", help: "기간 동안 글·댓글·추천을 쓸 수 없어요. 읽기와 내 글 지우기는 돼요. 회원에게 사유와 기간을 알려요." },
  lift: { title: "글쓰기 제한 풀기", ok: "제한 풀기", help: "지금 바로 풀고 회원에게 알려요." },
  semusa_ok: { title: "세무사 확인", ok: "확인", help: "한국세무사회 등록 정보와 맞춰 본 뒤 눌러 주세요. 세무사 전용 게시판이 열리고 회원에게 알림이 가요. 성명·전화는 바로 지워져요." },
  semusa_no: { title: "세무사 확인 반려", ok: "반려", help: "회원에게 사유와 함께 알림이 가고, 다시 요청할 수 있어요. 성명·전화는 바로 지워져요." },
};
const NEEDS_REASON: AdminOp[] = ["hide", "delete", "warn", "write_ban", "semusa_no"];

/** 운영자 조치 버튼 하나. 누르면 확인 창(사유·기간 입력)이 뜬다 */
export default function AdminAction({
  op,
  label,
  target,
  postId,
  commentId,
  userId,
  sanctionId,
  tone = "plain",
}: {
  op: AdminOp;
  label?: string;
  /** 확인 창에 보일 대상(글 제목, 닉네임 등) */
  target: string;
  postId?: string;
  commentId?: string;
  userId?: string;
  sanctionId?: string;
  tone?: "plain" | "danger" | "strong";
}) {
  // 연 시각. 그 뒤에 조치가 끝나면(state.at) 창은 닫힌 것으로 본다
  const [openedAt, setOpenedAt] = useState(0);
  const setOpen = (v: boolean) => setOpenedAt(v ? Date.now() : 0);
  const router = useRouter();
  const [state, action, pending] = useActionState<AdminState, FormData>(adminAct, {});
  useEffect(() => {
    if (state.at) router.refresh();
  }, [state.at, router]);
  const open = openedAt > 0 && !(state.at && state.at >= openedAt);
  const t = TEXT[op];
  const cls =
    tone === "strong"
      ? "border-ink bg-ink text-white hover:bg-black"
      : tone === "danger"
        ? "border-gray-300 text-red-600 hover:bg-red-50"
        : "border-gray-300 text-gray-700 hover:bg-gray-50";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`h-9 shrink-0 rounded-lg border px-3 text-sm ${cls}`}>
        {label ?? t.title}
      </button>
      {open && (
        <Sheet title={t.title} onClose={() => setOpen(false)}>
          <form action={action} className="space-y-4">
            <input type="hidden" name="op" value={op} />
            {postId && <input type="hidden" name="postId" value={postId} />}
            {commentId && <input type="hidden" name="commentId" value={commentId} />}
            {userId && <input type="hidden" name="userId" value={userId} />}
            {sanctionId && <input type="hidden" name="sanctionId" value={sanctionId} />}
            <p className="line-clamp-2 break-words rounded-lg bg-gray-50 px-3 py-2.5 text-sm text-gray-800">{target}</p>
            {op === "write_ban" && (
              <label className="block text-sm text-gray-700">
                기간
                <select name="days" defaultValue="7" className="mt-1 block h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-base">
                  <option value="1">1일</option>
                  <option value="3">3일</option>
                  <option value="7">7일</option>
                  <option value="30">30일</option>
                  <option value="">기한 없음</option>
                </select>
              </label>
            )}
            {NEEDS_REASON.includes(op) && (
              <label className="block text-sm text-gray-700">
                사유 (회원에게 그대로 보여요)
                <textarea name="reason" required maxLength={300} rows={3} placeholder={op === "semusa_no" ? "예: 세무사 찾기에서 성명·사무소명이 확인되지 않아요" : "예: 이용약관 제8조 – 광고·홍보 글"}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
              </label>
            )}
            <p className="text-[13px] leading-relaxed text-gray-500">{t.help}</p>
            {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setOpen(false)} className="h-12 flex-1 rounded-lg border border-gray-300 text-[15px] text-gray-700 hover:bg-gray-50">취소</button>
              <button type="submit" disabled={pending} className="h-12 flex-[2] rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
                {pending ? "처리 중…" : t.ok}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  );
}
