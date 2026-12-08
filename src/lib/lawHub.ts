import { otherLawCategories } from "@/lib/menuData";

/** 법령 첫 화면 칩 순서: 세법, 그다음 세무와 가까운 분야부터. */
const FIRST = ["other-tax-related", "local-tax", "tax-procedure-law"];

export const lawHubCategories = [
  ...FIRST.map((id) => otherLawCategories.find((c) => c.id === id)!).filter(Boolean),
  ...otherLawCategories.filter((c) => !FIRST.includes(c.id)),
];

export function lawHubChips(current: string) {
  return [
    { href: "/tax", label: "세법", active: current === "tax" },
    ...lawHubCategories.map((c) => ({ href: `/other-laws/${c.id}`, label: c.label, active: current === c.id })),
  ];
}

/** 세법 이름 옆 바로가기 (본문을 고르는 칩과 같은 이름) */
export const TAX_QUICK = [
  { id: "law", label: "법" },
  { id: "enforcement-decree", label: "시행령" },
  { id: "enforcement-rules", label: "시행규칙" },
  { id: "general-rules", label: "통칙" },
  { id: "rulings", label: "예규·판례" },
];
