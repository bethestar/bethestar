import Link from "next/link";
import { taxLaws } from "@/lib/menuData";

export const metadata = {
  title: "양식 | 세무인",
  description: "세법별 별지 서식 다운로드 - PDF, HWP",
};

export default function FormsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">실무 양식</h1>
        <p className="text-gray-500 text-lg">
          세법별 법·시행령·시행규칙의 별지 서식을 국가법령정보센터 원문 파일(PDF·HWP)로 받을 수 있어요.
        </p>
      </div>

      <Link
        href="/forms/labor-contract"
        className="mb-8 flex items-center gap-4 rounded-2xl border border-brand-200 bg-brand-50/60 p-5 transition hover:border-brand-400 hover:shadow-md"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h4M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM15.5 14.5l2 2 3-3.5" />
          </svg>
        </div>
        <div className="min-w-0">
          <div className="font-semibold text-gray-900">근로계약서 작성기</div>
          <div className="mt-0.5 text-sm text-gray-500">칸만 채우면 법정 명시사항이 다 들어간 계약서 · 최저임금·휴게 점검 · 인쇄·한글 저장</div>
        </div>
        <span className="ml-auto shrink-0 text-sm font-medium text-brand-700">작성하기 →</span>
      </Link>

      <div className="mb-8 flex gap-3">
        {["PDF", "HWP"].map((format) => (
          <span
            key={format}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium"
          >
            {format}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {taxLaws.map((law) => (
          <Link
            key={law.id}
            href={`/forms/${law.id}`}
            className="p-6 rounded-xl border border-gray-200 hover:border-brand-300 hover:shadow-lg transition-all group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center group-hover:bg-brand-50">
                <svg className="w-6 h-6 text-gray-400 group-hover:text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div>
                <div className="font-semibold text-gray-900 group-hover:text-brand-700">
                  {law.label}
                </div>
                <div className="text-xs text-gray-400 mt-1">PDF · HWP</div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
