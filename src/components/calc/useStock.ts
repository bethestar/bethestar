"use client";

import { useCallback, useEffect, useState } from "react";
import type { PriceResponse, SearchResponse } from "@/lib/calc/listedStock";

const PARALLEL = 4;
export const priceKey = (code: string, date: string) => (code && date ? `${code}|${date}` : "");

async function load(key: string): Promise<PriceResponse> {
  const [code, date] = key.split("|");
  try {
    const res = await fetch(`/api/stock/prices?code=${code}&date=${date}`);
    return (await res.json()) as PriceResponse;
  } catch {
    return { ok: false, code: "unavailable", message: "종가를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 조회해 주세요." };
  }
}

/** 종목·평가기준일별 종가. 받은 것은 다시 부르지 않고 네 건씩 나눠 부른다. 없는 것은 아직 받는 중이다. */
export function useStockPrices(keys: string[]) {
  const [got, setGot] = useState<Record<string, PriceResponse>>({});
  const key = [...new Set(keys)].filter((k) => k && !got[k]).sort().slice(0, PARALLEL).join(",");
  useEffect(() => {
    if (!key) return;
    let live = true;
    const list = key.split(",");
    void Promise.all(list.map(load)).then((rs) => {
      if (live) setGot((g) => ({ ...g, ...Object.fromEntries(rs.map((r, i) => [list[i], r])) }));
    });
    return () => {
      live = false;
    };
  }, [key]);
  /** 실패한 것만 다시 부른다 */
  const retry = useCallback(() => setGot((g) => Object.fromEntries(Object.entries(g).filter(([, r]) => r.ok))), []);
  return { got, retry };
}

export async function searchStock(q: string, date: string, signal?: AbortSignal): Promise<SearchResponse> {
  try {
    const res = await fetch(`/api/stock/search?${new URLSearchParams({ q, date })}`, { signal });
    return (await res.json()) as SearchResponse;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    return { ok: false, code: "unavailable", message: "종목을 찾지 못했어요. 인터넷 연결을 확인해 주세요." };
  }
}
