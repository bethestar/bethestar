import HomeCommunity from "@/components/home/HomeCommunity";
import TaxCalendar from "@/components/home/TaxCalendar";
import TaxNews from "@/components/home/TaxNews";
import HomeTools from "@/components/home/HomeTools";

// 바로가기 아이콘 줄은 폰 하단 탭바·PC 상단 메뉴와 겹쳐서 뺐다(2026-12-08). 실무 도구만 폰에서 글자 줄로 다시 둔다(2026-12-15).
export default function Home() {
  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8">
        <h1 className="sr-only">세무인 — 세무 실무자 커뮤니티</h1>
        <HomeTools />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <HomeCommunity />
          <TaxCalendar />
        </div>
        {/* 정부지원사업 목록은 세무 실무자에게 덜 쓸모 있어 세무 소식으로 바꿨다(2026-12-10). 지원사업은 메뉴(/support)에 그대로 있다. */}
        <div className="mt-5">
          <TaxNews />
        </div>
      </div>
    </>
  );
}
