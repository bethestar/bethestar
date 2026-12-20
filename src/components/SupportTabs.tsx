import Link from "next/link";

// 지원사업 화면 위 탭: 전체 검색(/support, 기본) | 받을 수 있는 지원사업(/support/match).
const TABS = [
  { href: "/support", key: "all", label: "전체 검색" },
  { href: "/support/match", key: "match", label: "받을 수 있는 지원사업" },
] as const;

export default function SupportTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="지원사업 보기 방식" className="mb-5 border-b border-gray-200">
      <ul className="flex gap-1">
        {TABS.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key}>
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={`-mb-px inline-block border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors sm:px-4 sm:text-base ${
                  on ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
