/**
 * 계정과목 → 관련 법인세법 조문.
 * 조문 제목에 계정 이름이 그대로 들어 있는 것만 넣었다(법인세법 현행본 목차, 2026. 7. 1. 시행본에서 제목 확인).
 * 내용 해석이 필요한 연결(예: 자본거래, 업무용승용차)은 넣지 않았다.
 */
export type TaxLink = { label: string; anchor: string };

const L = {
  a19_2: { label: "제19조의2 대손금의 손금불산입", anchor: "a19-2" },
  a21: { label: "제21조 세금과 공과금의 손금불산입", anchor: "a21" },
  a23: { label: "제23조 감가상각비의 손금불산입", anchor: "a23" },
  a24: { label: "제24조 기부금의 손금불산입", anchor: "a24" },
  a25: { label: "제25조 기업업무추진비의 손금불산입", anchor: "a25" },
  a28: { label: "제28조 지급이자의 손금불산입", anchor: "a28" },
  a33: { label: "제33조 퇴직급여충당금의 손금산입", anchor: "a33" },
  a34: { label: "제34조 대손충당금의 손금산입", anchor: "a34" },
  a38: { label: "제38조 보험차익으로 취득한 자산가액의 손금산입", anchor: "a38" },
} satisfies Record<string, TaxLink>;

/** 이름에 이 글자가 들어 있으면 붙인다(앞에서부터 모두 검사). */
const RULES: { test: RegExp; links: TaxLink[] }[] = [
  { test: /기업업무추진비/, links: [L.a25] },
  { test: /^기부금$/, links: [L.a24] },
  { test: /감가상각|무형자산상각비|영업권상각비/, links: [L.a23] },
  { test: /대손상각비/, links: [L.a19_2, L.a34] },
  { test: /^대손충당금$/, links: [L.a34] },
  { test: /세금과공과/, links: [L.a21] },
  { test: /^이자비용$/, links: [L.a28] },
  { test: /퇴직급여충당부채/, links: [L.a33] },
  { test: /^보험차익$/, links: [L.a38] },
];

export function taxLinksFor(name: string): TaxLink[] {
  const out: TaxLink[] = [];
  for (const r of RULES) if (r.test.test(name)) for (const l of r.links) if (!out.includes(l)) out.push(l);
  return out;
}

export const CORP_TAX_LAW_HREF = "/tax/corporate-tax/law";
