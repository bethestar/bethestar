import Link from "next/link";

/**
 * 법령 본문 화면 위쪽 (세법·기타법 공통): 작은 경로 → 법령 이름 → 본문 고르는 칩.
 * 칩은 커뮤니티·법령 첫 화면과 같은 모양이다. (아래 조문 위치 줄이 따라오므로 칩 줄은 고정하지 않는다.)
 */
export default function LawPageHeader({
  crumbs,
  title,
  sub,
  chips,
}: {
  crumbs: { href: string; label: string }[];
  title: string;
  /** 제목 옆 주황 글씨 (시행령 등) */
  sub?: string;
  chips: { href: string; label: string; active: boolean }[];
}) {
  return (
    <div className="mb-6">
      <nav aria-label="경로" className="flex flex-wrap items-center gap-1.5 text-[13px] text-gray-400">
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">›</span>}
            <Link href={c.href} className="hover:text-brand-700">
              {c.label}
            </Link>
          </span>
        ))}
      </nav>
      <h1 className="mt-1.5 text-2xl font-bold text-gray-900 sm:text-3xl">
        {title}
        {sub && <span className="text-brand-700"> {sub}</span>}
      </h1>
      {chips.length > 0 && (
        <ul className="-mx-4 mt-4 flex gap-2 overflow-x-auto whitespace-nowrap px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          {chips.map((c) => (
            <li key={c.href} className="shrink-0">
              <Link
                href={c.href}
                aria-current={c.active ? "page" : undefined}
                className={`inline-flex h-8 items-center rounded-full border px-3 text-[13px] transition-colors ${
                  c.active
                    ? "border-brand-500 bg-brand-50 font-semibold text-brand-700"
                    : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                }`}
              >
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
