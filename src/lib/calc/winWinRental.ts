/**
 * 상생임대주택 판정 — 거주기간 요건을 적용받지 않는지와 양도 기한.
 *
 * 근거(2026-12-22 국가법령정보센터 현행본·연혁본 확인)
 * - 소득세법 시행령 제155조의3①: 국내 1주택(1주택으로 보는 경우 포함) 1세대가 아래 요건을 모두 갖춘 주택을 양도하면
 *   제154조①·제155조⑳1호·제159조의4의 거주기간 제한을 받지 않는다.
 *   1호 취득 후 임차인과 체결한 직전임대차계약(취득으로 승계한 계약 제외) 대비 보증금 또는 임대료 증가율 5% 이하,
 *       2021.12.20.~2026.12.31. 체결(계약금 받은 사실이 증빙으로 확인)하고 임대 개시
 *   2호 직전임대차계약에 따라 임대한 기간 1년 6개월 이상 / 3호 상생임대차계약에 따라 임대한 기간 2년 이상
 *   본문 양도 기한: 3호 임대기간 종료일부터 1년이 되는 날과 2029.12.31. 중 빠른 날(2026.12.31. 이전 종료면 2027.12.31.)
 * - 양도 기한은 대통령령 제36737호(2026.9.30. 공포, 2026.10.1. 시행)로 신설. 부칙에 이 항의 적용례는 없고,
 *   정부 2026년 세제개편안의 적용시기는 "2026.10.1. 이후 양도하는 분부터". 기한은 가장 빨라도 2027.12.31.이라
 *   2026.10.1. 전 양도분은 어느 쪽으로 봐도 기한에 걸리지 않는다.
 * - 제155조의3②: 보증금·월세 전환은 민간임대주택법 제44조④ 기준. 기준금리는 임대차계약일의 금리
 *   (렌트홈 공지 "기준금리 인상에 따른 임대차계약 변경신고 임대료 인상률 적용 안내": 신고일이 아니라 임대차계약일 기준). ③: 기간은 월력, 1개월 미만은 1개월.
 * - 대통령령 제32830호 부칙 제2조: 2022.8.2. 개정규정은 2021.12.20.부터 시행 전까지 체결한 계약에도 적용.
 *   2022.8.2. 전 양도분은 요건이 달라(1년 거주 의제, 기준시가 9억원 등) 여기서 판정하지 않는다.
 * - 국세청 회신: 서면-2022-법규재산-3529(취득 전 체결 계약은 직전계약 아님), 서면-2022-법규재산-4863(취득일 당일 체결은 해당,
 *   전 소유자 계약과 같은 내용으로 다시 맺은 경우 제외), 서면-2022-법규재산-2784(1년 5개월 19일 → 1년 6개월),
 *   서면-2022-부동산-5462(실제 임대한 기간으로 판정), 서면-2026-부동산-2375(임대기간 중 증액하면 상생임대차계약 아님),
 *   서면-2026-부동산-3829(보증금과 월세가 있는 계약은 민간임대주택법 제44조④ 기준으로 계산).
 */
import { bokBaseRateOn } from "../../data/tax-tables/bokBaseRates.ts";

export const SIGN_FROM = "2021-12-20";
export const SIGN_TO = "2026-12-31";
/** 양도 기한을 새로 둔 개정규정 시행일 */
export const DEADLINE_FROM = "2026-10-01";
/** 이 날보다 앞선 양도는 옛 규정이라 판정하지 않는다 */
export const CURRENT_FROM = "2022-08-02";

export interface Lease {
  signed: string;
  start: string;
  end: string;
  deposit: number | null;
  rent: number | null;
}

export interface WinWinInput {
  acquired: string;
  /** 취득하면서 넘겨받은(승계한) 계약인지 */
  inherited: boolean;
  prev: Lease;
  next: Lease;
  /** 상생 계약 임대기간 중 보증금·월세를 올렸는지 */
  raised: boolean;
  /** 양도일(예정일). 비워 둘 수 있다 */
  sold: string;
}

export type Status = "ok" | "fail" | "wait";
export interface Req {
  key: "prev" | "prevTerm" | "signed" | "rate" | "nextTerm" | "sale";
  title: string;
  ref: string;
  status: Status;
  detail: string;
}

export interface WinWinResult {
  verdict: "ok" | "fail" | "wait" | "invalid" | "old";
  /** 양도 기한 YYYY-MM-DD. 상생 계약 끝나는 날을 모르면 null */
  deadline: string | null;
  reqs: Req[];
  steps: string[];
  cautions: string[];
  /** 날짜 순서가 맞지 않을 때 */
  errors: string[];
}

/* ── 날짜 ── */

const parts = (d: string) => d.split("-").map(Number) as [number, number, number];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const fmtDate = (d: string) => {
  const [y, m, day] = parts(d);
  return `${y}.${m}.${day}.`;
};

/** 달력으로 n개월 뒤 같은 날(그 달에 없으면 말일) */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = parts(date);
  const t = y * 12 + (m - 1) + n;
  const ny = Math.floor(t / 12);
  const nm = (t % 12) + 1;
  return iso(ny, nm, Math.min(d, lastDay(ny, nm)));
}

function nextDay(date: string): string {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** 시작일~끝난 날(양쪽 포함)의 개월 수. 월력으로 세고 1개월 미만은 1개월(제155조의3③). */
export function leaseMonths(start: string, end: string): { months: number; exact: boolean } {
  const stop = nextDay(end);
  let full = 0;
  while (addMonths(start, full + 1) <= stop) full++;
  const exact = addMonths(start, full) === stop;
  return { months: exact ? full : full + 1, exact };
}

export const monthText = (n: number) => {
  const y = Math.floor(n / 12);
  const m = n % 12;
  return [y ? `${y}년` : "", m ? `${m}개월` : ""].filter(Boolean).join(" ") || "0개월";
};

export function saleDeadline(end: string): string {
  if (end <= "2026-12-31") return "2027-12-31";
  const oneYear = addMonths(end, 12);
  return oneYear < "2029-12-31" ? oneYear : "2029-12-31";
}

/* ── 증가율 ── */

const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");
const pct = (bp: number) => `${(bp / 100).toFixed(2)}%`;
/** 5%를 조금 넘는데 반올림 때문에 5.00%로 보이지 않게 그때만 소수 8자리까지 적는다. 1e-9는 정확히 5%일 때의 실수 오차 */
export const ratePct = (r: number) => {
  const p = r * 100;
  const two = p.toFixed(2);
  return `${p - 5 > 1e-9 && Number(two) <= 5 ? p.toFixed(8).replace(/0+$/, "") : two}%`;
};

export interface RateResult {
  over: boolean;
  rate: number;
  /** 환산했으면 산정률(100배 정수) */
  convBp: number | null;
  /** 보증금 또는 월세 한쪽만 보면 5%를 넘는지 */
  oneSideOver: boolean;
  /** 새 보증금을 그대로 둘 때 5% 안에서 받을 수 있는 월세 최대액(월세가 있는 계약) */
  maxRent: number | null;
  /** 월세가 없는 새 계약(또는 월세를 0으로 낮춰도 5%를 넘는 보증금)의 보증금 최대액 */
  maxDeposit: number | null;
}

export function increase(prev: Lease, next: Lease): RateResult | null {
  const has = (l: Lease) => (l.deposit ?? 0) > 0 || (l.rent ?? 0) > 0;
  if (!has(prev) || !has(next)) return null;
  const [d0, r0, d1, r1] = [prev.deposit ?? 0, prev.rent ?? 0, next.deposit ?? 0, next.rent ?? 0];
  const over = (a: number, b: number) => b * 100 > a * 105;
  if (r0 === 0 && r1 === 0) return { over: over(d0, d1), rate: d1 / d0 - 1, convBp: null, oneSideOver: false, maxRent: null, maxDeposit: Math.floor((d0 * 105) / 100) };
  if (d0 === 0 && d1 === 0) return { over: over(r0, r1), rate: r1 / r0 - 1, convBp: null, oneSideOver: false, maxRent: Math.floor((r0 * 105) / 100), maxDeposit: null };
  // 보증금·월세가 섞이면 같은 산정률로 한쪽에 맞춘다. 전부 보증금으로 맞추든 전부 월세로 맞추든 비율은 같다.
  const base = next.signed ? bokBaseRateOn(next.signed) : null;
  if (base === null) return null;
  const bp = Math.min(1000, base + 200);
  // 연 환산 임대료 × 10,000 = 월세 × 12 × 10,000 + 보증금 × 산정률(bp) → 정수로 비교
  const y0 = r0 * 120_000 + d0 * bp;
  const y1 = r1 * 120_000 + d1 * bp;
  return {
    over: over(y0, y1),
    rate: y1 / y0 - 1,
    convBp: bp,
    oneSideOver: (d0 > 0 && over(d0, d1)) || (r0 > 0 && over(r0, r1)),
    // 새 계약에 월세가 없거나 보증금만으로 이미 5%를 넘으면 "월세 0원까지"가 아니라 보증금 한도를 알려 준다
    ...(r1 === 0 || (y0 * 105) / 100 < d1 * bp ? { maxRent: null, maxDeposit: Math.floor((y0 * 105) / 100 / bp) } : { maxRent: Math.floor(((y0 * 105) / 100 - d1 * bp) / 120_000), maxDeposit: null }),
  };
}

/* ── 판정 ── */

export function judgeWinWin(i: WinWinInput): WinWinResult {
  const { prev, next } = i;
  const errors: string[] = [];
  const cautions: string[] = [];
  const steps: string[] = [];
  if (prev.start && prev.end && prev.end < prev.start) errors.push("직전 계약의 끝난 날이 시작일보다 앞서요.");
  if (next.start && next.end && next.end < next.start) errors.push("상생 계약의 끝나는 날이 시작일보다 앞서요.");
  if (prev.signed && next.signed && next.signed < prev.signed) errors.push("상생 계약 체결일이 직전 계약 체결일보다 앞서요.");
  if (prev.end && next.start && next.start < prev.end) errors.push("상생 계약이 직전 계약이 끝나기 전에 시작돼요. 직전 계약은 실제로 끝난 날을 넣어 주세요.");
  if (i.sold && i.acquired && i.sold < i.acquired) errors.push("양도일이 취득일보다 앞서요.");
  if (i.sold && next.start && i.sold < next.start) errors.push("양도일이 상생 계약 시작일보다 앞서요.");

  const deadlineRaw = next.end ? saleDeadline(next.end) : null;
  // 양도 기한은 2026.10.1. 이후 양도분부터
  const noDeadline = !!i.sold && i.sold < DEADLINE_FROM;
  const deadline = noDeadline ? null : deadlineRaw;
  if (errors.length) return { verdict: "invalid", deadline: null, reqs: [], steps, cautions, errors };
  if (i.sold && i.sold < CURRENT_FROM) return { verdict: "old", deadline: null, reqs: [], steps, cautions, errors };

  const reqs: Req[] = [];
  const add = (key: Req["key"], title: string, ref: string, status: Status, detail: string) => reqs.push({ key, title, ref, status, detail });

  // 1호 직전 계약
  {
    const title = "직전 계약은 취득한 뒤 맺은 계약";
    if (i.inherited) add("prev", title, "①1호", "fail", "취득하면서 넘겨받은 계약은 직전 계약이 될 수 없어요");
    else if (!i.acquired || !prev.signed) add("prev", title, "①1호", "wait", "취득일과 직전 계약 체결일이 필요해요");
    else if (prev.signed < i.acquired) add("prev", title, "①1호", "fail", `체결 ${fmtDate(prev.signed)} < 취득 ${fmtDate(i.acquired)}`);
    else {
      add("prev", title, "①1호", "ok", `취득 ${fmtDate(i.acquired)} → 체결 ${fmtDate(prev.signed)}`);
      if (prev.signed === i.acquired) cautions.push("직전 계약을 취득일 당일에 맺었어요. 전 소유자의 계약과 같은 내용으로 다시 맺은 계약이면 직전 계약이 아니에요(서면-2022-법규재산-4863).");
    }
  }

  // 2호 직전 1년 6개월
  {
    const title = "직전 계약 1년 6개월 이상 임대";
    if (!prev.start || !prev.end) add("prevTerm", title, "①2호", "wait", "직전 계약 임대 시작일과 끝난 날이 필요해요");
    else {
      const t = leaseMonths(prev.start, prev.end);
      add("prevTerm", title, "①2호", t.months >= 18 ? "ok" : "fail", `${monthText(t.months)}${t.exact ? "" : "(1개월 미만 올림)"}`);
      steps.push(`직전 계약: ${fmtDate(prev.start)} ~ ${fmtDate(prev.end)} = ${monthText(t.months)}${t.exact ? "" : "(1개월 미만은 1개월)"} → 1년 6개월 ${t.months >= 18 ? "이상" : "미만"}`);
    }
  }

  // 1호 체결 기간
  {
    const title = "상생 계약 체결 2021.12.20.~2026.12.31.";
    if (!next.signed) add("signed", title, "①1호", "wait", "상생 계약 체결일이 필요해요");
    else add("signed", title, "①1호", next.signed >= SIGN_FROM && next.signed <= SIGN_TO ? "ok" : "fail", `체결 ${fmtDate(next.signed)}`);
  }

  // 1호 증가율
  {
    const title = "보증금·월세 증가율 5% 이하";
    const r = increase(prev, next);
    if (i.raised) add("rate", title, "①1호", "fail", "임대기간 중에 올리면 상생 계약으로 보지 않아요(서면-2026-부동산-2375)");
    else if (!r) add("rate", title, "①1호·②", "wait", next.signed && next.signed < "2020-03-17" ? "상생 계약은 2021.12.20. 이후 맺은 계약이에요. 체결일을 고쳐 주세요" : "두 계약의 보증금·월세가 필요해요");
    else {
      const max = r.maxDeposit !== null ? `${r.convBp && next.rent ? "월세 없이 " : ""}보증금 ${won(r.maxDeposit)}원까지 가능` : `보증금 ${won(next.deposit ?? 0)}원이면 월세 ${won(r.maxRent ?? 0)}원까지 가능`;
      add("rate", title, r.convBp ? "①1호·②" : "①1호", r.over ? "fail" : "ok", `${r.rate < 0 ? "내림" : ""}${ratePct(Math.abs(r.rate))} · ${max}`);
    }
    if (r) {
      if (r.convBp) {
        const conv = (l: Lease) => won((l.rent ?? 0) + ((l.deposit ?? 0) * r.convBp!) / 120_000);
        steps.push(`전환 산정률: 연 10%와 기준금리 ${pct(r.convBp - 200)} + 2% 중 낮은 것 = 연 ${pct(r.convBp)} (상생 계약 체결일 기준)`);
        steps.push(`월세로 환산: 직전 ${conv(prev)}원 → 상생 ${conv(next)}원 (월세 + 보증금 × ${pct(r.convBp)} ÷ 12)`);
      } else {
        const v = (l: Lease) => won(r.maxDeposit !== null ? (l.deposit ?? 0) : (l.rent ?? 0));
        steps.push(`${r.maxDeposit !== null ? "보증금" : "월세"}: 직전 ${v(prev)}원 → 상생 ${v(next)}원`);
      }
      steps.push(`증가율 ${r.rate < 0 ? "−" : ""}${ratePct(Math.abs(r.rate))} → 5% ${r.over ? "초과" : "이하"}`);
      if (r.convBp && !i.raised) {
        if (!r.over && r.oneSideOver) cautions.push("보증금이나 월세 한쪽만 보면 5%를 넘어요. 합쳐서 환산하면 5% 이하라 통과로 봤어요(서면-2026-부동산-3829).");
      }
    }
  }

  // 3호 상생 2년
  {
    const title = "상생 계약 2년 이상 임대";
    if (!next.start || !next.end) add("nextTerm", title, "①3호", "wait", "상생 계약 임대 시작일과 끝나는 날이 필요해요");
    else {
      const cut = !!i.sold && i.sold < next.end;
      const end = cut ? i.sold : next.end;
      const t = leaseMonths(next.start, end);
      add("nextTerm", title, "①3호", t.months >= 24 ? "ok" : "fail", `${monthText(t.months)}${t.exact ? "" : "(1개월 미만 올림)"}${cut ? " · 양도일까지" : ""}`);
      steps.push(`상생 계약: ${fmtDate(next.start)} ~ ${fmtDate(end)}${cut ? "(양도일)" : ""} = ${monthText(t.months)}${t.exact ? "" : "(1개월 미만은 1개월)"} → 2년 ${t.months >= 24 ? "이상" : "미만"}`);
    }
  }

  // 본문 양도 기한
  if (next.end) {
    if (noDeadline) steps.push("양도 기한: 2026.10.1. 전 양도라 기한 제한 없음");
    else steps.push(next.end <= "2026-12-31" ? `양도 기한: 임대기간이 2026.12.31. 이전에 끝나 2027.12.31.까지` : `양도 기한: 종료일부터 1년 ${fmtDate(addMonths(next.end, 12))}과 2029.12.31. 중 빠른 날 = ${fmtDate(deadlineRaw!)}`);
  }
  if (i.sold) {
    const title = "양도 기한 안에 양도";
    if (noDeadline) add("sale", title, "①", "ok", "2026.10.1. 전 양도라 기한이 없어요");
    else if (!deadlineRaw) add("sale", title, "①", "wait", "상생 계약 끝나는 날이 필요해요");
    else add("sale", title, "①", i.sold <= deadlineRaw ? "ok" : "fail", `양도 ${fmtDate(i.sold)} · 기한 ${fmtDate(deadlineRaw)}`);
  } else if (next.start && deadlineRaw && leaseMonths(next.start, deadlineRaw).months < 24) {
    add("sale", "양도 기한 안에 양도", "①", "fail", `상생 임대 2년을 채우기 전에 기한(${fmtDate(deadlineRaw)})이 지나요`);
  }

  const verdict = reqs.some((r) => r.status === "fail") ? "fail" : reqs.some((r) => r.status === "wait") ? "wait" : "ok";
  return { verdict, deadline, reqs, steps, cautions, errors };
}
