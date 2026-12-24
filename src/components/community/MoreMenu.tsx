"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { blockMember, reportContent, type ModState } from "@/app/community/moderation";
import { REPORT_REASONS } from "@/lib/communityShared";
import Sheet from "@/app/me/Sheet";
import Toast from "@/components/notice/Toast";

/**
 * 글·댓글의 ⋯ 메뉴: 신고, 이 회원 차단. 남의 글·댓글에만 붙인다(로그인한 회원).
 * commentId 가 있으면 댓글 신고다.
 */
export default function MoreMenu({
  postId,
  boardId,
  commentId,
  authorId,
  authorName,
  what = commentId ? "댓글" : "글",
}: {
  postId: string;
  boardId: string;
  commentId?: string;
  authorId: string;
  authorName: string;
  /** 신고 창에 보일 이름(세무·회계 Q&A 답변이면 "답변") */
  what?: string;
}) {
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<"report" | "block" | null>(null);
  const [toast, setToast] = useState<{ msg: string; at: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const done = (msg: string, refresh: boolean) => {
    setSheet(null);
    setToast({ msg, at: Date.now() });
    if (refresh) router.refresh();
  };
  const item = "block w-full px-4 py-2.5 text-left text-sm text-gray-800 hover:bg-gray-50";

  return (
    <div ref={box} className="relative inline-block shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${what} 더 보기`}
        onClick={() => setOpen((v) => !v)}
        className="-m-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden="true">
          <path d="M3 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm5.5 0a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm7-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-8 z-30 w-36 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg shadow-black/10">
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); setSheet("report"); }}>
            신고
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); setSheet("block"); }}>
            이 회원 차단
          </button>
        </div>
      )}
      {sheet === "report" && (
        <ReportSheet postId={postId} boardId={boardId} commentId={commentId} what={what} onClose={() => setSheet(null)} onDone={(m) => done(m, false)} />
      )}
      {sheet === "block" && <BlockSheet memberId={authorId} name={authorName} onClose={() => setSheet(null)} onDone={(m) => done(m, true)} />}
      {toast && <Toast key={toast.at} message={toast.msg} />}
    </div>
  );
}

const cancelBtn = "h-12 flex-1 rounded-lg border border-gray-300 text-[15px] text-gray-700 hover:bg-gray-50";
const okBtn = "h-12 flex-[2] rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60";

function ReportSheet({
  postId, boardId, commentId, what, onClose, onDone,
}: { postId: string; boardId: string; commentId?: string; what: string; onClose: () => void; onDone: (msg: string) => void }) {
  const [state, action, pending] = useActionState<ModState, FormData>(reportContent, {});
  useEffect(() => {
    if (state.at && state.done) onDone(state.done);
  }, [state.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet title={`${what} 신고`} onClose={onClose}>
      <form action={action} className="space-y-4">
        <input type="hidden" name="postId" value={postId} />
        <input type="hidden" name="boardId" value={boardId} />
        {commentId && <input type="hidden" name="commentId" value={commentId} />}
        <fieldset>
          <legend className="sr-only">신고 사유</legend>
          <div className="space-y-2">
            {REPORT_REASONS.map((r) => (
              <label key={r.id} className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-3 text-[15px] has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name="reason" value={r.id} required className="accent-brand-600" />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="report-note" className="sr-only">메모(선택)</label>
          <textarea id="report-note" name="note" maxLength={200} rows={2} placeholder="덧붙일 말이 있으면 적어 주세요 (선택, 200자)"
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
        </div>
        <p className="text-[13px] leading-relaxed text-gray-500">누가 신고했는지는 글쓴이에게 알리지 않아요. 운영자가 확인하고 결과를 알림으로 알려 드려요.</p>
        {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={cancelBtn}>취소</button>
          <button type="submit" disabled={pending} className={okBtn}>{pending ? "보내는 중…" : "신고하기"}</button>
        </div>
      </form>
    </Sheet>
  );
}

function BlockSheet({ memberId, name, onClose, onDone }: { memberId: string; name: string; onClose: () => void; onDone: (msg: string) => void }) {
  const pathname = usePathname();
  const [state, action, pending] = useActionState<ModState, FormData>(blockMember, {});
  useEffect(() => {
    if (state.at && state.done) onDone(state.done);
  }, [state.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet title="회원 차단" onClose={onClose}>
      <form action={action} className="space-y-4">
        <input type="hidden" name="memberId" value={memberId} />
        <input type="hidden" name="back" value={pathname} />
        <p className="text-[15px] leading-relaxed text-gray-800">
          <b className="font-semibold">{name || "이 회원"}</b> 님을 차단할까요? 이 회원의 글과 댓글이 내 화면에서 가려지고, 이 회원이 단 댓글 알림이 오지 않아요.
        </p>
        <p className="text-[13px] text-gray-500">상대에게는 알리지 않아요. 내 정보 → 차단한 회원에서 언제든 풀 수 있어요.</p>
        {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className={cancelBtn}>취소</button>
          <button type="submit" disabled={pending} className={okBtn}>{pending ? "차단 중…" : "차단하기"}</button>
        </div>
      </form>
    </Sheet>
  );
}
