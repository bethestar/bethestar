/**
 * 월급 실수령액 — 근로자가 매달 받는 돈 = 세전 급여 − 4대보험 근로자분 − 원천징수 소득세 − 지방소득세.
 *
 * 근거(2026-12-15 국가법령정보센터 현행본 확인)
 * - 국민연금: 기여금 = 기준소득월액 × 2026년 1만분의 475, 2027년 1만분의 500(국민연금법 법률 제20903호 부칙 제4조①, 제88조③).
 *   기준소득월액 = 신고 소득월액의 천원 미만 버림, 하한 41만원·상한 659만원(2026.7월분~2027.6월분)
 *   — 국민연금법 시행령 제5조①⑤, 「국민연금 기준소득월액 하한액과 상한액」(보건복지부고시 제2026-31호).
 * - 건강보험: 보수월액 × 1만분의 719의 절반(국민건강보험법 시행령 제44조①, 법 제76조①).
 *   2027년 보험료율은 동결(7.19%, 2026.9. 건강보험정책심의위원회 의결 보도)이라 같은 값.
 *   상한·하한(합계 9,183,480원·20,160원)은 「월별 건강보험료액의 상한과 하한에 관한 고시」(제2025-222호, 2026년분).
 * - 장기요양: 건강보험료 × (장기요양보험료율 ÷ 건강보험료율, 소수점 다섯째자리 반올림) — 노인장기요양보험법 제9조①.
 *   2026년 100만분의 9,448(시행령 제4조) → 13.14%. 2027년 0.9994%(2026.10.30. 장기요양위원회 의결) → 13.90%,
 *   시행령 개정 전(2026-12-25 시행예정본까지 확인).
 * - 고용보험(근로자): 보수 × 실업급여 보험료율 1천분의 18의 1/2 — 고용산재보험료징수법 제13조②, 시행령 제12조①2호.
 * - 소득세: 근로소득 간이세액표(소득세법 시행령 별표 2, 2026.2.27. 개정)의 세액(같은 영 제194조①),
 *   근로자 신청 시 80%·120%(같은 항 단서). 8~20세 자녀 공제는 별표 2 비고 3.
 * - 지방소득세: 원천징수 소득세의 10% — 지방세법 제103조의13①.
 * - 소액 부징수: 원천징수할 소득세가 1천원 미만이면 떼지 않음 — 소득세법 제86조 1호. 자녀 공제·80% 선택 뒤 금액으로 판단.
 * - 비과세 식사대 월 20만원 이하 — 소득세법 제12조제3호러목.
 *
 * 끝수: 4대보험은 10원 미만 버림(retireSettle.ts와 같음, 4대사회보험료 모의계산 대조. 
 *   건강보험료는 국민건강보험법 제107조·국고금 관리법 제47조),
 *   80%·120% 소득세와 지방소득세는 10원 미만 버림(국고금 관리법 제47조①).
 */

import { wageTaxFromTable } from "../../data/tax-tables/wageWithholding2026.ts";

export type PayYear = 2026 | 2027;

const PENSION_RATE = { 2026: { num: 475, den: 10_000 }, 2027: { num: 500, den: 10_000 } } as const;
export const PENSION_MIN = 410_000;
export const PENSION_MAX = 6_590_000;
/** 2025.7월분~2026.6월분 하한·상한(보건복지부고시 제2025-24호) */
const PENSION_2026H1 = { min: 400_000, max: 6_370_000 };
/** 소액 부징수(소득세법 제86조 1호) */
const SMALL_TAX = 1_000;
const HEALTH_HALF = { num: 719, den: 20_000 };
const LTC_RATIO = { 2026: { num: 1_314, den: 10_000 }, 2027: { num: 1_390, den: 10_000 } } as const;
const EMP_RATE = { num: 9, den: 1_000 };
export const HEALTH_MIN = 10_080;
export const HEALTH_MAX = 4_591_740;

const floor10 = (n: number) => Math.floor(n / 10) * 10;
const mul = (a: number, r: { num: number; den: number }) => Math.floor((a * r.num) / r.den);
const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");

export interface NetPayInput {
  year: PayYear;
  /** 세전 월 급여(비과세 포함) */
  gross: number;
  /** 비과세 금액(식대 등) */
  nonTax: number;
  /** 공제대상가족 수(본인 포함) */
  family: number;
  /** 8세 이상 20세 이하 자녀 수 */
  kids: number;
  /** 원천징수 비율(%) */
  ratio: 80 | 100 | 120;
  /** 4대보험 기준 보수를 따로 넣을 때(신고한 보수월액·기준소득월액). null이면 과세 급여 */
  insBase: number | null;
  noPension: boolean;
  noEmp: boolean;
}

export interface Line {
  key: "pension" | "health" | "ltc" | "emp" | "tax" | "local";
  label: string;
  amount: number;
  note: string;
}

export type NetPayResult =
  | { ok: false; message: string }
  | { ok: true; taxable: number; lines: Line[]; deductions: number; net: number; steps: string[]; warnings: string[] };

/** 8~20세 자녀 공제(별표 2 비고 3) */
export function kidsCredit(kids: number): number {
  if (kids <= 0) return 0;
  if (kids === 1) return 20_830;
  return 45_830 + Math.max(0, kids - 2) * 33_330;
}

/** 간이세액표 해당 세액(가족 수 11명 초과는 비고 4). 자녀 공제 전. */
export function tableTax(taxable: number, family: number): number {
  if (family <= 11) return wageTaxFromTable(taxable, family);
  const t11 = wageTaxFromTable(taxable, 11);
  const t10 = wageTaxFromTable(taxable, 10);
  return Math.max(0, t11 - (t10 - t11) * (family - 11));
}

export function calcNetPay(i: NetPayInput): NetPayResult {
  if (!(i.gross > 0)) return { ok: false, message: "세전 월 급여를 넣어 주세요." };
  if (i.nonTax < 0 || i.nonTax > i.gross) return { ok: false, message: "비과세 금액은 0원 이상, 급여 이하로 넣어 주세요." };
  if (!(i.family >= 1)) return { ok: false, message: "공제대상가족은 본인 포함 1명 이상입니다." };
  if (i.kids < 0 || i.kids > i.family - 1) return { ok: false, message: "8~20세 자녀 수는 공제대상가족 수보다 적어야 합니다(본인 제외)." };

  const taxable = i.gross - i.nonTax;
  const base = i.insBase ?? taxable;
  const steps: string[] = [];
  const warnings: string[] = [];
  const lines: Line[] = [];

  // 국민연금
  if (!i.noPension) {
    const reported = Math.floor(base / 1000) * 1000;
    const std = Math.min(Math.max(reported, PENSION_MIN), PENSION_MAX);
    const r = PENSION_RATE[i.year];
    const amt = floor10(mul(std, r));
    lines.push({ key: "pension", label: "국민연금", amount: amt, note: `기준소득월액 ${won(std)} × ${(r.num / 100).toFixed(2)}%` });
    if (i.year === 2026) {
      const stdH1 = Math.min(Math.max(reported, PENSION_2026H1.min), PENSION_2026H1.max);
      if (stdH1 !== std)
        warnings.push(
          `국민연금은 2026년 7월분부터의 ${std < PENSION_MAX ? "하한" : "상한"}으로 계산했습니다. 2026년 1~6월분은 기준소득월액 ${won(stdH1)}원, 국민연금 ${won(floor10(mul(stdH1, r)))}원입니다(보건복지부고시 제2025-24호).`,
        );
    }
    steps.push(`국민연금: 기준소득월액 ${won(std)}원${std !== reported ? `(신고 ${won(reported)}원 → ${std === PENSION_MAX ? "상한" : "하한"})` : ""} × ${(r.num / 100).toFixed(2)}% = ${won(amt)}원`);
  }

  // 건강·장기요양
  let health = floor10(mul(base, HEALTH_HALF));
  const hCap = health > HEALTH_MAX ? "상한" : health < HEALTH_MIN ? "하한" : "";
  health = Math.min(Math.max(health, HEALTH_MIN), HEALTH_MAX);
  lines.push({ key: "health", label: "건강보험", amount: health, note: `보수월액 ${won(base)} × 3.595%` });
  steps.push(`건강보험: 보수월액 ${won(base)}원 × 3.595% = ${won(health)}원${hCap ? `(${hCap} 적용)` : ""}`);
  const lr = LTC_RATIO[i.year];
  const ltc = floor10(mul(health, lr));
  lines.push({ key: "ltc", label: "장기요양보험", amount: ltc, note: `건강보험료 × ${(lr.num / 100).toFixed(2)}%` });
  steps.push(`장기요양보험: 건강보험료 ${won(health)}원 × ${(lr.num / 100).toFixed(2)}% = ${won(ltc)}원`);

  // 고용
  if (!i.noEmp) {
    const emp = floor10(mul(base, EMP_RATE));
    lines.push({ key: "emp", label: "고용보험", amount: emp, note: `보수 ${won(base)} × 0.9%` });
    steps.push(`고용보험: 보수 ${won(base)}원 × 0.9% = ${won(emp)}원`);
  }

  // 소득세
  const raw = tableTax(taxable, i.family);
  const kc = kidsCredit(i.kids);
  const afterKids = Math.max(0, raw - kc);
  const calcTax = i.ratio === 100 ? afterKids : floor10((afterKids * i.ratio) / 100);
  const small = calcTax > 0 && calcTax < SMALL_TAX;
  const tax = small ? 0 : calcTax;
  const local = floor10(tax / 10);
  lines.push({ key: "tax", label: "소득세", amount: tax, note: `간이세액표 ${i.family}명${i.kids ? `·자녀 ${i.kids}명` : ""}${i.ratio !== 100 ? ` × ${i.ratio}%` : ""}` });
  lines.push({ key: "local", label: "지방소득세", amount: local, note: "소득세 × 10%" });
  steps.push(
    `소득세: 과세 급여 ${won(taxable)}원(비과세 ${won(i.nonTax)}원 제외), 공제대상가족 ${i.family}명 → 간이세액표 ${won(raw)}원` +
      (kc ? ` − 8~20세 자녀 ${i.kids}명 ${won(kc)}원 = ${won(afterKids)}원` : "") +
      (i.ratio !== 100 ? ` × ${i.ratio}% = ${won(calcTax)}원(10원 미만 버림)` : "") +
      (small ? " → 1천원 미만이라 떼지 않음(소득세법 제86조 1호)" : ""),
  );
  steps.push(`지방소득세: 소득세 ${won(tax)}원 × 10% = ${won(local)}원(10원 미만 버림)`);

  const deductions = lines.reduce((a, x) => a + x.amount, 0);
  const net = i.gross - deductions;
  steps.push(`실수령액: 세전 ${won(i.gross)}원 − 공제 합계 ${won(deductions)}원 = ${won(net)}원`);

  if (i.nonTax > 200_000) warnings.push(`비과세 ${won(i.nonTax)}원을 모두 과세에서 뺐습니다. 식사대는 월 20만원까지, 6세 이하 자녀 보육수당은 자녀 1명당 월 20만원까지만 비과세입니다(소득세법 제12조제3호러목·머목).`);
  if (i.year === 2027) warnings.push("2027년 장기요양보험료율(0.9994%)은 위원회 의결값이고 시행령 개정 전입니다. 건강보험료 상한·하한(2027년분)과 국민연금 기준소득월액 상한·하한(2027년 7월분부터)은 고시 전이라 지금 값을 썼습니다.");
  if (taxable > 10_000_000) warnings.push("월 과세 급여 1,000만원 초과분은 간이세액표 비고의 산식으로 계산했습니다.");
  return { ok: true, taxable, lines, deductions, net, steps, warnings };
}
