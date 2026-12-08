import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
// 본문 글꼴: Pretendard (SIL Open Font License), 사이트에서 직접 제공
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "세무인 | 세무 전문가를 위한 통합 플랫폼",
  description:
    "세법, 회계, 계산기, 양식, 커뮤니티까지 — 세무 실무에 필요한 모든 것을 한 곳에서.",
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
      </body>
    </html>
  );
}
