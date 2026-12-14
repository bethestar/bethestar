import Link from "next/link";
import TaxRuleText from "@/components/law/TaxRuleText";
import type { OfficeRuleRef } from "@/lib/officeRules";
import type { TaxRuleDoc } from "@/lib/taxRules";

/** "20261125" → "2026. 11. 25." */
function dateLabel(d: string | null) {
  if (!d || d.length !== 8) return "";
  return `${d.slice(0, 4)}. ${Number(d.slice(4, 6))}. ${Number(d.slice(6))}.`;
}

/**
 * 사무처리규정 탭. 한 법에 규정이 여럿이면 본문 위 안내 상자의 제목이 고르기 상자가 된다
 * (제목을 누르면 규정 목록이 펼쳐짐, 따로 버튼 줄을 두지 않는다).
 * hrefOf(slug) 는 그 규정을 여는 주소 (세법 화면과 기타법 화면의 주소 모양이 달라 밖에서 받는다).
 */
export default function OfficeRulesView({
  refs,
  doc,
  hrefOf,
}: {
  refs: OfficeRuleRef[];
  doc: TaxRuleDoc;
  hrefOf: (slug: string) => string;
}) {
  const picker =
    refs.length > 1 ? (
      // key: 다른 규정으로 옮기면 새로 그려져 목록이 닫힌다
      <details key={doc.id} className="group relative inline-block">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md font-semibold text-gray-900 hover:text-brand-700 [&::-webkit-details-marker]:hidden">
          {doc.title}
          <span className="shrink-0 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-brand-200">
            규정 {refs.length}개
          </span>
          <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-180">
            <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <ul className="absolute left-0 z-30 mt-2 w-[min(28rem,calc(100vw-4rem))] overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
          {refs.map((r) => {
            const active = r.slug === doc.id;
            return (
              <li key={r.slug}>
                <Link
                  href={hrefOf(r.slug)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm ${
                    active ? "bg-brand-50 font-semibold text-brand-800" : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <span>{r.name}</span>
                  {r.date && <span className="shrink-0 text-xs font-normal text-gray-400">{dateLabel(r.date)}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </details>
    ) : undefined;

  return <TaxRuleText doc={doc} lawPath="" titleSlot={picker} />;
}
