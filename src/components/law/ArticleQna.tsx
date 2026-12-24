"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ANSWER_LABEL } from "@/lib/communityShared";
import type { LawQnaPost } from "@/app/api/law-qna/route";

// 조문·통칙·집행기준·판례 제목 옆 "Q&A n" 칩 → 아래 상자에 그것을 근거로 단 세무·회계 Q&A 글 목록 + "이 …으로 질문하기".
// 법령·통칙 화면은 미리 만들어 두는 정적 화면이라 글 수는 브라우저에서 범위당 한 번 받는다(/api/law-qna?scope=).
// 범위: doc:<법령ID>(항목=조문 앵커) · bsc:<메뉴>/exe:<메뉴>(항목=통칙·집행기준 앵커) · case(항목=사건번호, 한 건씩 받음).
// 칩과 상자는 같은 키로 열림 상태를 나눠 쓴다(연혁 칩과 같은 작은 저장소).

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
/** case 범위는 판례마다 따로 받으므로 저장소 키에 사건번호를 붙인다 */
function storeKey(scope: string, item: string) {
  return scope === "case" ? `case:${item}` : scope;
}
function loadCounts(scope: string, item: string) {
  const k = storeKey(scope, item);
  if (counts.has(k) || loading.has(k)) return;
  loading.add(k);
  const url =
    scope === "case" ? `/api/law-qna?scope=case&a=${encodeURIComponent(item)}` : `/api/law-qna?scope=${encodeURIComponent(scope)}`;
  fetch(url)
    .then((r) => r.json())
    .then((j: { counts?: Record<string, number>; posts?: unknown[]; off?: boolean }) => {
      if (j.off) counts.set(k, "off");
      else if (scope === "case") counts.set(k, j.posts ? { [item]: j.posts.length } : "off");
      else counts.set(k, j.counts ?? "off");
    })
    .catch(() => counts.set(k, "off"))
    .finally(() => {
      loading.delete(k);
      emit();
    });
}
function toggle(key: string) {
  if (opened.has(key)) opened.delete(key);
  else opened.add(key);
  emit();
}

interface QnaTarget {
  /** 범위: doc:<법령ID> · bsc:<메뉴> · exe:<메뉴> · case. 옛 docId 로 주면 doc:<docId> */
  scope?: string;
  docId?: string;
  /** 항목: 조문·통칙·집행기준 앵커, 판례는 사건번호(공백 없이) */
  anchor: string;
  /** 무엇을 근거로 다는지(조문·통칙·집행기준·판례) — 문구에 쓴다 */
  noun?: string;
  /** "이 …으로 질문하기" 주소. 없으면 조문용 ?ref= */
  askHref?: string;
  /** 상자 id 앞부분(같은 화면 안에서 겹치지 않게) */
  domId?: string;
  /** 칩 크기: 제목 옆(기본) · 버튼 줄(판례 화면, 높이 8) */
  size?: "sm" | "md";
}
function resolve(t: QnaTarget) {
  const scope = t.scope ?? `doc:${t.docId}`;
  const noun = t.noun ?? "조문";
  const askHref = t.askHref ?? `/community/qna/write?ref=${t.docId}:${t.anchor}`;
  const domId = `${t.domId ?? t.anchor}-qna`;
  return { scope, item: t.anchor, noun, askHref, domId, key: `${scope}|${t.anchor}` };
}
/** 받침 있으면 "을", 없으면 "를" */
function eul(noun: string) {
  const c = noun.charCodeAt(noun.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return "을";
  return c % 28 === 0 ? "를" : "을";
}
/** 받침 있으면 "으로", 없거나 ㄹ 받침이면 "로" */
function ro(noun: string) {
  const c = noun.charCodeAt(noun.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return "으로";
  const jong = c % 28;
  return jong === 0 || jong === 8 ? "로" : "으로";
}

/** 제목 옆 칩. 회원 기능이 꺼져 있거나 근거 표가 없으면 그리지 않는다. */
export function QnaChip(props: QnaTarget) {
  const { scope, item, noun, domId, key } = resolve(props);
  useStore();
  useEffect(() => loadCounts(scope, item), [scope, item]);
  const c = counts.get(storeKey(scope, item));
  if (!c || c === "off") return null;
  const n = c[item] ?? 0;
  const open = opened.has(key);
  return (
    <button
      type="button"
      onClick={() => toggle(key)}
      aria-expanded={open}
      aria-controls={domId}
      title={`이 ${noun}${eul(noun)} 근거로 단 세무·회계 Q&A`}
      className={`${props.size === "md" ? "h-8 px-3 text-sm" : "ml-1.5 px-2.5 py-0.5 text-xs"} inline-flex shrink-0 print:hidden items-center gap-1 rounded-full border align-middle font-medium transition-colors ${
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

/** 제목 아래 상자 */
export function QnaBox(props: QnaTarget) {
  const r = resolve(props);
  useStore();
  if (!opened.has(r.key)) return null;
  return <QnaList {...r} onClose={() => toggle(r.key)} />;
}

function QnaList({
  scope,
  item,
  noun,
  askHref,
  domId,
  onClose,
}: {
  scope: string;
  item: string;
  noun: string;
  askHref: string;
  domId: string;
  onClose: () => void;
}) {
  const [posts, setPosts] = useState<LawQnaPost[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/law-qna?scope=${encodeURIComponent(scope)}&a=${encodeURIComponent(item)}`, { signal: ac.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error();
        setPosts(j.posts ?? []);
      })
      .catch(() => {
        if (!ac.signal.aborted) setError(true);
      });
    return () => ac.abort();
  }, [scope, item]);

  return (
    <div id={domId} className="relative mb-3 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm print:hidden">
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
        <p className="pr-8 text-sm text-gray-500">{`아직 이 ${noun}${eul(noun)} 근거로 단 질문이 없어요.`}</p>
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
        href={askHref}
        className="mt-2 flex h-10 items-center justify-center rounded-full border border-brand-200 bg-white text-[13px] font-bold text-brand-700 hover:border-brand-400"
      >
        {`이 ${noun}${ro(noun)} 질문하기`}
      </Link>
    </div>
  );
}
