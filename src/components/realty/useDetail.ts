"use client";

import { useEffect, useState } from "react";
import { loadDetail, type Detail, type Kind, type UnitSel } from "@/lib/realty/detail";

/**
 * 상세 자료를 브라우저에서 불러온다(브이월드는 브라우저가 직접 부른다). 불러오는 동안은 null.
 * 조건(종류·필지·연도·동호)이 바뀌면 다시 불러온다.
 */
export function useDetail(kind: Kind, pnu: string, opt: { from?: number; to?: number; unit?: UnitSel } = {}): Detail | null {
  const key = JSON.stringify([kind, pnu, opt.from ?? null, opt.to ?? null, opt.unit ?? {}]);
  const [state, setState] = useState<{ key: string; d: Detail } | null>(null);
  useEffect(() => {
    let on = true;
    const [k, p, from, to, unit] = JSON.parse(key) as [Kind, string, number | null, number | null, UnitSel];
    if (!p) return;
    loadDetail(k, p, { from: from ?? undefined, to: to ?? undefined, unit }).then((d) => {
      if (on) setState({ key, d });
    });
    return () => {
      on = false;
    };
  }, [key]);
  return state && state.key === key ? state.d : null;
}
