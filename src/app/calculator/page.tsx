import Link from "next/link";
import { comingSoonCalculators } from "@/lib/menuData";
import { CALC_TOOL_GROUPS } from "@/lib/calcTools";

/**
 * 계산기·도구 목록(2026-12-22 계산기와 실무 도구를 합침). 묶음(세금 계산·판정·평가·환산·급여·4대보험·경리 업무)를
 * PC 메뉴·폰 서랍과 같은 순서로 보이고, 세금 계산 끝에 준비 중 계산기가 있으면 누를 수 없는 카드로 알린다.
 */
export default function CalculatorPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <h1 className="text-3xl font-bold text-gray-900">계산기·도구</h1>
      {CALC_TOOL_GROUPS.map((g) => (
        <section key={g.id} className="mt-8 first-of-type:mt-6" aria-labelledby={`grp-${g.id}`}>
          <h2 id={`grp-${g.id}`} className="mb-3 text-sm font-bold text-gray-500">
            {g.title}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((it) => (
              <Link
                key={it.href}
                href={it.href}
                className="group rounded-xl border border-gray-200 p-5 transition-all hover:border-brand-300 hover:shadow-lg"
              >
                <div className="font-semibold text-gray-900 group-hover:text-brand-700">{it.label}</div>
                <p className="mt-1 text-sm text-gray-400">{it.desc}</p>
              </Link>
            ))}
            {g.id === "tax" &&
              comingSoonCalculators.map((calc) => (
                <div key={calc.id} className="rounded-xl border border-dashed border-gray-200 p-5" aria-label={`${calc.label} (준비 중)`}>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-500">{calc.label}</span>
                    <span className="ml-auto shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-500">준비 중</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-400">{calc.description}</p>
                </div>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
