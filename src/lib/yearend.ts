import { shiftDeadline } from "@/data/tax-tables/holidays";

/**
 * 연말정산 도우미(2026년 귀속) 일정과 직원별 체크 항목.
 *
 * 근거(2026-12-20 확인):
 * - 일괄제공 동의(2026.12.1~2027.1.19)·근로자 명단 등록(~2027.1.14)·국세청→회사 자료 제공(2027.1.20 예정, 1~2일 더 걸릴 수 있음):
 *   국세청 2026.12.2 안내 https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?nttSn=1356610 (법정 기한이 아닌 국세청 일정이라 공휴일 미루기 안 함)
 * - 간소화 서비스 개통 2027.1.15, 조회되지 않는 의료비 신고센터 1.15~1.17, 지급명세서 홈택스 제출시스템 개통 2.1:
 *   국세청 2026.12.16 보도자료 https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?nttSn=1356780
 *   (환급금 지급 법정기한 4.9는 보도자료에 근거 조문이 없어 넣지 않음)
 * - 공제신고서: 해당 과세기간의 다음 연도 2월분 근로소득을 받기 전에 원천징수의무자에게 제출(소득세법 제140조 제1항).
 *   내지 않으면 본인 기본공제와 표준세액공제만 적용(같은 법 제137조 제3항).
 * - 연말정산: 다음 연도 2월분 근로소득을 지급할 때(제137조 제1항). 추가 납부세액 10만원 초과면 2~4월분에서 나눠 징수 가능(같은 조 제4항).
 * - 2월 징수분 원천세 납부: 다음 달 10일(제128조 제1항). 반기별 납부 사업장은 그 반기 마지막 달의 다음 달 10일, 즉 7월 10일(같은 조 제2항). 근로소득 지급명세서: 다음 연도 3월 10일(제164조 제1항).
 *   이 둘은 법정 기한이라 국세기본법 제5조 제1항에 따라 공휴일이면 미룬다(shiftDeadline).
 * 소득세법 조문은 korean-law 도구로 현행본(2026.7.1 시행)을 확인했다.
 */

export const YEAREND_YEAR = 2026;
export const NTS_NOTICE_URL = "https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?nttSn=1356610";
export const NTS_OPEN_URL = "https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?nttSn=1356780";

export interface YearendStep {
  key: string;
  /** 시작일(기간인 경우) */
  start?: string;
  /** 마지막 날. payday면 2월 급여일(사용자 입력), month면 그 달 안 날짜 미정 */
  end: string | "payday" | "month";
  /** month일 때 그 달(YYYY-MM) */
  month?: string;
  /** 기한이 아니라 그날 일어나는 일(앞에 ~를 붙이지 않음) */
  event?: true;
  /** 이 날이 지나야 지난 단계로 본다(늦어질 수 있는 일정). 없으면 end 다음 날부터 */
  pastAfter?: string;
  title: string;
  /** 가로 타임라인 점 아래 짧은 이름 */
  short: string;
  who: string;
  note?: string;
  basis: string;
  basisUrl?: string;
}

const due310 = shiftDeadline(`${YEAREND_YEAR + 1}-03-10`).date;

export const YEAREND_STEPS: YearendStep[] = [
  {
    key: "list",
    end: `${YEAREND_YEAR + 1}-01-14`,
    title: "근로자 명단 등록",
    short: "명단",
    who: "회사",
    note: "홈택스 편리한 연말정산에서 일괄제공 받을 직원 명단을 등록·수정",
    basis: "국세청 2026.12.2 안내",
    basisUrl: NTS_NOTICE_URL,
  },
  {
    key: "open",
    end: `${YEAREND_YEAR + 1}-01-15`,
    event: true,
    title: "간소화 서비스 개통",
    short: "개통",
    who: "국세청",
    note: "근로자가 홈택스에서 공제 증빙을 조회·내려받을 수 있어요(개통 예정일). 조회되지 않는 의료비는 1월 15일~17일 의료비 신고센터에 신고할 수 있어요.",
    basis: "국세청 2026.12.16 보도자료",
    basisUrl: NTS_OPEN_URL,
  },
  {
    key: "consent",
    start: `${YEAREND_YEAR}-12-01`,
    end: `${YEAREND_YEAR + 1}-01-19`,
    title: "간소화 자료 일괄제공 동의",
    short: "동의",
    who: "근로자·부양가족",
    note: "홈택스에서 동의(세무서 서면도 가능). 부양가족 자료는 부양가족도 동의해야 회사로 감",
    basis: "국세청 2026.12.2 안내",
    basisUrl: NTS_NOTICE_URL,
  },
  {
    key: "deliver",
    end: `${YEAREND_YEAR + 1}-01-20`,
    event: true,
    title: "국세청이 회사에 간소화 자료 제공",
    short: "자료",
    who: "국세청 → 회사",
    pastAfter: `${YEAREND_YEAR + 1}-01-22`,
    note: "파일 생성에 시간이 걸리면 1~2일 더 걸릴 수 있어요.",
    basis: "국세청 2026.12.2 안내",
    basisUrl: NTS_NOTICE_URL,
  },
  {
    key: "form",
    end: "payday",
    title: "공제신고서·증빙 제출",
    short: "신고서",
    who: "근로자 → 회사",
    note: "2월 급여 받기 전까지. 안 내면 본인 기본공제·표준세액공제만 적용",
    basis: "소득세법 제140조 제1항, 제137조 제3항",
  },
  {
    key: "settle",
    end: "payday",
    title: "2월 급여 때 연말정산",
    short: "정산",
    who: "회사",
    note: "추가 납부세액이 10만원을 넘으면 2~4월분 급여에서 나눠 걷을 수 있어요.",
    basis: "소득세법 제137조 제1항·제4항",
  },
  {
    key: "file",
    end: due310,
    title: "원천세 납부·근로소득 지급명세서 제출",
    short: "제출",
    who: "회사",
    note: "2월 급여에서 걷은 세금 납부와 지급명세서 제출. 원천세 반기별 납부 사업장은 세금 납부만 7월 10일까지예요. 지급명세서는 2월 1일부터 홈택스로 낼 수 있어요.",
    basis: "소득세법 제128조 제1항·제2항, 제164조 제1항",
  },
];

/** 직원별 체크 칸 */
export const CHECKS = [
  { key: "list", short: "명단", label: "명단 등록", hint: "회사가 홈택스에 이 직원을 등록했는지" },
  { key: "consent", short: "동의", label: "일괄제공 동의", hint: "직원(과 부양가족)이 홈택스에서 동의했는지" },
  { key: "form", short: "신고서", label: "공제신고서", hint: "소득·세액 공제신고서를 받았는지" },
  { key: "docs", short: "서류", label: "추가 서류", hint: "간소화에 없는 영수증, 이직자는 전 근무지 원천징수영수증 등을 받았는지(없으면 체크)" },
] as const;

export type CheckKey = (typeof CHECKS)[number]["key"];

export interface Employee {
  id: string;
  name: string;
  done: Partial<Record<CheckKey, true>>;
}

/** M월 D일 */
export function md(date: string): string {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;
}

/** today 기준 남은 날(음수면 지남) */
export function daysLeft(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** 단계의 마지막 날(급여일 미입력·날짜 미정이면 null) */
export function stepEnd(s: YearendStep, payday: string | null): string | null {
  if (s.end === "payday") return payday;
  if (s.end === "month") return null;
  return s.end;
}

/** 직원에게 보낼 안내 문구. 회사 할 일(명단 등록)은 넣지 않는다. 빠진 게 없으면 null. */
export function reminderText(e: Employee, payday: string | null, today?: string): string | null {
  const lines: string[] = [];
  if (!e.done.consent) lines.push(`- 간소화 자료 일괄제공 동의: ${md(`${YEAREND_YEAR + 1}-01-19`)}까지 홈택스에서 동의해 주세요. 부양가족 자료도 받으려면 부양가족도 동의해야 해요.`);
  if (!e.done.form) lines.push(`- 소득·세액 공제신고서: ${payday ? `${md(payday)}(2월 급여일) 전까지` : "2월 급여일 전까지"} 회사에 내 주세요. 안 내면 본인 기본공제·표준세액공제만 적용돼요.`);
  if (!e.done.docs) {
    lines.push("- 추가 서류: 간소화 자료에 없는 영수증 등이 있으면 공제신고서와 함께 내 주세요. 올해 회사를 옮겼다면 전 근무지 근로소득원천징수영수증도 내 주세요.");
    const medDue = `${YEAREND_YEAR + 1}-01-17`;
    if (!today || daysLeft(medDue, today) >= 0) lines.push(`- 의료비: 간소화 자료에서 조회되지 않으면 ${md(medDue)}까지 의료비 신고센터에 신고해 주세요.`);
  }
  if (lines.length === 0) return null;
  return [`[${YEAREND_YEAR}년 귀속 연말정산 안내] ${e.name}님, 아래 항목을 확인해 주세요.`, ...lines].join("\n");
}

/** 붙여넣은 글에서 이름 목록(줄·쉼표·탭 구분, 빈 칸·중복 제거) */
export function parseNames(text: string, existing: readonly string[]): string[] {
  const seen = new Set(existing);
  const out: string[] = [];
  for (const raw of text.split(/[\n,\t]/)) {
    const n = raw.trim().slice(0, 30);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

export type StepState = "past" | "now" | "next";

/** 지난 단계인지(마지막 날이 지났거나, 날짜 미정 단계는 그 달이 지났으면) */
function isPast(s: YearendStep, today: string, payday: string | null): boolean {
  if (s.end === "month" && s.month) return today.slice(0, 7) > s.month;
  if (s.pastAfter) return daysLeft(s.pastAfter, today) < 0;
  const end = stepEnd(s, payday);
  // 2월 급여일을 안 넣었으면 3월이 지나면 지난 것으로 본다.
  if (!end && s.end === "payday") return today > `${YEAREND_YEAR + 1}-03-31`;
  return !!end && daysLeft(end, today) < 0;
}

/** 지난 단계는 past, 이미 시작한 기간이나 남은 단계 중 첫째는 now, 나머지는 next */
export function stepStates(today: string, payday: string | null): StepState[] {
  const past = YEAREND_STEPS.map((s) => isPast(s, today, payday));
  const first = past.indexOf(false);
  return YEAREND_STEPS.map((s, i) => {
    if (past[i]) return "past";
    if (i === first || (s.start && daysLeft(s.start, today) <= 0)) return "now";
    return "next";
  });
}

