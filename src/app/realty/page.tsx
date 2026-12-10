import { Suspense } from "react";
import RealtyUnifiedView from "@/components/realty/RealtyUnifiedView";

export const metadata = { title: "부동산 정보 통합검색 | 세무인", robots: { index: false, follow: false } };

/** /realty?pnu=…&date=2024-05-01&dong=101&ho=1203 — 자료는 브라우저에서 불러온다(RealtyUnifiedView). */
export default function RealtyPage() {
  return (
    <Suspense>
      <RealtyUnifiedView />
    </Suspense>
  );
}
