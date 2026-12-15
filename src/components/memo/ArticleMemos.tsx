"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { supabaseReady } from "@/lib/supabase/config";

// 조문 메모(회원 본인만 보는 메모). 표: supabase/migrations/0016_article_memos.sql
// 즐겨찾기(BookmarkScope)처럼 법령 문서 하나에 범위를 두고 그 법의 메모를 한 번만 읽는다.
// 로그인하지 않은 사람에게는 아무것도 보이지 않는다(화면을 깔끔하게 두려고 안내도 띄우지 않음).

const MAX = 2000;

interface Memo {
  body: string;
  updatedAt: string;
}

interface Ctx {
  memos: Map<string, Memo> | null;
  signedIn: boolean;
  editing: string | null;
  setEditing: (refKey: string | null) => void;
  onlyMine: boolean;
  setOnlyMine: (on: boolean) => void;
  save: (item: { refKey: string; title: string; hash: string }, body: string) => Promise<boolean>;
  remove: (refKey: string) => Promise<boolean>;
}
const MemoCtx = createContext<Ctx | null>(null);

/** 법령 문서 하나의 메모 범위. prefix = "{법령ID}:" */
export function MemoScope({ prefix, children }: { prefix: string; children: ReactNode }) {
  const [memos, setMemos] = useState<Map<string, Memo> | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let alive = true;
    const load = async (uid: string | undefined) => {
      if (!alive) return;
      setUserId(uid ?? null);
      if (!uid) {
        setOnlyMine(false);
        return setMemos(new Map());
      }
      const { data, error } = await supabase
        .from("article_memos")
        .select("ref_key, body, updated_at")
        .like("ref_key", `${prefix.replace(/[%_\\]/g, "\\$&")}%`)
        .limit(2000);
      if (error) console.error("memo load failed", error.message);
      if (alive) setMemos(new Map((data ?? []).map((r) => [r.ref_key as string, { body: r.body as string, updatedAt: r.updated_at as string }])));
    };
    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      load(session?.user.id);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [prefix]);

  const save = useCallback(
    async (item: { refKey: string; title: string; hash: string }, body: string) => {
      const supabase = createClient();
      const text = body.trim().slice(0, MAX);
      if (!supabase || !userId || !text) return false;
      const now = new Date().toISOString();
      const { error } = await supabase.from("article_memos").upsert(
        {
          user_id: userId,
          ref_key: item.refKey,
          title: item.title.slice(0, 300),
          href: `${location.pathname}${location.search}#${item.hash}`.slice(0, 500),
          body: text,
          updated_at: now,
        },
        { onConflict: "user_id,ref_key" },
      );
      if (error) {
        console.error("memo save failed", error.message);
        return false;
      }
      setMemos((prev) => new Map(prev ?? []).set(item.refKey, { body: text, updatedAt: now }));
      return true;
    },
    [userId],
  );

  const remove = useCallback(
    async (refKey: string) => {
      const supabase = createClient();
      if (!supabase || !userId) return false;
      const { error } = await supabase.from("article_memos").delete().eq("user_id", userId).eq("ref_key", refKey);
      if (error) {
        console.error("memo delete failed", error.message);
        return false;
      }
      setMemos((prev) => {
        const next = new Map(prev ?? []);
        next.delete(refKey);
        return next;
      });
      return true;
    },
    [userId],
  );

  const value = useMemo(
    () => ({ memos, signedIn: Boolean(userId), editing, setEditing, onlyMine, setOnlyMine, save, remove }),
    [memos, userId, editing, onlyMine, save, remove],
  );
  return <MemoCtx.Provider value={value}>{children}</MemoCtx.Provider>;
}

/** 조문 제목 옆 연필 칩. 로그인한 회원에게만 보인다. */
export function MemoChip({ refKey, label }: { refKey: string; label: string }) {
  const c = useContext(MemoCtx);
  // 로그인 전에도 보인다. 누르면 조문 아래에 "회원만 쓸 수 있어요" 안내가 열린다(MemoBox).
  if (!supabaseReady || !c) return null;
  const has = c.memos?.has(refKey) ?? false;
  const open = c.editing === refKey;
  return (
    <button
      type="button"
      onClick={() => c.setEditing(open ? null : refKey)}
      aria-expanded={open}
      aria-label={has ? `${label} 메모 고치기` : `${label}에 메모 쓰기`}
      title={!c.signedIn ? "메모 (회원 전용)" : has ? "메모 고치기" : "메모 쓰기"}
      className={`ml-0.5 inline-flex shrink-0 items-center rounded-full p-1 align-middle transition-colors print:hidden ${
        has ? "text-amber-600" : "text-gray-400 hover:text-amber-600"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
        <path d="M4 20h4L19 9l-4-4L4 16v4z" />
        <path d="M13.5 6.5l4 4" />
      </svg>
    </button>
  );
}

/** 조문 제목 아래 메모 상자: 메모가 있으면 보이고, 칩을 누르면 고치는 칸이 열린다. */
export function MemoBox({ refKey, title, hash }: { refKey: string; title: string; hash: string }) {
  const c = useContext(MemoCtx);
  const memo = c?.memos?.get(refKey);
  const editing = c?.editing === refKey;
  if (!c || (!memo && !editing)) return null;
  if (!c.signedIn) return <MemoLoginNotice hash={hash} onClose={() => c.setEditing(null)} />;

  return (
    <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm print:hidden">
      <div className="mb-1 flex items-center gap-2">
        <span className="text-xs font-semibold text-amber-800">내 메모</span>
        <span className="text-xs text-stone-500">
          나만 보여요{memo ? ` · ${fmtDate(memo.updatedAt)}` : ""}
        </span>
        <span className="flex-1" />
        {!editing && (
          <button type="button" onClick={() => c.setEditing(refKey)} className="rounded px-1.5 py-0.5 text-xs text-amber-800 hover:bg-amber-100">
            수정
          </button>
        )}
      </div>
      {editing ? (
        <MemoEditor ctx={c} refKey={refKey} title={title} hash={hash} initial={memo?.body ?? ""} hasMemo={Boolean(memo)} />
      ) : (
        <p className="whitespace-pre-wrap leading-relaxed text-stone-700 [overflow-wrap:anywhere]">{memo?.body}</p>
      )}
    </div>
  );
}

/** 로그인 전에 연필을 눌렀을 때: 회원만 쓸 수 있다는 안내 */
function MemoLoginNotice({ hash, onClose }: { hash: string; onClose: () => void }) {
  const next = typeof location === "undefined" ? "/" : `${location.pathname}${location.search}#${hash}`;
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm print:hidden">
      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">회원 전용</span>
      <span className="text-stone-700">로그인하면 조문마다 나만 보는 메모를 남길 수 있어요.</span>
      <span className="flex-1" />
      <Link href={`/login?next=${encodeURIComponent(next)}`} className="rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700">
        로그인
      </Link>
      <Link href="/signup" className="rounded-full border border-gray-300 bg-white px-3 py-1 text-xs text-gray-700 hover:border-brand-300 hover:text-brand-700">
        회원가입
      </Link>
      <button type="button" onClick={onClose} aria-label="안내 닫기" className="rounded px-1.5 py-0.5 text-xs text-stone-500 hover:bg-amber-100">
        닫기
      </button>
    </div>
  );
}

/** 고치는 칸. 열릴 때마다 새로 붙으므로 처음 값은 그때의 메모다. */
function MemoEditor({
  ctx: c,
  refKey,
  title,
  hash,
  initial,
  hasMemo,
}: {
  ctx: Ctx;
  refKey: string;
  title: string;
  hash: string;
  initial: string;
  hasMemo: boolean;
}) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async (job: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await job();
    setBusy(false);
    if (ok) c.setEditing(null);
    else setFailed(true);
  };
  const onSave = () => run(() => (draft.trim() ? c.save({ refKey, title, hash }, draft) : c.remove(refKey)));
  const onDelete = () => run(() => c.remove(refKey));

  return (
    <>
      <label htmlFor={`memo-${refKey}`} className="sr-only">
        {title} 메모
      </label>
      <textarea
        id={`memo-${refKey}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value.slice(0, MAX))}
        rows={3}
        autoFocus
        placeholder="이 조문에 남길 메모 (나만 보여요)"
        className="w-full resize-y rounded-md border border-amber-300 bg-white px-2 py-1.5 text-sm leading-relaxed text-gray-800 focus:border-amber-500 focus:outline-none"
      />
      <div className="mt-1.5 flex items-center gap-2">
        <span className="text-[11px] text-stone-400">
          {draft.length}/{MAX}
        </span>
        {failed && <span className="text-xs text-red-600">저장하지 못했어요. 잠시 뒤 다시 해 주세요.</span>}
        <span className="flex-1" />
        {hasMemo && (
          <button type="button" disabled={busy} onClick={onDelete} className="rounded-md px-2.5 py-1 text-xs text-gray-500 hover:bg-white">
            삭제
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => c.setEditing(null)} className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs text-gray-700">
          취소
        </button>
        <button
          type="button"
          disabled={busy || (!draft.trim() && !hasMemo)}
          onClick={onSave}
          className="rounded-md bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          저장
        </button>
      </div>
    </>
  );
}

/** "메모한 조문만" 칩. 이 법에 메모가 하나라도 있는 회원에게만 보인다. */
export function MemoOnlyToggle() {
  const c = useContext(MemoCtx);
  const count = c?.memos?.size ?? 0;
  if (!c || !c.signedIn || (count === 0 && !c.onlyMine)) return null;
  return (
      <button
        type="button"
        aria-pressed={c.onlyMine}
        onClick={() => c.setOnlyMine(!c.onlyMine)}
        className={`rounded-full border px-3 py-1 text-xs transition-colors ${
          c.onlyMine ? "border-amber-500 bg-amber-50 font-semibold text-amber-800" : "border-gray-300 text-gray-600 hover:border-amber-400 hover:text-amber-800"
        }`}
      >
        메모한 조문만 {count}
      </button>
  );
}

/** "메모한 조문만"을 켰을 때 메모 없는 조문·장 제목을 숨긴다. refKey 가 없으면 장 제목 같은 머리말. */
export function MemoGate({ refKey, children }: { refKey?: string; children: ReactNode }) {
  const c = useContext(MemoCtx);
  if (c?.onlyMine && (!refKey || !c.memos?.has(refKey))) return null;
  return <>{children}</>;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
}
