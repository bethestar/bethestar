/** 투기과열지구 판단. 연혁은 overheatHistory.ts (관보 공고·고시 2002~2022, 행정규칙 2023~). */
import { judge } from "./adjHistory";
import { OVERHEAT_HISTORY } from "./overheatHistory";
import { fmt, type RegionResult } from "./regions";

export const OVERHEAT_FIRST = OVERHEAT_HISTORY[0].from;

export function overheatArea(ldName: string, onDate: string): RegionResult {
  const basis = "주택법 제63조(옛 주택법 제41조·주택건설촉진법 제32조의5) · 지정·해제 공고 기준";
  if (onDate < OVERHEAT_FIRST)
    return { verdict: "no", note: `관보에서 찾은 첫 지정 공고(${fmt(OVERHEAT_FIRST)}) 전입니다.`, basis };
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis };
  const period = [...OVERHEAT_HISTORY].reverse().find((p) => p.from <= onDate)!;
  const hit = judge(period.rules, ldName);
  const src = `그날 기준 최근 공고: ${period.source}`;
  if (hit.verdict === "yes") return { verdict: "yes", note: `${hit.rule!.area} 지정 중 · ${src}`, basis };
  if (hit.verdict === "check") return { verdict: "check", note: `${hit.rule!.check} · ${src}`, basis };
  return { verdict: "no", note: `지정 지역 아님 · ${src}`, basis };
}
