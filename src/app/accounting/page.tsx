import Link from "next/link";
import { ACCOUNTING_GROUPS, KASB_STANDARD_URL, isPendingDoc } from "@/lib/accountingDocs";

export const metadata = {
  title: "회계 | 세무인",
  description: "중소기업회계기준·공익법인회계기준·공동주택 회계처리기준, 외부감사 및 회계 등에 관한 규정과 기관별 회계 규칙 원문, 계정과목·코드 사전.",
};

/** "K-IFRS"가 하이픈에서 줄바꿈되지 않게 줄바꿈 없는 하이픈(U+2011)으로 바꾼다 */
const nbHyphen = (s: string) => s.replace(/-/g, "\u2011");

export default function AccountingPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div>
        <h1 className="mb-1 text-2xl font-extrabold text-gray-900">회계</h1>
        <p className="mb-6 text-sm text-gray-500">회계기준 원문과 계정과목을 찾아보세요.</p>

        <Link
          href="/accounting/accounts"
          className="mb-8 block rounded-xl border border-gray-200 bg-white p-5 transition-colors hover:border-brand-300 hover:bg-brand-50"
        >
          <div className="text-lg font-bold text-gray-900">계정과목·코드 사전</div>
          <div className="mt-1 text-sm text-gray-500">표준재무상태표·표준손익계산서 계정과목과 코드를 이름이나 번호로 찾아요.</div>
        </Link>

        <div className="space-y-8">
          {ACCOUNTING_GROUPS.map((g) => (
            <section key={g.id}>
              <h2 className="mb-3 text-base font-bold text-gray-900">{g.label}</h2>
              {/* 폰은 한 상자 안 목록, PC(lg)는 법령 목록처럼 카드 3칸·같은 높이 */}
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white lg:grid lg:auto-rows-fr lg:grid-cols-3 lg:gap-3 lg:divide-y-0 lg:border-0 lg:bg-transparent">
                {g.docs.map((d) =>
                  isPendingDoc(d) ? (
                    <li key={d.slug} className="lg:rounded-xl lg:border lg:border-gray-200 lg:bg-white">
                      <a href={d.href} target="_blank" rel="noopener noreferrer" className="group flex h-full items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 lg:rounded-xl lg:px-5 lg:py-5">
                        <div className="min-w-0 flex-1">
                          <div className="break-keep font-semibold text-gray-500 group-hover:text-brand-700">{nbHyphen(d.short)}</div>
                          <div className="mt-0.5 break-keep text-xs text-gray-400">{d.basis} <span className="text-gray-300">·</span> 한국회계기준원에서 보기</div>
                        </div>
                        <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">검토 중</span>
                        <span aria-hidden className="shrink-0 text-gray-300 group-hover:text-brand-600">&#8599;</span>
                      </a>
                    </li>
                  ) : (
                  <li key={d.slug} className="lg:rounded-xl lg:border lg:border-gray-200 lg:bg-white">
                    <Link href={`/accounting/${d.slug}`} className="group flex h-full items-center gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 lg:rounded-xl lg:px-5 lg:py-5">
                      <div className="min-w-0 flex-1">
                        <div className="break-keep font-semibold text-gray-900 group-hover:text-brand-700">{nbHyphen(d.short)}</div>
                        <div className="mt-0.5 break-keep text-xs text-gray-500">
                          {d.who} <span className="text-gray-300">·</span> {d.basis}
                        </div>
                      </div>
                      <span aria-hidden className="shrink-0 text-gray-300 group-hover:text-brand-600">
                        &rsaquo;
                      </span>
                    </Link>
                  </li>
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>

        <p className="mt-8 text-xs leading-relaxed text-gray-400">
          원문은 국가법령정보센터에서 받아 보여 드려요. K-IFRS·일반기업회계기준은 원문 게재를 검토 중이에요.{" "}
          <a href={KASB_STANDARD_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-gray-500 underline hover:text-brand-700">
            한국회계기준원 회계기준 열람 바로가기 &#8599;
          </a>
        </p>
      </div>
    </div>
  );
}
