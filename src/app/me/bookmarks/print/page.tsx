import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getMe } from "@/lib/supabase/server";
import { getLawDocument, lawApiConfigured, type LawArticle, type LawDocument } from "@/lib/lawGoKr";
import { displayLineText } from "@/lib/lawDelegation";
import LawLineText from "@/components/law/LawLineText";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import AutoPrint from "./AutoPrint";

export const metadata = { title: "즐겨찾기 조문 인쇄 | 세무인", robots: { index: false, follow: false } };

const LINE_INDENT = ["", "pl-5", "pl-10"];

interface Row {
  id: number;
  ref_key: string;
  title: string;
  href: string;
}

type Item =
  | { row: Row; ok: true; lawName: string; effectiveAt: string; article: LawArticle }
  | { row: Row; ok: false; reason: string };

/**
 * 내 즐겨찾기에서 고른 조문을 한 화면에 모아 인쇄한다: /me/bookmarks/print?id=1&id=2
 * 조문 본문은 저장해 둔 글이 아니라 지금 법령(현행본)에서 다시 읽는다. ref_key 는 "{법령ID}:{조문 앵커}".
 */
export default async function BookmarkPrintPage({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const me = await getMe();
  const raw = (await searchParams).id;
  const ids = [...new Set((Array.isArray(raw) ? raw : raw ? [raw] : []).filter((v) => /^\d{1,18}$/.test(v)))].slice(0, 100);
  if (!me) redirect(`/login?next=${encodeURIComponent(`/me/bookmarks/print?${ids.map((i) => `id=${i}`).join("&")}`)}`);

  let rows: Row[] = [];
  if (ids.length > 0) {
    const supabase = await createClient();
    const { data, error } = await supabase!
      .from("bookmarks")
      .select("id, ref_key, title, href")
      .eq("user_id", me.id)
      .eq("kind", "article")
      .in("id", ids.map(Number));
    if (error) console.error("bookmark print load failed", error.message);
    const byId = new Map(((data ?? []) as Row[]).map((r) => [String(r.id), r]));
    rows = ids.map((i) => byId.get(i)).filter((r): r is Row => Boolean(r));
  }

  const items = await loadItems(rows);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 print:p-0">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Link href="/me/bookmarks?kind=article" className="text-sm text-gray-500 hover:text-brand-700">
          &larr; 즐겨찾기
        </Link>
        {items.length > 0 && <PrintButton fileName="즐겨찾기 조문" className="h-8" />}
      </div>
      <PrintNote source="국가법령정보센터(www.law.go.kr)" />
      <h1 className="mb-1 text-2xl font-bold text-gray-900 print:text-[15pt]">즐겨찾기 조문 {items.filter((i) => i.ok).length}개</h1>
      <p className="mb-6 text-sm text-gray-500 print:text-[9pt]">즐겨찾기할 때가 아니라 지금 시행 중인 법령 본문이에요.</p>

      {items.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500 print:hidden">
          고른 조문이 없어요.{" "}
          <Link href="/me/bookmarks?kind=article" className="text-brand-700 underline">
            즐겨찾기
          </Link>
          에서 조문 앞 칸을 체크해 주세요.
        </p>
      ) : (
        <>
          {items.map((it) =>
            it.ok ? (
              <section key={it.row.id} className="border-b border-gray-100 py-5">
                <p className="mb-1 text-xs text-gray-500">
                  {it.lawName}
                  {it.effectiveAt && ` · 시행 ${it.effectiveAt}`}
                </p>
                <h2 className="mb-2 font-semibold text-gray-900">
                  {it.article.label}
                  {it.article.title && <span className="ml-1">({it.article.title})</span>}
                </h2>
                <div className="space-y-1.5 text-[15px] leading-relaxed text-gray-700 [overflow-wrap:anywhere]">
                  {it.article.lines.map((line, i) => (
                    <LawLineText key={i} text={displayLineText(line, i)} className={`whitespace-pre-line ${LINE_INDENT[line.depth] ?? ""}`} />
                  ))}
                </div>
                {it.article.note && <p className="mt-2 text-xs text-gray-400">{it.article.note}</p>}
              </section>
            ) : (
              <section key={it.row.id} className="border-b border-gray-100 py-5">
                <h2 className="mb-1 font-semibold text-gray-900">{it.row.title}</h2>
                <p className="text-sm text-gray-500">{it.reason}</p>
              </section>
            ),
          )}
          <AutoPrint />
        </>
      )}
    </div>
  );
}

async function loadItems(rows: Row[]): Promise<Item[]> {
  if (rows.length === 0) return [];
  if (!lawApiConfigured()) return rows.map((row) => ({ row, ok: false as const, reason: "법령 정보를 불러올 수 없어요 (서버 설정)." }));
  const lawIds = [...new Set(rows.map((r) => r.ref_key.split(":")[0]))];
  const docs = new Map<string, LawDocument | Error>();
  await Promise.all(
    lawIds.map(async (id) => {
      try {
        docs.set(id, await getLawDocument(id));
      } catch (err) {
        docs.set(id, err instanceof Error ? err : new Error(String(err)));
      }
    }),
  );
  return rows.map((row): Item => {
    const [lawId, anchor] = row.ref_key.split(":");
    const doc = docs.get(lawId);
    if (!doc || doc instanceof Error) return { row, ok: false, reason: "법령 본문을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요." };
    const article = doc.items.find((i): i is LawArticle => i.kind === "article" && i.anchor === anchor);
    if (!article || article.deleted) {
      return { row, ok: false, reason: "지금 법령에서 이 조문을 찾지 못했어요. 개정으로 삭제되거나 번호가 바뀌었을 수 있어요." };
    }
    return { row, ok: true, lawName: doc.name, effectiveAt: doc.effectiveAt, article };
  });
}
