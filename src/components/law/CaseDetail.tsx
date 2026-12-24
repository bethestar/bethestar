import { connection } from "next/server";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import HwpxButton from "@/components/HwpxButton";
import { SingleBookmark } from "@/components/bookmark/Bookmarks";
import { casePublicUrl, getCase, lawApiConfigured } from "@/lib/lawGoKr";
import { normalizeCaseNo } from "@/lib/communityRefs";
import { QnaBox, QnaChip } from "./ArticleQna";
import CaseHistory from "./CaseHistory";

/** 판례 상세 본문 (예규·판례 탭, 검색 결과에서 함께 쓴다). */
export default async function CaseDetailView({ caseId, basePath = "/search/case" }: { caseId: string; basePath?: string }) {
  await connection();
  if (!lawApiConfigured()) {
    return <p className="text-gray-500">국가법령정보 API(LAW_GO_KR_OC)가 설정되지 않았어요.</p>;
  }
  let detail;
  try {
    detail = await getCase(caseId);
  } catch (err) {
    return <ExternalOnly caseId={caseId} reason={err instanceof Error ? err.message : String(err)} />;
  }
  if (!detail) {
    return <ExternalOnly caseId={caseId} reason="이 판례는 국가법령정보 API에서 본문을 제공하지 않아요 (국세법령정보시스템 출처 등)." />;
  }

  const sections: [string, string][] = [
    ["판시사항", detail.holdings],
    ["판결요지", detail.summary],
    ["참조조문", detail.refArticles],
    ["참조판례", detail.refCases],
    ["전문", detail.body],
  ];

  // 세무·회계 Q&A 칩: 글에 적힌 사건번호(case:2015두12345)로 센다
  const caseKey = normalizeCaseNo(detail.caseNo ?? "");
  const qna = caseKey
    ? { scope: "case", anchor: caseKey, noun: "판례", askHref: `/community/qna/write?ask=case:${encodeURIComponent(caseKey)}`, domId: "case" }
    : undefined;

  return (
    <article>
      <PrintNote source="국가법령정보센터(www.law.go.kr)" />
      {/* 폰: 법원·선고일 줄 → 제목 → 단추 줄. PC(sm 이상): 단추를 법원·선고일 줄 오른쪽 끝에 붙여 한 줄을 줄인다 (제목 폭은 그대로). */}
      <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-4">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-gray-500">
          <span className="font-medium text-gray-700">{detail.court}</span>
          <span>{detail.date} 선고</span>
          <span>{detail.caseNo}</span>
          {detail.verdictType && <span>{detail.verdictType}</span>}
        </div>
        <h1 className="mb-3 text-2xl font-bold text-gray-900 sm:col-span-2 sm:row-start-2 sm:mb-8">{detail.name}</h1>
        <div className="mb-8 flex flex-wrap items-center gap-2 print:hidden sm:col-start-2 sm:row-start-1 sm:mb-2 sm:justify-end">
          <SingleBookmark
            item={{
              kind: "case",
              refKey: caseId,
              title: detail.name || detail.caseNo,
              sub: [detail.court, detail.date && `${detail.date} 선고`, detail.caseNo].filter(Boolean).join(" · "),
              href: `/search/case/${caseId}`,
            }}
          />
          <PrintButton fileName={[detail.court, detail.caseNo].filter(Boolean).join(" ") || "판례"} className="h-8" />
          <HwpxButton fileName={[detail.court, detail.caseNo].filter(Boolean).join(" ") || "판례"} className="h-8" />
          {qna && <QnaChip {...qna} size="md" />}
        </div>
      </div>
      {qna && <QnaBox {...qna} />}
      {/* 심급 줄은 조회가 여러 번이라 본문을 기다리게 하지 않는다 (안에서 Suspense 로 따로 채운다) */}
      <CaseHistory detail={detail} basePath={basePath} />
      {sections
        .filter(([, text]) => text)
        .map(([title, text]) => (
          <section key={title} className="mb-8">
            <h2 className="mb-2 text-lg font-semibold text-gray-900">{title}</h2>
            {/* 빈칸 없이 긴 글자(계좌·번호·선 문자)가 폰에서 화면 밖으로 밀리지 않게 어디서든 줄을 바꾼다 (619287 전문, 폭 360 에서 99px 넘침) */}
            <div className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 [overflow-wrap:anywhere]">{text}</div>
          </section>
        ))}
      <a href={detail.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-700 hover:underline print:hidden">
        국가법령정보센터에서 보기 &rarr;
      </a>
    </article>
  );
}

function ExternalOnly({ caseId, reason }: { caseId: string; reason: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-8">
      <p className="mb-4 text-gray-600">{reason}</p>
      <a
        href={casePublicUrl(caseId)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
      >
        국가법령정보센터에서 열기 &rarr;
      </a>
    </div>
  );
}
