/**
 * 4대보험 퇴직정산(근로자 부담분) — 건강보험·장기요양보험·고용보험. 2026년 퇴사분만.
 *
 * 근거(2026-12-14 국가법령정보센터 현행본 확인)
 * - 퇴직 시 보수월액보험료 다시 산정·정산: 국민건강보험법 시행령 제39조②.
 * - 보수월액 = 보수총액 ÷ 그 사업장에 종사한 기간의 개월수: 같은 영 제36조①.
 * - 부과 기간: 자격 취득일이 속한 달의 다음 달(1일 취득이면 그 달)부터 자격 상실일 전날이 속한 달까지: 국민건강보험법 제69조②.
 * - 건강보험료율 1만분의 719(근로자·사업주 절반씩): 같은 법 시행령 제44①, 법 제76①.
 * - 보수월액보험료 상한 9,183,480원·하한 20,160원(근로자·사업주 합계): 「월별 건강보험료액의 상한과 하한에 관한 고시」(보건복지부 제2025-222호, 2026.1.1. 시행) 제2조·제3조.
 * - 장기요양보험료 = 건강보험료 × (장기요양보험료율 ÷ 건강보험료율, 소수점 다섯째자리 반올림): 노인장기요양보험법 제9조①,
 *   장기요양보험료율 100만분의 9,448: 같은 법 시행령 제4조. 0.9448 ÷ 7.19 = 0.13140… → 0.1314.
 * - 고용보험(근로자) = 보수총액 × 실업급여 보험료율(1천분의 18)의 2분의 1: 고용산재보험료징수법 제13조②, 같은 법 시행령 제12조①2호.
 *   정산은 신고한 보수총액 × 보험료율: 같은 법 제16조의9①.
 *
 * 끝수 처리(확인 방법): 4대사회보험 정보연계센터 「4대사회보험료 모의계산」(2026년 기준) 결과를 여러 금액으로 대조해 맞춘 방식이다.
 *   건강 근로자분 = 보수월액 × 3.595%의 10원 미만 버림, 장기요양 근로자분 = 건강 근로자분 × 13.14%의 10원 미만 버림,
 *   고용 = 금액 × 0.9%의 10원 미만 버림. 끝수 처리를 정한 조문은 찾지 못했다(확실하지 않음).
 *   모의계산은 상한을 보수월액 127,725,730원으로 두어 근로자분이 4,591,730원이 되지만, 여기서는 고시의 보험료 상한(9,183,480원의 절반 4,591,740원)을 따른다.
 *
 * 2027.1.1. 시행 징수법 개정(법률 제21472호)으로 고용보험료 산정 기준이 "보수총액"에서 "보수"로 바뀐다 → 2027년 퇴사분은 따로 확인 후 추가.
 * 반영하지 않은 것: 휴직·육아휴직 경감, 보험료 감면, 65세 이후 신규 고용(실업급여 보험료 면제, 징수법 제13조③), 국민연금(퇴직정산 없음), 산재(사업주 부담).
 */

export const RETIRE_YEAR = 2026;
export const HEALTH_RATE_HALF = { num: 719, den: 20_000 }; // 3.595%
export const LTC_RATIO = { num: 1_314, den: 10_000 }; // 13.14%
export const EMP_RATE = { num: 9, den: 1_000 }; // 0.9%
export const HEALTH_MIN = 10_080; // 20,160 ÷ 2
export const HEALTH_MAX = 4_591_740; // 9,183,480 ÷ 2

const floor10 = (n: number) => Math.floor(n / 10) * 10;
const mul = (a: number, r: { num: number; den: number }) => Math.floor((a * r.num) / r.den);
const won = (n: number) => n.toLocaleString("ko-KR");
const sgn = (n: number) => (n > 0 ? `+${won(n)}` : n < 0 ? `−${won(-n)}` : "0");

export interface SettleInput {
  /** YYYY-MM-DD, 퇴사연도 전 입사면 빈 문자열 */
  hire: string;
  /** YYYY-MM-DD 마지막 근무일 */
  retire: string;
  /** 퇴사연도 1월(또는 입사)~퇴사 보수총액 */
  total: number;
  /** 보수총액을 나눌 근무월수(자격상실신고서에 적는 값) */
  workMonths: number;
  paidHealth: number;
  paidLtc: number;
  paidEmp: number;
}

export interface SettleRow {
  key: "health" | "ltc" | "emp";
  label: string;
  monthly: number;
  due: number;
  paid: number;
  diff: number;
}

export type SettleResult =
  | { ok: false; message: string }
  | {
      ok: true;
      chargeMonths: number;
      startMonth: number;
      endMonth: number;
      monthlyPay: number;
      capped: "" | "min" | "max";
      rows: SettleRow[];
      total: number;
      steps: string[];
      warnings: string[];
    };

function parse(d: string): { y: number; m: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return null;
  const y = +m[1], mo = +m[2], day = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, day));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== day) return null;
  return { y, m: mo, day };
}

/** 근무월수 기본값: 퇴사연도 안에서 입사달(또는 1월)부터 퇴사달까지 달 수(첫·끝 달 포함). */
export function defaultWorkMonths(hire: string, retire: string): number | null {
  const r = parse(retire);
  if (!r) return null;
  const h = parse(hire);
  const start = h && h.y === r.y ? h.m : 1;
  return Math.max(0, r.m - start + 1);
}

export function calcSettle(i: SettleInput): SettleResult {
  const r = parse(i.retire);
  if (!r) return { ok: false, message: "퇴사일(마지막 근무일)을 넣어 주세요." };
  if (r.y !== RETIRE_YEAR) return { ok: false, message: `${RETIRE_YEAR}년 퇴사분만 계산합니다. 2027년은 고용보험 산정 기준 개정(2027.1.1. 시행)을 반영한 뒤 추가합니다.` };
  const h = i.hire ? parse(i.hire) : null;
  if (i.hire && !h) return { ok: false, message: "입사일 형식을 확인해 주세요." };
  if (h && (h.y > r.y || (h.y === r.y && (h.m > r.m || (h.m === r.m && h.day > r.day))))) return { ok: false, message: "입사일이 퇴사일보다 늦습니다." };
  if (!(i.total > 0)) return { ok: false, message: "퇴사연도 보수총액을 넣어 주세요." };
  if (!(i.workMonths >= 1 && i.workMonths <= 12)) return { ok: false, message: "근무월수는 1~12 사이로 넣어 주세요." };

  // 국민건강보험법 제69조②: 취득일 다음 달부터(1일 취득이면 그 달), 상실일 전날(=마지막 근무일)이 속한 달까지
  const startMonth = h && h.y === r.y ? (h.day === 1 ? h.m : h.m + 1) : 1;
  const endMonth = r.m;
  const chargeMonths = Math.max(0, endMonth - startMonth + 1);

  const monthlyPay = Math.floor(i.total / i.workMonths);
  let health = floor10(mul(monthlyPay, HEALTH_RATE_HALF));
  let capped: "" | "min" | "max" = "";
  if (health < HEALTH_MIN) {
    health = HEALTH_MIN;
    capped = "min";
  }
  if (health > HEALTH_MAX) {
    health = HEALTH_MAX;
    capped = "max";
  }
  const ltc = floor10(mul(health, LTC_RATIO));
  const empDue = floor10(mul(i.total, EMP_RATE));
  const empMonthly = floor10(mul(monthlyPay, EMP_RATE));

  const rows: SettleRow[] = [
    { key: "health", label: "건강보험", monthly: health, due: health * chargeMonths, paid: i.paidHealth, diff: 0 },
    { key: "ltc", label: "장기요양", monthly: ltc, due: ltc * chargeMonths, paid: i.paidLtc, diff: 0 },
    { key: "emp", label: "고용보험", monthly: empMonthly, due: empDue, paid: i.paidEmp, diff: 0 },
  ].map((x) => ({ ...x, diff: x.due - x.paid })) as SettleRow[];
  const total = rows.reduce((a, x) => a + x.diff, 0);

  const steps = [
    `부과월수: ${startMonth}월~${endMonth}월 = ${chargeMonths}개월 (${h && h.y === r.y ? (h.day === 1 ? "1일 입사라 입사한 달부터" : "입사한 다음 달부터") : "퇴사연도 전 입사라 1월부터"}, 퇴사한 달까지)`,
    `보수월액: ${won(i.total)} ÷ ${i.workMonths}개월 = ${won(monthlyPay)}원`,
    `건강보험 월 ${won(monthlyPay)} × 3.595% → 10원 미만 버림 ${won(health)}원${capped === "min" ? " (하한 적용)" : capped === "max" ? " (상한 적용)" : ""} × ${chargeMonths}개월 = ${won(health * chargeMonths)}원`,
    `장기요양 월 ${won(health)} × 13.14% → 10원 미만 버림 ${won(ltc)}원 × ${chargeMonths}개월 = ${won(ltc * chargeMonths)}원`,
    `고용보험 ${won(i.total)} × 0.9% → 10원 미만 버림 ${won(empDue)}원`,
    `정산 = 내야 할 금액 − 낸 금액 = ${sgn(total)}원`,
  ];
  const warnings: string[] = [];
  if (i.workMonths !== chargeMonths)
    warnings.push(`근무월수(${i.workMonths}개월)와 건강보험 부과월수(${chargeMonths}개월)가 다릅니다. 보수월액은 넣은 근무월수로 나누고, 보험료는 부과월수만큼 계산했습니다. 달 중간에 입사하면 두 값이 다릅니다.`);
  if (chargeMonths === 0) warnings.push("부과월수가 0개월이라 건강·장기요양 보험료가 없습니다(입사한 달에 퇴사, 1일 입사 아님).");
  return { ok: true, chargeMonths, startMonth, endMonth, monthlyPay, capped, rows, total, steps, warnings };
}
