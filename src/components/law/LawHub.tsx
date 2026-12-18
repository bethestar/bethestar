import Link from "next/link";
import StickyChips from "@/components/StickyChips";
import { taxLaws } from "@/lib/menuData";
import { lawHubCategories, lawHubChips, LOCAL_TAX_CATEGORY, LOCAL_TAX_LAW, TAX_QUICK } from "@/lib/lawHub";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";

/**
 * 법령 첫 화면 (A안: 칩 + 목록). 맨 위 칩 줄에서 국세·지방세·기타법 분야를 고르고, 아래에 법령 이름 목록.
 * 법령 이름을 누르면 바로 본문(법)으로, 작은 글씨(시행령·시행규칙 …)를 누르면 그 본문으로 간다.
 */
export default function LawHub({ current }: { current: string }) {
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
      {/* 오른쪽: 개정 법령 시행 일정(/tax/changes)으로 가는 한 줄. 폰은 하단 탭 "법령"이 이 화면으로 온다. */}
      <div className="mt-4 flex items-center justify-between gap-3 text-[13px]">
        <p className="text-gray-500">
          {heading} {rows.length}개
        </p>
        <Link href="/tax/changes" className="shrink-0 font-medium text-brand-700 hover:underline">
          개정 법령 시행 일정 →
        </Link>
      </div>
      {/* 폰·태블릿(lg 미만): 한 줄에 하나씩 놓는 목록. PC(lg 이상): 세 칸 카드(계산기 화면과 같은 틀) */}
      <ul className="mt-1 divide-y divide-gray-100 lg:mt-3 lg:grid lg:auto-rows-fr lg:grid-cols-3 lg:gap-4 lg:divide-y-0">
        {rows.map((r) => (
          <li
            key={r.key}
            className="flex items-center gap-3 py-3 lg:items-stretch lg:rounded-xl lg:border lg:border-gray-200 lg:px-6 lg:py-6 lg:transition lg:hover:border-brand-300 lg:hover:shadow-sm"
          >
            <div className="min-w-0 flex-1 lg:flex lg:flex-col">
              <Link
                href={r.href}
                className="block text-[15px] font-semibold text-gray-900 hover:text-brand-700 lg:break-keep lg:text-[18px] lg:leading-tight"
              >
                {r.label}
              </Link>
              {r.subs.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-gray-500 lg:mt-2.5 lg:gap-x-4 lg:text-[14.5px] lg:text-gray-600">
                  {r.subs.map((s) => (
                    <Link key={s.href} href={s.href} className="hover:text-brand-700">
                      {s.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <Link href={r.href} aria-label={`${r.label} 보기`} className="shrink-0 p-1 text-gray-300 hover:text-brand-600 lg:hidden">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
