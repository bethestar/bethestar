/**
 * 퇴직소득세(직원·법인 임원) — 2023.1.1. 이후 퇴직분.
 *
 * 근거(2026-12-25 국가법령정보센터. 현행본과 2027.1.1. 시행본(소득세법 제22151호, 시행령 제36129호)을 모두 열어 같은 것을 확인)
 * - 퇴직소득공제: 소득세법 제48조①(근속연수공제·환산급여공제)·②. 지금 근속연수공제는 2023.1.1. 이후 퇴직분부터(법률 제19196호 부칙 제13조).
 * - 산출세액: 같은 법 제55조② = 과세표준 × 기본세율 ÷ 12 × 근속연수.
 * - 근속연수: 같은 법 시행령 제105조①. 1년 미만은 1년(법 제48조①). 월수는 1개월 미만을 1개월로 센다(시행규칙 별지 서식 작성방법).
 * - 임원 한도: 같은 법 제22조③④, 시행령 제42조의2⑤⑥. 넘는 금액은 근로소득.
 *   근무기간은 임원으로 실제 근무한 기간(국세청 서면-2024-원천-1030, 법규소득2013-246), 무보수 기간도 넣는다(서면-2022-법규소득-1615).
 * - 임원 손금 한도: 법인세법 시행령 제44조④⑤, 시행규칙 제22조⑤(월수, 1개월 미만은 버림). 넘는 금액은 근로소득(소득세법 시행령 제38조①13호).
 * - 정산: 소득세법 제148조, 시행령 제203조①~③⑤. 같은 해에 받은 퇴직소득은 합산이 원칙(법 제22조③, 제73조②).
 * - 과세이연: 법 제146조②, 시행령 제202조의2①·제202조의3. 받은 뒤 넣으면 분모는 원천징수세액을 뺀 금액(세후 퇴직급여액, 별지 제24호의3서식).
 * - 연금수령: 법 제129조①5호의3(실제 수령연차 10년까지 70%, 20년까지 60%, 그 뒤 50%), 한도는 시행령 제40조의2③.
 * - 기한: 법 제128조·제146조③·제147조·제164조①. 소액부징수: 법 제86조1호.
 * - 끝수: 과세표준 1원 미만·납부세액 10원 미만 버림(국고금 관리법 제47조). 단계마다 원 미만 버림(별지 제24호서식(2)).
 * - 개인지방소득세: 원천징수하는 소득세의 10%(지방세법 제103조의13①).
 *
 * 공개 사례: 국세청 누리집 "퇴직소득세 계산방법"(cntntsId=7880) 근속 20년·퇴직급여 1억원 → 산출세액 1,120,000원.
 *
 * 다루지 않는 것: 공적연금 일시금, 건설근로자 퇴직공제금, 외국납부·간접투자회사등 세액공제, 비거주자, 이연퇴직소득의 연금외수령 순서.
 */
import { shiftDeadline } from "../../data/tax-tables/holidays.ts";

export type Ymd = string;

/* ── 숫자 ─────────────────────────────────────────────── */

/** a × b ÷ c, 원 미만 버림. 큰 금액에서도 오차가 없게 BigInt로 센다 */
const mulDiv = (a: number, b: number, c: number) => Number((BigInt(a) * BigInt(b)) / BigInt(c));
const floor10 = (n: number) => Math.floor(n / 10) * 10;
const won = (n: number) => n.toLocaleString("ko-KR");

/* ── 날짜 ─────────────────────────────────────────────── */

const parts = (d: Ymd) => d.split("-").map(Number) as [number, number, number];
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
export const addDays = (d: Ymd, n: number): Ymd => {
  const [y, m, day] = parts(d);
  return iso(y, m, day + n);
};
/** 시작일에서 k개월이 꽉 찬 다음 날. 그 달에 같은 날이 없으면 다음 달 1일(민법 제160조③) */
function after(from: Ymd, k: number): Ymd {
  const [y, m, d] = parts(from);
  const last = new Date(Date.UTC(y, m - 1 + k + 1, 0)).getUTCDate();
  return d <= last ? iso(y, m + k, d) : iso(y, m + k + 1, 1);
}
/** 첫날과 끝날을 모두 넣어 센 개월수. up: 1개월 미만을 1개월로, down: 버림 */
export function monthsOf(from: Ymd, to: Ymd, how: "up" | "down" = "up"): number {
  if (!from || !to || to < from) return 0;
  const end = addDays(to, 1);
  const [a, b] = [parts(from), parts(end)];
  let k = Math.max(0, (b[0] - a[0]) * 12 + b[1] - a[1] - 1);
  while (after(from, k + 1) <= end) k++;
  return how === "up" && after(from, k) < end ? k + 1 : k;
}
const monthEnd = (y: number, m: number) => iso(y, m + 1, 0);
const later = (a: Ymd, b: Ymd) => (a > b ? a : b);
const earlier = (a: Ymd, b: Ymd) => (a < b ? a : b);
export const dot = (d: Ymd) => {
  const [y, m, day] = parts(d);
  return `${y}.${m}.${day}.`;
};

/* ── 세액 ─────────────────────────────────────────────── */

/** 근속연수공제(법 제48조①1호) */
export function yearsDeduction(n: number): number {
  if (n <= 5) return 1_000_000 * n;
  if (n <= 10) return 5_000_000 + 2_000_000 * (n - 5);
  if (n <= 20) return 15_000_000 + 2_500_000 * (n - 10);
  return 40_000_000 + 3_000_000 * (n - 20);
}
/** 환산급여공제(법 제48조①2호): [상한, 그 구간 시작까지의 공제, 구간 시작, 비율%] */
const PAY_BANDS: [number, number, number, number][] = [
  [8_000_000, 0, 0, 100],
  [70_000_000, 8_000_000, 8_000_000, 60],
  [100_000_000, 45_200_000, 70_000_000, 55],
  [300_000_000, 61_700_000, 100_000_000, 45],
  [Infinity, 151_700_000, 300_000_000, 35],
];
/** 기본세율(법 제55조①): [상한, 누적세액, 구간 시작, 세율%] */
const TAX_BANDS: [number, number, number, number][] = [
  [14_000_000, 0, 0, 6],
  [50_000_000, 840_000, 14_000_000, 15],
  [88_000_000, 6_240_000, 50_000_000, 24],
  [150_000_000, 15_360_000, 88_000_000, 35],
  [300_000_000, 37_060_000, 150_000_000, 38],
  [500_000_000, 94_060_000, 300_000_000, 40],
  [1_000_000_000, 174_060_000, 500_000_000, 42],
  [Infinity, 384_060_000, 1_000_000_000, 45],
];
const band = (bands: typeof TAX_BANDS, n: number) => {
  const b = bands.find(([max]) => n <= max)!;
  return { value: b[1] + mulDiv(n - b[2], b[3], 100), pct: b[3] };
};
export const payDeduction = (converted: number) => band(PAY_BANDS, converted).value;

export interface TaxLine {
  /** ㉘ 퇴직소득 */
  income: number;
  months: number;
  /** ㉗ 근속연수 */
  years: number;
  /** ㉙ 근속연수공제 */
  yearsDed: number;
  /** ㉚ 환산급여 */
  converted: number;
  /** ㉛ 환산급여별공제 */
  payDed: number;
  /** ㉜ 과세표준 */
  base: number;
  ratePct: number;
  /** ㉝ 환산산출세액 */
  convertedTax: number;
  /** ㉞ 산출세액 */
  tax: number;
}

export function taxOf(income: number, months: number): TaxLine {
  const years = Math.max(1, Math.ceil(months / 12));
  const yearsDed = Math.min(income, yearsDeduction(years));
  const converted = mulDiv(income - yearsDed, 12, years);
  const payDed = payDeduction(converted);
  const base = converted - payDed;
  const t = band(TAX_BANDS, base);
  return { income, months, years, yearsDed, converted, payDed, base, ratePct: t.pct, convertedTax: t.value, tax: mulDiv(t.value, years, 12) };
}

/* ── 입력·결과 ────────────────────────────────────────── */

export interface Prior {
  from: Ymd;
  to: Ymd;
  /** 과세대상 퇴직급여(영수증 ⑰) */
  amount: number;
  /** 신고대상세액 소득세(영수증 ㊲) */
  tax: number;
  /** 연금계좌에 넣어 떼지 않은 세액이 있으면 실제로 뗀 소득세. null 이면 모두 뗀 것 */
  withheld: number | null;
}

export interface RetireInput {
  who: "staff" | "exec";
  /** 입사일 또는 직전 중간정산일의 다음 날 */
  start: Ymd;
  retire: Ymd;
  /** 비우면 퇴직일 */
  pay: Ymd;
  amount: number;
  nontax: number;
  /** 퇴직금 계산에서 뺀 개월수 */
  excluded: number;
  priors: Prior[];
  irp: "none" | "direct" | "after";
  /** null 이면 넣을 수 있는 금액 전부 */
  irpAmount: number | null;
  pensionYears: number;
  /* 임원 */
  execStart: Ymd;
  /** 정관·위임 규정에 따른 금액. null 이면 규정 없음 */
  ruleAmount: number | null;
  /** 퇴직 전 1년 총급여(규정이 없을 때) */
  pay1y: number;
  /** 2019.12.31.부터 소급 3년 총급여 */
  pay2019: number;
  /** 퇴직일부터 소급 3년 총급여 */
  pay3y: number;
  /** 2011.12.31.에 퇴직했다면 규정에 따라 받을 금액을 고르면 그 금액, null 이면 기간 비율 */
  rule2011: number | null;
}

export interface Window {
  from: Ymd;
  to: Ymd;
  months: number;
}

/** 임원 총급여를 넣을 기간. 화면 칸 이름과 계산이 같이 쓴다 */
export function execWindows(i: Pick<RetireInput, "start" | "retire" | "execStart">) {
  const w = (from: Ymd, to: Ymd): Window | null => (to < from ? null : { from, to, months: monthsOf(from, to) });
  const exec = later(i.execStart || i.start, i.start);
  const back = (to: Ymd, years: number) => {
    // 끝날을 넣어 센 n년의 첫날
    const [y, m, d] = parts(addDays(to, 1));
    const last = new Date(Date.UTC(y - years, m, 0)).getUTCDate();
    return iso(y - years, m, Math.min(d, last));
  };
  return {
    exec,
    /** 배수 3배 구간의 근무기간 */
    term2019: w(later(exec, "2012-01-01"), earlier(i.retire, "2019-12-31")),
    term2020: w(later(exec, "2020-01-01"), i.retire),
    /** 총급여 평균을 내는 기간 */
    avg2019: exec <= "2019-12-31" ? w(later(exec, "2017-01-01"), "2019-12-31") : null,
    avg3y: w(later(later(exec, "2020-01-01"), back(i.retire, 3)), i.retire),
    last1y: w(later(i.start, back(i.retire, 1)), i.retire),
    before2012: w(i.start, "2011-12-31"),
  };
}

export interface ExecResult {
  corpLimit: number;
  corpMonths: number;
  corpExcess: number;
  /** 손금 한도 안의 퇴직급여 */
  within: number;
  before2012: number;
  limit2019: number;
  limit2020: number;
  limit: number;
  /** 한도와 견주는 금액 = within − before2012 */
  compared: number;
  incomeExcess: number;
  /** 직원으로 일한 기간도 넣어 센 한도(직원 기간이 있을 때만) */
  limitWithStaff: number | null;
  windows: ReturnType<typeof execWindows>;
}

export interface Combined {
  line: TaxLine;
  priorTax: number;
  /** ㊲ 신고대상세액. 음수면 돌려받는 쪽 */
  due: number;
  refund: number;
  /** 연금계좌에 남은 이연퇴직소득세에서 줄이는 금액(시행령 제203조⑤) */
  deferredCut: number;
}

export type RetireResult =
  | { ok: false; message: string }
  | {
      ok: true;
      exec: ExecResult | null;
      /** 근로소득으로 넘어가는 금액 */
      wage: number;
      /** 이번 퇴직소득금액 */
      income: number;
      line: TaxLine;
      /** 합산하지 않은(또는 같은 해 것만 합산한) 계산과 모두 합산한 계산. 이전 퇴직금이 없으면 null */
      separate: Combined | null;
      all: Combined | null;
      mustCombine: boolean;
      chosen: "none" | "separate" | "all";
      /** ㊲ */
      due: number;
      refund: number;
      /** 환급 소득세의 10% */
      refundLocal: number;
      deferredCut: number;
      irpAmount: number;
      irpMax: number;
      /** ㊶ 이연퇴직소득세 */
      deferred: number;
      /** ㊻ 차감원천징수세액 */
      tax: number;
      local: number;
      /** 받은 뒤 넣을 때: 먼저 뗀 세액과 돌려받아 계좌로 들어가는 세액 */
      first: { tax: number; local: number; backTax: number; backLocal: number } | null;
      cash: number;
      pension: { years: number; lump: number; tax: number; saved: number; perYear: number; keepPct: number } | null;
      dates: { paid: Ymd; deemed: boolean; withhold: Ymd; rollover: Ymd; receipt: Ymd; statement: Ymd };
      warnings: string[];
      steps: string[];
    };

/** 겹치거나 이어진 기간을 합친 개월수(시행령 제203조③: 월수를 더하고 겹친 월수를 뺀다) */
export function unionMonths(ranges: { from: Ymd; to: Ymd }[]): number {
  const s = [...ranges].sort((a, b) => (a.from < b.from ? -1 : 1));
  let total = 0;
  let cur = { ...s[0] };
  for (const r of s.slice(1)) {
    if (r.from <= addDays(cur.to, 1)) cur.to = later(cur.to, r.to);
    else {
      total += monthsOf(cur.from, cur.to);
      cur = { ...r };
    }
  }
  return total + monthsOf(cur.from, cur.to);
}

function execOf(i: RetireInput, gross: number): ExecResult {
  const w = execWindows(i);
  const corpMonths = monthsOf(i.start, i.retire, "down");
  const corpLimit = i.ruleAmount ?? mulDiv(i.pay1y, corpMonths, 120);
  const corpExcess = Math.max(0, gross - corpLimit);
  const within = gross - corpExcess;
  const before2012 = !w.before2012 ? 0 : i.rule2011 !== null ? Math.min(within, i.rule2011) : mulDiv(within, w.before2012.months, monthsOf(i.start, i.retire));
  /** 총급여 × 12 ÷ 평균 개월 × 1/10 × 근무개월 ÷ 12 × 배수 */
  const part = (sum: number, avg: Window | null, months: number, times: number) => (avg && months ? mulDiv(sum, months * times, avg.months * 10) : 0);
  const limit2019 = part(i.pay2019, w.avg2019, w.term2019?.months ?? 0, 3);
  const limit2020 = part(i.pay3y, w.avg3y, w.term2020?.months ?? 0, 2);
  const limit = limit2019 + limit2020;
  const compared = within - before2012;
  // 직원 기간(2012년 이후)이 이번 퇴직금에 들어 있으면, 그 기간도 세었을 때의 한도를 견줘 보인다
  const whole = execWindows({ ...i, execStart: i.start });
  const staff = w.exec > later(i.start, "2012-01-01");
  const limitWithStaff = staff
    ? part(i.pay2019, w.avg2019, whole.term2019?.months ?? 0, 3) + part(i.pay3y, w.avg3y, whole.term2020?.months ?? 0, 2)
    : null;
  return { corpLimit, corpMonths, corpExcess, within, before2012, limit2019, limit2020, limit, compared, incomeExcess: Math.max(0, compared - limit), limitWithStaff, windows: w };
}

const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

export function calcRetireIncome(i: RetireInput): RetireResult {
  const no = (message: string): RetireResult => ({ ok: false, message });
  if (!isDate(i.start) || !isDate(i.retire)) return no("입사일과 퇴직일을 넣으면 계산합니다.");
  if (i.start > i.retire) return no("퇴직일이 입사일보다 빠릅니다.");
  if (i.retire < "2023-01-01" || i.retire > "2027-12-31") return no("2023년부터 2027년까지의 퇴직을 계산합니다. 근속연수공제가 2023년 퇴직분부터 바뀌었습니다.");
  if (i.pay && i.pay < i.retire) return no("지급일이 퇴직일보다 빠릅니다.");
  if (i.amount <= 0) return no("퇴직급여를 넣으면 계산합니다.");
  const gross = i.amount - i.nontax;
  if (gross < 0) return no("비과세 금액이 퇴직급여보다 큽니다.");
  if (i.who === "exec" && i.execStart && i.execStart > i.retire) return no("임원 선임일이 퇴직일보다 늦습니다.");
  const all = monthsOf(i.start, i.retire);
  if (i.excluded >= all) return no("뺄 기간이 근무기간보다 깁니다.");
  for (const p of i.priors) {
    if (!isDate(p.from) || !isDate(p.to) || p.amount <= 0) return no("이미 받은 퇴직금의 기간과 금액을 넣으면 계산합니다.");
    if (p.from > p.to || p.to > i.retire) return no("이미 받은 퇴직금의 기간을 다시 넣어 주세요. 시작일이 끝나는 날보다 늦거나, 이번 퇴직일보다 뒤입니다.");
  }

  const warnings: string[] = [];
  const steps: string[] = [];
  const exec = i.who === "exec" ? execOf(i, gross) : null;
  if (exec) {
    if (i.ruleAmount === null && i.pay1y <= 0) return no("퇴직 전 1년 총급여를 넣으면 계산합니다.");
    if (exec.windows.avg3y && i.pay3y <= 0) return no("퇴직 전 3년 총급여를 넣으면 계산합니다.");
    if (exec.windows.avg2019 && i.pay2019 <= 0) return no("2019년까지 3년 총급여를 넣으면 계산합니다.");
    steps.push(
      i.ruleAmount !== null
        ? `법인 손금 한도: 정관·규정 금액 ${won(exec.corpLimit)}원. 넘는 금액 ${won(exec.corpExcess)}원`
        : `법인 손금 한도: 1년 총급여 ${won(i.pay1y)} × 10% × ${exec.corpMonths}개월 ÷ 12 = ${won(exec.corpLimit)}원. 넘는 금액 ${won(exec.corpExcess)}원`,
    );
    const { before2012, avg2019, term2019, avg3y, term2020 } = exec.windows;
    if (before2012)
      steps.push(
        i.rule2011 !== null
          ? `2011년까지의 몫(한도에서 뺌): 2011.12.31. 규정 금액 ${won(exec.before2012)}원`
          : `2011년까지의 몫(한도에서 뺌): ${won(exec.within)} × ${before2012.months} ÷ ${all}개월 = ${won(exec.before2012)}원`,
      );
    if (avg2019 && term2019)
      steps.push(`2012~2019년 한도: 총급여 ${won(i.pay2019)} ÷ ${avg2019.months}개월 × 12 × 10% × ${term2019.months}개월 ÷ 12 × 3배 = ${won(exec.limit2019)}원`);
    if (avg3y && term2020) steps.push(`2020년부터 한도: 총급여 ${won(i.pay3y)} ÷ ${avg3y.months}개월 × 12 × 10% × ${term2020.months}개월 ÷ 12 × 2배 = ${won(exec.limit2020)}원`);
    steps.push(`임원 한도 ${won(exec.limit)}원과 견줄 금액 ${won(exec.compared)}원. 넘는 금액 ${won(exec.incomeExcess)}원은 근로소득`);
  }
  const wage = exec ? exec.corpExcess + exec.incomeExcess : 0;
  const income = gross - wage;

  /* 세액과 정산 */
  const line = taxOf(income, all - i.excluded);
  const year = i.retire.slice(0, 4);
  const sameYear = i.priors.filter((p) => p.to.slice(0, 4) === year);
  const mustCombine = sameYear.length > 0;
  const combine = (ps: Prior[]): Combined => {
    const l = ps.length === 0 ? line : taxOf(income + ps.reduce((a, p) => a + p.amount, 0), Math.max(1, unionMonths([{ from: i.start, to: i.retire }, ...ps]) - i.excluded));
    const priorTax = ps.reduce((a, p) => a + p.tax, 0);
    const due = l.tax - priorTax;
    const held = ps.reduce((a, p) => a + (p.withheld ?? p.tax), 0);
    const refund = due < 0 ? Math.min(-due, held) : 0;
    return { line: l, priorTax, due, refund, deferredCut: due < 0 ? -due - refund : 0 };
  };
  const base = combine(sameYear);
  const whole = i.priors.length > sameYear.length ? combine(i.priors) : null;
  const useAll = whole !== null && whole.due < base.due;
  const pick = useAll ? whole : base;
  const separate = i.priors.length ? base : null;
  const chosen = i.priors.length === 0 ? "none" : useAll || (mustCombine && !whole) ? "all" : "separate";
  const L = pick.line;
  steps.push(
    `근속연수: ${L.months}개월 ÷ 12 = ${L.years}년(1년 미만은 1년)${i.excluded ? `, 뺀 기간 ${i.excluded}개월 반영` : ""}`,
    `근속연수공제 ${won(L.yearsDed)}원 → 환산급여 (${won(L.income)} − ${won(L.yearsDed)}) × 12 ÷ ${L.years} = ${won(L.converted)}원`,
    `과세표준: 환산급여 − 환산급여공제 ${won(L.payDed)} = ${won(L.base)}원`,
    `환산산출세액(세율 ${L.ratePct}% 구간) ${won(L.convertedTax)}원 × ${L.years} ÷ 12 = 산출세액 ${won(L.tax)}원`,
  );
  if (pick.priorTax || L !== line) steps.push(`이미 지급된 퇴직소득 세액을 뺌: ${won(L.tax)} − ${won(pick.priorTax)} = ${pick.due < 0 ? "−" : ""}${won(Math.abs(pick.due))}원`);

  /* 연금계좌(IRP) */
  const due = Math.max(0, pick.due);
  const small = (n: number) => (n < 1_000 ? 0 : floor10(n));
  const localOf = (t: number) => floor10(Math.floor(t / 10));
  const firstTax = small(due);
  const firstLocal = localOf(firstTax);
  const irpMax = i.irp === "after" ? Math.max(0, income - firstTax - firstLocal) : income;
  const irpAmount = i.irp === "none" ? 0 : Math.min(irpMax, i.irpAmount ?? irpMax);
  if (i.irp !== "none" && i.irpAmount !== null && i.irpAmount > irpMax) warnings.push(`연금계좌에 넣어 세금을 미룰 수 있는 금액은 ${won(irpMax)}원까지입니다. 이 금액으로 계산했습니다.`);
  const deferred = irpAmount > 0 && irpMax > 0 ? mulDiv(due, irpAmount, irpMax) : 0;
  let tax: number, local: number, cash: number;
  let first: Extract<RetireResult, { ok: true }>["first"] = null;
  if (i.irp === "after") {
    const backTax = Math.min(firstTax, irpAmount === irpMax ? firstTax : floor10(deferred));
    const backLocal = localOf(backTax);
    first = { tax: firstTax, local: firstLocal, backTax, backLocal };
    tax = firstTax - backTax;
    local = firstLocal - backLocal;
    cash = income - firstTax - firstLocal - irpAmount;
  } else {
    tax = small(due - deferred);
    local = localOf(tax);
    cash = income - irpAmount - tax - local;
  }
  if (cash < 0) {
    warnings.push(`합산한 세액이 이번 퇴직소득보다 커서 이번 퇴직금에서 떼고도 ${won(-cash)}원이 모자랍니다.`);
    cash = 0;
  }
  if (irpAmount > 0 && due > 0) steps.push(`이연퇴직소득세: ${won(due)} × ${won(irpAmount)} ÷ ${won(irpMax)} = ${won(deferred)}원`);
  steps.push(`이번에 떼는 소득세 ${won(tax)}원(10원 미만 버림), 지방소득세 10% ${won(local)}원`);
  if (due > 0 && due - deferred > 0 && due - deferred < 1_000 && i.irp !== "after") warnings.push("떼는 소득세가 1,000원 미만이라 걷지 않습니다(소득세법 제86조1호).");

  const N = Math.min(40, Math.max(10, Math.floor(i.pensionYears) || 10));
  let pension: Extract<RetireResult, { ok: true }>["pension"] = null;
  if (deferred > 0) {
    const weight = 7 * Math.min(N, 10) + 6 * Math.min(Math.max(N - 10, 0), 10) + 5 * Math.max(N - 20, 0);
    const lump = deferred + Math.floor(deferred / 10);
    const t = mulDiv(deferred, weight, N * 10);
    const pTax = t + Math.floor(t / 10);
    pension = { years: N, lump, tax: pTax, saved: lump - pTax, perYear: Math.floor(irpAmount / N), keepPct: Math.round((weight * 100) / (N * 10)) };
  }

  /* 기한 */
  const [ry, rm] = parts(i.retire);
  const actual = i.pay || i.retire;
  const limitDay = rm <= 11 ? `${ry}-12-31` : monthEnd(ry + 1, 2);
  const deemed = actual > limitDay;
  const paid = deemed ? limitDay : actual;
  const [py, pm] = parts(paid);
  const dates = {
    paid,
    deemed,
    withhold: shiftDeadline(iso(py, pm + 1, 10)).date,
    rollover: addDays(actual, 60),
    receipt: monthEnd(py, pm + 1),
    statement: shiftDeadline(`${ry + 1}-03-10`).date,
  };
  if (deemed) warnings.push(`${dot(limitDay)}까지 주지 않으면 그날 준 것으로 보고 소득세를 뗍니다(소득세법 제147조).`);

  return {
    ok: true, exec, wage, income, line, separate, all: whole, mustCombine, chosen, due, refund: pick.refund, refundLocal: localOf(pick.refund), deferredCut: pick.deferredCut,
    irpAmount, irpMax, deferred, tax, local, first, cash, pension, dates, warnings, steps,
  };
}
