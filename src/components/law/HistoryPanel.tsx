"use client";

import { useEffect, useMemo, useState } from "react";
import type { LawArticle } from "@/lib/lawGoKr";
import type { ArticleHistory, HistoryEntry } from "@/lib/lawHistory";
import { displayLineText } from "@/lib/lawDelegation";
import { diffLines, type DiffLine } from "@/lib/textDiff";
import { Skeleton } from "./ArticleHistory";

// 연혁 상자 안쪽. "연혁" 칩을 처음 눌렀을 때 이 파일(과 비교 코드)을 받는다.
// 위: 판 고르기(◀ 목록 ▶)  가운데: 고른 판의 조문(직전 판과 바뀐 곳 표시)  아래: 출처.

const INDENT = ["", "pl-5", "pl-10"];

/** 응답 캐시: 같은 화면에서 접었다 다시 열거나 판을 오갈 때 다시 받지 않는다. */
const cache = new Map<string, Promise<unknown>>();
function getJson<T>(url: string): Promise<T> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${r.status}`);
      return body;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p as Promise<T>;
}

const dot = (ymd: string) => (/^\d{8}$/.test(ymd) ? `${+ymd.slice(0, 4)}. ${+ymd.slice(4, 6)}. ${+ymd.slice(6)}.` : ymd);
const today = () => {
  const d = new Date(Date.now() + 9 * 3600_000); // 한국 날짜
  return d.toISOString().slice(0, 10).replace(/-/g, "");
};

/** "<개정 2020. 8. 18., 2021. 12. 8.>" 같은 개정 표시. 판마다 달라 비교에서는 뺀다. */
const AMEND_NOTE = /\s*<(?:개정|신설|전문개정|본조신설|제목개정|삭제|타법개정)[^>]*>/g;

type Line = { depth: number; text: string };
function linesOf(a: LawArticle, stripNotes: boolean): Line[] {
  return a.lines
    .map((l, i) => ({ depth: l.depth, text: displayLineText(l, i) }))
    .map((l) => (stripNotes ? { ...l, text: l.text.replace(AMEND_NOTE, "").trim() } : l))
    .filter((l) => l.text.trim() !== "");
}

/** 목록 한 줄. 폰 폭에서도 끝의 "현행"까지 보이게 날짜를 붙여 쓴다(2021.12.8.). */
const tight = (ymd: string) => dot(ymd).replace(/\s/g, "");
function kindOf(a: { reason: string; amendType: string }) {
  return a.reason === "신설" || a.reason === "삭제" || a.reason === "전부개정" ? a.reason : a.amendType;
}
function entryLabel(e: HistoryEntry, now: string, isCurrent: boolean) {
  const tag = isCurrent ? "현행 · " : e.joEfYd > now ? "시행 예정 · " : "";
  // 폰 폭에 맞게 짧게: 어떤 개정들인지는 목록 아래 줄에 따로 보인다.
  return `${tag}${tight(e.joEfYd)} 시행 · ${e.amends.length > 1 ? `개정 ${e.amends.length}건` : kindOf(e)}`;
}

export default function HistoryPanel({
  lawId,
  anchor,
  label,
  onClose,
}: {
  lawId: string;
  anchor: string;
  label: string;
  onClose: () => void;
}) {
  const base = `/api/law-history?id=${encodeURIComponent(lawId)}&a=${encodeURIComponent(anchor)}`;
  const [hist, setHist] = useState<ArticleHistory | null>(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState<number | null>(null);
  const [showDiff, setShowDiff] = useState(true);
  const [now] = useState(today);

  useEffect(() => {
    let alive = true;
    getJson<ArticleHistory>(base)
      .then((h) => {
        if (!alive) return;
        setHist(h);
        // 처음엔 지금 시행 중인 판(없으면 가장 최근 판)을 보여 준다 → 마지막 개정에서 바뀐 곳이 바로 보인다.
        const cur = findCurrent(h.entries, now);
        setSel(cur >= 0 ? cur : h.entries.length - 1);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [base, now]);

  const entries = useMemo(() => hist?.entries ?? [], [hist]);
  const current = useMemo(() => findCurrent(entries, now), [entries, now]);
  const entry = sel !== null ? entries[sel] : undefined;
  const prev = sel !== null && sel > 0 ? entries[sel - 1] : undefined;
  // 전부개정 판은 조문 체계를 새로 짜서 직전 판과 같은 번호라도 다른 조문일 수 있다 → 비교하지 않는다.
  const comparable = Boolean(prev && entry && !entry.whole);
  // 고른 판보다 뒤에 전부개정이 있으면, 그 판의 같은 번호 조문은 지금 조문과 다른 조문일 수 있다.
  const laterWhole = entry ? entries.find((e) => e.joEfYd > entry.joEfYd && e.whole) : undefined;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-gray-500">
          {label} 연혁{hist && <span className="text-brand-700"> · 바뀐 판 {entries.length}개</span>}
        </p>
        <button type="button" onClick={onClose} className="shrink-0 rounded-full px-2 py-0.5 text-xs text-gray-500 hover:bg-gray-200">
          접기 ▴
        </button>
      </div>

      {error && <p className="py-2 text-sm text-gray-500">연혁을 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>}
      {!hist && !error && <Skeleton />}
      {hist && entries.length === 0 && <p className="py-2 text-sm text-gray-500">국가법령정보센터에 이 조문의 개정 이력이 없습니다.</p>}

      {hist && entry && sel !== null && (
        <>
          <div className="flex items-center gap-1.5">
            <NavButton label="이전 판" disabled={sel === 0} onClick={() => setSel(sel - 1)}>
              ‹
            </NavButton>
            <select
              value={sel}
              onChange={(e) => setSel(Number(e.target.value))}
              aria-label="볼 판 고르기"
              className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-[13px] text-gray-800 focus:border-brand-400 focus:outline-none"
            >
              {entries
                .map((e, i) => ({ e, i }))
                .reverse()
                .map(({ e, i }) => (
                  <option key={e.joEfYd} value={i}>
                    {entryLabel(e, now, i === current)}
                  </option>
                ))}
            </select>
            <NavButton label="다음 판" disabled={sel === entries.length - 1} onClick={() => setSel(sel + 1)}>
              ›
            </NavButton>
          </div>

          <p className="mt-1.5 text-xs text-gray-500">
            {entry.amends.map((a, k) => (
              <span key={a.mst + a.joEfYd}>
                {k > 0 && " · "}
                {dot(a.promulgatedAt)} {kindOf(a)}
                {a.promulgationNo && <span className="text-gray-400">(제{a.promulgationNo}호)</span>}
              </span>
            ))}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
            {comparable && prev ? (
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={showDiff} onChange={(e) => setShowDiff(e.target.checked)} className="accent-brand-600" />
                직전 판({dot(prev.joEfYd)} 시행)과 바뀐 곳 표시
              </label>
            ) : (
              <span>{prev ? "전부개정 판이라 직전 판과 비교하지 않습니다." : "처음 판입니다."}</span>
            )}
            {comparable && showDiff && (
              <span className="inline-flex items-center gap-2">
                <span className="rounded bg-emerald-100 px-1 text-emerald-800">추가</span>
                <span className="rounded bg-rose-100 px-1 text-rose-700 line-through">삭제</span>
              </span>
            )}
          </div>

          {laterWhole && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
              {dot(laterWhole.joEfYd)} 시행 전부개정 전의 판입니다. 번호가 같아도 지금 {label}와 다른 조문일 수 있습니다.
            </p>
          )}

          <VersionBody
            key={entry.joEfYd}
            base={base}
            entry={entry}
            prev={comparable && showDiff ? prev : undefined}
          />

          <p className="mt-3 text-[11px] text-gray-400">
            출처: 국가법령정보센터 조문 연혁 · {hist.lawName} 법령일련번호 {entry.mst}
          </p>
        </>
      )}
    </div>
  );
}

function findCurrent(entries: HistoryEntry[], now: string): number {
  for (let i = entries.length - 1; i >= 0; i--) if (entries[i].joEfYd <= now) return i;
  return -1;
}

function NavButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="h-8 w-8 shrink-0 rounded-lg border border-gray-200 bg-white text-lg leading-none text-gray-600 hover:border-brand-300 hover:text-brand-700 disabled:cursor-default disabled:opacity-35 disabled:hover:border-gray-200 disabled:hover:text-gray-600"
    >
      {children}
    </button>
  );
}

function VersionBody({ base, entry, prev }: { base: string; entry: HistoryEntry; prev?: HistoryEntry }) {
  const [state, setState] = useState<{ now?: LawArticle | null; before?: LawArticle | null; error?: string }>({});

  useEffect(() => {
    let alive = true;
    const url = (e: HistoryEntry) => {
      // 조문 시행일이 판 시행일보다 늦으면(분리 시행) 조문 시행일로 불러야 바뀐 조문이 온다.
      const at = e.joEfYd || e.efYd;
      return `${base}&m=${e.mst}&e=${at}${at !== e.efYd ? `&f=${e.efYd}` : ""}`;
    };
    Promise.all([
      getJson<{ article: LawArticle }>(url(entry)).then((r) => r.article),
      prev ? getJson<{ article: LawArticle }>(url(prev)).then((r) => r.article).catch(() => null) : Promise.resolve(undefined),
    ])
      .then(([now, before]) => alive && setState({ now, before }))
      .catch((e: Error) => alive && setState({ error: e.message }));
    return () => {
      alive = false;
    };
  }, [base, entry, prev]);

  const lines: DiffLine[] | null = useMemo(() => {
    const { now, before } = state;
    if (!now) return null;
    if (prev && before) return diffLines(linesOf(before, true), linesOf(now, true));
    return linesOf(now, false).map((l) => ({ depth: l.depth, kind: "same" as const, parts: [{ t: "same" as const, s: l.text }] }));
  }, [state, prev]);

  if (state.error) return <p className="mt-3 text-sm text-gray-500">이 판의 조문을 불러오지 못했습니다. ({state.error})</p>;
  if (!lines || !state.now) return <div className="mt-3"><Skeleton /></div>;

  const now = state.now;
  const before = state.before;
  const titleChanged = Boolean(prev && before && before.title !== now.title);

  return (
    <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3.5 py-3 text-[14.5px] leading-relaxed text-gray-700">
      <p className="mb-1.5 font-semibold text-gray-900">
        {now.label}
        {titleChanged && before?.title && (
          <span className="ml-1 rounded bg-rose-100 px-0.5 text-rose-700 line-through decoration-rose-400">({before.title})</span>
        )}
        {now.title && (
          <span className={`ml-1 ${titleChanged ? "rounded bg-emerald-100 px-0.5 text-emerald-800" : ""}`}>({now.title})</span>
        )}
      </p>
      <div className="space-y-1.5 [overflow-wrap:anywhere]">
        {lines.map((l, i) => (
          <p
            key={i}
            className={`whitespace-pre-line ${INDENT[l.depth] ?? ""} ${l.kind === "add" ? "rounded bg-emerald-50" : l.kind === "del" ? "rounded bg-rose-50" : ""}`}
          >
            {l.parts.map((p, k) =>
              p.t === "same" ? (
                <span key={k}>{p.s}</span>
              ) : p.t === "add" ? (
                <ins key={k} className="rounded bg-emerald-100 px-0.5 text-emerald-900 no-underline">
                  {p.s}
                </ins>
              ) : (
                <del key={k} className="rounded bg-rose-100 px-0.5 text-rose-700 decoration-rose-400">
                  {p.s}
                </del>
              ),
            )}
          </p>
        ))}
      </div>
      {now.note && <p className="mt-2 text-xs text-gray-400">{now.note}</p>}
    </div>
  );
}
