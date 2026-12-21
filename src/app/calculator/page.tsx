import Link from "next/link";
import { comingSoonCalculators, readyCalculators } from "@/lib/menuData";

/** 계산기 목록. 간편·전문가용 구분 없이 실제로 계산되는 계산기를 한 목록으로 보이고(폰 메뉴와 같은 목록), 끝에 준비 중 계산기를 누를 수 없는 카드로 알린다. */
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
        {comingSoonCalculators.map((calc) => (
          <div key={calc.id} className="rounded-xl border border-dashed border-gray-200 p-6" aria-label={`${calc.label} (준비 중)`}>
            <div className="mb-2 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-50 text-gray-400">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="font-semibold text-gray-500">{calc.label}</div>
              <span className="ml-auto shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-500">준비 중</span>
            </div>
            <p className="text-sm text-gray-400">{calc.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
