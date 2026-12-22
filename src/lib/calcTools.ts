import { calculatorCategories } from "@/lib/menuData";
import { WORK_TOOLS } from "@/lib/workTools";

/**
 * "계산기·도구" 메뉴 묶음(2026-12-22 사용자 결정: 계산기와 실무 도구 메뉴를 합침).
 * PC 펼침 메뉴·폰 서랍·/calculator 목록이 같이 쓴다. 계산기 주소(/calculator/…)와 도구 주소(/close 등)는 그대로다.
 * 새 계산기는 menuData.ts calculatorCategories에 ready: true로 넣고, 여기 묶음 하나에 id를 더한다.
 */
export type CalcToolItem = { href: string; label: string; desc: string };
export type CalcToolGroup = { id: string; title: string; items: CalcToolItem[] };

const calc = (id: string): CalcToolItem => {
  const c = calculatorCategories.find((x) => x.id === id && x.ready);
  if (!c) throw new Error(`calcTools: 준비된 계산기가 아님 ${id}`);
  return { href: `/calculator/${c.id}`, label: c.label, desc: c.description };
};
const tool = (href: (typeof WORK_TOOLS)[number]["href"]): CalcToolItem => {
  const t = WORK_TOOLS.find((x) => x.href === href)!;
  return { href: t.href, label: t.label, desc: t.desc };
};

export const CALC_TOOL_GROUPS: CalcToolGroup[] = [
  {
    id: "tax",
    title: "세금 계산",
    items: [calc("acquisition-tax-calc"), calc("comprehensive-real-estate-tax-calc"), calc("car-expense")],
  },
  {
    id: "judge",
    title: "판정",
    items: [calc("simple-vat"), calc("bookkeeping-duty"), calc("win-win-rental")],
  },
  {
    id: "payroll",
    title: "급여·4대보험",
    items: [calc("net-pay"), calc("retire-settle"), tool("/yearend")],
  },
  {
    id: "office",
    title: "경리 업무",
    items: [tool("/close"), tool("/biz-status"), tool("/accounting/accounts")],
  },
];

/** 하단 탭 "계산기·도구"가 켜지는 주소 */
export const isCalcToolPath = (p: string) =>
  p.startsWith("/calculator") ||
  p.startsWith("/tools") ||
  p.startsWith("/close") ||
  p.startsWith("/yearend") ||
  p.startsWith("/biz-status") ||
  p.startsWith("/accounting/accounts");
