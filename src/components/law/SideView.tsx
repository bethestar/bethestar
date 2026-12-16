"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ArticleRelated, RuleParagraph } from "@/lib/taxRules";
import { RuleParagraphs } from "./TaxRuleText";

// PC 법령 화면 "나란히 보기": 켜면 목차 자리를 비우고 오른쪽 칸에 지금 보고 있는(또는 누른) 조문의
// 관련 통칙·집행기준 본문을 띄운다. 폰(lg 미만)에서는 스위치도 칸도 보이지 않는다.
// 기본은 꺼짐(지금 화면). 켠 상태는 이 브라우저에 기억한다(localStorage).

const STORE_KEY = "semuin:law-side-view";

type Tab = "rules" | "exec";
interface RuleItem {
  no: string;
  title: string;
  anchor: string;
  paragraphs: RuleParagraph[];
}

interface Ctx {
  on: boolean;
  setOn: (on: boolean) => void;
  available: boolean;
  /** 나란히 보기를 켜면 왼쪽 목차 자리가 비므로, "목차" 버튼이 같은 목차를 겹쳐 띄운다 */
  pcToc: ReactNode;
  /** 목차 창 머리에 쓰는 조문 수 */
  tocCount?: number;
}
const SideCtx = createContext<Ctx | null>(null);

/**
 * 법령 본문 틀. 꺼져 있으면 예전과 같은 [목차 | 본문], 켜면(PC) [본문 | 함께 보기].
 */
export function SideLayout({
  menuId,
  byArticle,
  labels,
  rulesLabel,
  rulesPath,
  execPath,
  mobileToc,
  pcToc,
  tocCount,
  children,
}: {
  /** 통칙·집행기준 데이터의 메뉴 id (income-tax 등). 없으면 나란히 보기를 쓰지 않는다 */
  menuId?: string;
  byArticle?: Record<string, ArticleRelated>;
  /** 조문 앵커 → "제28조(대손충당금의 필요경비 계산)" */
  labels: Record<string, string>;
  rulesLabel: string;
  rulesPath?: string;
  execPath?: string;
  mobileToc: ReactNode;
  pcToc: ReactNode;
  tocCount?: number;
  children: ReactNode;
}) {
  const available = Boolean(menuId && byArticle && Object.keys(byArticle).length > 0);
  const [on, setOnState] = useState(false);

  useEffect(() => {
    if (!available) return;
    try {
      // 마운트 뒤에 기억해 둔 값을 읽는다(서버 렌더는 항상 꺼짐)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(STORE_KEY) === "1") setOnState(true);
    } catch {}
  }, [available]);

  const setOn = useCallback((v: boolean) => {
    // 칸 폭이 바뀌면 본문 높이가 달라져 읽던 자리가 밀린다. 화면 위쪽에 걸린 조문을 기억해 두었다가 같은 높이로 되돌린다.
    const line = 160;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("section[id]"));
    let keep: HTMLElement | null = null;
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= line) keep = sec;
      else break;
    }
    const before = keep?.getBoundingClientRect().top ?? 0;
    setOnState(v);
    if (keep) {
      const el = keep;
      const fix = () => window.scrollBy(0, el.getBoundingClientRect().top - before);
      requestAnimationFrame(() => requestAnimationFrame(fix));
      // 칸이 바뀐 뒤 늦게 자리 잡는 요소(목차·오른쪽 칸)가 있어 한 번 더 맞춘다
      window.setTimeout(fix, 300);
    }
    try {
      if (v) localStorage.setItem(STORE_KEY, "1");
      else localStorage.removeItem(STORE_KEY);
    } catch {}
  }, []);

  const side = available && on;
  return (
    <SideCtx.Provider value={{ on: side, setOn, available, pcToc, tocCount }}>
      <div className={side ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8" : "lg:grid lg:grid-cols-[16rem_1fr] lg:gap-10"}>
        {mobileToc}
        {!side && pcToc}
        {children}
        {side && (
          <SidePanel
            menuId={menuId!}
            byArticle={byArticle!}
            labels={labels}
            rulesLabel={rulesLabel}
            rulesPath={rulesPath}
            execPath={execPath}
          />
        )}
      </div>
    </SideCtx.Provider>
  );
}

/** 나란히 보기가 켜져 있으면(PC) 감싼 것을 숨긴다. 오른쪽 칸과 같은 내용(관련 통칙·집행기준 접힘 줄)이 겹치지 않게. */
export function HideWhenSide({ children }: { children: ReactNode }) {
  const c = useContext(SideCtx);
  if (!c?.on) return <>{children}</>;
  return <div className="lg:hidden">{children}</div>;
}

/** 나란히 보기를 켠 동안(PC) 도구 줄에 나오는 "목차" 버튼. 누르면 왼쪽에 목차를 겹쳐 열고, 조문을 고르면 닫는다. */
export function SideTocButton() {
  const c = useContext(SideCtx);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!c?.on) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="hidden items-center gap-1.5 rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-600 hover:border-brand-300 lg:inline-flex"
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h10" />
        </svg>
        목차
      </button>
      {open &&
        createPortal(
        <div className="fixed inset-0 z-40 hidden lg:block" onClick={() => setOpen(false)}>
                    <div
            role="dialog"
            aria-label="조문 목차"
            // 너비는 평소 PC 목차 칸(16rem)과 같게. 목차 상자(aside)를 창 높이에 맞춰 채우고, 상자 안 "목차 · N개 조문" 줄은 머리와 겹쳐 숨긴다
            className="absolute bottom-4 left-4 flex w-64 flex-col rounded-xl border border-gray-200 bg-white px-3 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.18)] [&_[data-toc-count]]:hidden [&>aside]:min-h-0 [&>aside]:flex-1 [&>aside>div]:static [&>aside>div]:h-full [&>aside>div]:max-h-none [&>aside>div]:rounded-none [&>aside>div]:border-0 [&>aside>div]:bg-transparent [&>aside>div]:p-0"
            style={{ top: "calc(var(--law-sticky-bottom, 8rem) + 0.5rem)" }}
            onClick={(e) => {
              e.stopPropagation();
              // 목차에서 조문을 고르면 닫는다
              if ((e.target as HTMLElement).closest("a")) setOpen(false);
            }}
          >
            <div className="flex items-center justify-between pb-2.5 pr-1 pt-3.5">
              <p className="text-sm font-semibold text-gray-900">
                목차
                {c.tocCount ? <span className="ml-1.5 text-xs font-normal text-gray-400">{c.tocCount}개 조문</span> : null}
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="목차 닫기"
                className="flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            {c.pcToc}
          </div>
        </div>,
        // 도구 줄(sticky)의 쌓임 맥락에 갇히지 않게 body 에 띄운다
        document.body,
      )}
    </>
  );
}

/** 본문 위 도구 줄의 "나란히 보기" 스위치 (PC만) */
export function SideViewToggle() {
  const c = useContext(SideCtx);
  if (!c || !c.available) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={c.on}
      onClick={() => c.setOn(!c.on)}
      title="조문 옆에 관련 통칙·집행기준 본문을 띄워요"
      className="hidden items-center gap-2 rounded-full border border-gray-300 py-1 pl-1.5 pr-3 text-xs text-gray-600 hover:border-brand-300 lg:inline-flex"
    >
      <span className={`relative inline-block h-4 w-7 rounded-full transition-colors ${c.on ? "bg-brand-600" : "bg-gray-300"}`} aria-hidden="true">
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${c.on ? "left-3.5" : "left-0.5"}`} />
      </span>
      나란히 보기
    </button>
  );
}

/** 오른쪽 칸 머리의 ✕: 나란히 보기를 끈다(스크롤 위치 그대로) */
function CloseSide() {
  const c = useContext(SideCtx);
  if (!c) return null;
  return (
    <button
      type="button"
      onClick={() => c.setOn(false)}
      aria-label="나란히 보기 끄기"
      title="나란히 보기 끄기"
      className="-mr-1 -mt-0.5 rounded p-1 text-xs leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700"
    >
      ✕
    </button>
  );
}

function SidePanel({
  menuId,
  byArticle,
  labels,
  rulesLabel,
  rulesPath,
  execPath,
}: {
  menuId: string;
  byArticle: Record<string, ArticleRelated>;
  labels: Record<string, string>;
  rulesLabel: string;
  rulesPath?: string;
  execPath?: string;
}) {
  const [anchor, setAnchor] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("rules");
  const [items, setItems] = useState<RuleItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const cache = useRef(new Map<string, RuleItem[]>());
  const pinned = useRef<{ anchor: string; until: number } | null>(null);

  // 화면 위쪽에 걸린 조문을 따라간다. 조문을 누르면 그 조문으로 바꾸고 잠깐 고정한다.
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("section[id]")).filter((s) => s.id in labels);
    if (sections.length === 0) return;
    const top = () => {
      const v = getComputedStyle(document.documentElement).getPropertyValue("--law-sticky-bottom");
      const px = parseFloat(v);
      return (Number.isFinite(px) ? (v.includes("rem") ? px * 16 : px) : 128) + 24;
    };
    let raf = 0;
    const pick = () => {
      raf = 0;
      if (pinned.current && pinned.current.until > Date.now()) return;
      const line = top();
      let cur = sections[0];
      for (const s of sections) {
        if (s.getBoundingClientRect().top <= line) cur = s;
        else break;
      }
      setAnchor(cur.id);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(pick);
    };
    const onClick = (e: MouseEvent) => {
      const s = (e.target as HTMLElement | null)?.closest?.("section[id]");
      if (s && s.id in labels) {
        pinned.current = { anchor: s.id, until: Date.now() + 1500 };
        setAnchor(s.id);
      }
    };
    pick();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [labels]);

  const rel = anchor ? byArticle[anchor] : undefined;
  const refs = tab === "rules" ? rel?.rules : rel?.exec;
  // 고른 조문에 이 탭 항목이 없고 다른 탭에 있으면 그쪽을 보여 준다
  const shownTab: Tab = refs?.length ? tab : tab === "rules" && rel?.exec?.length ? "exec" : tab === "exec" && rel?.rules?.length ? "rules" : tab;
  const shownRefs = shownTab === "rules" ? rel?.rules : rel?.exec;
  const key = shownRefs?.length ? `${shownTab}|${shownRefs.map((r) => r.anchor).join(",")}` : "";

  useEffect(() => {
    if (!key || !shownRefs) return;
    const hit = cache.current.get(key);
    if (hit) {
      setItems(hit);
      return;
    }
    setItems(null);
    setFailed(false);
    const ctrl = new AbortController();
    const kind = shownTab === "rules" ? "bsc" : "exe";
    fetch(`/api/rule-items?menu=${encodeURIComponent(menuId)}&kind=${kind}&ids=${shownRefs.slice(0, 150).map((r) => encodeURIComponent(r.anchor)).join(",")}`, {
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { items: RuleItem[] }) => {
        cache.current.set(key, d.items);
        setItems(d.items);
      })
      .catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setFailed(true);
      });
    return () => ctrl.abort();
    // key 가 탭·항목 목록을 대신한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, menuId]);

  const path = shownTab === "rules" ? rulesPath : execPath;
  const tabBtn = (t: Tab, label: string, n: number) => (
    <button
      key={t}
      type="button"
      role="tab"
      aria-selected={shownTab === t}
      disabled={n === 0}
      onClick={() => setTab(t)}
      className={`-mb-px mr-5 border-b-2 py-2 text-sm disabled:cursor-default disabled:text-gray-300 ${
        shownTab === t && n > 0 ? "border-brand-600 font-semibold text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800"
      }`}
    >
      {label} {n}
    </button>
  );

  return (
    <aside aria-label="함께 보기" className="hidden lg:block">
      <div className="sticky top-[calc(var(--law-sticky-bottom,8rem)+1rem)] flex max-h-[calc(100vh-var(--law-sticky-bottom,8rem)-2rem)] flex-col rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-200 px-4 pt-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-gray-500">함께 보기 · 보고 있는 조문을 따라 바뀌어요</p>
            <CloseSide />
          </div>
          <p className="mt-0.5 truncate font-semibold text-gray-900">{anchor ? labels[anchor] : " "}</p>
          <div role="tablist" className="mt-1 flex">
            {tabBtn("rules", rulesLabel, rel?.rules?.length ?? 0)}
            {tabBtn("exec", "집행기준", rel?.exec?.length ?? 0)}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {!shownRefs?.length ? (
            <p className="py-10 text-center text-sm text-gray-500">이 조문에 딸린 {rulesLabel}·집행기준이 없어요.</p>
          ) : failed ? (
            <p className="py-10 text-center text-sm text-gray-500">본문을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
          ) : !items ? (
            <p className="py-10 text-center text-sm text-gray-400">불러오는 중…</p>
          ) : (
            items.map((it) => (
              <section key={it.anchor} className="border-b border-gray-100 py-3 last:border-0">
                <h4 className="mb-1.5 text-sm font-semibold text-gray-900">
                  {path ? (
                    <Link href={`${path}#${it.anchor}`} className="hover:text-brand-700">
                      <span className="mr-2 text-brand-700">{it.no}</span>
                      {it.title}
                    </Link>
                  ) : (
                    <>
                      <span className="mr-2 text-brand-700">{it.no}</span>
                      {it.title}
                    </>
                  )}
                </h4>
                <div className="space-y-1.5 text-sm leading-relaxed text-gray-700 [overflow-wrap:anywhere]">
                  <RuleParagraphs paragraphs={it.paragraphs} />
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
