/**
 * 상장주식 평가 — 평가기간·종가 평균·할증 계산(브라우저·서버 공용).
 *
 * 근거(2026-12-24 국가법령정보센터 현행본, korean-law 도구로 확인):
 *   상증법 §63①1호가목(전후 각 2개월 매일의 최종 시세가액 평균)·§63③(최대주주등 20%), 시행령 §52의2·§53④~⑧, 시행규칙 §16의3.
 * 평가기간: 기준일이 이전·이후 기간에 모두 들어간다. 집행기준 63-52의2-2(9.1. → 7.2.~10.31.)와 서일46014-10598(12.28. → 10.29.~2.27.)로 맞췄다.
 *   끝나는 달에 해당일이 없으면 말일(국세기본법 §4 → 민법 §160③). 직접 다룬 회신을 찾지 못해 해당일 전날로 셀 때의 금액도 함께 낸다.
 * 기간 줄이기: 주주배정 증자는 기준일 이전이면 권리락일부터(통칙 63-0…2, 대법원 2014두14327, 재산세과-23),
 *   이후면 권리락일 전날까지(대법원 2013두23058). 합병은 합병을 할 날의 다음 날부터(서면-2019-법령해석재산-0516).
 *   액면분할·병합은 변경상장일부터(서일46014-10382).
 *   제3자 배정은 공시일 다음 날부터(수원지방법원 2012구합3324, 하급심).
 * 매매가 없는 날: 증시가 쉰 날이면 직전 거래일로 옮긴다. 시행령 §52의2④는 관공서 공휴일·대체공휴일·토요일만 적고 있고, 2025년까지의 노동절
 *   (2026.5.1.부터 공휴일, 대통령령 제36290호 부칙)과 연말 휴장일은 거기에 없지만, 홈택스 "상속·증여재산 평가하기"가 전일 기준으로 계산하고
 *   (2026-12-24 노동절·연말 휴장일 6건 대조) 납회기간을 전일로 본 회신(서일46014-10598)도 있어 그에 맞췄다. 옮기지 않은 금액도 함께 낸다.
 * 단수: 홈택스와 같이 1주당 평균의 원 미만을 버린 뒤 주식 수를 곱한다. 할증은 버린 평균에 20%를 더하고 다시 원 미만을 버린다(할증은 홈택스에 없어 대조하지 못함).
 * 2028.1.1. 이후 최대주주등은 §63④(법률 제22150호)를 따로 확인해야 한다. 시행령이 없어 계산하지 않는다.
 */
import { addDays, isIsoDate, isWeekend, weekday } from "./fx.ts";

/** 종가 자료가 있는 첫 날(금융위원회 주식시세정보) */
export const DATA_FROM = "2020-01-02";
const LABOR_DAY_FROM = "2026-05-01";

/** [날짜, 종가, 전일 대비, 거래량] */
export type PriceRow = [date: string, close: number, change: number, volume: number];
export interface StockSeries {
  code: string;
  name: string;
  market: string;
  rows: PriceRow[];
  /** 이 구간에 증시가 열린 날(시세 자료가 있는 날) */
  days: string[];
  /** 조회한 날(한국 시각) */
  asOf: string;
}
export interface StockHit {
  code: string;
  name: string;
  market: string;
}
export type StockErrorCode = "input" | "future" | "early" | "none" | "quota" | "unavailable";
export type PriceResponse = { ok: true; series: StockSeries } | { ok: false; code: StockErrorCode; message: string };
export type SearchResponse = { ok: true; date: string; hits: StockHit[] } | { ok: false; code: StockErrorCode; message: string };

/* ── 사유 ─────────────────────────────────────────── */

export type EventKind = "rights" | "third" | "merger" | "split";
export const EVENT_KINDS: { value: EventKind; label: string; dateLabel: string; hint: string }[] = [
  { value: "rights", label: "유상·무상증자(권리락 있음)", dateLabel: "권리락일", hint: "신주배정기준일이 아니라 권리락일이에요" },
  { value: "third", label: "제3자 배정 증자(권리락 없음)", dateLabel: "이사회 결의 공시일", hint: "실권주만 제3자에게 배정했으면 위의 권리락 있음을 골라요" },
  { value: "merger", label: "합병", dateLabel: "합병을 할 날(합병기일)", hint: "합병계약서의 합병을 할 날이에요" },
  { value: "split", label: "감자·액면분할·병합·회사 분할", dateLabel: "바뀐 가격으로 거래가 시작된 날", hint: "변경상장·재상장으로 거래가 다시 열린 날이에요" },
];
export const eventKind = (k: EventKind) => EVENT_KINDS.find((e) => e.value === k) ?? EVENT_KINDS[0];
export interface StockEvent {
  kind: EventKind;
  date: string;
}

export const EXEMPTIONS: { value: string; label: string }[] = [
  { value: "", label: "해당 없음(20% 할증)" },
  { value: "9", label: "중소기업, 매출 5천억원 미만 중견기업" },
  { value: "1", label: "직전 3년 이내부터 계속 결손금이 있는 법인" },
  { value: "2", label: "전후 6개월 안에 최대주주등 주식을 모두 매각" },
  { value: "3", label: "합병·증자·감자·현물출자·전환사채 이익 계산" },
  { value: "4", label: "평가대상 법인이 최대주주등인 다른 법인의 주식" },
  { value: "5", label: "사업 개시 3년 이내이고 영업이익이 계속 0 이하" },
  { value: "6", label: "신고기한 안에 발행 법인 청산 확정" },
  { value: "7", label: "받은 사람이 최대주주등이 되지 않음" },
  { value: "8", label: "명의신탁 증여의제" },
];
const EXEMPT_IDS = new Set(EXEMPTIONS.map((e) => e.value).filter(Boolean));

/** 거래정지·관리종목: 없음 / 공시의무 위반 등이고 정상 거래 / 그 밖 */
export type HaltState = "no" | "fair" | "yes";

export interface StockItem {
  id: number;
  code: string;
  name: string;
  market: string;
  qty: string;
  major: boolean;
  exempt: string;
  events: StockEvent[];
  halt: HaltState;
}
export const blankItem = (id: number): StockItem => ({ id, code: "", name: "", market: "", qty: "", major: false, exempt: "", events: [], halt: "no" });

/* ── 평가기간 ──────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");
/** n개월 뒤(앞)의 같은 날. 그 달에 없는 날이면 말일과 missing: true */
export function shiftMonths(iso: string, n: number): { date: string; missing: boolean } {
  const [y, m, d] = iso.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  const [ty, tm] = [Math.floor(t / 12), (t % 12) + 1];
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return { date: `${ty}-${pad(tm)}-${pad(Math.min(d, last))}`, missing: d > last };
}

export interface Window {
  from: string;
  to: string;
  /** 끝나는 달에 해당일이 없을 때, 그 달 마지막 날의 전날로 셀 경우의 끝날 */
  altTo?: string;
}
/** 기준일 이전·이후 각 2개월(기준일 포함) */
export function fullWindow(base: string): Window {
  const end = shiftMonths(base, 2);
  return {
    from: addDays(shiftMonths(base, -2).date, 1),
    to: end.missing ? end.date : addDays(end.date, -1),
    ...(end.missing ? { altTo: addDays(end.date, -1) } : {}),
  };
}

/** 그 해 마지막 평일(거래소 연말 휴장일) */
const yearEndClosing = (iso: string) => {
  let d = `${iso.slice(0, 4)}-12-31`;
  while (isWeekend(d)) d = addDays(d, -1);
  return d;
};

export interface BaseDay {
  /** 계산에 쓰는 기준일 */
  base: string;
  moved: boolean;
  /** 공휴일이 아닌 휴장일(2025년까지의 노동절·연말 휴장일)을 지나 옮겼으면 그 휴장일. 시행령 글자대로면 이날이 기준일이다 */
  closing?: string;
}
/** 증시가 쉰 날이면 직전 거래일로 옮긴다. 평일인데 쉰 날은 노동절(2025년까지)·연말 휴장일이 아니면 공휴일이다. */
export function baseDay(date: string, days: ReadonlySet<string>): BaseDay {
  let d = date;
  let closing: string | undefined;
  for (let i = 0; i < 20; i++, d = addDays(d, -1)) {
    if (isWeekend(d)) continue;
    if (days.has(d)) return { base: d, moved: d !== date, ...(closing ? { closing } : {}) };
    if (!closing && (d === yearEndClosing(d) || (d.endsWith("-05-01") && d < LABOR_DAY_FROM))) closing = d;
  }
  return { base: date, moved: false };
}

/** 이전 사유: 평가기간 첫날 */
const startAfter = (e: StockEvent) => (e.kind === "rights" || e.kind === "split" ? e.date : addDays(e.date, 1));
/** 이후 사유: 평가기간 끝날(사유가 발생한 날의 전일) */
const endBefore = (e: StockEvent) => addDays(e.date, -1);

export interface Period extends Window {
  before?: StockEvent;
  after?: StockEvent;
  /** 전후 2개월 밖이라 쓰지 않은 사유 수 */
  outside: number;
}
/** 전후 2개월 안의 사유로 기간을 줄인다. 여러 번이면 기준일에 가장 가까운 것(시행령 §52의2②1호) */
export function cutWindow(base: string, events: StockEvent[]): Period {
  const w = fullWindow(base);
  const valid = events.filter((e) => isIsoDate(e.date));
  const inside = valid.filter((e) => e.date >= w.from && e.date <= w.to);
  const before = inside.filter((e) => e.date <= base).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const after = inside.filter((e) => e.date > base).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  return {
    from: before ? startAfter(before) : w.from,
    to: after ? endBefore(after) : w.to,
    ...(!after && w.altTo ? { altTo: w.altTo } : {}),
    before,
    after,
    outside: valid.length - inside.length,
  };
}

/* ── 평가액 ────────────────────────────────────────── */

export interface Average {
  from: string;
  to: string;
  n: number;
  sum: number;
  /** 1주당 가액(평균의 원 미만 버림, 할증 포함) */
  unit: bigint;
  /** 평가액 = 1주당 가액 × 주식 수. 주식 수가 없으면 null */
  value: bigint | null;
}
export const rateOfPremium = (it: Pick<StockItem, "major" | "exempt">) => (it.major && !EXEMPT_IDS.has(it.exempt) ? 20 : 0);
export const qtyOf = (s: string): bigint | null => {
  const v = s.replace(/[,\s]/g, "");
  return /^\d{1,12}$/.test(v) && BigInt(v) > BigInt(0) ? BigInt(v) : null;
};

function averageOf(rows: PriceRow[], from: string, to: string, premium: number, qty: bigint | null): Average {
  const used = rows.filter((r) => r[0] >= from && r[0] <= to);
  const sum = used.reduce((t, r) => t + r[1], 0);
  const n = used.length;
  const unit = n ? ((BigInt(sum) / BigInt(n)) * BigInt(100 + premium)) / BigInt(100) : BigInt(0);
  return { from, to, n, sum, unit, value: n && qty ? unit * qty : null };
}
/** 종가 평균: 소수 둘째 자리까지(셋째 자리부터 버림) */
export const perShare = (a: Pick<Average, "sum" | "n">) => {
  const cents = (BigInt(a.sum) * BigInt(100)) / BigInt(a.n);
  const s = cents.toString().padStart(3, "0");
  return `${s.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${s.slice(-2)}`;
};

export interface StockResult {
  ok: true;
  day: BaseDay;
  period: Period;
  avg: Average;
  premium: number;
  used: PriceRow[];
  /** 끝날이 아직 안 왔거나 종가가 덜 들어옴: 마지막 자료 날짜 */
  until?: string;
  /** 다른 해석으로 셈한 결과 */
  alts: { why: "closing" | "monthEnd" | "jump"; avg: Average }[];
  /** 상장 뒤 기간이 짧아 있는 기간만 평균 */
  short: boolean;
  /** 기간 안에서 증시는 열렸는데 이 종목 자료가 없거나 거래량이 0인 날 */
  idle: string[];
  /** 전일 종가와 기준가가 다른 날(권리락·분할 등일 수 있음). 이미 넣은 사유 날짜는 뺀다 */
  jumps: string[];
  /** 2028.1.1. 이후 최대주주등: 순자산가치의 80%보다 낮으면 상증법 §63④ 대상(법률 제22150호, 시행령 공포 전) */
  low: boolean;
}
export type StockOutcome = StockResult | { ok: false; message: string };

/** 종가는 다음 영업일 오후에 들어온다. 가장 긴 연휴(2025년 추석 10/3~10/9)를 넘겨 이만큼 지나면 그 앞 종가는 모두 들어와 있다 */
export const SETTLE_DAYS = 12;
/** to 까지의 종가가 아직 더 나올 수 있나. 끝날이 휴장일이면 마지막 종가가 끝날보다 앞이어도 확정이다 */
function pendingAfter(last: string, to: string, asOf: string): boolean {
  if (to < addDays(asOf, -SETTLE_DAYS)) return false;
  for (let d = addDays(last, 1); d <= to; d = addDays(d, 1)) if (!isWeekend(d)) return true;
  return false;
}

export function evaluateStock(date: string, item: StockItem, s: StockSeries): StockOutcome {
  if (!/^(KOSPI|KOSDAQ)/.test(s.market))
    return { ok: false, message: s.market === "KONEX" ? "코넥스 주식은 종가 평균이 아니라 비상장주식 평가방법(순손익가치와 순자산가치)으로 평가해요(상증법 제63조 제1항 제1호 나목)." : "유가증권시장·코스닥시장 주식만 계산해요." };
  const last = s.days.at(-1);
  if (!last) return { ok: false, message: "이 기간의 종가 자료가 없어요." };
  const days = new Set(s.days);
  const day: BaseDay = date > last ? { base: date, moved: false } : baseDay(date, days);
  // 기준일이 마지막 자료보다 뒤면 쉬는 날인지 알 수 없다. 주말만 거슬러 보고, 그래도 뒤면 기다리게 한다
  if (date > last) {
    let d = date;
    while (isWeekend(d)) d = addDays(d, -1);
    if (d > last) return { ok: false, message: "평가기준일의 종가가 아직 안 나왔어요. 다음 영업일 오후 1시가 지나면 조회돼요." };
    day.base = d;
    day.moved = d !== date;
  }
  const premium = rateOfPremium(item);
  const qty = qtyOf(item.qty);
  const period = cutWindow(day.base, item.events);
  if (period.from > period.to) return { ok: false, message: "넣은 사유 날짜로는 평가기간이 남지 않아요. 날짜를 확인해 주세요." };
  if (period.from < addDays(DATA_FROM, -1)) return { ok: false, message: "2020년 1월 2일 이후 종가만 조회돼요. 평가기간이 그 전부터 시작해 계산할 수 없어요." };
  const avg = averageOf(s.rows, period.from, period.to, premium, qty);
  if (!avg.n) return { ok: false, message: "평가기간에 이 종목의 종가가 없어요. 상장일과 평가기준일을 확인해 주세요." };

  const alts: StockResult["alts"] = [];
  if (period.altTo && period.altTo <= last) {
    const a = averageOf(s.rows, period.from, period.altTo, premium, qty);
    if (a.n && a.n !== avg.n) alts.push({ why: "monthEnd", avg: a });
  }
  if (day.closing) {
    const p = cutWindow(day.closing, item.events);
    const a = averageOf(s.rows, p.from, p.to, premium, qty);
    if (a.n) alts.push({ why: "closing", avg: a });
  }

  const used = s.rows.filter((r) => r[0] >= period.from && r[0] <= period.to);
  const first = s.rows[0]?.[0] ?? "";
  const volume = new Map(s.rows.map((r) => [r[0], r[3]]));
  const listed = s.days.filter((d) => d >= first && d >= period.from && d <= period.to);
  const typed = new Set(item.events.map((e) => e.date));
  const full = fullWindow(day.base);
  const jumps: string[] = [];
  s.rows.forEach((r, i) => {
    if (i && r[0] >= full.from && r[0] <= full.to && r[1] - r[2] !== s.rows[i - 1][1] && !typed.has(r[0])) jumps.push(r[0]);
  });
  // 기준가가 바뀐 날이 하루뿐이면 그날을 권리락일로 본 평균도 함께 낸다
  if (jumps.length === 1) {
    const p = cutWindow(day.base, [...item.events, { kind: "rights", date: jumps[0] }]);
    const a = averageOf(s.rows, p.from, p.to, premium, qty);
    if (a.n && a.n !== avg.n) alts.push({ why: "jump", avg: a });
  }
  return {
    ok: true,
    day,
    period,
    avg,
    premium,
    used,
    ...(pendingAfter(last, period.to, s.asOf) ? { until: last } : {}),
    alts,
    // 구간 첫 거래일에도 자료가 없던 종목 = 기간 안에 상장(또는 거래 시작)
    short: s.days.some((d) => d >= period.from && d < first),
    idle: listed.filter((d) => !volume.get(d)),
    jumps,
    low: item.major && date >= "2028-01-01",
  };
}

/* ── 시세 응답 ─────────────────────────────────────── */

type ApiRow = Record<string, unknown>;
const text = (v: unknown) => String(v ?? "").trim();
const int = (v: unknown) => (/^-?\d+$/.test(text(v)) ? Number(text(v)) : NaN);
const isoOf = (v: unknown) => text(v).replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");

/** 공공데이터포털 JSON 응답 → 줄과 전체 건수. 오류 응답이면 null */
export function parseApi(json: unknown): { rows: ApiRow[]; total: number } | null {
  const r = (json as { response?: { header?: ApiRow; body?: { totalCount?: unknown; items?: unknown } } } | null)?.response;
  if (!r?.body || !/^0+$/.test(text(r.header?.resultCode))) return null;
  const item = (r.body.items as { item?: unknown } | "" | undefined) || {};
  const list = (item as { item?: unknown }).item;
  return { rows: (Array.isArray(list) ? list : list ? [list] : []) as ApiRow[], total: Number(r.body.totalCount ?? 0) };
}
/** 단축코드는 6자리("A005930"으로 오면 A를 뗀다) */
const codeOf = (v: unknown) => text(v).replace(/^A(?=[0-9A-Z]{6}$)/, "");
export const isStockCode = (s: string) => /^[0-9A-Z]{6}$/.test(s);

export function toHits(rows: ApiRow[]): StockHit[] {
  return rows.map((r) => ({ code: codeOf(r.srtnCd), name: text(r.itmsNm), market: text(r.mrktCtg) })).filter((h) => isStockCode(h.code) && h.name);
}
/** 날짜순 종가. 읽지 못한 줄이 하나라도 있으면 평균이 틀리므로 null */
export function toPriceRows(rows: ApiRow[]): PriceRow[] | null {
  const out = rows.map((r): PriceRow => [isoOf(r.basDt), int(r.clpr), int(r.vs), int(r.trqu)]);
  if (out.some((r) => !isIsoDate(r[0]) || !(r[1] > 0) || Number.isNaN(r[2]) || Number.isNaN(r[3]))) return null;
  out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return out.some((r, i) => i > 0 && r[0] === out[i - 1][0]) ? null : out;
}

/** 이름·코드로 찾기. 똑같은 이름, 앞이 같은 이름, 들어 있는 이름 순 */
export function searchHits(all: StockHit[], q: string, max = 12): StockHit[] {
  const k = q.replace(/\s+/g, "").toUpperCase();
  if (!k) return [];
  const score = (h: StockHit) => {
    const n = h.name.replace(/\s+/g, "").toUpperCase();
    if (h.code === k || n === k) return 0;
    if (n.startsWith(k) || h.code.startsWith(k)) return 1;
    return n.includes(k) ? 2 : 9;
  };
  return all
    .map((h) => ({ h, s: score(h) }))
    .filter((x) => x.s < 9)
    .sort((a, b) => a.s - b.s || a.h.name.length - b.h.name.length || (a.h.name < b.h.name ? -1 : 1))
    .slice(0, max)
    .map((x) => x.h);
}

/* ── 여러 종목 ─────────────────────────────────────── */

export const MAX_STOCKS = 30;
export interface PastedStock {
  query: string;
  qty: string;
  major: boolean;
}
/** 엑셀에서 복사한 줄(탭 구분: 종목명 또는 코드 · 주식 수 · 최대주주등 예/아니오). 제목 줄은 건너뛰고 못 읽은 줄 번호를 돌려준다. */
export function parseStockPaste(raw: string): { rows: PastedStock[]; bad: number[] } {
  const rows: PastedStock[] = [];
  const bad: number[] = [];
  raw
    .replace(/\r/g, "")
    .split("\n")
    .forEach((line, i) => {
      if (!line.trim()) return;
      const c = line.split("\t").map((x) => x.trim());
      // 엑셀이 5930처럼 앞의 0을 지운 코드는 6자리로 되살린다
      const query = /^\d{1,5}$/.test(c[0] ?? "") ? c[0].padStart(6, "0") : (c[0] ?? "");
      const qty = (c[1] ?? "").replace(/[,\s주]/g, "");
      const m = (c[2] ?? "").toUpperCase();
      const yes = /^(예|네|Y|YES|O|1|해당)$/.test(m);
      const no = m === "" || /^(아니오|아니요|N|NO|X|0|해당 ?없음)$/.test(m);
      if (query && qtyOf(qty) && (yes || no)) rows.push({ query, qty: qtyOf(qty)!.toString(), major: yes });
      else if (!(rows.length === 0 && bad.length === 0 && !/\d/.test(c[1] ?? ""))) bad.push(i + 1);
    });
  return { rows, bad };
}

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
export const dayText = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}.${m}.${d}.`;
};
export const dayDow = (iso: string) => `${dayText(iso)}(${DOW[weekday(iso)]})`;
