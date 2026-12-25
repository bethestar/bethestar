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

const GROUPS: CalcToolGroup[] = [
  {
    id: "tax",
    title: "세금 계산",
    items: [calc("capital-gains"), calc("capital-gains-calc"), calc("acquisition-tax-calc"), calc("comprehensive-real-estate-tax-calc"), calc("car-expense")],
  },
  {
    id: "judge",
    title: "판정",
    items: [calc("simple-vat"), calc("bookkeeping-duty"), calc("rental-type"), calc("win-win-rental")],
  },
  // 2026-12-23 사용자 결정: 판정 다음 세 번째. 증권상품 평가도 만들면 여기에 넣는다
  {
    id: "valuation",
    title: "평가·환산",
    items: [calc("fx"), calc("listed-stock")],
  },
  {
    id: "payroll",
    title: "급여·4대보험",
    items: [calc("net-pay"), calc("retire-settle"), calc("retirement-income-calc"), tool("/yearend")],
  },
  {
    id: "office",
    title: "경리 업무",
    items: [calc("withholding-tax-calc"), tool("/close"), tool("/biz-status"), tool("/accounting/accounts")],
  },
];

/**
 * 묶음에 아직 안 넣은 계산기(ready: true)는 메뉴에서 빠지지 않게 "세금 계산" 끝에 붙인다.
 * (12/22: 이 PR을 올린 뒤 양도세·원천징수 계산기가 main에서 ready가 되어 메뉴에서 빠질 뻔한 일이 있었음)
 */
const placed = new Set(GROUPS.flatMap((g) => g.items.map((it) => it.href)));
const unplaced = calculatorCategories.filter((c) => c.ready && !placed.has(`/calculator/${c.id}`)).map((c) => calc(c.id));
export const CALC_TOOL_GROUPS: CalcToolGroup[] = GROUPS.map((g) => (g.id === "tax" ? { ...g, items: [...g.items, ...unplaced] } : g));

/** 하단 탭 "계산기·도구"가 켜지는 주소 */
export const isCalcToolPath = (p: string) =>
  p.startsWith("/calculator") ||
  p.startsWith("/tools") ||
  p.startsWith("/close") ||
  p.startsWith("/yearend") ||
  p.startsWith("/biz-status") ||
  p.startsWith("/accounting/accounts");
