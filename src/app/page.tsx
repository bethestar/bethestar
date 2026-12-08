import Link from "next/link";
import SupportHighlights from "@/components/SupportHighlights";
import QuickSearch from "@/components/home/QuickSearch";
import HomeTabs from "@/components/home/HomeTabs";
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
  { label: "세법 법령", href: "/tax", icon: "law" },
  { label: "기타 법령", href: "/other-laws", icon: "scale" },
  { label: "양도세 계산기", href: "/calculator/capital-gains-calc", icon: "home" },
  { label: "세액 계산기", href: "/calculator", icon: "calc" },
  { label: "실무 서식", href: "/forms", icon: "form" },
  { label: "커뮤니티", href: "/community", icon: "chat" },
  { label: "회계", href: "/accounting", icon: "book" },
  { label: "지원사업", href: "/support", icon: "gift" },
];

function Hero() {
  return (
    <section className="flex flex-col justify-center rounded-2xl bg-brand-50 p-7 sm:p-8">
      <h1 className="mb-3 text-[28px] font-extrabold leading-tight tracking-tight text-gray-900 sm:text-[34px] text-balance">
        세무 실무의 모든 것,
        <br />
        세무인에서.
      </h1>
      <p className="mb-6 text-[15px] leading-relaxed text-gray-600 sm:text-base">
        법령 조회부터 세액 계산, 실무 서식, 동료 커뮤니티까지.
        <br className="hidden sm:block" />
        세무사·세무사무소 직원·경리 실무자를 위한 한 곳.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/tax"
          className="inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-white hover:bg-black transition-colors"
        >
          법령 조회
        </Link>
        <Link
          href="/calculator/capital-gains-calc"
          className="inline-flex h-11 items-center rounded-xl border border-brand-200 bg-white px-5 font-semibold text-gray-900 hover:border-brand-400 transition-colors"
        >
          양도세 계산기
        </Link>
      </div>
    </section>
  );
}

function Shortcuts() {
  return (
    <nav
      aria-label="바로가기"
      className="grid grid-cols-4 content-center gap-x-2 gap-y-5 rounded-2xl border border-gray-200 bg-white p-6"
    >
      {SHORTCUTS.map((s) => (
        <Link key={s.href} href={s.href} className="group flex flex-col items-center gap-2 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gray-100 text-brand-600 transition-colors group-hover:bg-brand-50">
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
          <span className="text-[13px] font-medium text-gray-800 sm:text-sm">{s.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export default function Home() {
  return (
    <>
      {/* 검색창: 상단 메뉴 바로 아래에 붙어 스크롤해도 그 자리에 남는다 (메뉴 높이: 휴대폰 65px, PC 113px) */}
      <div className="sticky top-[65px] z-30 bg-white/95 backdrop-blur lg:top-[113px]">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-4">
          <QuickSearch />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-3 sm:px-6 sm:pt-4">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Hero />
          <Shortcuts />
          <HomeTabs />
          <TaxCalendar />
        </div>
      </div>
      <SupportHighlights />
    </>
  );
}
