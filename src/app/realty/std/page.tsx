import { Suspense } from "react";
import BuildingStdView from "@/components/realty/BuildingStdView";

export const metadata = { title: "건물 기준시가 | 세무인", robots: { index: false, follow: false } };

/**
 * /realty/std?pnu=…&tax=transfer|gift&date=YYYY-MM-DD
 * 일반건물 기준시가 계산기(국세청 건물 기준시가 계산방법 고시). 자료는 브라우저에서 불러온다.
 */
export default function RealtyStdPage() {
  return (
    <Suspense>
      <BuildingStdView />
    </Suspense>
  );
}
