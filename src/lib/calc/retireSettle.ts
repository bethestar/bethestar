/**
 * 4대보험 퇴직정산(근로자 부담분) — 건강보험·장기요양보험·고용보험. 2026년·2027년 퇴사분.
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
 * 2027년 퇴사분(2026-12-25 시행예정본·부칙까지 확인)
 * - 건강보험: 보험료율 1만분의 719 그대로(2027.1.1. 시행본 시행령 제44조①), 정산·보수월액·부과 기간 조문(시행령 제36조①·제39조②, 법 제69조②)도 그대로.
 *   보험료 상한·하한은 2027년분 고시 전이라 2026년분(제2025-222호)을 쓴다 → 새 고시가 나오면 RATES[2027]의 min·max를 고친다.
 * - 장기요양: 2027년 보험료율 0.9994%(시행령 개정안 2026.12.22. 국무회의 의결, 공포 전). 0.9994 ÷ 7.19 = 0.13899… → 0.1390.
 *   공포되면 화면 경고(calcSettle warnings)와 근거 문구를 시행령 제4조 공포본으로 바꾼다.
 * - 고용보험: 징수법 개정(법률 제21472호, 2026.3.17. 공포, 2027.1.1. 시행)으로 근로자분은 "보수총액"이 아니라 "보수" × 요율의 2분의 1(제13조②),
 *   월별보험료는 그달 보수로 매기고(제16조의3①), 퇴사 때 신고한 월 보수에 보험료율을 곱해 정산한다(제16조의9①, 제16조의10④).
 *   월 보수의 합계가 곧 그해 보수총액이라 산식은 2026년과 같다. 요율(시행령 제12조①2호, 1천분의 18)도 같다.
 *   달마다 10원 미만을 버리면 합계에 곱한 값과 달마다 10원 미만씩 차이 날 수 있어 화면에 적는다.
 * - 2026년 보수는 따로 신고·정산한다(부칙 제2조·제4조). 이 계산은 퇴사연도 보수만 다룬다.
 *
 * 반영하지 않은 것: 휴직·육아휴직 경감, 보험료 감면, 65세 이후 신규 고용(실업급여 보험료 면제, 징수법 제13조③), 국민연금(퇴직정산 없음), 산재(사업주 부담).
 */

export type RetireYear = 2026 | 2027;
type Rate = { num: number; den: number };

/** 근로자분 요율·건강보험료 상하한(근로자분 = 고시 금액 ÷ 2) */
export const RATES: Record<RetireYear, { health: Rate; ltc: Rate; ltcLabel: string; emp: Rate; min: number; max: number }> = {
  2026: { health: { num: 719, den: 20_000 }, ltc: { num: 1_314, den: 10_000 }, ltcLabel: "13.14%", emp: { num: 9, den: 1_000 }, min: 10_080, max: 4_591_740 },
  2027: { health: { num: 719, den: 20_000 }, ltc: { num: 1_390, den: 10_000 }, ltcLabel: "13.90%", emp: { num: 9, den: 1_000 }, min: 10_080, max: 4_591_740 },
};

/** 퇴사일이 계산할 수 있는 연도면 그 연도, 아니면 null */
export function retireYearOf(retire: string): RetireYear | null {
  const y = parse(retire)?.y;
  return y === 2026 || y === 2027 ? y : null;
}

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
      year: RetireYear;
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
  const year = retireYearOf(i.retire);
  if (!year) return { ok: false, message: "2026년과 2027년 퇴사분만 계산합니다." };
  const rate = RATES[year];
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
  let health = floor10(mul(monthlyPay, rate.health));
  let capped: "" | "min" | "max" = "";
  if (health < rate.min) {
    health = rate.min;
    capped = "min";
  }
  if (health > rate.max) {
    health = rate.max;
    capped = "max";
  }
  const ltc = floor10(mul(health, rate.ltc));
  const empDue = floor10(mul(i.total, rate.emp));
  const empMonthly = floor10(mul(monthlyPay, rate.emp));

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
    `장기요양 월 ${won(health)} × ${rate.ltcLabel} → 10원 미만 버림 ${won(ltc)}원 × ${chargeMonths}개월 = ${won(ltc * chargeMonths)}원`,
    `고용보험 ${year === 2027 ? "월 보수 합계 " : ""}${won(i.total)} × 0.9% → 10원 미만 버림 ${won(empDue)}원`,
    `정산 = 내야 할 금액 − 낸 금액 = ${sgn(total)}원`,
  ];
  const warnings: string[] = [];
  if (i.workMonths !== chargeMonths)
    warnings.push(`근무월수(${i.workMonths}개월)와 건강보험 부과월수(${chargeMonths}개월)가 다릅니다. 보수월액은 넣은 근무월수로 나누고, 보험료는 부과월수만큼 계산했습니다. 달 중간에 입사하면 두 값이 다릅니다.`);
  if (chargeMonths === 0) warnings.push("부과월수가 0개월이라 건강·장기요양 보험료가 없습니다(입사한 달에 퇴사, 1일 입사 아님).");
  if (year === 2027) {
    warnings.push("2027년 장기요양보험료는 2026년 12월 22일 국무회의에서 의결된 0.9994%로 계산했습니다. 시행령이 다르게 공포되면 금액이 바뀝니다.");
    if (capped)
      warnings.push(`건강보험료 ${capped === "min" ? "하한" : "상한"}이 적용됐습니다. 2027년분 고시 전이라 2026년 금액(근로자분 월 ${won(capped === "min" ? rate.min : rate.max)}원)을 썼고, 새 고시가 나오면 바뀝니다.`);
  }
  return { ok: true, year, chargeMonths, startMonth, endMonth, monthlyPay, capped, rows, total, steps, warnings };
}
