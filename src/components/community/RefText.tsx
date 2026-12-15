"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import type { CommunityRef } from "@/lib/communityRefs";
import { RefBox } from "@/components/law/DelegatedLine";

/**
 * 커뮤니티 글·댓글 본문. 근거 조문("소득세법 시행령 제154조제1항", "소령 154조")은 누르면 그 줄 바로 아래에 조문이 펼쳐지고,
 * 통칙·집행기준 번호는 그 항목으로, 사건번호("2015두12345", "조심2020서1234")는 이 사이트 판례 검색으로 간다.
 * refs 는 서버에서 communityRefs.find 로 찾아 넘긴다(본문 글자 위치 기준).
 */
export default function RefText({ text, refs, className }: { text: string; refs: CommunityRef[]; className?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // 폰에서 상자가 화면 아래에 열리면 보이는 곳까지 내려 준다 (법령 본문 펼침과 같은 규칙)
  useEffect(() => {
    if (open === null) return;
    const id = requestAnimationFrame(() => {
      const el = boxRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top > window.innerHeight - 140) window.scrollBy({ top: top - window.innerHeight * 0.4, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  if (!refs.length) return <div className={className}>{text}</div>;

  // 줄 단위로 그리고, 열린 상자는 그 링크가 든 줄 바로 아래에 둔다
  const lines: { start: number; end: number }[] = [];
  let at = 0;
  for (const part of text.split("\n")) {
    lines.push({ start: at, end: at + part.length });
    at += part.length + 1;
  }
  const active = open !== null ? refs[open] : undefined;

  return (
    <div className={className}>
      {lines.map((ln, li) => {
        const parts: React.ReactNode[] = [];
        let pos = ln.start;
        refs.forEach((r, i) => {
          if (r.start < ln.start || r.end > ln.end) return;
          parts.push(text.slice(pos, r.start));
          const label = text.slice(r.start, r.end);
          if (r.kind === "case" || r.kind === "rule") {
            parts.push(
              <Link key={i} href={r.href} className="text-brand-700 underline decoration-brand-200 underline-offset-4 hover:bg-brand-50">
                {label}
              </Link>,
            );
          } else {
            const on = open === i;
            parts.push(
              <button
                key={i}
                type="button"
                aria-expanded={on}
                title={r.label}
                onClick={() => setOpen(on ? null : i)}
                className={`inline rounded-sm font-medium underline decoration-brand-300 decoration-2 underline-offset-4 transition-colors hover:bg-brand-50 hover:text-brand-800 ${
                  on ? "bg-brand-50 text-brand-800" : "text-brand-700"
                }`}
              >
                {label}
              </button>,
            );
          }
          pos = r.end;
        });
        parts.push(text.slice(pos, ln.end));
        const boxHere = active?.kind === "law" && active.start >= ln.start && active.end <= ln.end;
        return (
          <Fragment key={li}>
            <div className="min-h-[1lh]">{parts}</div>
            {boxHere && active.kind === "law" && (
              <div ref={boxRef} className="whitespace-normal">
                <RefBox
                  target={{ docId: active.docId, href: active.href, anchor: active.anchor, hang: active.hang, ho: active.ho }}
                  indent=""
                  depth={1}
                  onClose={() => setOpen(null)}
                />
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

/** 글 아래 "근거" 한 줄: 본문에 나온 조문을 조 단위로 모아 칩으로 (누르면 그 조문 화면) */
export function RefChips({ refs }: { refs: CommunityRef[] }) {
  const seen = new Set<string>();
  const chips: { key: string; label: string; href: string }[] = [];
  for (const r of refs) {
    if (r.kind === "law") {
      const key = `${r.docId}:${r.anchor}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const [jo, sub] = r.anchor.slice(1).split("-");
      chips.push({ key, label: `${r.docName} §${jo}${sub ? `의${sub}` : ""}`, href: `${r.href}#${r.anchor}` });
    } else if (r.kind === "rule") {
      const key = `${r.ruleKind}:${r.menu}:${r.anchor}`;
      if (seen.has(key)) continue;
      seen.add(key);
      chips.push({ key, label: `${r.lawName} ${r.ruleKind === "bsc" ? "통칙" : "집행기준"} ${r.no}`, href: r.href });
    } else {
      if (seen.has(r.no)) continue;
      seen.add(r.no);
      chips.push({ key: r.no, label: r.no, href: r.href });
    }
  }
  if (!chips.length) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-xs text-gray-500">근거</span>
      {chips.map((c) => (
        <Link
          key={c.key}
          href={c.href}
          className="inline-flex h-7 items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 text-xs font-medium text-brand-800 hover:border-brand-400"
        >
          {c.label}
        </Link>
      ))}
    </div>
  );
}
