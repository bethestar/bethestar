"use client";

import { settleAnchor } from "@/lib/lawScroll";
import { useEffect, useMemo, useRef, useState } from "react";

export type TocEntry =
  | { kind: "heading"; level: number; text: string }
  | { kind: "article"; anchor: string; label: string; title: string };

interface Group {
  key: string;
  level: number;
  text: string;
  children: Group[];
  articles: { anchor: string; label: string; title: string }[];
}

/** 편·장·절·관 제목을 나무 구조로 묶는다. 제목 앞에 나오는 조문은 맨 위 묶음(이름 없음)에 둔다. */
function buildTree(entries: TocEntry[]): Group {
  const root: Group = { key: "root", level: -1, text: "", children: [], articles: [] };
  const stack: Group[] = [root];
  entries.forEach((e, i) => {
    if (e.kind === "heading") {
      while (stack.length > 1 && stack[stack.length - 1].level >= e.level) stack.pop();
      const g: Group = { key: `h${i}`, level: e.level, text: e.text.replace(/\s*<[^>]*>\s*$/, ""), children: [], articles: [] };
      stack[stack.length - 1].children.push(g);
      stack.push(g);
    } else {
      stack[stack.length - 1].articles.push({ anchor: e.anchor, label: e.label, title: e.title });
    }
  });
  return root;
}

/** 조문 앵커 → 그 조문을 담은 묶음 key 들 (현재 위치 표시·자동 펼침) */
function pathIndex(root: Group): Map<string, Group[]> {
  const out = new Map<string, Group[]>();
  const walk = (g: Group, path: Group[]) => {
    const p = g === root ? path : [...path, g];
    for (const a of g.articles) out.set(a.anchor, p);
    for (const c of g.children) walk(c, p);
  };
  walk(root, []);
  return out;
}

/**
 * 폰 화면용 조문 목차 (lg 미만에서만 보인다).
 * - 상단 고정 영역(법령 칩 덩어리가 있으면 그 밑) 바로 밑에 "제2장 › 제20조 근로소득"처럼 지금 읽는 위치가 붙어 따라온다.
 * - 누르면 아래에서 목록이 올라온다. 장·절·관을 접고 펴고, 맨 위 검색칸에 조 번호나 제목을 치면 바로 찾는다.
 * - 조문을 누르면 목록이 내려가고 그 조문으로 이동한다.
 */
/** count: 목차 줄에 보일 개수 (부칙처럼 세지 않을 항목이 있을 때, 없으면 항목 수) */
export default function MobileToc({ entries, unit = "조문", count }: { entries: TocEntry[]; unit?: string; count?: number }) {
  const tree = useMemo(() => buildTree(entries), [entries]);
  const paths = useMemo(() => pathIndex(tree), [tree]);
  const articles = useMemo(
    () => entries.filter((e): e is Extract<TocEntry, { kind: "article" }> => e.kind === "article"),
    [entries],
  );

  const [current, setCurrent] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [top, setTop] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);

  // 상단 고정 영역(header) 높이만큼 아래에 붙인다.
  useEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;
    const update = () => setTop(header.getBoundingClientRect().height);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  // 지금 읽는 조문: 위치 줄 바로 밑을 지난 마지막 조문
  useEffect(() => {
    let frame = 0;
    const els = articles.map((a) => document.getElementById(a.anchor)).filter((el): el is HTMLElement => Boolean(el));
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const line = (barRef.current?.getBoundingClientRect().bottom ?? 0) + 48;
        let lo = 0;
        let hi = els.length - 1;
        let found = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (els[mid].getBoundingClientRect().top <= line) {
            found = mid;
            lo = mid + 1;
          } else hi = mid - 1;
        }
        setCurrent(found >= 0 ? els[found].id : null);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [articles]);

  // 목록이 열려 있는 동안 뒤 페이지가 스크롤되지 않게
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const currentArticle = articles.find((a) => a.anchor === current);
  const currentPath = current ? paths.get(current) ?? [] : [];
  const chapter = currentPath.find((g) => g.level <= 1) ?? currentPath[0];

  const openSheet = () => {
    // 지금 읽는 곳이 들어 있는 장·절·관을 펼친 채로 연다.
    setExpanded(new Set(currentPath.map((g) => g.key)));
    setQuery("");
    setOpen(true);
  };

  const go = (anchor: string) => {
    setOpen(false);
    // 목록이 닫히며 스크롤 잠금이 풀린 뒤 이동한다.
    requestAnimationFrame(() => {
      const el = document.getElementById(anchor);
      if (!el) return;
      // 위에 붙어 있는 것들(상단 메뉴·법령 칩 덩어리·이 줄) 밑으로 보이게 맞춘다.
      const stuck = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--law-sticky-bottom")) || top;
      const y = el.getBoundingClientRect().top + window.scrollY - stuck - (barRef.current?.offsetHeight ?? 0) - 8;
      window.scrollTo({ top: y });
      settleAnchor(el);
      history.replaceState(null, "", `#${anchor}`);
    });
  };

  const q = query.replace(/\s+/g, "");
  const results = useMemo(() => {
    if (!q) return [];
    const num = q.match(/^(?:제)?(\d+)(?:조)?(?:의(\d+))?$/);
    return articles.filter((a) => {
      if (num) {
        const m = a.label.match(/^제(\d+)조(?:의(\d+))?/);
        return m ? m[1] === num[1] && (!num[2] || m[2] === num[2]) : a.label.includes(q);
      }
      return `${a.label}${a.title}`.replace(/\s+/g, "").includes(q);
    });
  }, [q, articles]);

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // 감싸는 div 를 두면 sticky 가 그 div 안에서만 붙어 있으므로 바로 본문 블록의 자식으로 둔다.
  return (
    <>
      <div
        ref={barRef}
        className="lg:hidden print:hidden sticky z-20 -mx-4 border-b border-gray-200 bg-white/95 px-4 backdrop-blur sm:-mx-6 sm:px-6"
        style={{ top: `var(--law-sticky-bottom, ${top}px)` }}
      >
        <button
          type="button"
          onClick={openSheet}
          aria-haspopup="dialog"
          className="flex w-full items-center gap-2 py-2.5 text-left text-sm"
        >
          <svg className="h-4 w-4 shrink-0 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h10M4 18h16" />
          </svg>
          <span className="min-w-0 flex-1 truncate text-gray-700">
            {currentArticle ? (
              <>
                {chapter && <span className="text-gray-400">{chapter.text.replace(/^(제\s*\d+(?:의\d+)?\s*[편장절관]).*$/, "$1")} › </span>}
                <span className="font-semibold text-gray-900">{currentArticle.label}</span>
                {currentArticle.title && <span className="ml-1">{currentArticle.title}</span>}
              </>
            ) : (
              <span className="font-medium">목차 · {count ?? articles.length}개 {unit}</span>
            )}
          </span>
          <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">목차</span>
        </button>
      </div>

      {open && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`${unit} 목차`}>
          <button type="button" aria-label="목차 닫기" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-2xl bg-white shadow-2xl animate-[sheet-up_180ms_ease-out]">
            <div className="flex items-center gap-2 border-b border-gray-100 px-4 pb-3 pt-3">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`${unit} 번호나 제목 (예: 20, 근로소득공제)`}
                className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:bg-white"
              />
              <button type="button" onClick={() => setOpen(false)} className="shrink-0 rounded-lg px-3 py-2 text-sm text-gray-500" aria-label="닫기">
                닫기
              </button>
            </div>
            <div className="overflow-y-auto overscroll-contain px-2 pb-6 pt-1">
              {q ? (
                results.length ? (
                  <ul>
                    {results.map((a) => (
                      <ArticleRow key={a.anchor} a={a} current={a.anchor === current} onGo={go} />
                    ))}
                  </ul>
                ) : (
                  <p className="px-3 py-6 text-center text-sm text-gray-400">찾는 {unit}이 없어요.</p>
                )
              ) : (
                <GroupView group={tree} expanded={expanded} toggle={toggle} current={current} onGo={go} />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function GroupView({
  group,
  expanded,
  toggle,
  current,
  onGo,
}: {
  group: Group;
  expanded: Set<string>;
  toggle: (key: string) => void;
  current: string | null;
  onGo: (anchor: string) => void;
}) {
  return (
    <ul>
      {group.articles.map((a) => (
        <ArticleRow key={a.anchor} a={a} current={a.anchor === current} onGo={onGo} />
      ))}
      {group.children.map((g) => {
        const isOpen = expanded.has(g.key);
        return (
          <li key={g.key} className="border-t border-dashed border-gray-100 first:border-t-0">
            <button
              type="button"
              onClick={() => toggle(g.key)}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-2 py-2.5 pr-2 text-left"
              style={{ paddingLeft: `${0.75 + Math.max(0, g.level - 1) * 0.9}rem` }}
            >
              <span className={`min-w-0 flex-1 truncate ${g.level <= 1 ? "font-bold text-gray-900" : "font-semibold text-gray-700 text-sm"}`}>{g.text}</span>
              <svg className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {isOpen && (
              <div style={{ paddingLeft: `${Math.max(0, g.level) * 0.5}rem` }}>
                <GroupView group={g} expanded={expanded} toggle={toggle} current={current} onGo={onGo} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ArticleRow({ a, current, onGo }: { a: { anchor: string; label: string; title: string }; current: boolean; onGo: (anchor: string) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onGo(a.anchor)}
        className={`block w-full truncate rounded-lg px-3 py-2 text-left text-sm ${current ? "bg-brand-50 font-semibold text-brand-800" : "text-gray-700 active:bg-gray-100"}`}
      >
        <span className={`mr-1.5 ${current ? "text-brand-700" : "text-gray-400"}`}>{a.label}</span>
        {a.title}
      </button>
    </li>
  );
}
