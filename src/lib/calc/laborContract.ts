/**
 * 근로계약서 작성기 — 법정 명시사항이 빠지지 않게 채우고, 최저임금·근로시간·휴게를 점검한다.
 *
 * 근거(2026-12-14 국가법령정보센터 현행본 확인)
 * - 근로기준법 제17조①: 임금, 소정근로시간, 제55조 휴일, 제60조 연차 유급휴가, 그 밖에 대통령령 근로조건을 명시.
 *   ②: 임금의 구성항목·계산방법·지급방법과 소정근로시간·휴일·연차를 적은 서면(전자문서 포함)을 교부.
 * - 근로기준법 시행령 제8조: 취업 장소와 종사 업무, 법 제93조1~12호(취업규칙) 사항, 기숙사 규칙.
 * - 기간제 및 단시간근로자 보호 등에 관한 법률 제17조: 기간제·단시간은 계약기간, 근로시간·휴게, 임금, 휴일·휴가,
 *   장소·업무, (단시간만) 근로일 및 근로일별 근로시간을 서면 명시.
 * - 근로기준법 제50조: 1주 40시간, 1일 8시간(휴게 제외). 제54조①: 4시간에 30분 이상, 8시간에 1시간 이상 휴게
 *   (4시간인 경우 근로자가 명시적으로 요청하면 예외, 2026.6.9 개정).
 * - 근로기준법 제55조①·시행령 제30조①: 1주 소정근로일 개근 시 주 1회 유급휴일. 제18조③: 4주 평균 1주 15시간 미만이면 제55조·제60조 미적용.
 * - 근로기준법 시행령 별표2 2호나목: 단시간근로자 1일 소정근로시간 = 4주 소정근로시간 ÷ 통상 근로자 4주 총 소정근로일수.
 * - 최저임금법 시행령 제5조①: 일급 ÷ 1일 소정근로시간, 월급 ÷ (1주 소정근로시간 + 주휴 유급시간) × (365÷7) ÷ 12.
 * - 최저임금: 2026년 시간급 10,320원(고용노동부고시 제2025-47호), 2027년 10,700원(제2026-60호, 2027.1.1 시행).
 *   2026년 금액은 고용노동부 보도자료 "2027년 10,700원, 올해 대비 380원 인상"에서 역산 확인.
 */

export const MIN_WAGE: Record<number, number> = { 2026: 10_320, 2027: 10_700 };
export const MIN_WAGE_NOTICE: Record<number, string> = { 2026: "고용노동부고시 제2025-47호", 2027: "고용노동부고시 제2026-60호" };

export const DAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;
export type Day = (typeof DAYS)[number];

export type Kind = "regular" | "fixed" | "part";
export type PayUnit = "month" | "day" | "hour";

export interface DayHours {
  start: string; // "09:00"
  end: string; // "18:00"
  breakMin: number;
}

export interface WorkInput {
  kind: Kind;
  /** 근로일(요일)과 그날 시간. 정규·기간제는 모든 근로일이 같은 시간 */
  days: Partial<Record<Day, DayHours>>;
  /** 단시간근로자 주휴 계산용: 통상 근로자 1주 소정근로일 수 */
  fullTimeDays: number;
  payUnit: PayUnit;
  pay: number;
  /** 최저임금 비교에 넣을 매월 고정 수당 합계(월급제만) */
  fixedAllowance: number;
  /** 계약 시작일 YYYY-MM-DD */
  start: string;
}

export interface WorkCheck {
  dailyHours: Partial<Record<Day, number>>;
  weekly: number;
  holidayHours: number;
  monthBase: number;
  hourly: number | null;
  minWage: number | null;
  minYear: number | null;
  issues: { tone: "warn" | "info"; text: string }[];
  steps: string[];
}

const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");
const hrs = (n: number) => `${Math.round(n * 100) / 100}시간`;

export function minutesBetween(start: string, end: string): number | null {
  const a = /^(\d{1,2}):(\d{2})$/.exec(start);
  const b = /^(\d{1,2}):(\d{2})$/.exec(end);
  if (!a || !b) return null;
  let m = Number(b[1]) * 60 + Number(b[2]) - (Number(a[1]) * 60 + Number(a[2]));
  if (m <= 0) m += 24 * 60; // 밤을 넘기는 근무
  return m;
}

export function checkWork(i: WorkInput): WorkCheck {
  const issues: WorkCheck["issues"] = [];
  const steps: string[] = [];
  const dailyHours: Partial<Record<Day, number>> = {};
  let weekly = 0;
  for (const d of DAYS) {
    const h = i.days[d];
    if (!h) continue;
    const span = minutesBetween(h.start, h.end);
    if (span === null) continue;
    const work = Math.max(0, span - (h.breakMin || 0));
    dailyHours[d] = work / 60;
    weekly += work / 60;
    // 제54조① 휴게
    const need = work >= 8 * 60 ? 60 : work >= 4 * 60 ? 30 : 0;
    if ((h.breakMin || 0) < need) {
      issues.push({
        tone: "warn",
        text:
          need === 30 && work < 8 * 60 && work === 4 * 60
            ? `${d}요일 근로 4시간에 휴게 30분 미만 — 근로자가 휴게를 쓰지 않겠다고 명시적으로 요청한 때만 가능(근로기준법 제54조① 단서)`
            : `${d}요일 근로 ${hrs(work / 60)}에 휴게 ${h.breakMin || 0}분 — ${need}분 이상 필요(근로기준법 제54조①)`,
      });
    }
    if (work > 8 * 60) issues.push({ tone: "warn", text: `${d}요일 소정근로 ${hrs(work / 60)} — 1일 8시간 초과(근로기준법 제50조②)` });
  }
  const workDays = Object.keys(dailyHours).length;
  steps.push(`1주 소정근로 ${workDays}일 ${hrs(weekly)}`);
  if (weekly > 40) issues.push({ tone: "warn", text: `1주 소정근로 ${hrs(weekly)} — 40시간 초과(근로기준법 제50조①)` });

  // 주휴 유급시간
  let holidayHours = 0;
  if (weekly < 15) {
    issues.push({ tone: "info", text: `1주 ${hrs(weekly)} — 15시간 미만이라 주휴일·연차 규정 미적용(근로기준법 제18조③)` });
    steps.push("1주 15시간 미만 → 주휴 유급시간 0");
  } else if (i.kind === "part") {
    // 별표2 2호나목: 4주 소정근로시간 ÷ 통상 근로자 4주 총 소정근로일수 = 1주 ÷ 통상 근로자 주 근로일수
    holidayHours = Math.min(8, weekly / Math.max(1, i.fullTimeDays));
    steps.push(`단시간 주휴 = 1주 ${hrs(weekly)} ÷ 통상 근로자 ${i.fullTimeDays}일 = ${hrs(holidayHours)} (시행령 별표2 2호나목)`);
  } else {
    holidayHours = workDays ? Math.min(8, weekly / workDays) : 0;
    steps.push(`주휴 = 1일 소정근로 ${hrs(holidayHours)}`);
  }

  // 최저임금법 시행령 제5조①3호: 1개월 적용기준 시간 = (1주 소정 + 주휴) × (365 ÷ 7) ÷ 12
  const monthBase = ((weekly + holidayHours) * 365) / 7 / 12;
  steps.push(`월 환산 기준시간 = (${hrs(weekly)} + ${hrs(holidayHours)}) × 365 ÷ 7 ÷ 12 = ${hrs(monthBase)} (최저임금법 시행령 제5조①3호)`);

  let hourly: number | null = null;
  if (i.pay > 0) {
    if (i.payUnit === "hour") hourly = i.pay;
    else if (i.payUnit === "day") {
      const perDay = workDays ? weekly / workDays : 0;
      hourly = perDay ? i.pay / perDay : null;
      if (hourly) steps.push(`시간급 환산 = 일급 ${won(i.pay)}원 ÷ 1일 ${hrs(perDay)} = ${won(hourly)}원 (시행령 제5조①1호)`);
    } else {
      const m = i.pay + Math.max(0, i.fixedAllowance);
      hourly = monthBase ? m / monthBase : null;
      if (hourly) steps.push(`시간급 환산 = 월 ${won(m)}원 ÷ ${hrs(monthBase)} = ${won(hourly)}원 (시행령 제5조①3호)`);
    }
  }

  const y = Number(i.start.slice(0, 4));
  const minYear = MIN_WAGE[y] ? y : null;
  const minWage = minYear ? MIN_WAGE[minYear] : null;
  if (hourly !== null && minWage !== null) {
    if (hourly < minWage) issues.push({ tone: "warn", text: `시간급 환산 ${won(hourly)}원 — ${minYear}년 최저임금 ${won(minWage)}원 미만(${MIN_WAGE_NOTICE[minYear!]})` });
    else steps.push(`${won(hourly)}원 ≥ ${minYear}년 최저임금 ${won(minWage)}원`);
  } else if (hourly !== null && i.start) {
    issues.push({ tone: "info", text: `${y}년 최저임금은 아직 넣지 않았어요. 2026·2027년만 점검합니다.` });
  }
  if (i.payUnit === "month" && i.fixedAllowance > 0) {
    issues.push({ tone: "info", text: "고정 수당 중 최저임금 산입 범위에서 빠지는 항목(최저임금법 제6조④)이 있으면 실제 판정은 달라질 수 있어요." });
  }
  return { dailyHours, weekly, holidayHours, monthBase, hourly, minWage, minYear, issues, steps };
}
