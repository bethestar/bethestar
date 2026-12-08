import SupportHighlights from "@/components/SupportHighlights";
import HomeCommunity from "@/components/home/HomeCommunity";
import TaxCalendar from "@/components/home/TaxCalendar";

// 바로가기 아이콘 줄은 폰 하단 탭바·PC 상단 메뉴와 겹쳐서 뺐다(2026-12-08).
export default function Home() {
  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8">
        <h1 className="sr-only">세무인 — 세무 실무자 커뮤니티</h1>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <HomeCommunity />
          <TaxCalendar />
        </div>
      </div>
      <SupportHighlights />
    </>
  );
}
