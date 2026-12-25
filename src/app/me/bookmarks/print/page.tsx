import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getMe } from "@/lib/supabase/server";
import { getCase, getLawDocument, getTribunal, NO_TRIBUNAL_NAME, lawApiConfigured, type LawArticle, type LawDocument } from "@/lib/lawGoKr";
import { displayLineText } from "@/lib/lawDelegation";
import LawLineText from "@/components/law/LawLineText";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import HwpxButton from "@/components/HwpxButton";
import OrderList from "./OrderList";

export const metadata = { title: "즐겨찾기 인쇄 | 세무인", robots: { index: false, follow: false } };

const LINE_INDENT = ["", "pl-5", "pl-10"];

interface Row {
  id: number;
  kind: string;
  ref_key: string;
  title: string;
}

type Item =
  | { row: Row; type: "article"; lawName: string; effectiveAt: string; article: LawArticle }
  | { row: Row; type: "decision"; meta: string[]; name: string; sections: [string, string][] }
  | { row: Row; type: "missing"; reason: string };

/**
 * 내 즐겨찾기에서 고른 조문·판례·심판례를 한 화면에 모아 인쇄한다: /me/bookmarks/print?id=1&id=2
 * 본문은 저장해 둔 글이 아니라 지금 자료에서 다시 읽는다.
 * ref_key: 조문 "{법령ID}:{조문 앵커}" (현행본), 판례·심판례는 국가법령정보센터 일련번호.
 * 판례·심판례는 길어서 인쇄 때 새 쪽에서 시작한다.
 * 순서는 주소의 id 순서다. 위쪽 인쇄 순서 목록(OrderList)에서 끌거나 ↑↓로 바꾸면 그 주소로 다시 그린다.
 */
export default async function BookmarkPrintPage({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const me = await getMe();
  const raw = (await searchParams).id;
  const ids = [...new Set((Array.isArray(raw) ? raw : raw ? [raw] : []).filter((v) => /^\d{1,18}$/.test(v)))].slice(0, 50);
  if (!me) redirect(`/login?next=${encodeURIComponent(`/me/bookmarks/print?${ids.map((i) => `id=${i}`).join("&")}`)}`);

  let rows: Row[] = [];
  if (ids.length > 0) {
    const supabase = await createClient();
    const { data, error } = await supabase!
      .from("bookmarks")
      .select("id, kind, ref_key, title")
      .eq("user_id", me.id)
      .in("id", ids.map(Number));
    if (error) console.error("bookmark print load failed", error.message);
    const byId = new Map(((data ?? []) as Row[]).map((r) => [String(r.id), r]));
    rows = ids.map((i) => byId.get(i)).filter((r): r is Row => Boolean(r));
  }

  const items = await loadItems(rows);
  const found = items.filter((i) => i.type !== "missing").length;
  const order = rows.map((r) => String(r.id));

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 print:p-0">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Link href="/me/bookmarks" className="text-sm text-gray-500 hover:text-brand-700">
          &larr; 즐겨찾기
        </Link>
        {found > 0 && (
          <span className="flex gap-1.5">
            <PrintButton fileName="즐겨찾기 모음" primary className="h-9" />
            <HwpxButton fileName="즐겨찾기 모음" primary className="h-9" />
          </span>
        )}
      </div>
      <PrintNote source="국가법령정보센터(www.law.go.kr)" />
      <h1 className="mb-1 text-2xl font-bold text-gray-900 print:hidden">즐겨찾기 모음 {found}건</h1>
      <p className="mb-6 text-sm text-gray-500 print:hidden">본문은 지금 시행 중인 법령을 새로 불러온 거예요. 즐겨찾기한 뒤 개정됐다면 바뀐 내용으로 나와요.</p>
      {items.length > 1 && (
        <div className="mb-6 rounded-xl border border-gray-200 print:hidden">
          <p className="border-b border-gray-100 px-4 py-2.5 text-sm font-semibold text-gray-900">
            인쇄 순서 <span className="font-normal text-gray-500">· 오른쪽 ≡를 잡고 끌어서 바꿔요</span>
          </p>
          <OrderList key={order.join(",")} items={items.map((it) => ({ id: String(it.row.id), label: orderLabel(it) }))} />
        </div>
      )}

      {items.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500 print:hidden">
          고른 항목이 없어요.{" "}
          <Link href="/me/bookmarks" className="text-brand-700 underline">
            즐겨찾기
          </Link>
          에서 앞 칸을 체크해 주세요.
        </p>
      ) : (
        <>
          {items.map((it) => {
            if (it.type === "article") {
              return (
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
                      <LawLineText key={i} text={displayLineText(line, i)} figs={line.figs} className={`whitespace-pre-line ${LINE_INDENT[line.depth] ?? ""}`} />
                    ))}
                  </div>
                  {it.article.note && <p className="mt-2 text-xs text-gray-400">{it.article.note}</p>}
                </section>
              );
            }
            if (it.type === "decision") {
              return (
                <section key={it.row.id} className="border-b border-gray-100 py-6 print:border-0 print:[&:not(:first-of-type)]:break-before-page">
                  <p className="mb-1 flex flex-wrap gap-x-2 text-xs text-gray-500">
                    {it.meta.map((m) => (
                      <span key={m}>{m}</span>
                    ))}
                  </p>
                  <h2 className="mb-5 text-lg font-bold text-gray-900">{it.name}</h2>
                  {it.sections.map(([title, text]) => (
                    <div key={title} className="mb-5">
                      <h3 className="mb-1.5 font-semibold text-gray-900">{title}</h3>
                      <div className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700">{text}</div>
                    </div>
                  ))}
                </section>
              );
            }
            return (
              <section key={it.row.id} className="border-b border-gray-100 py-5">
                <h2 className="mb-1 font-semibold text-gray-900">{it.row.title}</h2>
                <p className="text-sm text-gray-500">{it.reason}</p>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

function orderLabel(it: Item): string {
  if (it.type === "article") return `${it.lawName} ${it.article.label}${it.article.title ? `(${it.article.title})` : ""}`;
  if (it.type === "decision") return [it.meta.find((m) => /\d/.test(m) && !m.includes("선고") && !m.includes("의결")) ?? it.meta[0], it.name].filter(Boolean).join(" ");
  return `${it.row.title} (찾지 못함)`;
}

const LOAD_FAIL = "본문을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.";

async function loadItems(rows: Row[]): Promise<Item[]> {
  if (rows.length === 0) return [];
  if (!lawApiConfigured()) return rows.map((row) => ({ row, type: "missing" as const, reason: "본문을 불러올 수 없어요 (서버 설정)." }));

  // 같은 법령은 한 번만 읽는다
  const lawIds = [...new Set(rows.filter((r) => r.kind === "article").map((r) => r.ref_key.split(":")[0]))];
  const docs = new Map<string, LawDocument | null>();
  await Promise.all(
    lawIds.map(async (id) => {
      docs.set(id, await getLawDocument(id).catch(() => null));
    }),
  );

  return Promise.all(
    rows.map(async (row): Promise<Item> => {
      if (row.kind === "article") {
        const [lawId, anchor] = row.ref_key.split(":");
        const doc = docs.get(lawId);
        if (!doc) return { row, type: "missing", reason: LOAD_FAIL };
        const article = doc.items.find((i): i is LawArticle => i.kind === "article" && i.anchor === anchor);
        if (!article || article.deleted) {
          return { row, type: "missing", reason: "지금 법령에서 이 조문을 찾지 못했어요. 개정으로 삭제되거나 번호가 바뀌었을 수 있어요." };
        }
        return { row, type: "article", lawName: doc.name, effectiveAt: doc.effectiveAt, article };
      }
      if (row.kind === "case") {
        const d = await getCase(row.ref_key).catch(() => undefined);
        if (d === undefined) return { row, type: "missing", reason: LOAD_FAIL };
        if (!d) return { row, type: "missing", reason: "국가법령정보 API에서 이 판례의 본문을 제공하지 않아요." };
        return {
          row,
          type: "decision",
          meta: [d.court, d.date && `${d.date} 선고`, d.caseNo, d.verdictType].filter(Boolean),
          name: d.name || d.caseNo,
          sections: (
            [
              ["판시사항", d.holdings],
              ["판결요지", d.summary],
              ["참조조문", d.refArticles],
              ["참조판례", d.refCases],
              ["전문", d.body],
            ] as [string, string][]
          ).filter(([, t]) => t),
        };
      }
      if (row.kind === "tribunal") {
        const d = await getTribunal(row.ref_key).catch(() => undefined);
        if (d === undefined) return { row, type: "missing", reason: LOAD_FAIL };
        if (!d) return { row, type: "missing", reason: "국가법령정보 API에서 이 결정의 본문을 받지 못했어요." };
        return {
          row,
          type: "decision",
          meta: ["조세심판원", d.claimNo, d.decidedAt && `${d.decidedAt} 의결`, d.taxItem, d.kind].filter(Boolean),
          name: d.name || NO_TRIBUNAL_NAME,
          sections: (
            [
              ["재결요지", d.summary],
              ["주문", d.order],
              ["청구취지", d.claim],
              ["이유", d.reason],
              ["관련법령", d.relatedLaws],
              ["참조결정", d.refDecisions],
            ] as [string, string][]
          ).filter(([, t]) => t),
        };
      }
      return { row, type: "missing", reason: "인쇄할 수 없는 항목이에요." };
    }),
  );
}
