/**
 * 납부지연가산세 이자율·국세환급가산금 이율 연혁.
 *
 * 모두 국가법령정보센터 연혁본에서 조문을 하나씩 열어 옮겼다(2026-12-12).
 * 값은 조문 표기 그대로 분자·분모로 적는다(반올림 오차를 피하려고).
 */

export interface RatePeriod {
  /** 이 이율이 적용되기 시작한 날 YYYY-MM-DD (그 개정 조문의 시행일) */
  from: string;
  /** 분자 */
  num: number;
  /** 분모 */
  den: number;
  /** 조문 표기 */
  text: string;
  /** 근거 (공포번호·시행일) */
  source: string;
}

/**
 * 납부지연가산세(옛 납부불성실가산세) 이자율 — 1일 기준.
 * 「국세기본법 시행령」 제27조의4 제1항(법 제47조의4 제1항 제1호·제2호, 제47조의5 제1항 제2호).
 *
 * 기간이 개정 전후에 걸치면 기간별로 나눠 적용한다:
 * - 대통령령 제29534호 부칙 제9조: 시행 전에 납부기한이 지났어도 시행일 전일까지의 기간은 종전 이자율.
 * - 대통령령 제32424호 부칙 제6조: 시행일 전 기간분은 종전 이자율, 시행 이후 기간분은 개정 이자율.
 *
 * 2011.1.1. 시행본(대통령령 제22572호)보다 앞선 판은 확인하지 않았다. 그 전 기간은 이 표로 계산하지 않는다.
 * 2026.7.1.부터 이 1일 이자율은 법정납부기한 다음 날부터 납부고지일 전날까지의 기간에만 쓴다(법 제47조의4 제1항 제1호).
 * 납부고지 뒤(지정납부기한 다음 날부터)는 아래 LATE_PAYMENT_MONTHLY_RATE 를 쓴다.
 */
export const LATE_PAYMENT_DAILY_RATES: RatePeriod[] = [
  { from: "2011-01-01", num: 3, den: 10_000, text: "1일 1만분의 3", source: "대통령령 제22572호(2011.1.1. 시행본에서 확인)" },
  { from: "2019-02-12", num: 25, den: 100_000, text: "1일 10만분의 25", source: "대통령령 제29534호(2019.2.12. 시행)" },
  { from: "2022-02-15", num: 22, den: 100_000, text: "1일 10만분의 22", source: "대통령령 제32424호(2022.2.15. 시행)" },
];

/**
 * 지정납부기한 뒤의 납부지연가산세 이자율 — 월 기준(2026.7.1. 시행).
 * 「국세기본법」 제47조의4 제1항 제1호의2·제2호의2, 제47조의5 제1항 제3호: 지정납부기한의 다음 날부터 납부일 전날까지
 * "경과한 개월 수"에 곱한다. 「국세기본법 시행령」 제27조의4 제2항(대통령령, 2026.2.27. 신설): 월 1만분의 67.
 *
 * - 적용: 2026.6.30. 이전에 지정납부기한이 지난 경우는 종전 규정으로 계산한다(법률 제21212호 부칙 제3조·제4조).
 * - 납부고지서별·세목별 세액이 150만원 미만이면 적용하지 않는다(법 제47조의4 제8항).
 * - 기간은 5년을 넘지 못한다(법 제47조의4 제7항).
 * - "경과한 개월 수": 법률 제21212호 제개정이유는 "지정납부기한의 다음 날부터 1개월이 경과할 때마다 납부지연가산세를
 *   산정"한다고 적고, 국세청 안내(납부지연가산세 개정 안내, 2026.6.26.)도 "매 1개월이 경과하는 때마다 산출"이라고 적는다.
 *   기간 계산은 민법에 따른다(법 제4조). 1개월 미만 기간을 0으로 본다는 문장이나 계산 예시는 찾지 못해 계산 함수는 두지 않았다.
 */
export const LATE_PAYMENT_MONTHLY_RATE = {
  from: "2026-07-01",
  num: 67,
  den: 10_000,
  text: "월 1만분의 67",
  source: "대통령령(2026.2.27. 공포, 2026.7.1. 시행본) 제27조의4 제2항, 법률 제21212호 부칙 제1조 단서·제3조·제4조",
} as const;

/**
 * 국세환급가산금 이율 — 연 기준.
 * 「국세기본법 시행령」 제43조의3 제2항 본문, 「국세기본법 시행규칙」 제19조의3(2012.2.28. 신설, 2012.3.1. 시행).
 * 2012.3.1. 전에는 이 조문이 없었다(그 전 이율은 수록하지 않음).
 * 시행령 제43조의3 제2항 단서(가산 이율)는 넣지 않았다.
 */
export const REFUND_ANNUAL_RATES: RatePeriod[] = [
  { from: "2012-03-01", num: 40, den: 1000, text: "연 1천분의 40", source: "기획재정부령 제262호(2012.3.1. 시행)" },
  { from: "2013-03-01", num: 34, den: 1000, text: "연 1천분의 34", source: "기획재정부령 제320호(2013.2.23. 공포, 이 조문 2013.3.1. 시행)" },
  { from: "2014-03-14", num: 29, den: 1000, text: "연 1천분의 29", source: "기획재정부령 제404호(2014.3.14. 시행)" },
  { from: "2015-03-06", num: 25, den: 1000, text: "연 1천분의 25", source: "기획재정부령 제467호(2015.3.6. 시행)" },
  { from: "2016-03-07", num: 18, den: 1000, text: "연 1천분의 18", source: "기획재정부령 제543호(2016.3.7. 시행)" },
  { from: "2017-03-15", num: 16, den: 1000, text: "연 1천분의 16", source: "기획재정부령 제611호(2017.3.15. 시행)" },
  { from: "2018-03-19", num: 18, den: 1000, text: "연 1천분의 18", source: "기획재정부령 제665호(2018.3.19. 시행)" },
  { from: "2019-03-20", num: 21, den: 1000, text: "연 1천분의 21", source: "기획재정부령 제715호(2019.3.20. 시행)" },
  { from: "2020-03-13", num: 18, den: 1000, text: "연 1천분의 18", source: "기획재정부령 제771호(2020.3.13. 시행)" },
  { from: "2021-03-16", num: 12, den: 1000, text: "연 1천분의 12", source: "기획재정부령 제833호(2021.3.16. 시행)" },
  { from: "2023-03-20", num: 29, den: 1000, text: "연 1천분의 29", source: "기획재정부령 제967호(2023.3.20. 시행)" },
  { from: "2024-03-22", num: 35, den: 1000, text: "연 1천분의 35", source: "기획재정부령 제1044호(2024.3.22. 시행)" },
  { from: "2025-03-21", num: 31, den: 1000, text: "연 1천분의 31", source: "기획재정부령 제1122호(2025.3.21. 시행), 현행(2026.3.20. 시행본) 같음" },
];

/** 그 날에 적용되는 이율. 표의 첫 기간보다 앞이면 undefined */
export function rateOn(table: RatePeriod[], date: string): RatePeriod | undefined {
  let hit: RatePeriod | undefined;
  for (const p of table) if (p.from <= date) hit = p;
  return hit;
}

export interface RateSlice {
  from: string;
  /** 포함 */
  to: string;
  days: number;
  rate: RatePeriod;
}

const DAY_MS = 86_400_000;
const t = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * [from, to] (양 끝 포함) 기간을 이율이 바뀌는 날마다 잘라 준다.
 * 표의 첫 기간보다 앞선 날이 들어 있으면 undefined (계산 불가).
 */
export function splitByRate(table: RatePeriod[], from: string, to: string): RateSlice[] | undefined {
  if (to < from) return [];
  if (!rateOn(table, from)) return undefined;
  const out: RateSlice[] = [];
  let cur = from;
  while (cur <= to) {
    const rate = rateOn(table, cur)!;
    const next = table.find((p) => p.from > cur);
    const end = next && next.from <= to ? iso(t(next.from) - DAY_MS) : to;
    out.push({ from: cur, to: end, days: Math.round((t(end) - t(cur)) / DAY_MS) + 1, rate });
    cur = iso(t(end) + DAY_MS);
  }
  return out;
}
