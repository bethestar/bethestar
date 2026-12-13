import { otherLawCategories } from "@/lib/menuData";

/**
 * 법령 첫 화면 칩 순서: 국세 → 지방세 → 기타 국세 → 조세절차·처벌법 → 그 밖의 분야 (menuData otherLawCategories 순서).
 * "국세" 칩(/tax)은 지방세법을 뺀 세목 법령, 지방세법은 "지방세" 칩(/other-laws/local-tax) 맨 앞에 나온다.
 */
export const lawHubCategories = otherLawCategories;

/** 지방세 칩에 함께 보여 줄 세목 법령 (본문은 /tax/{id}) */
export const LOCAL_TAX_CATEGORY = "local-tax";
export const LOCAL_TAX_LAW = "local-tax";

/** 세금 법 분야 칩(국세 칩 다음). 이 뒤부터 일반 법이라 칩 줄에 옅은 구분선을 넣는다. */
const TAX_LAW_CATEGORIES = ["local-tax", "other-tax-related", "tax-procedure-law"];

export function lawHubChips(current: string) {
  const firstNonTax = lawHubCategories.find((c) => !TAX_LAW_CATEGORIES.includes(c.id))?.id;
  return [
    { href: "/tax", label: "국세", active: current === "tax" },
    ...lawHubCategories.map((c) => ({
      href: `/other-laws/${c.id}`,
      label: c.label,
      active: current === c.id,
      dividerBefore: c.id === firstNonTax,
    })),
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
