"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ANSWER_LABEL } from "@/lib/communityShared";
import type { LawQnaPost } from "@/app/api/law-qna/route";

// 조문 제목 옆 "Q&A n" 칩 → 조문 아래 상자에 이 조문을 근거로 단 세무 Q&A 글 목록 + "이 조문으로 질문하기".
// 법령 화면은 미리 만들어 두는 정적 화면이라 글 수는 브라우저에서 문서당 한 번 받는다(/api/law-qna?doc=).
// 칩과 상자는 같은 조문 앵커로 열림 상태를 나눠 쓴다(연혁 칩과 같은 작은 저장소).

type Counts = Record<string, number> | "off";
const counts = new Map<string, Counts>();
const loading = new Set<string>();
const opened = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
function emit() {
  version++;
  for (const fn of listeners) fn();
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function useStore() {
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
}
function loadCounts(doc: string) {
  if (counts.has(doc) || loading.has(doc)) return;
  loading.add(doc);
  fetch(`/api/law-qna?doc=${doc}`)
    .then((r) => r.json())
    .then((j: { counts?: Record<string, number>; off?: boolean }) => counts.set(doc, j.off || !j.counts ? "off" : j.counts))
    .catch(() => counts.set(doc, "off"))
    .finally(() => {
      loading.delete(doc);
      emit();
    });
}
function toggle(key: string) {
  if (opened.has(key)) opened.delete(key);
  else opened.add(key);
  emit();
}

/** 조문 제목 옆 칩. 회원 기능이 꺼져 있거나 근거 표가 없으면 그리지 않는다. */
export function QnaChip({ docId, anchor }: { docId: string; anchor: string }) {
  useStore();
  useEffect(() => loadCounts(docId), [docId]);
  const c = counts.get(docId);
  if (!c || c === "off") return null;
  const n = c[anchor] ?? 0;
  const key = `${docId}:${anchor}`;
  const open = opened.has(key);
  return (
    <button
      type="button"
      onClick={() => toggle(key)}
      aria-expanded={open}
      aria-controls={`${anchor}-qna`}
      title="이 조문을 근거로 단 세무 Q&A"
      className={`ml-2 inline-flex shrink-0 print:hidden items-center gap-1 rounded-full border px-2.5 py-0.5 align-middle text-xs font-medium transition-colors ${
        open
          ? "border-brand-500 bg-brand-50 text-brand-700"
          : n > 0
            ? "border-brand-200 bg-brand-50 text-brand-700 hover:border-brand-400"
            : "border-gray-200 bg-white text-gray-600 hover:border-brand-300 hover:text-brand-700"
      }`}
    >
      Q&amp;A{n > 0 && ` ${n}`}
      <span aria-hidden className={`text-[10px] transition-transform ${open ? "rotate-180" : ""}`}>
        ▾
      </span>
    </button>
  );
}

/** 조문 제목 아래 상자 */
export function QnaBox({ docId, anchor }: { docId: string; anchor: string }) {
  useStore();
  const key = `${docId}:${anchor}`;
  if (!opened.has(key)) return null;
  return <QnaList docId={docId} anchor={anchor} onClose={() => toggle(key)} />;
}

function QnaList({ docId, anchor, onClose }: { docId: string; anchor: string; onClose: () => void }) {
  const [posts, setPosts] = useState<LawQnaPost[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/law-qna?doc=${docId}&a=${anchor}`, { signal: ac.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error();
        setPosts(j.posts ?? []);
      })
      .catch(() => {
        if (!ac.signal.aborted) setError(true);
      });
    return () => ac.abort();
  }, [docId, anchor]);

  return (
    <div id={`${anchor}-qna`} className="relative mb-3 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm print:hidden">
      <button
        type="button"
        onClick={onClose}
        aria-label="이 상자 접기"
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-gray-400 hover:bg-black/5 hover:text-gray-600"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {error ? (
        <p className="text-sm text-red-700">불러오지 못했어요.</p>
      ) : !posts ? (
        <p className="text-sm text-gray-400">불러오는 중…</p>
      ) : posts.length === 0 ? (
        <p className="pr-8 text-sm text-gray-500">아직 이 조문을 근거로 단 질문이 없어요.</p>
      ) : (
        <ul className="divide-y divide-gray-200 pr-6">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/community/qna/${p.id}`} className="block py-2 hover:text-brand-800">
                <span className="font-medium text-gray-900">{p.title}</span>
                <span className="ml-1.5 whitespace-nowrap text-xs text-gray-500">
                  {p.answer ? ANSWER_LABEL[p.answer] : ""}
                  {p.answer && p.comments > 0 ? " · " : ""}
                  {p.comments > 0 ? `댓글 ${p.comments}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link
        href={`/community/qna/write?ref=${docId}:${anchor}`}
        className="mt-2 flex h-10 items-center justify-center rounded-full border border-brand-200 bg-white text-[13px] font-bold text-brand-700 hover:border-brand-400"
      >
        이 조문으로 질문하기
      </Link>
    </div>
  );
}
