"use client";

import { createContext, useMemo } from "react";
import type { RefLevel } from "@/lib/lawRefs";

export interface LawRefDoc {
  id: string;
  name: string;
  /** 그 법령 탭 주소 (#a20 을 붙여 이동) */
  href: string;
}

export interface LawRefInfo {
  /** 지금 보고 있는 문서의 단계 (법 제n조·영 제n조 해석에 씀) */
  level: RefLevel;
  self: { id: string; name: string };
  /** 지금 문서에 있는 조문 앵커 */
  anchors: Set<string>;
  /** 같은 법령 묶음의 법률·시행령·시행규칙 */
  family: Partial<Record<RefLevel, LawRefDoc>>;
}

export const LawRefCtx = createContext<LawRefInfo | null>(null);

/** 본문 조문 인용 링크에 필요한 정보를 줄마다 넘기지 않고 한 번만 내려준다. */
export function LawRefProvider({
  level,
  self,
  anchors,
  family,
  children,
}: {
  level: RefLevel;
  self: { id: string; name: string };
  anchors: string[];
  family: Partial<Record<RefLevel, LawRefDoc>>;
  children: React.ReactNode;
}) {
  const value = useMemo(() => ({ level, self, anchors: new Set(anchors), family }), [level, self, anchors, family]);
  return <LawRefCtx.Provider value={value}>{children}</LawRefCtx.Provider>;
}
