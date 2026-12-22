"use client";

import { useCallback, useEffect, useState } from "react";
import type { FxResponse } from "@/lib/calc/fx";

const PARALLEL = 4;

async function load(date: string): Promise<FxResponse> {
  try {
    const res = await fetch(`/api/fx?date=${date}`);
    return (await res.json()) as FxResponse;
  } catch {
    return { ok: false, date, code: "unavailable", message: "환율을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요." };
  }
}

/** 기준일별 환율. 받은 날짜는 다시 부르지 않고, 한꺼번에 많이 넣어도 네 건씩 나눠 부른다. 없는 날짜는 아직 받는 중이다. */
export function useFxRates(dates: string[]) {
  const [got, setGot] = useState<Record<string, FxResponse>>({});
  const missing = [...new Set(dates)].filter((d) => d && !got[d]).sort();
  const key = missing.slice(0, PARALLEL).join(",");
  useEffect(() => {
    if (!key) return;
    let live = true;
    void Promise.all(key.split(",").map(load)).then((rs) => {
      if (live) setGot((g) => ({ ...g, ...Object.fromEntries(rs.map((r, i) => [key.split(",")[i], r])) }));
    });
    return () => {
      live = false;
    };
  }, [key]);
  /** 실패한 날짜만 다시 부른다 */
  const retry = useCallback(() => setGot((g) => Object.fromEntries(Object.entries(g).filter(([, r]) => r.ok))), []);
  return { got, retry };
}
