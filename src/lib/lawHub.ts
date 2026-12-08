import { otherLawCategories } from "@/lib/menuData";

/**
 * 법령 첫 화면 칩 순서: 국세 → 지방세 → 기타 국세 → 조세절차·처벌법 → 그 밖의 분야 (menuData otherLawCategories 순서).
 * "국세" 칩(/tax)은 지방세법을 뺀 세목 법령, 지방세법은 "지방세" 칩(/other-laws/local-tax) 맨 앞에 나온다.
 */
export const lawHubCategories = otherLawCategories;

/** 지방세 칩에 함께 보여 줄 세목 법령 (본문은 /tax/{id}) */
export const LOCAL_TAX_CATEGORY = "local-tax";
export const LOCAL_TAX_LAW = "local-tax";

export function lawHubChips(current: string) {
  return [
    { href: "/tax", label: "국세", active: current === "tax" },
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
