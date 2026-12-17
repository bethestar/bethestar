"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export type PcTocItem =
  | { kind: "heading"; key: string; level: number; text: string }
  | { kind: "article"; key: string; anchor: string; label: string; title: string };

type ArticleItem = Extract<PcTocItem, { kind: "article" }>;
interface Group {
  key: string;
  level: number;
  text: string;
  nodes: (Group | ArticleItem)[];
  count: number; // 안에 든 조문 수 (아래 묶음 포함)
}

function isGroup(n: Group | ArticleItem): n is Group {
  return "nodes" in n;
}

/** 편·장·절·관 제목으로 나무를 만든다. 첫 제목 앞에 나오는 조문은 맨 위(이름 없음)에 둔다. */
function buildTree(items: PcTocItem[]): Group {
  const root: Group = { key: "root", level: -1, text: "", nodes: [], count: 0 };
  const stack: Group[] = [root];
  items.forEach((it, i) => {
    if (it.kind === "heading") {
      while (stack.length > 1 && stack[stack.length - 1].level >= it.level) stack.pop();
      // 법제처는 장·절·관 제목에 바로 다음 조문과 같은 조문키를 붙여, 연이은 제목(제2장·제1절·제1관)이 같은 키를 가진다.
      // 키가 같으면 함께 펼쳐지고 접히므로 순번을 붙여 따로 구분한다.
      const g: Group = { key: `${it.key}#${i}`, level: it.level, text: it.text, nodes: [], count: 0 };
      stack[stack.length - 1].nodes.push(g);
      stack.push(g);
    } else {
      stack[stack.length - 1].nodes.push(it);
      for (const g of stack) g.count++;
    }
  });
  return root;
}

/** 조문 앵커 → 그 조문을 담은 묶음 key 들 (바깥부터) */
function pathIndex(root: Group): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const walk = (g: Group, path: string[]) => {
    for (const n of g.nodes) {
      if (isGroup(n)) walk(n, [...path, n.key]);
      else out.set(n.anchor, path);
    }
  };
  walk(root, []);
  return out;
}

/** 편(아래에 장을 둔 맨 위 묶음)은 늘 펼쳐 두어 장 이름이 보이게 한다. */
function alwaysOpen(g: Group): boolean {
  return g.level === 0 && g.nodes.some(isGroup);
}

/**
 * PC 왼쪽 조문 목차.
 * - 장 이름만 보이고 절·조는 접혀 있다. 본문을 스크롤하면 지금 읽는 조문이 든 장·절만 펼쳐진다.
 * - 장·절 이름을 누르면 펼치고, 다시 누르면 접는다(자동으로 펼쳐진 것도 접힌다).
 * - 지금 읽는 조문은 연한 주황 음영으로 표시하고, 목차 상자 안에서도 그 항목이 보이도록 따라 스크롤한다.
 * - caption("목차 · N개 조문") 줄 오른쪽 끝에 "모두 펼치기 / 모두 접기".
 */
export default function PcToc({ items, caption }: { items: PcTocItem[]; caption?: ReactNode }) {
  const [current, setCurrent] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const tree = useMemo(() => buildTree(items), [items]);
  const paths = useMemo(() => pathIndex(tree), [tree]);
  // 누른 장·절의 열림 상태 (자동 펼침보다 우선)
  const [manual, setManual] = useState<Map<string, boolean>>(() => new Map());
  const currentPath = useMemo(() => (current ? (paths.get(current) ?? []) : []), [current, paths]);
  const auto = useMemo(() => new Set(currentPath), [currentPath]);

  // 다른 장·절로 읽는 위치가 옮겨 가면 새로 들어간 묶음은 다시 자동으로 펼친다(전에 접어 둔 것이라도).
  // 손으로 펼친 것(모두 펼치기 포함)은 그대로 둔다.
  const prevPath = useRef<string[]>([]);
  useEffect(() => {
    const entered = currentPath.filter((k) => !prevPath.current.includes(k));
    prevPath.current = currentPath;
    if (!entered.length) return;
    setManual((m) => {
      if (!entered.some((k) => m.get(k) === false)) return m;
      const next = new Map(m);
      for (const k of entered) if (next.get(k) === false) next.delete(k);
      return next;
    });
  }, [currentPath]);

  // 접고 펼 수 있는 모든 장·절·관
  const groups = useMemo(() => {
    const out: Group[] = [];
    const walk = (g: Group) => {
      for (const n of g.nodes) if (isGroup(n)) {
        if (!alwaysOpen(n)) out.push(n);
        walk(n);
      }
    };
    walk(tree);
    return out;
  }, [tree]);

  const isOpen = (g: Group) => alwaysOpen(g) || (manual.get(g.key) ?? auto.has(g.key));
  const allOpen = groups.length > 0 && groups.every(isOpen);
  const setAll = (open: boolean) => setManual(new Map(groups.map((g) => [g.key, open])));
  const toggle = (g: Group) =>
    setManual((m) => {
      const next = new Map(m);
      next.set(g.key, !isOpen(g));
      return next;
    });

  useEffect(() => {
    const anchors = items.filter((i) => i.kind === "article").map((i) => (i as { anchor: string }).anchor);
    const els = anchors.map((a) => document.getElementById(a)).filter((el): el is HTMLElement => Boolean(el));
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const stuck = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--law-sticky-bottom")) || 0;
        const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
        const line = Math.max(stuck, header) + 48;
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
        setCurrent(found >= 0 ? els[found].id : (els[0]?.id ?? null));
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
  }, [items]);

  // 지금 조문 항목이 목차 상자 밖이면 상자만 스크롤한다(페이지는 움직이지 않음).
  useEffect(() => {
    if (!current) return;
    const box = listRef.current?.closest("nav");
    const el = listRef.current?.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(current)}"]`);
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.top < b.top + 40 || r.bottom > b.bottom - 40) {
      box.scrollTo({ top: box.scrollTop + (r.top - b.top) - b.height / 3, behavior: "smooth" });
    }
  }, [current]);

  const renderNodes = (nodes: Group["nodes"]): ReactNode =>
    nodes.map((n) => {
      if (!isGroup(n)) {
        const on = current === n.anchor;
        return (
          <li key={n.key}>
            <a
              href={`#${n.anchor}`}
              data-anchor={n.anchor}
              aria-current={on ? "location" : undefined}
              className={`block truncate rounded-md px-2 py-[5px] transition-colors ${
                on ? "bg-brand-50 font-semibold text-brand-700" : "text-gray-700 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <span className={`mr-1.5 tabular-nums ${on ? "text-brand-600" : "text-gray-400"}`}>{n.label}</span>
              {n.title}
            </a>
          </li>
        );
      }
      const open = isOpen(n);
      const here = auto.has(n.key);
      const big = n.level <= 1;
      const fixed = alwaysOpen(n);
      return (
        <li key={n.key} className={big ? "border-t border-gray-100 first:border-t-0" : ""}>
          {fixed ? (
            <p title={n.text} className="line-clamp-2 px-2 pb-1 pt-3 text-[13px] font-semibold text-gray-900">
              {n.text}
            </p>
          ) : (
            <button
              type="button"
              onClick={() => toggle(n)}
              aria-expanded={open}
              title={n.text}
              className={`flex w-full items-start gap-1.5 rounded-md px-2 text-left hover:bg-gray-50 ${
                big ? "py-2 text-[13px] font-semibold" : "py-1.5 text-xs font-medium"
              } ${here ? "text-brand-700" : big ? "text-gray-900" : "text-gray-500"}`}
            >
              <span
                aria-hidden
                className={`mt-px shrink-0 text-gray-400 transition-transform ${open ? "rotate-90" : ""}`}
              >
                ›
              </span>
              <span className="line-clamp-2 min-w-0 flex-1">{n.text}</span>
              {n.count > 0 && <span className="shrink-0 font-normal tabular-nums text-gray-400">{n.count}</span>}
            </button>
          )}
          {open && <ul className={big ? "pb-1" : "pl-2"}>{renderNodes(n.nodes)}</ul>}
        </li>
      );
    });

  return (
    <>
      {(caption || groups.length > 0) && (
        <div className="mb-1 flex items-center gap-2 px-2 text-xs text-gray-400">
          {/* 나란히 보기 목차 창은 머리에 같은 글이 있어 이 글만 숨긴다(SideView 의 [data-toc-count]) */}
          {caption && <span data-toc-count>{caption}</span>}
          {groups.length > 0 && (
            <button
              type="button"
              onClick={() => setAll(!allOpen)}
              className="ml-auto shrink-0 rounded px-1 py-0.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            >
              {allOpen ? "모두 접기" : "모두 펼치기"}
            </button>
          )}
        </div>
      )}
      <ul ref={listRef} className="text-[13px] leading-snug">
        {renderNodes(tree.nodes)}
      </ul>
    </>
  );
}
