import Link from "next/link";
import StickyChips from "@/components/StickyChips";
import { taxLaws } from "@/lib/menuData";
import { lawHubCategories, lawHubChips, LOCAL_TAX_CATEGORY, LOCAL_TAX_LAW, TAX_QUICK } from "@/lib/lawHub";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";

/**
 * 법령 첫 화면 (A안: 칩 + 목록). 맨 위 칩 줄에서 국세·지방세·기타법 분야를 고르고, 아래에 법령 이름 목록.
 * 법령 이름을 누르면 바로 본문(법)으로, 작은 글씨(시행령·시행규칙 …)를 누르면 그 본문으로 간다.
 */
export default function LawHub({ current, view = "list" }: { current: string; view?: "list" | "a" | "b" }) {
  const category = lawHubCategories.find((c) => c.id === current);
  const taxRow = (l: (typeof taxLaws)[number]) => ({
    key: l.id,
    label: l.label,
    href: `/tax/${l.id}/law`,
    subs: TAX_QUICK.map((s) => ({
      label: l.id === LOCAL_TAX_LAW && s.id === "general-rules" ? "운영예규" : s.label,
      href: `/tax/${l.id}/${s.id}`,
    })),
  });
  const rows =
    current === "tax"
      ? taxLaws.filter((l) => l.id !== LOCAL_TAX_LAW).map(taxRow)
      : [
          // 지방세 칩: 지방세법(통칙·판례까지 있는 세목 화면)을 맨 앞에
          ...(current === LOCAL_TAX_CATEGORY ? taxLaws.filter((l) => l.id === LOCAL_TAX_LAW).map(taxRow) : []),
          ...(category?.laws ?? []).map((l) => {
            const base = `/other-laws/${category!.id}/${l.id}`;
            const docs = OTHER_LAW_DOCS[l.id] ?? [];
            return {
              key: l.id,
              label: l.label,
              href: base,
              subs: docs.length > 1 ? docs.map((d) => ({ label: d.label, href: d.key === "law" ? base : `${base}?tab=${d.key}` })) : [],
            };
          }),
        ];
  const heading = current === "tax" ? "국세" : category?.label;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <StickyChips label="법령 분야" chips={lawHubChips(current)} />
      <h1 className="sr-only">법령 · {heading}</h1>
      <p className="mt-4 text-[13px] text-gray-500">
        {heading} {rows.length}개
      </p>
      {view === "a" ? (
        // 카드 A안: PC 3칸·태블릿 2칸·폰 1칸. 법 이름 + 바로가기 글자만, 바로가기는 카드 아래쪽에 맞춤
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-col rounded-xl border border-gray-200 px-4 py-3.5 transition hover:border-brand-300 hover:shadow-sm">
              <Link href={r.href} className="text-[15px] font-semibold leading-snug text-gray-900 hover:text-brand-700">
                {r.label}
              </Link>
              {r.subs.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2 text-[13px] text-gray-500">
                  {r.subs.map((s) => (
                    <Link key={s.href} href={s.href} className="hover:text-brand-700">
                      {s.label}
                    </Link>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : view === "b" ? (
        // 카드 B안: PC 4칸·폰 2칸. 이름은 두 줄 높이로 고정(넘치면 …), 바로가기는 작은 칩
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-col rounded-xl border border-gray-200 p-3 transition hover:border-brand-300 hover:shadow-sm sm:p-3.5">
              <Link
                href={r.href}
                title={r.label}
                className="line-clamp-2 min-h-[2.6em] text-[14px] font-semibold leading-[1.3] text-gray-900 hover:text-brand-700 sm:text-[15px]"
              >
                {r.label}
              </Link>
              {r.subs.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-1 pt-2">
                  {r.subs.map((s) => (
                    <Link
                      key={s.href}
                      href={s.href}
                      className="rounded-md bg-gray-50 px-1.5 py-0.5 text-[12px] text-gray-600 hover:bg-brand-50 hover:text-brand-700"
                    >
                      {s.label}
                    </Link>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mt-1 divide-y divide-gray-100">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <Link href={r.href} className="block text-[15px] font-semibold text-gray-900 hover:text-brand-700">
                  {r.label}
                </Link>
                {r.subs.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-gray-500">
                    {r.subs.map((s) => (
                      <Link key={s.href} href={s.href} className="hover:text-brand-700">
                        {s.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <Link href={r.href} aria-label={`${r.label} 보기`} className="shrink-0 p-1 text-gray-300 hover:text-brand-600">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
