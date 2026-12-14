"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import RealtyShell, { Guide, Loading } from "@/components/realty/RealtyShell";
import { isPnu } from "@/lib/realty/pnu";
import { loadDetail } from "@/lib/realty/detail";

/**
 * 건물정보 탭 입구. 필지를 고르면 자료가 있는 가격 종류로 간다:
 * 공동주택 세대가 있으면 공동주택가격, 상업용 호가 있고 개별주택가격이 없으면 상업용, 그 밖에는 개별주택가격.
 * (통합검색의 건물 정보 "더보기"와 같은 규칙)
 */
export default function BuildingEntry() {
  const params = useSearchParams();
  const router = useRouter();
  const pnu = params.get("pnu") ?? "";
  const ok = isPnu(pnu);

  useEffect(() => {
    if (!ok) return;
    let on = true;
    Promise.all([loadDetail("apt", pnu), loadDetail("house", pnu), loadDetail("commercial", pnu)]).then(([apt, house, commercial]) => {
      if (!on) return;
      const kind = apt.units.length ? "apt" : commercial.units.length && !house.years.length ? "commercial" : "house";
      router.replace(`/realty/${kind}?pnu=${pnu}`);
    });
    return () => {
      on = false;
    };
  }, [ok, pnu, router]);

  return <RealtyShell current="building" pnu={ok ? pnu : undefined}>{ok ? <Loading /> : <Guide />}</RealtyShell>;
}
