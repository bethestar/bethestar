import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { taxLaws } from "@/lib/menuData";
import CaseDetailView from "@/components/law/CaseDetail";

type Params = Promise<{ lawId: string; caseId: string }>;

export const metadata = { title: "판례 | 세무인" };

/** 판례 상세: /tax/[lawId]/rulings/[caseId] */
export default async function CasePage({ params }: { params: Params }) {
  const { lawId, caseId } = await params;
  const law = taxLaws.find((l) => l.id === lawId);
  if (!law || !/^\d{1,12}$/.test(caseId)) notFound();

  return (
    <div className="max-w-4xl mx-auto px-6 py-12 print:p-0">
      <nav className="flex flex-wrap items-center gap-2 text-sm text-gray-400 mb-8 print:hidden">
        <Link href="/tax" className="hover:text-brand-700">법령</Link>
        <span>/</span>
        <Link href={`/tax/${law.id}`} className="hover:text-brand-700">{law.label}</Link>
        <span>/</span>
        <Link href={`/tax/${law.id}/rulings`} className="hover:text-brand-700">예규·판례</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">판례</span>
      </nav>
      <Suspense fallback={<p className="text-gray-400">불러오는 중…</p>}>
        <CaseDetailView caseId={caseId} basePath={`/tax/${law.id}/rulings`} />
      </Suspense>
    </div>
  );
}
