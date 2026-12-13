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
 * 사무처리규정 탭: 한 법에 규정이 여럿이면 위에 규정 고르는 줄(폰은 옆으로 밀어 보는 한 줄), 아래에 고른 규정 본문.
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
  return (
    <>
      {refs.length > 1 && (
        <nav aria-label="사무처리규정 고르기" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {refs.map((r) => {
            const active = r.slug === doc.id;
            return (
              <Link
                key={r.slug}
                href={hrefOf(r.slug)}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 whitespace-nowrap rounded-lg border px-3 py-2 text-sm transition-colors ${
                  active ? "border-brand-500 bg-brand-50 font-semibold text-brand-800" : "border-gray-200 text-gray-600 hover:border-brand-300 hover:text-brand-700"
                }`}
              >
                {r.name}
                {r.date && <span className="ml-1.5 text-xs font-normal text-gray-400">{dateLabel(r.date)}</span>}
              </Link>
            );
          })}
        </nav>
      )}
      <TaxRuleText doc={doc} lawPath="" />
    </>
  );
}
