import { Suspense } from "react";
import BuildingEntry from "@/components/realty/BuildingEntry";

export const metadata = { title: "건물정보 | 세무인", robots: { index: false, follow: false } };

/** /realty/building?pnu=… → 그 필지에 있는 가격 종류(공동주택·개별주택·상업용) 화면으로 보낸다 */
export default function RealtyBuildingPage() {
  return (
    <Suspense>
      <BuildingEntry />
    </Suspense>
  );
}
