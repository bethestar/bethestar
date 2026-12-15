import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getMe } from "@/lib/supabase/server";
import { removeBookmark, removeMemo } from "./actions";

export const metadata = { title: "즐겨찾기 | 세무인" };

const TABS = [
  { id: "", label: "전체" },
  { id: "article", label: "법령 조문" },
  { id: "case", label: "판례" },
  { id: "tribunal", label: "심판례" },
  { id: "memo", label: "메모" },
] as const;
const KIND_LABEL: Record<string, string> = { article: "조문", case: "판례", tribunal: "심판례" };

interface Row {
  id: number;
  kind: string;
  title: string;
  sub: string;
  href: string;
  created_at: string;
}

interface MemoRow {
  id: number;
  title: string;
  body: string;
  href: string;
  updated_at: string;
}

export default async function BookmarksPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const me = await getMe();
  if (!me) redirect("/login?next=/me/bookmarks");
  const { kind: kindRaw } = await searchParams;
  const kind = TABS.some((t) => t.id && t.id === kindRaw) ? kindRaw! : "";

  const supabase = await createClient();
  if (kind === "memo") return <MemoList userId={me.id} supabase={supabase!} />;
  let q = supabase!.from("bookmarks").select("id, kind, title, sub, href, created_at").eq("user_id", me.id);
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(500);
  if (error) console.error("bookmarks load failed", error.message);
  const rows = (data ?? []) as Row[];
  
  return (
    <Shell>
      <Header kind={kind} />
      {error ? (
        <p className="py-16 text-center text-sm text-gray-500">즐겨찾기를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
      ) : rows.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">아직 즐겨찾기한 항목이 없어요.</p>
      ) : (
        <ol className="mt-1">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-2 border-b border-gray-100 last:border-0">
              <span className="flex w-5 shrink-0 justify-center pt-[15px]">
                {/* 아래 인쇄 form(id=bm-print)에 속한다 (줄마다 있는 삭제 form 과 겹치지 않게 form 속성으로 연결) */}
                <input
                  type="checkbox"
                  name="id"
                  value={r.id}
                  form="bm-print"
                  aria-label={`${r.title} 인쇄할 항목으로 고르기`}
                  className="h-4 w-4 cursor-pointer accent-brand-600"
                />
              </span>
              <Link href={r.href} className="min-w-0 flex-1 py-3 hover:text-brand-700">
                <span className="mr-2 inline-block rounded bg-gray-100 px-1.5 py-0.5 align-middle text-[11px] font-medium text-gray-600">
                  {KIND_LABEL[r.kind] ?? r.kind}
                </span>
                <span className="align-middle text-[15px] text-gray-900">{r.title}</span>
                {r.sub && <span className="mt-0.5 block truncate text-xs text-gray-400">{r.sub}</span>}
              </Link>
              <form action={removeBookmark} className="py-2.5">
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className="rounded-md px-2 py-1 text-xs text-gray-400 hover:bg-gray-50 hover:text-gray-700" aria-label={`${r.title} 즐겨찾기 해제`}>
                  삭제
                </button>
              </form>
            </li>
          ))}
        </ol>
      )}
      {!error && rows.length > 0 && (
        <form
          id="bm-print"
          action="/me/bookmarks/print"
          method="get"
          className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] mt-4 flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-2.5 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.3)] lg:bottom-6"
        >
          <span className="text-xs text-gray-500">앞 칸을 체크해 조문·판례·심판례를 한 번에 인쇄하거나 PDF로 저장해요.</span>
          <button type="submit" className="shrink-0 rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            선택한 항목 인쇄·PDF
          </button>
        </form>
      )}
    </Shell>
  );
}

const tabClass = (on: boolean) =>
  `flex-1 border-b-2 py-2.5 text-center text-sm font-semibold ${on ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500"}`;

function Header({ kind }: { kind: string }) {
  return (
    <>
      <h1 className="text-2xl font-extrabold text-gray-900">즐겨찾기</h1>
      <p className="mt-1 text-sm text-gray-500">
        {kind === "memo"
          ? "조문 제목 옆 연필을 눌러 남긴 메모가 여기에 모여요. 나만 볼 수 있어요."
          : "조문 제목 옆이나 판례·심판례 제목 아래의 ☆를 누르면 여기에 모여요. 나만 볼 수 있어요."}
      </p>
      <div className="mt-4 flex border-b border-gray-200">
        {TABS.map((t) => (
          <Link key={t.id} href={t.id ? `/me/bookmarks?kind=${t.id}` : "/me/bookmarks"} className={tabClass(kind === t.id)}>
            {t.label}
          </Link>
        ))}
      </div>
    </>
  );
}

/** 메모 탭: 조문 메모(0016_article_memos)를 최근 고친 순으로 */
async function MemoList({ userId, supabase }: { userId: string; supabase: NonNullable<Awaited<ReturnType<typeof createClient>>> }) {
  const { data, error } = await supabase
    .from("article_memos")
    .select("id, title, body, href, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) console.error("memos load failed", error.message);
  const rows = (data ?? []) as MemoRow[];
  return (
    <Shell>
      <Header kind="memo" />
      {error ? (
        <p className="py-16 text-center text-sm text-gray-500">메모를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
      ) : rows.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">아직 남긴 메모가 없어요. 법령 화면에서 조문 제목 옆 연필을 눌러 보세요.</p>
      ) : (
        <ol className="mt-1">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-2 border-b border-gray-100 last:border-0">
              <Link href={r.href} className="min-w-0 flex-1 py-3 hover:text-brand-700">
                <span className="block text-[15px] text-gray-900">{r.title}</span>
                <span className="mt-1 line-clamp-3 block whitespace-pre-line text-sm leading-relaxed text-stone-600">{r.body}</span>
                <span className="mt-1 block text-xs text-gray-400">{r.updated_at.slice(0, 10).replaceAll("-", ".")}</span>
              </Link>
              <form action={removeMemo} className="py-2.5">
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className="rounded-md px-2 py-1 text-xs text-gray-400 hover:bg-gray-50 hover:text-gray-700" aria-label={`${r.title} 메모 삭제`}>
                  삭제
                </button>
              </form>
            </li>
          ))}
        </ol>
      )}
    </Shell>
  );
}

/** 다른 내 정보 화면과 같은 바깥 틀 (헤더 폭에 맞춘 왼쪽 정렬) */
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">{children}</div>
    </div>
  );
}
