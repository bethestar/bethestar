// 부칙 화면 도우미 (서버·브라우저 공통). 부칙 자료는 src/lib/lawGoKr.ts 의 LawAddendum.

/** "2026-04-21" → "2026. 4. 21." */
export function addendumDate(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : ymd;
}

/** 다른 법률을 고치면서 이 법을 함께 고친 부칙(본문 대부분이 "생략")인지. 목록에 작은 표시만 단다. */
export function isOtherLawAddendum(lines: string[]): boolean {
  return lines.some((l) => /\(다른\s*(법률|법령)의\s*개정\)/.test(l)) && lines.some((l) => /생략/.test(l));
}

/** 부칙 줄 들여쓰기: 조·항은 그대로, 호(1.)·목(가.)·세목(1))은 한 단씩 들인다. */
export function addendumLineIndent(line: string): string {
  if (/^\d+\.\s/.test(line)) return "pl-5";
  if (/^[가-힣]\.\s/.test(line)) return "pl-10";
  if (/^\d+\)\s/.test(line)) return "pl-14";
  return "";
}

/** "제2조(자녀세액공제의 …에 관한 적용례 등) ① …" → ["제2조(…)", " ① …"]. 조 머리가 아니면 null. */
export function splitAddendumHead(line: string): [string, string] | null {
  const m = line.match(/^(제\d+조(?:의\d+)?(?:\([^)]*\))?)(.*)$/);
  return m && m[1].includes("(") ? [m[1], m[2]] : null;
}

export interface AddendumRow {
  key: string;
  no: string;
  date: string;
  /** 목록에 붙일 작은 표시: "정부조직법 개정" 또는 "타법 개정" (없으면 빈 문자열) */
  tag: string;
}

/** 다른 법령 개정으로 붙은 부칙 표시. 법령 이름을 알면 이름, 모르면 "타법 개정". */
export function addendumTag(a: { via?: string; lines: string[] }): string {
  if (a.via) return `${a.via} 개정`;
  return isOtherLawAddendum(a.lines) ? "타법 개정" : "";
}
