import type { ReactNode } from "react";
import type { Snippet, SnippetSize } from "@/lib/caseSnippet";

const CLAMP: Record<SnippetSize["lines"], string> = { 2: "line-clamp-2", 3: "line-clamp-3" };

/** 검색 결과 발췌 한 덩이: [칸 이름] 발췌문. 검색어는 주황 굵게. */
export default function SnippetText({ snippet, lines }: { snippet: Snippet; lines: SnippetSize["lines"] }) {
  const parts: ReactNode[] = [];
  let at = 0;
  snippet.marks.forEach(([s, e], i) => {
    if (s > at) parts.push(snippet.text.slice(at, s));
    parts.push(
      <mark key={i} className="bg-transparent font-bold text-brand-700">
        {snippet.text.slice(s, e)}
      </mark>,
    );
    at = e;
  });
  if (at < snippet.text.length) parts.push(snippet.text.slice(at));
  const tag = snippet.kind === "similar" ? `${snippet.label} · 비슷한 표현` : snippet.kind === "none" ? `${snippet.label} · 검색어 없음` : snippet.label;
  return (
    <p className={`mt-1 ${CLAMP[lines]} text-sm leading-relaxed text-gray-600`}>
      <span className="mr-1.5 inline-block rounded bg-gray-100 px-1.5 py-px align-[1px] text-[11px] font-semibold text-gray-500">{tag}</span>
      {parts}
    </p>
  );
}

/** 발췌를 불러오는 동안 자리만 잡아 둔다 (목록이 밀리지 않게). */
export function SnippetSkeleton({ lines }: { lines: SnippetSize["lines"] }) {
  return (
    <div className="mt-1.5 space-y-1.5" aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className={`h-3.5 rounded bg-gray-100 ${i === lines - 1 ? "w-2/3" : "w-full"}`} />
      ))}
    </div>
  );
}
