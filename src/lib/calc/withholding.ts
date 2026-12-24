/**
 * 원천징수 세액·간이지급명세서 기한 — 2027년 지급분부터 바뀌는 것까지.
 *
 * 근거(2026-12-18 국가법령정보센터 현행본, korean-law 도구로 확인. 소득세법 제129조·제81조의11·제164조의3은 2026-12-22 공포본도 확인)
 * - 원천징수세율: 원천징수대상 사업소득 2026.12.31.까지 지급분 100분의 3(소득세법 제129조①3호), 그 밖의 기타소득 100분의 20(같은 항 6호 라목).
 * - 인적용역 기타소득(제21조①19호) 필요경비: 받은 금액의 100분의 60(시행령 제87조 1호의2). 실제 경비가 더 크면 그 금액.
 * - 기타소득 과세최저한: 기타소득금액이 건별 5만원 이하이면 과세하지 않음(제84조 3호).
 * - 소액 부징수: 원천징수세액이 1천원 미만이면 징수하지 않음. 단, 이자소득과 대통령령으로 정하는 사업소득은 제외(제86조 1호).
 *   제외되는 사업소득 = 부가가치세법 제26조①15호 인적용역을 계속·반복 공급한 소득(시행령 제149조의3, 2024.7.1. 시행).
 *   원천징수대상 사업소득은 같은 항 5호(의료보건)와 15호뿐이라(시행령 제184조①) 2024.7.1.부터 1천원 미만에서 빠지는 것은 의료보건 용역만 남는다.
 * - 개인지방소득세 특별징수: 원천징수 소득세의 100분의 10(지방세법 제103조의13①).
 * - 끝수: 10원 미만 버림(국고금 관리법 제47조①).
 * - 원천세 납부: 징수일이 속하는 달의 다음 달 10일, 반기납부 승인자는 반기 마지막 달의 다음 달 10일(소득세법 제128조①②).
 * - 간이지급명세서: 지급일이 속하는 달의 다음 달 말일(제164조의3①). 상용 근로소득(같은 항 1호)은 2027.1.1 이후 지급분부터,
 *   그 전 지급분은 반기 마지막 달의 다음 달 말일(법률 제19196호 부칙 제1조 제5호·제6조②⑤ — monthClose.ts와 같은 근거).
 * - 간이지급명세서 미제출 가산세: 지급금액의 1만분의 25, 기한 후 1개월 이내 제출하면 10만분의 125(제81조의11①1호 나목).
 *   2027.1.1~2027.12.31(반기납부자는 2028.12.31) 지급 상용 근로소득은 반기 마지막 달의 다음 달 말일까지 내면 가산세 없음(같은 조 ③1호).
 * - 기한이 토·일요일·공휴일이면 다음 날(국세기본법 제5조①) — holidays.ts shiftDeadline.
 *
 * 2027.1.1. 시행 — 소득세법 법률 제22151호(2026.12.22. 공포) 공포본 원문과 대조(2026.12.22.):
 * - 제129조①3호 원천징수대상 사업소득 100분의 2. 다만 가. 대통령령으로 정하는 의료보건 용역 100분의 3,
 *   나. 보험모집인·방문판매원(후원방문판매 포함)·계약배달 음료품 판매원 100분의 3, 다. 외국인 직업운동가 100분의 20.
 *   부칙 제1조 2027.1.1. 시행, 제16조 시행 이후 원천징수의무자가 소득을 지급하는 경우부터 적용.
 * - 확실하지 않음: 3%가 남는 "의료보건 용역"의 범위는 대통령령으로 정한다(시행령 미개정).
 * - 이 개정에 간이지급명세서(제164조의3) 개정은 없다. 반기 제출 유지안(제2222064호)은 2026.12.19. 확인 때 조세소위 계류 → 매월 제출.
 */

import { shiftDeadline } from "../../data/tax-tables/holidays.ts";

export const RATE_2PCT_FROM = "2027-01-01";
/** 인적용역 사업소득은 1천원 미만도 징수하기 시작한 날(시행령 제149조의3 시행) */
export const SMALL_BIZ_FROM = "2024-07-01";

export type Kind = "biz" | "biz-yearend" | "biz-medical" | "other" | "wage";

export const KIND_LABEL: Record<Kind, string> = {
  biz: "사업소득(인적용역)",
  "biz-yearend": "사업소득 중 보험모집·방문판매·음료배달",
  "biz-medical": "사업소득 중 의료보건 용역",
  other: "인적용역 기타소득",
  wage: "상용 근로소득",
};

export const KIND_HINT: Record<Kind, string> = {
  biz: "프리랜서·강사·배달 라이더 등 고용관계 없이 계속·반복해서 하는 용역",
  "biz-yearend": "보험모집인·방문판매원(후원방문판매 포함)·계약배달 음료품 판매원 — 2027년 이후에도 3% (소득세법 제129조①3호나목)",
  "biz-medical": "의사·치과의사·수의사 등 의료보건 용역 — 2027년 이후에도 3%. 범위는 시행령으로 정할 예정 (소득세법 제129조①3호가목)",
  other: "강의료·심사료 등 일시적으로 받은 인적용역 대가 (필요경비 60%)",
  wage: "일용직이 아닌 직원 급여 — 세액은 간이세액표로 계산",
};

export interface WhInput {
  kind: Kind;
  /** 지급일 YYYY-MM-DD */
  payDate: string;
  /** 지급액(세전) */
  amount: number;
  /** 반기납부 승인 원천징수의무자 */
  half: boolean;
  /** 기타소득 실제 필요경비(60%보다 클 때만 입력) */
  actualCost: number;
  /** 간이지급명세서 실제 제출일(선택) */
  filedDate: string;
}

export interface Deadline {
  /** 원래 기한 */
  raw: string;
  /** 휴일 반영 기한 */
  date: string;
  reasons: string[];
  weekendOnly: boolean;
}

export interface WhResult {
  ok: boolean;
  /** 적용 세율(퍼밀이 아니라 %) — 근로소득은 null */
  ratePct: number | null;
  incomeAmount: number;
  incomeTax: number;
  localTax: number;
  net: number;
  /** 2% 적용분일 때 2026년까지의 3%로 계산한 세액 합계(비교용) */
  oldTotal: number | null;
  /** 소득세가 1천원 미만일 때. waived 는 징수하지 않음(세액 0), withheld 는 인적용역 사업소득이라 그래도 징수 */
  minor: "waived" | "withheld" | null;
  belowThreshold: boolean;
  pay: Deadline | null;
  slip: Deadline | null;
  slipBasis: string;
  slipHalfWage: boolean;
  penalty: { status: "none" | "ontime" | "late1m" | "late" | "waived"; amount: number; note: string } | null;
  steps: string[];
}

const floor10 = (n: number) => Math.floor(n / 10) * 10;
const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** m월(1~12) 다음 달 */
const next = (y: number, m: number) => (m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 });
const shifted = (raw: string): Deadline => ({ raw, ...shiftDeadline(raw) });
/** 날짜에 1개월 더하기(말일 넘으면 그달 말일) */
function addMonth(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const n = next(y, m);
  return ymd(n.y, n.m, Math.min(d, lastDay(n.y, n.m)));
}
/** 반기 마지막 달의 다음 달 */
const halfNext = (y: number, m: number) => (m <= 6 ? { y, m: 7 } : { y: y + 1, m: 1 });

export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

export function calcWithholding(i: WhInput): WhResult {
  const steps: string[] = [];
  const empty: WhResult = {
    ok: false, ratePct: null, incomeAmount: 0, incomeTax: 0, localTax: 0, net: 0, oldTotal: null,
    minor: null, belowThreshold: false, pay: null, slip: null, slipBasis: "", slipHalfWage: false, penalty: null, steps,
  };
  if (!isDate(i.payDate)) return empty;
  const [y, m] = i.payDate.split("-").map(Number);
  const amount = Math.max(0, Math.floor(i.amount || 0));
  const after = i.payDate >= RATE_2PCT_FROM;

  // ── 세액
  let ratePct: number | null = null;
  let incomeAmount = amount;
  let incomeTax = 0;
  let oldTotal: number | null = null;
  let belowThreshold = false;
  if (i.kind === "biz" || i.kind === "biz-yearend" || i.kind === "biz-medical") {
    ratePct = i.kind === "biz" && after ? 2 : 3;
    incomeTax = floor10((amount * ratePct) / 100);
    steps.push(`소득세 ${won(amount)}원 × ${ratePct}% = ${won((amount * ratePct) / 100)}원 → 10원 미만 버림 ${won(incomeTax)}원`);
    if (ratePct === 2) {
      const t3 = floor10((amount * 3) / 100);
      oldTotal = t3 + floor10(t3 / 10);
    }
  } else if (i.kind === "other") {
    ratePct = 20;
    const cost = Math.max(Math.floor((amount * 60) / 100), Math.min(amount, Math.floor(i.actualCost || 0)));
    incomeAmount = amount - cost;
    steps.push(`필요경비 ${won(cost)}원(받은 금액의 60%${i.actualCost > (amount * 60) / 100 ? "보다 큰 실제 경비" : ""}) → 기타소득금액 ${won(incomeAmount)}원`);
    if (incomeAmount <= 50_000) {
      belowThreshold = true;
      steps.push("기타소득금액이 건별 5만원 이하라 과세하지 않음(과세최저한)");
    } else {
      incomeTax = floor10((incomeAmount * 20) / 100);
      steps.push(`소득세 ${won(incomeAmount)}원 × 20% = ${won((incomeAmount * 20) / 100)}원 → 10원 미만 버림 ${won(incomeTax)}원`);
    }
  }
  let minor: WhResult["minor"] = null;
  if (ratePct !== null && incomeTax > 0 && incomeTax < 1_000) {
    minor = (i.kind === "biz" || i.kind === "biz-yearend") && i.payDate >= SMALL_BIZ_FROM ? "withheld" : "waived";
    if (minor === "waived") {
      steps.push(`소득세 ${won(incomeTax)}원이 1천원 미만이라 징수하지 않음(소득세법 제86조 1호)`);
      incomeTax = 0;
      oldTotal = null;
    } else steps.push("1천원 미만이지만 인적용역 사업소득이라 징수함(소득세법 제86조 1호, 시행령 제149조의3)");
  }
  const localTax = ratePct === null ? 0 : floor10(incomeTax / 10);
  if (ratePct !== null && incomeTax > 0) steps.push(`지방소득세 ${won(incomeTax)}원 × 10% = ${won(incomeTax / 10)}원 → ${won(localTax)}원`);
  const net = amount - incomeTax - localTax;

  // ── 원천세 납부기한(근로소득도 같음)
  const pn = i.half ? halfNext(y, m) : next(y, m);
  const pay = shifted(ymd(pn.y, pn.m, 10));
  steps.push(`원천세 납부: ${i.half ? "반기 마지막 달의 다음 달" : "지급한 달의 다음 달"} 10일 → ${pay.date}${pay.reasons.length ? ` (${pay.reasons.join("·")}로 미룸)` : ""}`);

  // ── 간이지급명세서
  const slipHalfWage = i.kind === "wage" && !after;
  let slipBasis: string;
  let sn: { y: number; m: number };
  if (slipHalfWage) {
    sn = halfNext(y, m);
    slipBasis = "소득세법 제164조의3①1호(종전, 반기), 법률 제19196호 부칙 제6조⑤";
  } else {
    sn = next(y, m);
    slipBasis =
      i.kind === "wage"
        ? "소득세법 제164조의3①1호, 법률 제19196호 부칙 제6조②"
        : i.kind === "other"
          ? "소득세법 제164조의3①3호"
          : "소득세법 제164조의3①2호";
  }
  const slip = shifted(ymd(sn.y, sn.m, lastDay(sn.y, sn.m)));
  steps.push(`간이지급명세서: ${slipHalfWage ? "반기 마지막 달의 다음 달" : "지급한 달의 다음 달"} 말일 → ${slip.date}${slip.reasons.length ? ` (${slip.reasons.join("·")}로 미룸)` : ""}`);

  // ── 가산세(제출일을 넣었을 때)
  let penalty: WhResult["penalty"] = null;
  if (isDate(i.filedDate)) {
    const f = i.filedDate;
    const waiveUntilYear = i.half ? 2028 : 2027;
    const waivable = i.kind === "wage" && after && y <= waiveUntilYear;
    const hn = halfNext(y, m);
    const halfDue = shifted(ymd(hn.y, hn.m, lastDay(hn.y, hn.m)));
    if (f <= slip.date) {
      penalty = { status: "ontime", amount: 0, note: "기한 안에 제출 — 가산세 없음" };
    } else if (waivable && f <= halfDue.date) {
      penalty = { status: "waived", amount: 0, note: `${y}년 지급 상용 근로소득을 반기 기한(${halfDue.date})까지 제출 — 가산세 부과하지 않음(제81조의11③1호)` };
    } else {
      const within = f <= addMonth(slip.date);
      const amt = Math.floor((amount * (within ? 125 : 250)) / 100_000);
      penalty = {
        status: within ? "late1m" : "late",
        amount: amt,
        note: within
          ? `기한 후 1개월 이내 제출 — 지급금액 × 0.125% = ${won(amt)}원`
          : `기한 후 1개월 넘어 제출(또는 미제출) — 지급금액 × 0.25% = ${won(amt)}원`,
      };
    }
    steps.push(`가산세: ${penalty.note}`);
  }

  return { ok: true, ratePct, incomeAmount, incomeTax, localTax, net, oldTotal, minor, belowThreshold, pay, slip, slipBasis, slipHalfWage, penalty, steps };
}
