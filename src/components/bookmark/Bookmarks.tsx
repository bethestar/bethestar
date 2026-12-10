"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { supabaseReady } from "@/lib/supabase/config";

// 즐겨찾기(별표). 표: supabase/migrations/0004_bookmarks.sql
// 법령 본문은 조문이 수백 개라, 문서 하나에 범위(BookmarkScope)를 두고 즐겨찾기 목록을 한 번만 읽는다.

export type BookmarkKind = "article" | "case" | "tribunal";

export interface BookmarkItem {
  kind: BookmarkKind;
  refKey: string;
  title: string;
  sub?: string;
  /** 저장할 주소. 없으면 지금 주소(+ hash) */
  href?: string;
  hash?: string;
}

interface Ctx {
  /** null: 아직 모름(읽는 중), undefined 아님 */
  saved: Set<string> | null;
  signedIn: boolean;
  toggle: (item: BookmarkItem) => Promise<void>;
}
const BookmarkCtx = createContext<Ctx | null>(null);

const keyOf = (kind: BookmarkKind, refKey: string) => `${kind}|${refKey}`;

/**
 * 즐겨찾기 범위. match.prefix(법령 조문: "{법령ID}:") 또는 match.key(판례 한 건)에 해당하는 것만 읽는다.
 */
export function BookmarkScope({
  kind,
  match,
  children,
}: {
  kind: BookmarkKind;
  match: { prefix: string } | { key: string };
  children: ReactNode;
}) {
  const [saved, setSaved] = useState<Set<string> | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const prefix = "prefix" in match ? match.prefix : null;
  const exact = "key" in match ? match.key : null;

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let alive = true;
    const load = async (uid: string | undefined) => {
      if (!alive) return;
      setUserId(uid ?? null);
      if (!uid) return setSaved(new Set());
      let q = supabase.from("bookmarks").select("ref_key").eq("kind", kind);
      q = prefix !== null ? q.like("ref_key", `${prefix.replace(/[%_\\]/g, "\\$&")}%`) : q.eq("ref_key", exact ?? "");
      const { data } = await q.limit(2000);
      if (alive) setSaved(new Set((data ?? []).map((r) => keyOf(kind, r.ref_key as string))));
    };
    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      load(session?.user.id);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [kind, prefix, exact]);

  const toggle = useCallback(
    async (item: BookmarkItem) => {
      const supabase = createClient();
      if (!supabase || !userId) return;
      const k = keyOf(item.kind, item.refKey);
      const on = saved?.has(k) ?? false;
      const flip = (add: boolean) =>
        setSaved((prev) => {
          const next = new Set(prev ?? []);
          if (add) next.add(k);
          else next.delete(k);
          return next;
        });
      flip(!on); // 먼저 화면을 바꾸고, 실패하면 되돌린다
      const { error } = on
        ? await supabase.from("bookmarks").delete().eq("kind", item.kind).eq("ref_key", item.refKey)
        : await supabase.from("bookmarks").upsert(
            {
              kind: item.kind,
              ref_key: item.refKey,
              title: item.title.slice(0, 300),
              sub: (item.sub ?? "").slice(0, 300),
              href: (item.href ?? `${location.pathname}${location.search}${item.hash ? `#${item.hash}` : ""}`).slice(0, 500),
              user_id: userId,
            },
            { onConflict: "user_id,kind,ref_key", ignoreDuplicates: true },
          );
      if (error) {
        console.error("bookmark failed", error.message);
        flip(on);
      }
    },
    [saved, userId],
  );

  const value = useMemo(() => ({ saved, signedIn: Boolean(userId), toggle }), [saved, userId, toggle]);
  return <BookmarkCtx.Provider value={value}>{children}</BookmarkCtx.Provider>;
}

/** 별표 버튼. BookmarkScope 안에서 쓴다. 로그인 전이면 누를 때 로그인 화면으로 보낸다. */
export function BookmarkStar({ item, size = "sm", withLabel = false }: { item: BookmarkItem; size?: "sm" | "md"; withLabel?: boolean }) {
  const c = useContext(BookmarkCtx);
  const router = useRouter();
  if (!supabaseReady || !c) return null;
  const on = c.saved?.has(keyOf(item.kind, item.refKey)) ?? false;
  const label = on ? "즐겨찾기 해제" : "즐겨찾기";
  const onClick = () => {
    if (!c.signedIn) {
      const here = `${location.pathname}${location.search}${item.hash ? `#${item.hash}` : ""}`;
      router.push(`/login?next=${encodeURIComponent(here)}`);
      return;
    }
    void c.toggle(item);
  };
  const icon = size === "md" ? "h-5 w-5" : "h-4 w-4";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={`${item.title} ${label}`}
      title={label}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full align-middle transition-colors print:hidden ${
        withLabel
          ? `border px-3 py-1 text-sm ${on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-gray-300 text-gray-600 hover:border-brand-300 hover:text-brand-700"}`
          : `ml-1.5 p-1 ${on ? "text-brand-600" : "text-gray-300 hover:text-brand-500"}`
      }`}
    >
      <svg viewBox="0 0 24 24" className={icon} aria-hidden="true" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8}>
        <path
          strokeLinejoin="round"
          d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z"
        />
      </svg>
      {withLabel && <span>{on ? "즐겨찾기됨" : "즐겨찾기"}</span>}
    </button>
  );
}

/** 판례·심판례 한 건 상세 화면용: 범위와 별표를 한 번에 */
export function SingleBookmark({ item }: { item: BookmarkItem }) {
  return (
    <BookmarkScope kind={item.kind} match={{ key: item.refKey }}>
      <BookmarkStar item={item} withLabel />
    </BookmarkScope>
  );
}
