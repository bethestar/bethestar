"use client";

import { useEffect, useState } from "react";
import { dotDate, type ChangeDetail } from "@/lib/lawChangeTargets";
import { addendumLineIndent } from "@/lib/lawAddenda";
import { Skeleton } from "../ArticleHistory";

// 조문 하나의 개정 전·후 비교 (지운 글 빨강 취소선, 넣은 글 초록) + 근거 부칙. 조문을 눌렀을 때만 이 조각을 받는다.

const INDENT = ["", "pl-5", "pl-10"];
const cache = new Map<string, Promise<ChangeDetail>>();
function load(url: string): Promise<ChangeDetail> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${r.status}`);
      return body as ChangeDetail;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

export default function ChangeDiff({ lawId, date, anchor }: { lawId: string; date: string; anchor: string }) {
  const url = `/api/law-changes?id=${lawId}&d=${date}&a=${anchor}`;
  const [state, setState] = useState<{ url?: string; data?: ChangeDetail; error?: string }>({});
  const [showAddenda, setShowAddenda] = useState(false);

  useEffect(() => {
    let alive = true;
    load(url)
      .then((data) => alive && setState({ url, data }))
      .catch((e: Error) => alive && setState({ url, error: e.message }));
    return () => {
      alive = false;
    };
  }, [url]);

  if (state.url !== url) return <div className="py-2"><Skeleton /></div>;
  if (state.error || !state.data) return <p className="px-2 py-2 text-sm text-gray-500">비교를 불러오지 못했어요. ({state.error})</p>;
  const d = state.data;
  const titleChanged = d.kind === "mod" && d.beforeTitle !== d.title;
  const isExternal = d.href.startsWith("http");

  return (
    <div className="my-2 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-[14.5px] leading-relaxed text-gray-700">
      <p className="mb-1.5 font-semibold text-gray-900">
        {d.label}
        {titleChanged && d.beforeTitle && (
          <del className="ml-1 rounded bg-rose-100 px-0.5 font-normal text-rose-700 decoration-rose-400">({d.beforeTitle})</del>
        )}
        {d.title && <span className={`ml-1 ${titleChanged ? "rounded bg-emerald-100 px-0.5 text-emerald-800" : ""}`}>({d.title})</span>}
      </p>
      <div className="space-y-1.5 [overflow-wrap:anywhere]">
        {d.lines.map((l, i) => (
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

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-gray-500">시행 {dotDate(d.date)}</span>
        {d.addenda.length > 0 && (
          <button
            type="button"
            onClick={() => setShowAddenda((v) => !v)}
            aria-expanded={showAddenda}
            className={`rounded-full border px-2.5 py-0.5 font-medium ${showAddenda ? "border-brand-500 bg-brand-50 text-brand-700" : "border-gray-200 bg-white text-gray-600"}`}
          >
            근거 부칙
          </button>
        )}
        {d.kind !== "add" && (
          <a
            href={isExternal ? d.href : `${d.href}#${anchor}`}
            {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="rounded-full border border-gray-200 bg-white px-2.5 py-0.5 font-medium text-gray-600 hover:text-brand-700"
          >
            현행 조문 →
          </a>
        )}
      </div>

      {showAddenda && (
        <div className="mt-2 space-y-3 rounded-lg bg-white px-3 py-2.5 text-[13.5px]">
          {d.addenda.map((ad) => (
            <div key={`${ad.date}-${ad.no}`}>
              <p className="mb-1 font-semibold text-gray-800">
                부칙 &lt;제{ad.no}호, {dotDate(ad.date)}&gt;
              </p>
              {ad.lines.map((line, i) => (
                <p key={i} className={`whitespace-pre-line ${addendumLineIndent(line)}`}>
                  {line}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] text-gray-400">
        출처: 국가법령정보센터 · {d.name} · {d.promulgations.map((p) => `제${p.no}호`).join(", ")} 공포본과 직전 판 비교
      </p>
    </div>
  );
}
