"use client";

import { useEffect, useState } from "react";
import { getBuildingData } from "@/lib/realty/remote";
import { useRealtyReload } from "@/lib/realty/reload";
import type { AttachedLot, BuildingInfo, BuildingRecap } from "@/lib/realty/types";

export type BuildingData = {
  loading: boolean;
  lots: AttachedLot[];
  lotsMessage: string;
  buildings: BuildingInfo[];
  buildingsMessage: string;
  recap: BuildingRecap | null;
};

const EMPTY: BuildingData = { loading: true, lots: [], lotsMessage: "", buildings: [], buildingsMessage: "", recap: null };

/**
 * 건축물대장(건물 정보·총괄표제부·부속지번)을 가격 자료와 따로 받는다. 공공데이터포털이 처음 묻는 필지에서 20초 넘게
 * 늦을 때가 있어, 화면 나머지는 먼저 보이고 건물 정보 칸만 "받는 중"으로 둔다. 같은 요청은 remote.ts 가 한 번만 보낸다.
 */
export function useBuildingData(pnu: string, ldName: string): BuildingData {
  const reload = useRealtyReload();
  const key = `${pnu}|${ldName}|${reload}`;
  const [state, setState] = useState<{ key: string; d: BuildingData } | null>(null);
  useEffect(() => {
    if (!pnu) return;
    let on = true;
    getBuildingData(pnu, ldName).then(({ lots, buildings, recap }) => {
      if (!on) return;
      setState({
        key,
        d: {
          loading: false,
          lots: lots.data,
          lotsMessage: lots.source === "live" ? "" : (lots.message ?? ""),
          buildings: buildings.data,
          buildingsMessage: buildings.source === "live" ? "" : (buildings.message ?? ""),
          recap: recap?.data ?? null,
        },
      });
    });
    return () => {
      on = false;
    };
  }, [pnu, ldName, key]);
  return state && state.key === key ? state.d : EMPTY;
}
