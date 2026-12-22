"use client";

import { settleAnchor } from "@/lib/lawScroll";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// 법령 본문 안 조문 찾기.
// - 띄어쓴 낱말이 모두 들어간 조문을 찾고(띄어쓰기 차이는 무시), 낱말은 연한 주황 음영으로 칠한다.
// - 음영은 CSS Custom Highlight API(::highlight)로 칠해 React 가 그린 DOM 을 건드리지 않는다.
// - 주소에 ?hl=검색어 가 있으면(사이트 검색 결과에서 온 경우) 그 검색어로 시작하고, #조문 위치로 이동한다.
//   본문이 Suspense 로 늦게 그려져 브라우저 기본 해시 이동이 안 되는 경우가 있어 직접 옮긴다.

const HL_NAME = "law-find";

function terms(q: string): string[] {
  const out: string[] = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(q))) {
    const t = (m[1] ?? m[2] ?? "").trim();
    if (t) out.push(t);
  }
  return out.slice(0, 5);
}

const squash = (t: string) => t.replace(/\s+/g, "").toLowerCase();

type HighlightRegistry = { set(name: string, h: unknown): void; delete(name: string): void };
function registry(): HighlightRegistry | null {
  const c = (globalThis as unknown as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  return c?.highlights ?? null;
}

/** 요소 안 글자에서 낱말이 나오는 위치마다 Range 를 만든다. */
function rangesIn(el: HTMLElement, words: string[]): Range[] {
  const out: Range[] = [];
  const lower = words.map((w) => w.toLowerCase());
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const text = (node.nodeValue ?? "").toLowerCase();
    for (const w of lower) {
      let i = text.indexOf(w);
      while (i >= 0) {
        const r = document.createRange();
        r.setStart(node, i);
        r.setEnd(node, i + w.length);
        out.push(r);
        i = text.indexOf(w, i + w.length);
      }
    }
  }
  return out;
}

export default function LawFind({ anchors, media }: { anchors: string[]; media: "pc" | "mobile" }) {
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [idx, setIdx] = useState(0);
  const [active, setActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // 이 화면 크기에서 보이는 쪽만 일한다(PC·폰 칸이 각각 하나씩 있다).
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setActive(media === "pc" ? mq.matches : !mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [media]);

  // 주소의 ?hl= 과 #조문
  useEffect(() => {
    if (!active) return;
    const hl = new URLSearchParams(window.location.search).get("hl")?.trim() ?? "";
    if (hl) {
      // 렌더 중 상태 연쇄를 피하려고 다음 틱에 넣는다.
      const target = decodeURIComponent(window.location.hash.slice(1));
      setTimeout(() => {
        setQ(hl);
        setApplied(hl);
        // 1/N 표시를 도착한 조문 순번에 맞춘다.
        const sq = terms(hl).map(squash);
        const hits = anchors.filter((a) => sq.every((w) => squash(document.getElementById(a)?.textContent ?? "").includes(w)));
        const at = hits.indexOf(target);
        if (at >= 0) setIdx(at);
      }, 0);
    }
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (!hash) return;
    let tries = 0;
    const go = () => {
      const el = document.getElementById(hash);
      if (el) {
        el.scrollIntoView({ block: "start" });
        settleAnchor(el);
      } else if (tries++ < 40) setTimeout(go, 100);
    };
    // 상단 고정 영역 높이(--law-sticky-bottom)가 잡힌 뒤 옮긴다.
    setTimeout(go, 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번만 (anchors 는 문서마다 고정)
  }, [active]);

  const words = useMemo(() => terms(applied), [applied]);

  const matches = useMemo(() => {
    if (!active || !words.length || typeof document === "undefined") return [] as string[];
    const sq = words.map(squash);
    return anchors.filter((a) => {
      const el = document.getElementById(a);
      if (!el) return false;
      const hay = squash(el.textContent ?? "");
      return sq.every((w) => hay.includes(w));
    });
  }, [active, words, anchors]);

  // 음영 칠하기
  useEffect(() => {
    const reg = registry();
    if (!reg || !active) return;
    if (!matches.length) {
      reg.delete(HL_NAME);
      return;
    }
    const ranges = matches.flatMap((a) => {
      const el = document.getElementById(a);
      return el ? rangesIn(el, words) : [];
    });
    const H = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (H) reg.set(HL_NAME, new H(...ranges));
    return () => reg.delete(HL_NAME);
  }, [matches, words, active]);

  const jump = useCallback(
    (to: number) => {
      if (!matches.length) return;
      const n = ((to % matches.length) + matches.length) % matches.length;
      setIdx(n);
      const el = document.getElementById(matches[n]);
      if (el) {
        el.scrollIntoView({ block: "start", behavior: "smooth" });
        settleAnchor(el, { smooth: true });
      }
    },
    [matches],
  );

  const submit = () => {
    const v = q.replace(/\s+/g, " ").trim();
    if (v !== applied) {
      setApplied(v);
      setIdx(0);
      // 새 검색어: 첫 결과로
      requestAnimationFrame(() => {
        const first = anchors.find((a) => {
          const el = document.getElementById(a);
          const hay = squash(el?.textContent ?? "");
          return terms(v).map(squash).every((w) => hay.includes(w));
        });
        const el = first ? document.getElementById(first) : null;
        if (el) {
          el.scrollIntoView({ block: "start", behavior: "smooth" });
          settleAnchor(el, { smooth: true });
        }
      });
    } else jump(idx + 1);
  };

  return (
    <div className={media === "pc" ? "mb-3" : "mb-4 lg:hidden print:hidden"}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white pl-3 pr-1 focus-within:border-brand-400"
      >
        <svg className="h-4 w-4 shrink-0 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQ("");
              setApplied("");
            }
          }}
          aria-label="이 법에서 조문 찾기"
          placeholder="이 법에서 찾기"
          className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
        />
        {applied && (
          <span className="shrink-0 text-xs text-gray-500" aria-live="polite">
            {matches.length ? `${Math.min(idx + 1, matches.length)}/${matches.length}` : "0건"}
          </span>
        )}
        <button
          type="button"
          onClick={() => jump(idx - 1)}
          disabled={!matches.length}
          aria-label="이전 조문"
          className="h-7 w-7 shrink-0 rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-30"
        >
          <svg className="mx-auto h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 15l6-6 6 6" /></svg>
        </button>
        <button
          type="submit"
          disabled={!q.trim()}
          aria-label="다음 조문"
          className="h-7 w-7 shrink-0 rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-30"
        >
          <svg className="mx-auto h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>
        </button>
      </form>
    </div>
  );
}
