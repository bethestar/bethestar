/**
 * 부동산 양도소득세 — 양도 시점별(2027년 / 2028년 / 2029년 이후) 비교
 *
 * 현행 근거(2026.12.19. 국가법령정보센터 현행본으로 확인):
 * - 소득세법 제89조①3호: 1세대 1주택 비과세, 양도 당시 실지거래가액 합계 12억원 초과 고가주택은 제외.
 * - 시행령 제154조①: 비과세는 보유 2년 이상. 못 채우면 전액 과세로 계산한다(단서·⑧의 예외는 holdWaived).
 *   취득 당시 조정대상지역이면 거주 2년도 필요 — 지역은 묻지 않으므로 거주 2년 미만이면 화면에 알린다.
 * - 제95조② 표 1 보유기간별 공제율(3년 이상 6% ~ 15년 이상 30%),
 *   단서·표 2 1세대 1주택(보유 연 4%·최대 40% + 거주 연 4%·최대 40%, 거주 2~3년 8%는 보유 3년 이상).
 *   미등기양도자산(제104조③)과 제104조⑦ 중과 주택은 공제 없음.
 * - 시행령 제159조의4: 표 2의 1세대 1주택은 보유기간 중 거주기간 2년 이상.
 * - 제95조④: 보유기간은 취득일부터 양도일까지. 민법 제157조와 달리 첫날을 넣어 센다
 *   (재산46014-205, 사전-2020-법령해석재산-0604, 국심1994경6005). 거주기간도 첫날을 넣는다(서면4팀-82). 만료일은 민법 제160조.
 *   여러 번 나눠 산 기간은 보유기간 중 거주기간을 모두 더한다(재산세과-646(2009.2.24.), 재산01254-1556(1989.4.27.), 비과세 거주요건 회신).
 * - 제95조③, 시행령 제160조①: 고가주택 양도차익·공제액 × (양도가액 − 12억원) ÷ 양도가액.
 * - 제103조① 양도소득 기본공제 연 250만원.
 * - 제104조①1호 → 제55조① 누진세율, 2호(1년 이상 2년 미만 40%, 주택 60%), 3호(1년 미만 50%, 주택 70%),
 *   8호 비사업용 토지(16%~55%). 둘 이상 해당하면 큰 세액(제104조① 후단).
 * - 지방세법 제103조의3①: 양도소득 개인지방소득세 표준세율(1호 기본, 2·3호 단기, 8호 비사업용 토지 1.6~5.5%).
 * - 제104조②1호: 단기 세율의 보유기간은 상속 자산이면 피상속인 취득일부터.
 * - 끝수: 국고금 관리법 제47조① — 산출세액은 원 미만 버림으로 보여 준다(납부 단계 10원 미만 버림 전).
 *
 * 개정 근거: 소득세법 법률 제22151호(2026.12.22. 공포). 아래 "개정"은 이 법률이고, 공포본 원문과 표·조문번호를 대조했다(2026.12.22.).
 *   https://www.law.go.kr/법령/소득세법/(20280101,22151,20261222)
 * - 부칙 제1조: 2027.1.1. 시행. 단 제95조·제104조①8·9호는 2028.1.1.
 * - 부칙 제11조: 2028.1.1. 전 양도는 종전 제95조. → 2027년 양도 = 현행 장기보유 특별공제.
 * - 개정 제95조②: 주택은 "장기거주 소득공제". 표 1(일반 주택) 2029년~ 거주 2년 4% ~ 15년 30%,
 *   2028년은 표 1 거주 공제율과 보유 공제율(3년 3% ~ 15년 15%) 중 높은 것.
 *   단서·표 2(1세대 1주택) 2029년~ 거주 2년 16% ~ 10년 80%, 2028년은 보유(3년 6% ~ 10년 20%) + 거주(2년 12% ~ 10년 60%).
 *   거주 2~3년 칸은 보유 3년 이상에 한정. 공제 대상은 보유 3년 이상 주택.
 * - 개정 제95조③: 주택 외 토지·건물은 "장기보유 소득공제" = 현행 표 1과 같은 공제율.
 * - 개정 제95조④3호: 비사업용 토지는 공제 없음(2028.1.1.~).
 * - 개정 제95조⑤: 장기거주 소득공제 한도 — 납세자별 연간·주택별 10억원(2028년 과세기간 20억원),
 *   공동소유는 주택별 한도를 지분 비율로 안분.
 * - 개정 제103조①단서·④: 1세대 1주택, 보유기간 중 거주 10년 이상, 양도가액 30억원 이하(장기거주주택)
 *   → 기본공제 연 2,500만원(2027.1.1. 이후 양도, 부칙 제13조). 배우자 외 공동소유는 지분 안분
 *   (개정 §103④, 재정경제부 문답자료 48쪽), 안분액이 250만원보다 작으면 제103조① 본문의 250만원(해석).
 * - 개정 제104조①8호: 비사업용 토지 세율 26%~65%(2028.1.1. 이후 양도, 부칙 제23조).
 *
 * 법령에 직접 정한 내용이 없어 기준을 정한 것(화면에 안내):
 * 1. 2028년~ "대통령령으로 정하는 1세대 1주택"의 거주 요건은 시행령 미정 → 현행 시행령 제159조의4처럼
 *    거주 2년 미만이면 일반 주택 공제율을 적용했다.
 * 2. 고가주택에서 한도(20억·10억)를 안분 전·후 어느 금액에 적용하는지 → 법·현행 시행령에 순서가 없어
 *    재정경제부 「2026년 세제개편안 문답자료」(2026.8.3.) 37쪽 사례 ②처럼 안분한 공제액에 한도를 적용했다
 *    (75억 양도·25억 취득·10년 거주: 공제 20억·10억, 산출세액 9.23억·13.73억). 개정 시행령이 나오면 다시 대조한다.
 * 3. 납세자별 연간 한도는 같은 해 다른 양도를 반영하지 않는다(이 한 건만).
 * 4. 나눠 산 기간을 몇 년으로 바꾸는 방법(연·월·일로 더하기 / 2월 29일을 뺀 총일수 ÷ 365)을 정한 규정을 찾지 못했다.
 *    기간은 역에 따라 센다는 민법 제160조에 맞춰 연·월·일로 더하고(30일은 1개월, 해석), 연수가 달라지면 화면에 알린다.
 * 2028년 비사업용 토지 지방소득세는 지방세법 개정이 없어 현행 §103의3①8호 표(1.6~5.5%)를 쓴다.
 *
 * 계산하지 않는 것: 중과 주택(제104조⑦, 개정 제104조⑧ 한시 완화), 미등기, 분양권·조합원입주권, 주식,
 *   지정지역 비사업용 토지 추가 10%p(제104조④3호), 감면(조세특례제한법), 같은 해 여러 건 합산(제104조⑤),
 *   임대주택·어린이집·재건축 공사기간 특례(개정 제95조⑦⑧), 거주기간 의제(개정 제95조⑥).
 */

export type Asset = "house1" | "house" | "land" | "landNb";
export type Regime = "now" | "y2028" | "y2029";

/** 거주기간 한 번. to가 null이면 양도일까지 계속 거주 */
export interface ResPeriod {
  from: string;
  to: string | null;
}

export interface CgInput {
  asset: Asset;
  /** 주택(또는 자산) 전체 양도가액 */
  price: number;
  /** 전체 취득가액 */
  cost: number;
  /** 전체 필요경비(취득세·중개수수료·자본적 지출 등) */
  expense: number;
  /** 취득일 YYYY-MM-DD */
  acq: string;
  /** 거주기간(주택만, 여러 번 가능). 빈 배열이면 거주 안 함 */
  residences: ResPeriod[];
  /** 내 지분(%) */
  sharePct: number;
  /** 상속받은 자산이면 피상속인 취득일 — 단기 보유 세율(1·2년 미만) 판정용(소득세법 §104②1호) */
  inheritAcq?: string | null;
  /** 1세대 1주택인데 보유 2년을 채우지 않아도 비과세되는 경우(시행령 §154①단서, ⑧ 기간 통산) */
  holdWaived?: boolean;
  /** 공동소유자가 배우자뿐인가(기본공제 2,500만원 안분 제외, 개정 §103④) */
  spouseCo: boolean;
}

export interface CgResult {
  ok: boolean;
  error?: string;
  regime: Regime;
  sale: string;
  holdYears: number;
  resYears: number;
  /** 1세대 1주택을 골랐지만 보유 2년 미만이라 비과세 요건이 안 됨(전액 과세) */
  holdShort: boolean;
  /** 비과세(1세대 1주택 12억 이하) */
  exempt: boolean;
  /** 내 지분 양도차익(고가주택 안분 전) */
  gainAll: number;
  /** 과세 대상 양도차익(고가주택이면 안분 후) */
  gain: number;
  /** 고가주택 안분 비율 표시용 (양도가−12억)/양도가, 아니면 null */
  highRatio: string | null;
  /** 공제율(%) 구성 */
  rateParts: { label: string; pct: number }[];
  ratePct: number;
  /** 공제 이름 */
  dedName: string;
  /** 한도 적용 전 공제액(고가주택이면 안분 후) */
  dedRaw: number;
  /** 한도 */
  cap: number | null;
  /** 안분 전 공제액이 한도를 넘어, 한도를 안분 전·후 어디에 대느냐로 세액이 달라지는지(머리말 기준 2) */
  capOrderMatters: boolean;
  ded: number;
  income: number;
  basic: number;
  basicLong: boolean;
  base: number;
  /** 적용 세율 설명 */
  rateLabel: string;
  tax: number;
  local: number;
  total: number;
  notes: string[];
  steps: string[];
}

/* ── 날짜 ── */

function parse(d: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return null;
  const y = +m[1], mo = +m[2], da = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, da));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== da) return null;
  return { y, m: mo, d: da };
}
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const DAY = 86_400_000;
const key = (p: { y: number; m: number; d: number }) => p.y * 10000 + p.m * 100 + p.d;

/**
 * 만 연수: 첫날(from)을 넣어 센다. 보유기간은 재산46014-205(2002.12.18.), 거주기간은 서면4팀-82(2006.1.19.).
 * n년의 만료일 = n년 뒤 같은 날의 전날, 그 달에 같은 날이 없으면 그 달 말일(민법 §160②③).
 * 만료일 ≤ to 인 가장 큰 n.
 */
export function fullYears(from: string, to: string): number {
  const a = parse(from), b = parse(to);
  if (!a || !b || key(b) < key(a)) return 0;
  const end = (k: number) => {
    const y = a.y + k;
    if (a.d > lastDay(y, a.m)) return { y, m: a.m, d: lastDay(y, a.m) };
    const e = new Date(Date.UTC(y, a.m - 1, a.d - 1));
    return { y: e.getUTCFullYear(), m: e.getUTCMonth() + 1, d: e.getUTCDate() };
  };
  let n = b.y - a.y + 1;
  while (n > 0 && key(end(n)) > key(b)) n--;
  return Math.max(0, n);
}

/** 기간의 연·월·일(첫날 산입). n개월의 만료일은 fullYears와 같은 규칙 */
function spanYmd(from: string, to: string): { y: number; m: number; d: number } {
  const a = parse(from), b = parse(to);
  if (!a || !b || key(b) < key(a)) return { y: 0, m: 0, d: 0 };
  /** k개월 만료일의 다음 날(0개월이면 첫날) */
  const after = (k: number) => {
    const t = a.y * 12 + a.m - 1 + k;
    const y = Math.floor(t / 12), m = (t % 12) + 1;
    return a.d > lastDay(y, m) ? Date.UTC(y, m, 1) : Date.UTC(y, m - 1, a.d);
  };
  const end = Date.UTC(b.y, b.m - 1, b.d) + DAY;
  let k = (b.y - a.y) * 12 + b.m - a.m + 1;
  while (k > 0 && after(k) > end) k--;
  return { y: Math.floor(k / 12), m: k % 12, d: Math.round((end - after(k)) / DAY) };
}

export interface Residence {
  /** 계산에 쓰는 만 연수 */
  years: number;
  /** 연·월·일 합계(30일을 1개월로 올림) */
  y: number;
  m: number;
  d: number;
  days: number;
  /** 보유기간 안으로 자르고 겹친 날을 합친 기간 */
  spans: { from: string; to: string; y: number; m: number; d: number }[];
  /** 2월 29일을 뺀 총일수 */
  daysNoLeap: number;
  /** daysNoLeap ÷ 365로 센 연수가 years와 다르면 그 연수(머리말 기준 4) */
  altYears: number | null;
}

/** 기간 안에 든 2월 29일 수 */
const leapDays = (from: string, to: string) => {
  let n = 0;
  for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) if (lastDay(y, 2) === 29 && from <= `${y}-02-29` && `${y}-02-29` <= to) n++;
  return n;
};

/** 여러 번 나눠 산 거주기간의 합계: 취득 전·양도 뒤는 빼고, 겹치거나 이어진 기간은 하나로 센다 */
export function residenceOf(periods: ResPeriod[], acq: string, sale: string): Residence {
  const cut = periods
    .filter((p) => parse(p.from) && (p.to === null || parse(p.to)))
    .map((p) => ({ from: p.from < acq ? acq : p.from, to: p.to !== null && p.to < sale ? p.to : sale }))
    .filter((p) => p.from <= p.to)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const merged: { from: string; to: string }[] = [];
  for (const p of cut) {
    const last = merged[merged.length - 1];
    if (last && Date.parse(p.from) <= Date.parse(last.to) + DAY) {
      if (p.to > last.to) last.to = p.to;
    } else merged.push({ ...p });
  }
  const spans = merged.map((p) => ({ ...p, ...spanYmd(p.from, p.to) }));
  const days = merged.reduce((n, p) => n + Math.round((Date.parse(p.to) - Date.parse(p.from)) / DAY) + 1, 0);
  const daysNoLeap = days - merged.reduce((n, p) => n + leapDays(p.from, p.to), 0);
  if (spans.length < 2) {
    const o = spans[0] ?? { y: 0, m: 0, d: 0 };
    return { years: o.y, y: o.y, m: o.m, d: o.d, days, daysNoLeap, spans, altYears: null };
  }
  const dSum = spans.reduce((n, p) => n + p.d, 0);
  const mSum = spans.reduce((n, p) => n + p.y * 12 + p.m, 0) + Math.floor(dSum / 30);
  const y = Math.floor(mSum / 12), byDays = Math.floor(daysNoLeap / 365);
  return { years: y, y, m: mSum % 12, d: dSum % 30, days, daysNoLeap, spans, altYears: y === byDays ? null : byDays };
}

/** "8년 3개월 12일"(0인 단위는 뺀다) */
export const ymdText = (p: { y: number; m: number; d: number }) =>
  [p.y && `${p.y}년`, p.m && `${p.m}개월`, p.d && `${p.d}일`].filter(Boolean).join(" ") || "0일";

export function regimeOf(sale: string): Regime | null {
  const p = parse(sale);
  if (!p) return null;
  if (p.y <= 2027) return "now";
  if (p.y === 2028) return "y2028";
  return "y2029";
}

/* ── 공제율(%) ── */

/** 현행 표 1 = 개정 §95③ 표(주택 외) : 보유 3년 6% ~ 15년 30% */
export const holdT1 = (h: number) => (h < 3 ? 0 : Math.min(h, 15) * 2);
/** 현행 표 2 보유 연 4%(최대 40%) */
const curT2Hold = (h: number) => (h < 3 ? 0 : Math.min(h, 10) * 4);
/** 현행 표 2 거주 2년 8% ~ 10년 40%(2~3년은 보유 3년 이상) */
const curT2Res = (h: number, r: number) => (h < 3 || r < 2 ? 0 : Math.min(r, 10) * 4);
/** 2028 표 1 보유 3년 3% ~ 15년 15% */
const y28T1Hold = (h: number) => (h < 3 ? 0 : Math.min(h, 15));
/** 표 1 거주 2년 4% ~ 15년 30%(2028·2029 같음) */
const resT1 = (h: number, r: number) => (h < 3 || r < 2 ? 0 : Math.min(r, 15) * 2);
/** 2028 표 2 보유 3년 6% ~ 10년 20% */
const y28T2Hold = (h: number) => (h < 3 ? 0 : Math.min(h, 10) * 2);
/** 2028 표 2 거주 2년 12% ~ 10년 60% */
const y28T2Res = (h: number, r: number) => (h < 3 || r < 2 ? 0 : Math.min(r, 10) * 6);
/** 2029 표 2 거주 2년 16% ~ 10년 80% */
const y29T2Res = (h: number, r: number) => (h < 3 || r < 2 ? 0 : Math.min(r, 10) * 8);

/** 주택 장기거주 소득공제 한도(개정 §95⑤): 납세자별 연간, 양도 주택별. 공동소유는 주택별 한도를 지분만큼 나눈다 */
export const HOUSE_CAP = { y2028: 2_000_000_000, y2029: 1_000_000_000 } as const;

/**
 * 공제율과 이름. 양도소득세 계산기(ltcg.ts)도 2028년 이후 양도에 이 함수를 쓴다(표는 여기 한 곳).
 * table2: 거주 2년 요건을 따로 채웠으면(상생임대주택, 같은 세대 기간 합산) true. 공제율은 넣은 거주 햇수대로
 */
export function deductionRate(asset: Asset, rg: Regime, h: number, r: number, table2 = false): { name: string; parts: { label: string; pct: number }[] } {
  if (asset === "land") return { name: rg === "now" ? "장기보유 특별공제" : "장기보유 소득공제", parts: [{ label: `보유 ${h}년`, pct: holdT1(h) }] };
  if (asset === "landNb") {
    if (rg === "now") return { name: "장기보유 특별공제", parts: [{ label: `보유 ${h}년`, pct: holdT1(h) }] };
    return { name: "장기보유 소득공제(비사업용 토지 제외)", parts: [] };
  }
  // 1세대 1주택 특례 공제율은 거주 2년 이상(현행 시행령 §159의4, 2028~는 머리말 기준 1)
  const one = asset === "house1" && (r >= 2 || table2);
  if (rg === "now") {
    if (one) return { name: "장기보유 특별공제(1세대 1주택 표 2)", parts: [{ label: `보유 ${h}년`, pct: curT2Hold(h) }, { label: `거주 ${r}년`, pct: curT2Res(h, r) }] };
    return { name: "장기보유 특별공제(표 1)", parts: [{ label: `보유 ${h}년`, pct: holdT1(h) }] };
  }
  if (rg === "y2028") {
    if (one) return { name: "장기거주 소득공제(1세대 1주택, 2028년 표 2)", parts: [{ label: `보유 ${h}년`, pct: y28T2Hold(h) }, { label: `거주 ${r}년`, pct: y28T2Res(h, r) }] };
    const a = resT1(h, r), b = y28T1Hold(h);
    return {
      name: "장기거주 소득공제(2028년 표 1, 거주·보유 중 높은 것)",
      parts: [a >= b && a > 0 ? { label: `거주 ${r}년`, pct: a } : { label: `보유 ${h}년`, pct: b }],
    };
  }
  if (one) return { name: "장기거주 소득공제(1세대 1주택 표 2)", parts: [{ label: `거주 ${r}년`, pct: y29T2Res(h, r) }] };
  return { name: "장기거주 소득공제(표 1)", parts: [{ label: `거주 ${r}년`, pct: resT1(h, r) }] };
}

/* ── 세율 ── */

type Bracket = [upTo: number, rate: number, baseTax: number, from: number];
/** 소득세법 §55① */
const PROG: Bracket[] = [
  [14_000_000, 6, 0, 0],
  [50_000_000, 15, 840_000, 14_000_000],
  [88_000_000, 24, 6_240_000, 50_000_000],
  [150_000_000, 35, 15_360_000, 88_000_000],
  [300_000_000, 38, 37_060_000, 150_000_000],
  [500_000_000, 40, 94_060_000, 300_000_000],
  [1_000_000_000, 42, 174_060_000, 500_000_000],
  [Infinity, 45, 384_060_000, 1_000_000_000],
];
/** 현행 §104①8호 (기본 + 10%p) */
const NB_NOW: Bracket[] = [
  [14_000_000, 16, 0, 0],
  [50_000_000, 25, 2_240_000, 14_000_000],
  [88_000_000, 34, 11_240_000, 50_000_000],
  [150_000_000, 45, 24_160_000, 88_000_000],
  [300_000_000, 48, 52_060_000, 150_000_000],
  [500_000_000, 50, 124_060_000, 300_000_000],
  [1_000_000_000, 52, 224_060_000, 500_000_000],
  [Infinity, 55, 484_060_000, 1_000_000_000],
];
/** 개정 §104①8호 (2028.1.1.~, 기본 + 20%p) */
const NB_2028: Bracket[] = [
  [14_000_000, 26, 0, 0],
  [50_000_000, 35, 3_640_000, 14_000_000],
  [88_000_000, 44, 16_240_000, 50_000_000],
  [150_000_000, 55, 32_960_000, 88_000_000],
  [300_000_000, 58, 67_060_000, 150_000_000],
  [500_000_000, 60, 154_060_000, 300_000_000],
  [1_000_000_000, 62, 274_060_000, 500_000_000],
  [Infinity, 65, 584_060_000, 1_000_000_000],
];

/** 세액 × 100 (원 미만까지 정확히). 국세 = ⌊N/100⌋, 지방소득세(1/10 세율) = ⌊N/1000⌋ */
function progN(base: number, t: Bracket[]): number {
  for (const [upTo, rate, bt, from] of t) if (base <= upTo) return bt * 100 + (base - from) * rate;
  return 0;
}
function bracketRate(base: number, t: Bracket[]): number {
  for (const [upTo, rate] of t) if (base <= upTo) return rate;
  return t[t.length - 1][1];
}

/** a × b ÷ c 버림(큰 수 안전) */
function mulDiv(a: number, b: number, c: number): number {
  if (a <= 0 || b <= 0) return 0;
  return Number((BigInt(Math.round(a)) * BigInt(Math.round(b))) / BigInt(Math.round(c)));
}

const HIGH = 1_200_000_000;
/** 1억 이상은 "20억원"·"6억 2,500만원", 그 아래는 "1,250만원" */
export const man = (n: number) => {
  const eok = Math.floor(n / 100_000_000);
  const rest = Math.floor((n % 100_000_000) / 10_000);
  if (!eok) return `${rest.toLocaleString("ko-KR")}만원`;
  return rest ? `${eok}억 ${rest.toLocaleString("ko-KR")}만원` : `${eok}억원`;
};
const w = (n: number) => `${Math.floor(n).toLocaleString("ko-KR")}원`;

/** byDays: 나눠 산 거주기간을 총일수로 센 연수로 다시 계산할 때만 true(비교 금액 안내용) */
export function calcCapitalGains(i: CgInput, sale: string, byDays = false): CgResult {
  const rg = regimeOf(sale);
  const empty = (error: string): CgResult => ({
    ok: false, error, regime: rg ?? "now", sale, holdYears: 0, resYears: 0, holdShort: false, exempt: false, gainAll: 0, gain: 0, highRatio: null,
    rateParts: [], ratePct: 0, dedName: "", dedRaw: 0, cap: null, capOrderMatters: false, ded: 0, income: 0, basic: 0, basicLong: false,
    base: 0, rateLabel: "", tax: 0, local: 0, total: 0, notes: [], steps: [],
  });
  if (!rg) return empty("양도 예정일을 넣어 주세요.");
  if (!parse(i.acq)) return empty("취득일을 넣어 주세요.");
  if (fullYears(i.acq, sale) === 0 && i.acq > sale) return empty("양도일이 취득일보다 앞섭니다.");
  if (!(i.price > 0)) return empty("양도가액을 넣어 주세요.");
  if (!(i.sharePct > 0 && i.sharePct <= 100)) return empty("지분은 0보다 크고 100 이하로 넣어 주세요.");
  if (sale < "2027-01-01") return empty("2027년 1월 1일 이후 양도일만 비교합니다.");

  const isHouse = i.asset === "house1" || i.asset === "house";
  const h = fullYears(i.acq, sale);
  // 비과세 보유 요건 2년(시행령 §154①)을 못 채운 1세대 1주택은 비과세·고가주택 안분 없이 계산한다
  const holdShort = i.asset === "house1" && h < 2 && !i.holdWaived;
  const one = i.asset === "house1" && !holdShort;
  const live = residenceOf(isHouse ? i.residences : [], i.acq, sale);
  const r = byDays ? (live.altYears ?? live.years) : live.years;
  const share = i.sharePct;
  const notes: string[] = [];
  const steps: string[] = [];

  // 내 지분 금액(원 미만 버림)
  const shareAmt = (n: number) => (share >= 100 ? n : mulDiv(n, Math.round(share * 100), 10_000));
  const gainAll = Math.max(0, shareAmt(i.price) - shareAmt(i.cost) - shareAmt(i.expense));
  steps.push(
    share >= 100
      ? `양도차익 = 양도가액 ${w(i.price)} − 취득가액 ${w(i.cost)} − 필요경비 ${w(i.expense)} = ${w(gainAll)} (소득세법 §97)`
      : `양도차익(지분 ${share}%) = ${w(shareAmt(i.price))} − ${w(shareAmt(i.cost))} − ${w(shareAmt(i.expense))} = ${w(gainAll)} (소득세법 §97)`,
  );

  const res: CgResult = { ...empty(""), ok: true, error: undefined, regime: rg, sale, holdYears: h, resYears: r, holdShort, gainAll, notes, steps };

  if (holdShort) {
    steps.push("보유 2년 미만이라 1세대 1주택 비과세를 적용하지 않고 전액 과세 (소득세법 시행령 §154①)");
    notes.push(`${sale.slice(0, 4)}년 양도: 보유 2년 미만이라 비과세 없이 전액 과세로 계산함(소득세법 시행령 §154①). 수용·해외이주·근무상 형편이나 같은 세대에서 상속받은 경우 등 예외에 해당하면 "보유 2년 예외"를 누르면 됨.`);
  }
  if (one && r < 2) notes.push("취득 당시 조정대상지역이었던 주택은 거주 2년 이상이어야 비과세됨(소득세법 시행령 §154①). 거주 요건을 못 채웠으면 \"그 밖의 주택\"으로 계산해야 함.");
  if (one && i.price <= HIGH) {
    res.exempt = true;
    steps.push(`1세대 1주택, 양도가액 ${w(i.price)} ≤ 12억원 → 비과세 (소득세법 §89①3호)`);
    return res;
  }
  if (gainAll <= 0) {
    steps.push("양도차익이 없어 낼 세금이 없습니다.");
    return res;
  }

  // 고가주택 안분 (시행령 §160①)
  const high = one;
  const gain = high ? mulDiv(gainAll, i.price - HIGH, i.price) : gainAll;
  res.gain = gain;
  if (high) {
    res.highRatio = `(${w(i.price)} − 12억원) ÷ ${w(i.price)}`;
    steps.push(`고가주택 과세 양도차익 = ${w(gainAll)} × ${res.highRatio} = ${w(gain)} (소득세법 시행령 §160①1호)`);
  }

  if (live.spans.length > 1) {
    const dots = (s: string) => s.replaceAll("-", ".");
    steps.push(`거주기간 합계 = ${live.spans.map((p) => `${dots(p.from)}~${dots(p.to)}(${ymdText(p)})`).join(" + ")} = ${ymdText(live)} (총 ${live.days.toLocaleString("ko-KR")}일) → ${r}년`);
  }

  const dr = deductionRate(i.asset, rg, h, r);
  const pct = dr.parts.reduce((s, p) => s + p.pct, 0);
  res.dedName = dr.name;
  res.rateParts = dr.parts;
  res.ratePct = pct;
  // 공제액: 차익 × 공제율(안분 전, 법 §95②) → 고가주택이면 × (양도가−12억)/양도가(시행령 §160①2호) → 한도(개정 §95⑤, 머리말 기준 2)
  const dedPre = mulDiv(gainAll, pct, 100);
  if (pct === 0) {
    if (i.asset === "landNb" && rg !== "now") steps.push("비사업용 토지는 2028년부터 장기보유 소득공제를 받지 못합니다 (개정법 §95④3호)");
    else if (!isHouse) steps.push(`${dr.name}: 보유 ${h}년이라 공제율 0% (보유 3년 이상부터)`);
    else steps.push(`${dr.name}: 보유 ${h}년·거주 ${r}년이라 공제율 0% (보유 3년 이상부터, 거주 공제는 2년 이상부터)`);
  } else {
    const how = dr.parts.map((p) => `${p.label} ${p.pct}%`).join(" + ");
    steps.push(`${dr.name} = 양도차익 ${w(gainAll)} × ${pct}% (${how}) = ${w(dedPre)}`);
  }
  let ded = dedPre;
  if (high && dedPre > 0) {
    ded = Number((BigInt(dedPre) * BigInt(i.price - HIGH)) / BigInt(i.price));
    steps.push(`고가주택 공제액 = ${w(dedPre)} × ${res.highRatio} = ${w(ded)} (소득세법 시행령 §160①2호${rg === "now" ? "" : ", 개정 후 법 §95⑨"})`);
  }
  res.dedRaw = ded;
  if (isHouse && rg !== "now" && pct > 0) {
    const capWhole = HOUSE_CAP[rg];
    const cap = share >= 100 ? capWhole : mulDiv(capWhole, Math.round(share * 100), 10_000);
    res.cap = cap;
    res.capOrderMatters = high && dedPre > cap;
    if (ded > cap) {
      steps.push(`한도 ${man(cap)}${share < 100 ? `(주택별 ${man(capWhole)} × 지분 ${share}%)` : ""} 적용 → ${w(cap)} (개정법 §95⑤)`);
      ded = cap;
    }
  }
  res.ded = ded;

  const income = gain - ded;
  res.income = income;
  steps.push(`양도소득금액 = ${w(gain)} − ${w(ded)} = ${w(income)}`);

  // 기본공제 (§103①, 개정 §103①단서·④)
  let basic = 2_500_000;
  if (one && r >= 10 && i.price <= 3_000_000_000) {
    const full = 25_000_000;
    // 배우자 외 공동소유는 지분 안분(개정 §103④). 안분액이 본문 250만원보다 작으면 250만원
    const split = share < 100 && !i.spouseCo;
    const part = split ? mulDiv(full, Math.round(share * 100), 10_000) : full;
    basic = Math.max(2_500_000, part);
    res.basicLong = true;
    const how = [split ? `2,500만원 × 지분 ${share}% = ${w(part)}` : "2,500만원", part < 2_500_000 && "250만원보다 적어 250만원", basic > income && `양도소득금액까지만 ${w(income)}`].filter(Boolean).join(", ");
    steps.push(`장기거주주택(거주 ${r}년, 양도가액 30억원 이하) 기본공제 ${how} (개정법 §103①단서${split ? "·④" : ""}, 2027.1.1. 이후 양도)`);
  }
  basic = Math.min(basic, income);
  res.basic = basic;
  const base = income - basic;
  res.base = base;
  if (!res.basicLong) steps.push(`양도소득 기본공제 ${w(basic)} (소득세법 §103①)`);
  steps.push(`과세표준 = ${w(income)} − ${w(basic)} = ${w(base)}`);

  // 세율 (§104①, 둘 이상이면 큰 세액)
  const nbTable = i.asset === "landNb" ? (rg === "now" ? NB_NOW : NB_2028) : null;
  const main = nbTable ?? PROG;
  const mainJo = nbTable ? "8호" : "1호";
  const cands: { label: string; jo: string; n: number }[] = [
    { label: nbTable ? `비사업용 토지 누진세율 ${bracketRate(base, main)}% 구간${rg === "now" ? "" : "(2028년~ 기본 +20%p)"}` : `기본세율 ${bracketRate(base, main)}% 구간`, jo: nbTable ? "8호" : "1호 → §55①", n: progN(base, main) },
  ];
  // 단기 보유 판정은 상속이면 피상속인 취득일부터(§104②1호)
  const hs = i.inheritAcq && parse(i.inheritAcq) ? fullYears(i.inheritAcq, sale) : h;
  const shortPct = hs < 1 ? (isHouse ? 70 : 50) : hs < 2 ? (isHouse ? 60 : 40) : 0;
  const shortJo = hs < 1 ? "3호" : "2호";
  if (shortPct) cands.push({ label: `보유 ${hs < 1 ? "1년 미만" : "2년 미만"} ${shortPct}%`, jo: shortJo, n: base * shortPct });
  const best = cands.reduce((a, b) => (b.n > a.n ? b : a));
  res.rateLabel = best.label;
  res.tax = Math.floor(best.n / 100);
  // 지방소득세: 지방세법 §103의3①의 세율표로 따로 계산(둘 이상이면 큰 것). 비사업용 토지 8호는 지방세법 개정이 없어 2028년에도 현행표
  const localMain = progN(base, i.asset === "landNb" ? NB_NOW : PROG), localShort = base * shortPct;
  res.local = Math.floor(Math.max(localMain, localShort) / 1000);
  res.total = res.tax + res.local;
  const other = best.jo === shortJo ? mainJo : shortJo;
  steps.push(`산출세액 = ${w(res.tax)} (${best.label}, 소득세법 §104①${best.jo}${cands.length > 1 ? `. ${other} 세율로 계산한 세액과 비교해 큰 쪽` : ""})`);
  steps.push(`지방소득세 = ${w(res.local)} (지방세법 §103의3①${localShort > localMain ? `${shortJo}, ${shortPct / 10}%` : `${mainJo}${nbTable && rg !== "now" ? " 현행 세율 1.6~5.5%" : ""}`})`);

  // 안내
  if (one && r < 2) notes.push("거주 2년 미만이라 1세대 1주택 특례 공제율 대신 일반 공제율을 적용했습니다(현행 시행령 §159의4). 2028년 이후도 같은 거주 요건으로 계산했으며, 개정 시행령이 공포되면 결과가 바뀔 수 있습니다.");
  if (res.capOrderMatters) notes.push(`${rg === "y2028" ? "2028년" : "2029년 이후"}: 재정경제부 세제개편안 문답자료(2026.8.3.) 계산 사례에 따라, 12억원 초과분 비율을 곱한 뒤의 공제액에 한도를 적용함. 개정 시행령이 공포되면 결과가 바뀔 수 있음.`);
  if (isHouse && rg !== "now" && res.cap !== null && res.ded === res.cap) notes.push(`${rg === "y2028" ? "2028년" : "2029년 이후"} 공제 한도(${man(HOUSE_CAP[rg])})에 걸렸습니다. 이 한도는 납세자별 연간 한도이기도 해서, 같은 해 다른 주택을 팔면 더 줄어들 수 있습니다.`);
  if (i.asset === "landNb" && rg !== "now") notes.push("2028년 이후 비사업용 토지 지방소득세는 현행 지방세법 §103의3①8호(1.6~5.5%)로 계산했습니다. 지방세법이 개정되면 세액이 달라질 수 있습니다.");
  if (live.altYears !== null && !byDays) {
    const alt = calcCapitalGains(i, sale, true).total;
    notes.push(`나눠 산 기간을 연·월·일로 더해 ${r}년으로 계산함. 2월 29일을 뺀 총일수(${live.daysNoLeap.toLocaleString("ko-KR")}일)를 365로 나누면 ${live.altYears}년이고, ${alt === res.total ? "그렇게 계산해도 세액은 같음." : `그렇게 계산하면 양도소득세와 지방소득세 합계가 ${w(alt)}임.`}`);
  }
  return res;
}

export const REGIME_LABEL: Record<Regime, string> = {
  now: "현행 장기보유 특별공제",
  y2028: "2028년 경과 규정",
  y2029: "2029년 이후 새 제도",
};

export const DEFAULT_SALES = ["2027-12-31", "2028-12-31", "2029-12-31"] as const;
/** 칸별로 고를 수 있는 날짜 범위 */
export const SALE_RANGE: { min: string; max: string }[] = [
  { min: "2027-01-01", max: "2027-12-31" },
  { min: "2028-01-01", max: "2028-12-31" },
  { min: "2029-01-01", max: "2099-12-31" },
];
