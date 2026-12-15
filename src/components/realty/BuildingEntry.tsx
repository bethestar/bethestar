"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import RealtyShell, { Guide, Loading } from "@/components/realty/RealtyShell";
import { isPnu } from "@/lib/realty/pnu";
import { loadBuildingKinds } from "@/components/realty/useBuildingKinds";

/**
 * 건물정보 탭 입구. 필지를 고르면 자료가 있는 가격 종류로 간다:
 * 공동주택 세대가 있으면 공동주택가격, 상업용 호가 있고 개별주택가격이 없으면 상업용, 개별주택가격이 있으면 개별주택가격,
 * 셋 다 없으면(근린생활시설 등) 개별주택가격 화면("해당사항 없음" + 건물 정보·부수토지).
 */
export default function BuildingEntry() {
  const params = useSearchParams();
  const router = useRouter();
  const pnu = params.get("pnu") ?? "";
  const ok = isPnu(pnu);

  useEffect(() => {
    if (!ok) return;
    let on = true;
    loadBuildingKinds(pnu).then((has) => {
      if (!on) return;
      const kind = has.apt ? "apt" : has.commercial && !has.house ? "commercial" : "house";
      router.replace(`/realty/${kind}?pnu=${pnu}`);
    });
    return () => {
      on = false;
    };
  }, [ok, pnu, router]);

  return <RealtyShell current="building" pnu={ok ? pnu : undefined}>{ok ? <Loading /> : <Guide />}</RealtyShell>;
}
