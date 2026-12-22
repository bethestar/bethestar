import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist_Mono } from "next/font/google";
// 본문 글꼴: Pretendard (SIL Open Font License), 사이트에서 직접 제공
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import BottomTabBar from "@/components/BottomTabBar";
import ScrollTopButton from "@/components/ScrollTopButton";
import UrlNoticeToast from "@/components/notice/UrlNoticeToast";
import IdleLogout from "@/components/auth/IdleLogout";
import SiteAnalytics from "@/components/SiteAnalytics";
import { SITE_ORIGIN, siteIndexable } from "@/lib/siteIndexing";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "세무인 | 세무 전문가를 위한 통합 플랫폼",
  description:
    "세법, 회계, 계산기, 양식, 커뮤니티까지 — 세무 실무에 필요한 모든 것을 한 곳에서.",
  // 검색에 올릴 대표 주소. 화면마다 <link rel="canonical"> 이 대표 주소의 그 화면 경로로 나간다
  // ("./" 는 지금 화면의 경로, ? 뒤는 뺀다). bethestar.vercel.app 으로 열어도 대표 주소를 가리킨다.
  // ? 값으로 내용이 달라지는 화면(기타법 탭)은 그 화면에서 따로 정한다.
  metadataBase: new URL(SITE_ORIGIN),
  alternates: { canonical: "./" },
  // 카톡·밴드 공유 미리보기. 제목·설명은 각 화면의 title·description 을 따른다(여기서 정하지 않음).
  // 그림은 src/app/opengraph-image.png(1200×630, 명함 앞면 시안과 같은 로고)를 모든 화면이 물려받는다.
  openGraph: { type: "website", siteName: "세무인", locale: "ko_KR" },
  twitter: { card: "summary_large_image" },
  // 검색 소유 확인 코드(구글 서치콘솔·네이버 서치어드바이저). Vercel 환경변수에 값을 넣으면 메타 태그로 나간다. 없으면 태그 없음
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NAVER_SITE_VERIFICATION ? { other: { "naver-site-verification": process.env.NAVER_SITE_VERIFICATION } } : {}),
  },
  // 정식 오픈 전에는 검색엔진 색인 금지 (src/lib/siteIndexing.ts)
  ...(siteIndexable
    ? {}
    : {
        robots: {
          index: false,
          follow: false,
          nocache: true,
          googleBot: { index: false, follow: false, noimageindex: true },
        },
      }),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col overflow-x-clip bg-white text-gray-900">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
        {/* 폰 하단 탭바 높이만큼 아래를 비워 푸터가 가려지지 않게 한다 */}
        <div className="h-[calc(3.5rem+env(safe-area-inset-bottom))] lg:hidden" aria-hidden="true" />
        <BottomTabBar />
        {/* 스크롤할 때만 잠깐 나타나는 맨 위로 버튼 */}
        <ScrollTopButton />
        {/* 가입 완료·탈퇴 같은 한 번짜리 안내(?notice=) */}
        <Suspense fallback={null}>
          <UrlNoticeToast />
        </Suspense>
        {/* 로그인 유지를 고르지 않은 회원: 2시간 동안 활동이 없으면 로그아웃 */}
        <IdleLogout />
        {/* 방문자 통계: 주소의 ? 뒤는 보내지 않는다 (개인정보 처리방침 참고) */}
        <SiteAnalytics />
      </body>
    </html>
  );
}
