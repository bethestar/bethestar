/**
 * 업무용승용차 관련비용 — 매입·리스·렌트 세 방식의 한 해 경비 인정액 비교.
 *
 * 근거(2026-12-14 국가법령정보센터 현행본, 2026-12-25 시행예정본·부칙 확인)
 * - 대상 차량: 법인세법 제27조의2①, 소득세법 제33조의2①(「개별소비세법」 제1조제2항제3호 승용자동차).
 *   제외: 법인세법 시행령 제50조의2①·소득세법 시행령 제78조의3①(부가세법 시행령 제19조 업종·시설대여업에서 수익용으로 직접 쓰는 차),
 *   법인세법 시행규칙 제27조의2①·소득세법 시행규칙 제42조①(장례업 운구용).
 * - 관련비용 = 감가상각비·임차료·유류비·보험료·수선비·자동차세·통행료·금융리스부채 이자 등(법인령 제50조의2②, 소득령 제78조의3②).
 * - 매입 차량 감가상각: 정액법·내용연수 5년(법인령 제50조의2③, 소득령 제78조의3③).
 * - 업무사용금액(법인령 제50조의2④, 소득령 제78조의3④)
 *   · 법인: 업무전용자동차보험 가입 시 관련비용 × 업무사용비율, 미가입 0원(④2호).
 *     전용번호판 부착 대상인데 달지 않으면 0원(④ 단서, 법인칙 제27조의2②, 국토교통부 「자동차 등록번호판 등의 기준에 관한 고시」 제1조의2제5호).
 *   · 개인 복식부기의무자: 미가입이어도 1대는 업무사용비율금액, 1대 초과분은 0원(④2호; 50% 단서는 2024.1.1~2025.12.31 발생분 한정).
 * - 운행기록 미작성: 관련비용 1,500만원 이하 100%, 초과 시 1,500만원 ÷ 관련비용(법인령 제50조의2⑦, 소득령 제78조의3⑦).
 * - 감가상각비(상당액) 업무사용분 한도 초과분은 이월(법인세법 제27조의2③, 소득세법 제33조의2②, 법인령 제50조의2⑩⑪, 소득령 제78조의3⑧).
 *   · 2026.12.31.까지 취득·임차한 차: 800만원(종전 규정 — 법인세법 부칙(법률 제22148호) 제7조, 소득세법 부칙(법률 제22151호) 제19조).
 *   · 2027.1.1. 이후 취득·임차한 차: 전기자동차·수소전기자동차 1,000만원, 그 밖 700만원(2026.12.22. 공포, 2027.1.1. 시행 개정규정).
 *     하이브리드는 친환경자동차법 제2조 제3호·제6호가 아니어서 700만원.
 *   · 법인령 제50조의2⑩⑪·소득령 제78조의3⑧의 "800만원"은 2026-12-25 현재 아직 개정 전이라 법률의 금액으로 계산한다.
 * - 감가상각비 상당액: 리스 = 임차료 − 보험료·자동차세·수선유지비(구분 어려우면 (임차료 − 보험료·자동차세) × 7%를 수선유지비로),
 *   렌트 = 임차료 × 70%(법인칙 제27조의2⑥, 소득칙 제42조⑥).
 * - 특정법인(법인령 제42조② 요건 모두 충족): 1,500만원→500만원, 감가상각비 한도→400만원(취득 시기·차종과 무관, 법인세법 제27조의2⑤, 법인령 제50조의2⑮).
 * - 일부 기간 보유·임차: 한도를 월수 비례, 1개월 미만은 1개월(법인령 제50조의2⑯, 소득령 제78조의3⑫).
 * - 간편장부대상자: 소득세법 제33조의2는 복식부기의무자에게만 적용.
 *
 * 반영하지 않은 것: 보험 일부 기간 가입(법인령 ⑨, 소득령 ④3호), 처분손실, 전년도 이월액 추인, 사업연도가 1년 미만인 법인.
 */

export type Biz = "corp" | "double" | "simple";
export type CarKind = "passenger" | "excluded";
export type Plate = "na" | "yes" | "no";
/** 취득일(임차 시작일): y2026 = 2026.12.31.까지, y2027 = 2027.1.1. 이후 */
export type Since = "y2026" | "y2027";
export type Method = "buy" | "lease" | "rent";

export interface CarInput {
  biz: Biz;
  car: CarKind;
  /** 부동산임대업 주업 등 특정법인(법인만) */
  special: boolean;
  since: Since;
  /** 전기자동차·수소전기자동차(하이브리드 제외). since가 y2027일 때만 한도에 쓰인다 */
  ev: boolean;
  /** 올해 보유·임차한 개월 수 1~12 (1개월 미만은 1개월로) */
  months: number;
  insured: boolean;
  /** 개인: 이 차가 사업자의 몇 번째 업무용승용차인지(1 또는 2 이상) */
  nth: 1 | 2;
  plate: Plate;
  /** 운행기록 작성 시 업무사용비율(%) — null 이면 미작성 */
  logPct: number | null;
  buy: { cost: number; upkeep: number } | null;
  lease: { monthly: number; insTax: number; repair: number | null; upkeep: number } | null;
  rent: { monthly: number; upkeep: number } | null;
}

export interface MethodResult {
  method: Method;
  /** 관련비용 합계 */
  total: number;
  /** 감가상각비(매입) 또는 임차료 합계(리스·렌트) */
  base: number;
  /** 감가상각비 한도 대상 감가상각비(상당액) */
  depBase: number;
  ratio: number;
  use: number;
  deny: number;
  depUse: number;
  carry: number;
  allowed: number;
  steps: string[];
}

export interface CarResult {
  limited: boolean;
  zeroReason: string;
  cap1500: number;
  /** 감가상각비(상당액) 한도 — 월수 비례 뒤 금액 */
  depCap: number;
  results: MethodResult[];
}

const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");
const pct = (r: number) => `${(Math.round(r * 10000) / 100).toLocaleString("ko-KR")}%`;

export const METHOD_LABEL: Record<Method, string> = { buy: "매입", lease: "리스", rent: "렌트" };

/** 감가상각비(상당액) 연간 한도(원) */
export function depCapPerYear(i: Pick<CarInput, "biz" | "special" | "since" | "ev">): number {
  if (i.biz === "corp" && i.special) return 4_000_000;
  if (i.since === "y2026") return 8_000_000;
  return i.ev ? 10_000_000 : 7_000_000;
}

export function calcCar(i: CarInput): CarResult {
  const months = Math.min(12, Math.max(1, Math.ceil(i.months || 12)));
  const special = i.biz === "corp" && i.special;
  const cap1500 = Math.floor(((special ? 5_000_000 : 15_000_000) * months) / 12);
  const depCap = Math.floor((depCapPerYear(i) * months) / 12);
  const limited = i.car === "passenger" && i.biz !== "simple";

  let factor = 1;
  let zeroReason = "";
  if (limited) {
    if (i.biz === "corp" && i.plate === "no") {
      factor = 0;
      zeroReason = "전용번호판(연두색) 부착 대상인데 달지 않아 업무사용금액이 0원입니다.";
    } else if (!i.insured && i.biz === "corp") {
      factor = 0;
      zeroReason = "법인은 업무전용자동차보험에 가입하지 않으면 업무사용금액이 0원입니다.";
    } else if (!i.insured && i.nth === 2) {
      factor = 0;
      zeroReason = "개인사업자의 두 번째 이후 차는 업무전용자동차보험에 가입하지 않으면 업무사용금액이 0원입니다.";
    }
  }

  const results: MethodResult[] = [];
  const push = (method: Method, base: number, depBase: number, upkeep: number, baseSteps: string[]) => {
    const total = Math.floor(base) + Math.floor(upkeep);
    const steps = [...baseSteps, `관련비용 ${won(base)} + 유지비 ${won(upkeep)} = ${won(total)}원`];
    if (!limited) {
      results.push({ method, total, base, depBase, ratio: 1, use: total, deny: 0, depUse: depBase, carry: 0, allowed: total, steps: [...steps, "업무용승용차 비용 제한 대상이 아니어서 전액 인정"] });
      return;
    }
    // 비율은 분수(num/den)로 들고 다녀 부동소수 오차 없이 원 단위로 버린다.
    let num: number, den: number;
    if (i.logPct !== null) {
      num = Math.round(Math.min(100, Math.max(0, i.logPct)) * 100);
      den = 10_000;
      steps.push(`업무사용비율(운행기록) ${pct(num / den)}`);
    } else {
      [num, den] = total <= cap1500 ? [1, 1] : [cap1500, total];
      steps.push(
        total <= cap1500
          ? `운행기록 없음: 관련비용이 ${won(cap1500)}원 이하라 업무사용비율 100%`
          : `운행기록 없음: ${won(cap1500)} ÷ ${won(total)} = 업무사용비율 ${pct(num / den)}`,
      );
    }
    const ratio = num / den;
    const part = (x: number) => Number((BigInt(Math.floor(x)) * BigInt(num) * BigInt(factor)) / BigInt(den));
    const use = part(total);
    const depUse = part(depBase);
    const carry = Math.max(0, depUse - depCap);
    const allowed = use - carry;
    if (factor === 0) steps.push(`업무사용금액 0원 (${zeroReason})`);
    else steps.push(`업무사용금액 ${won(total)} × ${pct(ratio)} = ${won(use)}원`);
    // pct()는 표시용 반올림이다. 금액은 위에서 분수로 계산한다.
    steps.push(
      carry > 0
        ? `감가상각비${method === "buy" ? "" : " 상당액"} 업무사용분 ${won(depUse)} − 한도 ${won(depCap)} = ${won(carry)}원 다음 해로 이월`
        : `감가상각비${method === "buy" ? "" : " 상당액"} 업무사용분 ${won(depUse)}원은 한도 ${won(depCap)}원 이내`,
    );
    steps.push(`올해 인정 ${won(use)} − 이월 ${won(carry)} = ${won(allowed)}원`);
    results.push({ method, total, base, depBase, ratio, use, deny: total - use, depUse, carry, allowed, steps });
  };

  if (i.buy) {
    const dep = Math.floor((i.buy.cost * months) / 60);
    push("buy", dep, dep, i.buy.upkeep, [`감가상각비 ${won(i.buy.cost)} ÷ 5년 × ${months}/12 = ${won(dep)}원 (정액법)`]);
  }
  if (i.lease) {
    const rent = i.lease.monthly * months;
    const net = Math.max(0, rent - i.lease.insTax);
    const repair = i.lease.repair ?? Math.floor((net * 7) / 100);
    const depBase = Math.max(0, net - repair);
    push("lease", rent, depBase, i.lease.upkeep, [
      `리스료 ${won(i.lease.monthly)} × ${months}개월 = ${won(rent)}원`,
      i.lease.repair === null
        ? `감가상각비 상당액 (${won(rent)} − 보험료·자동차세 ${won(i.lease.insTax)}) × 93% = ${won(depBase)}원`
        : `감가상각비 상당액 ${won(rent)} − 보험료·자동차세 ${won(i.lease.insTax)} − 수선유지비 ${won(repair)} = ${won(depBase)}원`,
    ]);
  }
  if (i.rent) {
    const rent = i.rent.monthly * months;
    const depBase = Math.floor((rent * 7) / 10);
    push("rent", rent, depBase, i.rent.upkeep, [
      `렌트료 ${won(i.rent.monthly)} × ${months}개월 = ${won(rent)}원`,
      `감가상각비 상당액 ${won(rent)} × 70% = ${won(depBase)}원`,
    ]);
  }
  return { limited, zeroReason, cap1500, depCap, results };
}
