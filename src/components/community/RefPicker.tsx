"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { makeRefFinder, refInsertText, type CatalogDoc, type LawRef } from "@/lib/communityRefs";

/**
 * 글쓰기 본문 아래 "＋ 근거 조문". 쓰지 않아도 되는 선택 기능이다:
 * 본문에 "소득세법 제89조", "소령 154조"처럼 적기만 해도 올린 글에서 링크가 된다.
 * 찾기 칸에 "소령 154 1항"처럼 넣으면 조문 제목을 확인한 뒤 본문 커서 자리에 「소득세법 시행령」 제154조제1항 을 넣어 준다.
 */
export default function RefPicker({ docs, textareaId }: { docs: CatalogDoc[]; textareaId: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const finder = useMemo(() => makeRefFinder(docs), [docs]);
  // 본문에서 마지막으로 커서를 둔 자리. 본문을 건드린 적이 없으면 끝에 넣는다.
  const caretRef = useRef<{ s: number; e: number } | null>(null);
  useEffect(() => {
    const ta = document.getElementById(textareaId) as HTMLTextAreaElement | null;
    if (!ta) return;
    const save = () => (caretRef.current = { s: ta.selectionStart, e: ta.selectionEnd });
    const evs = ["keyup", "click", "input", "select", "blur"] as const;
    evs.forEach((ev) => ta.addEventListener(ev, save));
    return () => evs.forEach((ev) => ta.removeEventListener(ev, save));
  }, [textareaId]);

  // "소령 154" "소득세법 89 1" 처럼 조·항 글자 없이 써도 알아보게 숫자 뒤에 조·항을 붙여 읽는다
  const ref = useMemo<LawRef | undefined>(() => {
    const t = q.trim();
    if (!t) return undefined;
    const withUnits = /(조|조의\s?\d{1,3})\s*\d{1,3}$/.test(t)
      ? `${t}항`
      : /[조항호①-⑳]$/.test(t)
        ? t
        : t.replace(/(\D|^)(\d{1,4})(?:\s+(\d{1,3}))?$/, (_m, pre: string, jo: string, hang?: string) => `${pre}${jo}조${hang ? ` ${hang}항` : ""}`);
    const hit = finder.find(withUnits).find((r) => r.kind === "law" && r.start === withUnits.search(/\S/));
    return hit?.kind === "law" ? hit : undefined;
  }, [q, finder]);

  // 조문 번호 전이면 법령 이름 고르기 목록
  const suggestions = useMemo(() => {
    const t = q.replace(/\s+/g, "");
    if (!t || ref || /\d/.test(t)) return [];
    return docs.filter((d) => d.name.replace(/\s+/g, "").includes(t)).slice(0, 6);
  }, [q, ref, docs]);

  const [preview, setPreview] = useState<{ key: string; title?: string; error?: string } | null>(null);
  useEffect(() => {
    if (!ref) return;
    const key = `${ref.docId}:${ref.anchor}:${ref.hang ?? ""}`;
    const ac = new AbortController();
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ id: ref.docId, a: ref.anchor });
      if (ref.hang) qs.set("h", String(ref.hang));
      fetch(`/api/law-article?${qs}`, { signal: ac.signal })
        .then(async (r) => {
          const j = await r.json();
          if (!r.ok) throw new Error(j.error ?? "");
          if (j.deleted) setPreview({ key, error: "삭제된 조문이에요." });
          else setPreview({ key, title: `${j.docName} ${j.label}${j.part ?? ""}${j.title ? `(${j.title})` : ""}` });
        })
        .catch(() => {
          if (!ac.signal.aborted) setPreview({ key, error: "이 조문을 찾지 못했어요. 번호를 확인해 주세요." });
        });
    }, 250);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [ref]);
  const shown = ref && preview?.key === `${ref.docId}:${ref.anchor}:${ref.hang ?? ""}` ? preview : null;

  const insert = () => {
    if (!ref || !shown?.title) return;
    const ta = document.getElementById(textareaId) as HTMLTextAreaElement | null;
    if (!ta) return;
    const text = refInsertText(ref.docName, ref.anchor, ref.hang);
    const s = Math.min(caretRef.current?.s ?? ta.value.length, ta.value.length);
    const e = Math.min(caretRef.current?.e ?? s, ta.value.length);
    const before = ta.value.slice(0, s);
    const pad = before && !/\s$/.test(before) ? " " : "";
    ta.value = `${before}${pad}${text} ${ta.value.slice(e)}`;
    const caret = before.length + pad.length + text.length + 1;
    ta.focus();
    ta.setSelectionRange(caret, caret);
    caretRef.current = { s: caret, e: caret };
    // 글쓰기 칸의 임시 저장이 알아차리게
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    setQ("");
    setOpen(false);
  };

  if (!open) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          className="inline-flex h-9 items-center gap-1 rounded-full border border-gray-300 px-3.5 text-[13px] font-semibold text-gray-700 hover:border-brand-400 hover:text-brand-700"
        >
          <span aria-hidden>＋</span> 근거 조문
        </button>
        <span className="text-xs text-gray-400">&ldquo;소득세법 제89조&rdquo;처럼 적어도 자동으로 연결돼요</span>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              insert();
            }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="예: 소득세법 시행령 154 1  ·  소령 154조 1항"
          aria-label="근거 조문 찾기"
          className="h-11 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 text-[15px] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
        />
        <button type="button" onClick={() => setOpen(false)} className="h-11 shrink-0 px-2 text-sm text-gray-500 hover:text-gray-800">
          닫기
        </button>
      </div>

      {suggestions.length > 0 && (
        <ul className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {suggestions.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => {
                  setQ(`${d.name} `);
                  inputRef.current?.focus();
                }}
                className="block w-full px-3 py-2 text-left text-[14px] text-gray-800 hover:bg-brand-50"
              >
                {d.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {ref && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2">
          <p className="min-w-0 flex-1 text-[14px]">
            {!shown ? (
              <span className="text-gray-400">확인하는 중…</span>
            ) : shown.error ? (
              <span className="text-red-600">{shown.error}</span>
            ) : (
              <span className="text-gray-900">{shown.title}</span>
            )}
          </p>
          <button
            type="button"
            onClick={insert}
            disabled={!shown?.title}
            className="h-9 shrink-0 rounded-lg bg-brand-600 px-3.5 text-[13px] font-bold text-white hover:bg-brand-700 disabled:opacity-40"
          >
            본문에 넣기
          </button>
        </div>
      )}
      {!ref && !suggestions.length && q.trim() && <p className="mt-2 text-xs text-gray-500">법령 이름(또는 소령·조특법 같은 줄임말) 뒤에 조문 번호를 넣어 주세요.</p>}
    </div>
  );
}
