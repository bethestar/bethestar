import Link from "next/link";
import SupportHighlights from "@/components/SupportHighlights";
import HomeCommunity from "@/components/home/HomeCommunity";
import TaxCalendar from "@/components/home/TaxCalendar";

const ICON_PATHS: Record<string, string> = {
  law: "M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h6",
  scale: "M12 4v16M5 20h14M6 8h12M6 8l-3 6a3 3 0 0 0 6 0zM18 8l-3 6a3 3 0 0 0 6 0z",
  home: "M4 11l8-7 8 7v9H4zM10 20v-6h4v6",
  calc: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v4",
  form: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6M9 16h3",
  chat: "M4 5h16v11H9l-5 4z",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5",
  gift: "M4 10h16v10H4zM2 7h20v3H2zM12 7v13",
};

const SHORTCUTS = [
  { label: "세무 Q&A", href: "/community/qna", icon: "chat" },
  { label: "세법 법령", href: "/tax", icon: "law" },
  { label: "기타 법령", href: "/other-laws", icon: "scale" },
  { label: "양도세 계산기", href: "/calculator/capital-gains-calc", icon: "home" },
  { label: "세액 계산기", href: "/calculator", icon: "calc" },
  { label: "실무 서식", href: "/forms", icon: "form" },
  { label: "회계", href: "/accounting", icon: "book" },
  { label: "지원사업", href: "/support", icon: "gift" },
];

function Shortcuts() {
  return (
    <nav aria-label="바로가기" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-1 sm:grid sm:grid-cols-8 sm:gap-2">
        {SHORTCUTS.map((s) => (
          <li key={s.href} className="w-[72px] shrink-0 sm:w-auto">
            <Link href={s.href} className="group flex flex-col items-center gap-1.5 py-1 text-center">
              <span
                className={`grid h-12 w-12 place-items-center rounded-2xl transition-colors group-hover:bg-brand-50 ${
                  s.href.startsWith("/community") ? "bg-brand-50 text-brand-600" : "bg-gray-100 text-gray-700"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={ICON_PATHS[s.icon]} />
                </svg>
              </span>
              <span className="text-[12px] font-medium text-gray-800 sm:text-sm">{s.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Home() {
  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8">
        <Shortcuts />
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <HomeCommunity />
          <TaxCalendar />
        </div>
      </div>
      <SupportHighlights />
    </>
  );
}
