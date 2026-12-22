"use client";

import { createContext, useMemo } from "react";
import type { RefLevel } from "@/lib/lawRefs";

export interface LawRefDoc {
  id: string;
  name: string;
  /** 그 법령 탭 주소 (#a20 을 붙여 이동) */
  /** 그 법령 탭 주소. 사이트에 화면이 없는 법령이면 비워 두고, 펼친 상자는 /api/law-article 이 알려 주는 주소를 쓴다. */
  href?: string;
}

export interface LawRefInfo {
  /** 지금 보고 있는 문서의 단계 (법 제n조·영 제n조 해석에 씀) */
  level: RefLevel;
  self: { id: string; name: string };
  /** 지금 문서에 있는 조문 앵커 */
  anchors: Set<string>;
  /** 같은 법령 묶음의 법률·시행령·시행규칙 */
  family: Partial<Record<RefLevel, LawRefDoc>>;
  /** 펼친 상자 안처럼 지금 페이지가 아닌 문서면 그 문서의 주소 (없으면 모름). 본문이면 undefined 가 아니라 nested=false. */
  nested?: boolean;
  selfHref?: string;
}

export const LawRefCtx = createContext<LawRefInfo | null>(null);

/** 본문 조문 인용 링크에 필요한 정보를 줄마다 넘기지 않고 한 번만 내려준다. */
export function LawRefProvider({
  level,
  self,
  anchors,
  family,
  nested,
  selfHref,
  children,
}: {
  nested?: boolean;
  selfHref?: string;
  level: RefLevel;
  self: { id: string; name: string };
  anchors: string[];
  family: Partial<Record<RefLevel, LawRefDoc>>;
  children: React.ReactNode;
}) {
  const value = useMemo(
    () => ({ level, self, anchors: new Set(anchors), family, nested, selfHref }),
    [level, self, anchors, family, nested, selfHref],
  );
  return <LawRefCtx.Provider value={value}>{children}</LawRefCtx.Provider>;
}
