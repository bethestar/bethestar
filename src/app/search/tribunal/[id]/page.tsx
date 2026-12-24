import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import HwpxButton from "@/components/HwpxButton";
import { SingleBookmark } from "@/components/bookmark/Bookmarks";
import { getTribunal, NO_TRIBUNAL_NAME, lawApiConfigured } from "@/lib/lawGoKr";
import { normalizeCaseNo } from "@/lib/communityRefs";
import { QnaBox, QnaChip } from "@/components/law/ArticleQna";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export const metadata = { title: "조세심판원 결정 | 세무인", robots: { index: false, follow: false } };

/** 조세심판원 재결례 상세: /search/tribunal/[id] (국가법령정보센터 API target=ttSpecialDecc) */
export default async function TribunalPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  // 본문 API 에는 청구번호가 비어 온다(2026-12-10 실호출 확인). 목록에서 받은 청구번호를 주소로 넘겨 보여 준다.
  const noRaw = (await searchParams).no;
  const no = typeof noRaw === "string" && /^[가-힣0-9 \-]{2,30}$/.test(noRaw) ? noRaw : "";
  if (!/^\d{1,12}$/.test(id)) notFound();
  return (
    <div className="mx-auto max-w-4xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8 print:p-0">
      <nav className="flex flex-wrap items-center gap-2 text-sm text-gray-400 mb-8 print:hidden">
        <Link href="/search" className="hover:text-brand-700">검색</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">조세심판원 결정</span>
      </nav>
      <Suspense fallback={<p className="text-gray-400">불러오는 중…</p>}>
        <TribunalView id={id} claimNo={no} />
      </Suspense>
    </div>
  );
}

async function TribunalView({ id, claimNo }: { id: string; claimNo: string }) {
  await connection();
  if (!lawApiConfigured()) return <p className="text-gray-500">국가법령정보 API(LAW_GO_KR_OC)가 설정되지 않았어요.</p>;
  let d;
  try {
    d = await getTribunal(id);
  } catch (err) {
    return <p className="text-gray-500">{err instanceof Error ? err.message : String(err)}</p>;
  }
  if (!d) return <p className="text-gray-500">이 결정의 본문을 국가법령정보 API에서 받지 못했어요.</p>;

  const sections: [string, string][] = [
    ["재결요지", d.summary],
    ["주문", d.order],
    ["청구취지", d.claim],
    ["이유", d.reason],
    ["관련법령", d.relatedLaws],
    ["참조결정", d.refDecisions],
  ];
  // 세무·회계 Q&A 칩: 글에 적힌 청구번호(case:조심2026서2935)로 센다. 청구번호를 모르면(주소에 ?no= 없음) 칩을 그리지 않는다.
  const caseKey = normalizeCaseNo(d.claimNo || claimNo);
  const qna = caseKey
    ? { scope: "case", anchor: caseKey, noun: "결정", askHref: `/community/qna/write?ask=case:${encodeURIComponent(caseKey)}`, domId: "tribunal" }
    : undefined;
  return (
    <article>
      <PrintNote source="국가법령정보센터(www.law.go.kr)" />
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-gray-500">
        <span className="font-medium text-gray-700">조세심판원</span>
        {(d.claimNo || claimNo) && <span>{d.claimNo || claimNo}</span>}
        {d.decidedAt && <span>{d.decidedAt} 의결</span>}
        {d.taxItem && <span>{d.taxItem}</span>}
        {d.kind && <span>{d.kind}</span>}
        {d.agency && <span>처분청 {d.agency}</span>}
      </div>
      <h1 className="mb-3 text-2xl font-bold text-gray-900">{d.name || NO_TRIBUNAL_NAME}</h1>
      <div className="mb-8 flex flex-wrap items-center gap-2 print:hidden">
        <SingleBookmark
          item={{
            kind: "tribunal",
            refKey: id,
            title: d.name || d.claimNo || claimNo,
            sub: ["조세심판원", d.claimNo || claimNo, d.decidedAt && `${d.decidedAt} 의결`].filter(Boolean).join(" · "),
            href: `/search/tribunal/${id}${d.claimNo || claimNo ? `?no=${encodeURIComponent(d.claimNo || claimNo)}` : ""}`,
          }}
        />
        <PrintButton fileName={`조세심판원 ${d.claimNo || claimNo || "결정"}`} className="h-8" />
        <HwpxButton fileName={`조세심판원 ${d.claimNo || claimNo || "결정"}`} className="h-8" />
        {qna && <QnaChip {...qna} size="md" />}
      </div>
      {qna && <QnaBox {...qna} />}
      {sections
        .filter(([, text]) => text)
        .map(([title, text]) => (
          <section key={title} className="mb-8">
            <h2 className="mb-2 text-lg font-semibold text-gray-900">{title}</h2>
            <div className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700">{text}</div>
          </section>
        ))}
    </article>
  );
}
