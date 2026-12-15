import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import CaseDetailView from "@/components/law/CaseDetail";

type Params = Promise<{ caseId: string }>;

export const metadata = { title: "판례 | 세무인", robots: { index: false, follow: false } };

/** 검색 결과에서 연 판례 상세: /search/case/[caseId] */
export default async function SearchCasePage({ params }: { params: Params }) {
  const { caseId } = await params;
  if (!/^\d{1,12}$/.test(caseId)) notFound();
  return (
    <div className="mx-auto max-w-4xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8 print:p-0">
      <nav className="flex flex-wrap items-center gap-2 text-sm text-gray-400 mb-8 print:hidden">
        <Link href="/search" className="hover:text-brand-700">검색</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">판례</span>
      </nav>
      <Suspense fallback={<p className="text-gray-400">불러오는 중…</p>}>
        <CaseDetailView caseId={caseId} />
      </Suspense>
    </div>
  );
}
