import HomeCommunity from "@/components/home/HomeCommunity";
import TaxCalendar from "@/components/home/TaxCalendar";
import TaxNews from "@/components/home/TaxNews";
import FirstVisitGuide from "@/components/guide/FirstVisitGuide";

// 바로가기 아이콘 줄은 폰 하단 탭바·PC 상단 메뉴와 겹쳐서 뺐다(2026-12-08). 실무 도구는 폰 하단 탭(좌우로 밀기)에 넣었다(2026-12-15).
export default function Home() {
  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8">
        <h1 className="sr-only">세무인 — 세무 실무자 커뮤니티</h1>
        {/* 처음 온 브라우저에서만 보이는 한 줄 안내 + 4단계 시연 창(2026-12-19). 닫으면 다시 안 뜬다. 다시 보기는 /guide */}
        <FirstVisitGuide />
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
