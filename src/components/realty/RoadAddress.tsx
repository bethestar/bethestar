"use client";

import { useEffect, useState, type ReactNode } from "react";
import { searchAddress } from "@/lib/realty/vworld";

/**
 * 지번 주소 옆에 보일 도로명 주소. 브이월드 주소 검색(지번)에서 같은 필지(PNU)의 도로명 주소를 모은다.
 * 도로명 주소가 없는 필지(건물 없는 땅 등)면 아무것도 보이지 않는다.
 * inline: PC(640px 이상)에서 지도 버튼 옆, below: 폰에서 소재지 바로 아래 줄.
 */
export function useRoadAddress(pnu: string, address: string): { inline: ReactNode; below: ReactNode } {
  const key = `${pnu}|${address}`;
  const [state, setState] = useState<{ key: string; roads: string[] }>({ key: "", roads: [] });
  useEffect(() => {
    if (!pnu || !address) return;
    let on = true;
    searchAddress(address)
      .then((r) => {
        const roads = [...new Set(r.data.filter((c) => c.pnu === pnu && c.road).map((c) => c.road))];
        if (on) setState({ key, roads });
      })
      .catch(() => on && setState({ key, roads: [] }));
    return () => {
      on = false;
    };
  }, [pnu, address, key]);
  const roads = state.key === key ? state.roads : [];
  if (!roads.length) return { inline: null, below: null };
  // 한 필지에 도로명 주소가 여럿이면(건물이 여러 동 등) 처음 둘만 보이고 나머지는 개수로
  const text = roads.slice(0, 2).join(" · ") + (roads.length > 2 ? ` 외 ${roads.length - 2}곳` : "");
  return {
    inline: <span className="ml-2 hidden align-middle text-sm font-normal text-gray-500 sm:inline">{text}</span>,
    below: <p className="mt-0.5 text-[13px] text-gray-500 sm:hidden">{text}</p>,
  };
}
