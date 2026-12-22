import Link from "next/link";
import { readyCalculators } from "@/lib/menuData";

/** 계산기 목록. 간편·전문가용 구분 없이 실제로 계산되는 계산기만 한 목록으로 보인다(폰 메뉴와 같은 목록). */
export default function CalculatorPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <h1 className="mb-6 text-3xl font-bold text-gray-900 sm:mb-8">계산기</h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {readyCalculators.map((calc) => (
          <Link
            key={calc.id}
            href={`/calculator/${calc.id}`}
            className="group rounded-xl border border-gray-200 p-6 transition-all hover:border-brand-300 hover:shadow-lg"
          >
            <div className="mb-2 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700 group-hover:bg-brand-100">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
              </div>
              <div className="font-semibold text-gray-900 group-hover:text-brand-700">{calc.label}</div>
            </div>
            <p className="text-sm text-gray-400">{calc.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
