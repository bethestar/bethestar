"use client";

import { useEffect, useState } from "react";
import { loadDetail } from "@/lib/realty/detail";

export type BuildingKindHas = { apt: boolean; house: boolean; commercial: boolean };

/** 필지에 공동주택·개별주택·상업용 가격 자료가 있는지. 불러오는 동안은 null. (브이월드·세무인 서버 응답은 주소별로 기억해 두어 거듭 불러도 다시 받지 않는다) */
export async function loadBuildingKinds(pnu: string): Promise<BuildingKindHas> {
  const [apt, house, commercial] = await Promise.all([loadDetail("apt", pnu), loadDetail("house", pnu), loadDetail("commercial", pnu)]);
  return { apt: apt.units.length > 0, house: house.years.length > 0, commercial: commercial.units.length > 0 };
}

export function useBuildingKinds(pnu: string): BuildingKindHas | null {
  const [state, setState] = useState<{ pnu: string; has: BuildingKindHas } | null>(null);
  useEffect(() => {
    let on = true;
    if (!pnu) return;
    loadBuildingKinds(pnu).then((has) => {
      if (on) setState({ pnu, has });
    });
    return () => {
      on = false;
    };
  }, [pnu]);
  return state && state.pnu === pnu ? state.has : null;
}
