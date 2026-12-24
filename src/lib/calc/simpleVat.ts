/**
 * 간이과세 판정 — 개인사업자가 간이과세자가 될 수 있는지와 적용 기간.
 *
 * 근거(2026-12-14 국가법령정보센터 현행본 확인)
 * - 부가가치세법 제61조①: 직전 연도 공급대가 합계가 대통령령 금액(영 제109조① 1억400만원)에 미달하는 개인사업자.
 *   단서 배제: 1호 간이과세가 적용되지 않는 다른 사업장 보유, 2호 영 제109조② 업종·규모·지역,
 *   3호 부동산임대업·과세유흥장소로서 그 업종 직전 연도 공급대가 4천800만원 이상,
 *   4호 사업장이 둘 이상이고 합계가 1억400만원 이상(부동산임대업·과세유흥장소 둘 이상은 그 공급대가 합계 4천800만원 이상).
 * - 제61조②: 직전 과세기간 신규 개시자는 개시일~과세기간 종료일 공급대가를 12개월로 환산, 1개월 미만 끝수는 1개월.
 * - 제61조③④: 새로 시작하는 개인사업자는 그해 공급대가가 미달할 것으로 예상되면 등록 때 간이과세 적용 여부를 신고, 최초 과세기간은 간이과세자(배제 사업자 제외).
 * - 제62조: 적용 기간은 공급대가 합계가 미달·이상이 된 해의 다음 해 7월 1일 ~ 그 다음 해 6월 30일
 *   (신규 개시자는 최초 개시 해의 다음 해 7월 1일부터).
 * - 영 제109조②: 배제 업종 1 광업, 2 제조업(최종소비자 대상 규칙 제71조① 제외), 3 도매업(소매 겸영 포함, 재생용 재료수집·판매업 제외)·상품중개업, 4 부동산매매업,
 *   5 과세유흥장소(규칙 제71조② 지역), 6 부동산임대업(규칙 제71조③ 시 지역·고시 규모 이상), 7 전문직 사업서비스업,
 *   8 일반과세자로부터 양수한 사업(단서: 다른 배제 사유가 없고 양수 이후 공급대가 합계가 1억400만원 미달이면 제외),
 *   9 국세청장 기준(「간이과세 배제기준」 국세청고시 제2026-19호: 종목 별표 3, 지역 별표 4), 10 전전년도 기준 복식부기의무자, 12 전기·가스·증기·수도, 13 건설업(규칙 제71조④ 제외),
 *   14 전문·과학·기술서비스업, 사업시설관리·사업지원·임대서비스업(규칙 제71조⑤ 제외).
 * - 제69조①: 간이과세자의 해당 과세기간 공급대가 합계 4천800만원 미만이면 납부의무 면제.
 */

export const SIMPLE_LIMIT = 104_000_000;
export const RENT_LIMIT = 48_000_000;

export type Biz =
  | "general"
  | "mining"
  | "mfg"
  | "mfg-consumer"
  | "wholesale"
  | "re-sale"
  | "entertain"
  | "rent"
  | "pro"
  | "utility"
  | "build"
  | "build-consumer"
  | "service"
  | "service-consumer";

/** 업종 — 배제 여부와 근거 */
export const BIZ: { value: Biz; label: string; excluded: string | null; note?: string }[] = [
  { value: "general", label: "소매·음식·숙박 등 그 밖의 업종", excluded: null },
  { value: "mining", label: "광업", excluded: "영 제109조②1호(광업)" },
  { value: "mfg", label: "제조업", excluded: "영 제109조②2호(제조업)" },
  { value: "mfg-consumer", label: "제조업 중 과자점·떡방앗간·양복점·양장점·양화점", excluded: null, note: "규칙 제71조①: 주로 최종소비자에게 직접 공급하는 제조업이라 배제에서 빠짐" },
  { value: "wholesale", label: "도매업·상품중개업", excluded: "영 제109조②3호(도매업·상품중개업)", note: "소매를 함께 하는 도매업도 배제. 재생용 재료 수집·판매업(고물상 등)은 배제에서 빠지므로 '그 밖의 업종'을 고르세요(영 제109조②3호)" },
  { value: "re-sale", label: "부동산매매업", excluded: "영 제109조②4호(부동산매매업)" },
  { value: "entertain", label: "과세유흥장소", excluded: null, note: "시 지역(읍·면 제외) 등은 영 제109조②5호·규칙 제71조②로 배제, 그 밖은 4천800만원 기준" },
  { value: "rent", label: "부동산임대업", excluded: null, note: "시 지역 고시 규모 이상은 영 제109조②6호·규칙 제71조③으로 배제, 그 밖은 4천800만원 기준" },
  { value: "pro", label: "변호사·세무사·회계사·의사·약사 등 전문직", excluded: "영 제109조②7호(전문직 사업서비스업)" },
  { value: "utility", label: "전기·가스·증기·수도 사업", excluded: "영 제109조②12호" },
  { value: "build", label: "건설업", excluded: "영 제109조②13호(건설업)" },
  { value: "build-consumer", label: "건설업 중 도배·실내장식·내장목공, 배관·냉난방 공사", excluded: null, note: "규칙 제71조④: 최종소비자 대상이라 배제에서 빠짐" },
  { value: "service", label: "전문·과학·기술서비스업, 사업시설관리·사업지원·임대서비스업", excluded: "영 제109조②14호" },
  { value: "service-consumer", label: "위 서비스업 중 개인·가정용품 임대, 인물사진·행사 촬영, 복사업", excluded: null, note: "규칙 제71조⑤: 최종소비자 대상이라 배제에서 빠짐" },
];

/** 고시 종목·지역 기준을 물을 업종: 이미 배제된 업종과, 고시에서 따로 정하는 임대·유흥은 뺀다(고시 제6조) */
export const noticeApplies = (biz: Biz) => biz !== "rent" && biz !== "entertain" && !BIZ.find((b) => b.value === biz)?.excluded;

export type Mode = "prev" | "newLast" | "starting";

export interface VatInput {
  corp: boolean;
  mode: Mode;
  /** 판정에 쓰는 해(직전 연도). starting 이면 개시하는 해 */
  baseYear: number;
  /** 공급대가 합계(부가세 포함). starting 이면 그해 예상액 */
  supply: number;
  /** newLast: 개시일 YYYY-MM-DD */
  startDate: string;
  biz: Biz;
  /** 부동산임대업·과세유흥장소가 시 지역 배제 대상(규칙 제71조②③)인지 */
  cityExcluded: boolean;
  /** 국세청 고시 「간이과세 배제기준」 종목기준(별표 3)에 걸리는지. 임대·유흥에는 쓰지 않는다 */
  noticeItem?: boolean;
  /** 같은 고시 지역기준(별표 4)에 걸리는지 */
  noticeArea?: boolean;
  /** 간이과세가 적용되지 않는 다른 사업장이 있는지 */
  otherGeneral: boolean;
  /** 다른 사업장(간이 포함) 직전 연도 공급대가 합계 */
  otherSupply: number;
  /** 다른 사업장 중 부동산임대업·과세유흥장소 공급대가 합계 */
  otherRentSupply: number;
  /** 전전년도 기준 복식부기의무자 */
  doubleEntry: boolean;
  /** 일반과세자로부터 사업을 양수 */
  acquired: boolean;
  /** 양수 이후 공급대가 합계(12개월 환산) */
  acquiredSupply: number;
}

export interface VatResult {
  ok: boolean;
  /** 판정에 쓴 공급대가(환산 뒤) */
  base: number;
  months: number | null;
  reasons: string[];
  period: string;
  steps: string[];
  exemptHint: boolean;
}

const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");

/** 개시일부터 그해 12월 31일까지 개월 수(1개월 미만 끝수는 1개월) */
export function monthsToYearEnd(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const month = Number(m[2]);
  // 개시일이 그달 1일이 아니어도 남는 날은 1개월로 올린다 → 13 − 개시 월
  return 13 - month;
}

export function judgeVat(i: VatInput): VatResult {
  const steps: string[] = [];
  const reasons: string[] = [];
  const y = i.baseYear;
  const period =
    i.mode === "starting" ? `${y}년 개시일 ~ ${y}년 12월 31일(최초 과세기간), 이후 ${y + 1}년 7월 1일부터는 ${y}년 실적으로 다시 판정` : `${y + 1}년 7월 1일 ~ ${y + 2}년 6월 30일`;

  if (i.corp) {
    return { ok: false, base: 0, months: null, reasons: ["법인은 간이과세자가 될 수 없음(제61조① '개인사업자')"], period, steps: ["간이과세는 개인사업자만 적용됩니다(부가가치세법 제61조①)."], exemptHint: false };
  }

  let base = Math.max(0, i.supply);
  let months: number | null = null;
  if (i.mode === "newLast") {
    months = monthsToYearEnd(i.startDate);
    if (months) {
      base = (i.supply * 12) / months;
      steps.push(`${y}년 개시 → ${won(i.supply)}원 × 12 ÷ ${months}개월 = ${won(base)}원 (제61조②, 1개월 미만 끝수는 1개월)`);
    } else steps.push("개시일을 넣으면 12개월로 환산합니다.");
  } else {
    steps.push(`${i.mode === "starting" ? `${y}년 예상` : `${y}년`} 공급대가 ${won(base)}원`);
  }

  const biz = BIZ.find((b) => b.value === i.biz) ?? BIZ[0];
  if (biz.excluded) reasons.push(`배제 업종: ${biz.excluded}`);
  const rentLike = i.biz === "rent" || i.biz === "entertain";
  if (rentLike && i.cityExcluded) reasons.push(i.biz === "rent" ? "시 지역 고시 규모 이상 부동산임대업(영 제109조②6호, 규칙 제71조③)" : "시 지역 등 과세유흥장소(영 제109조②5호, 규칙 제71조②)");
  if (noticeApplies(i.biz)) {
    if (i.noticeItem) reasons.push("고시 배제 종목(영 제109조②9호, 간이과세 배제기준 별표 3)");
    if (i.noticeArea) reasons.push("고시 배제 지역(영 제109조②9호, 간이과세 배제기준 별표 4)");
  }
  if (i.otherGeneral) reasons.push("간이과세가 적용되지 않는 다른 사업장 보유(제61조①1호)");
  if (i.doubleEntry) reasons.push("전전년도 기준 복식부기의무자(영 제109조②10호)");

  // 기준금액
  if (rentLike) {
    const rentTotal = base + Math.max(0, i.otherRentSupply);
    steps.push(`부동산임대업·과세유흥장소 기준 4,800만원: ${won(rentTotal)}원${i.otherRentSupply ? `(다른 임대·유흥 사업장 ${won(i.otherRentSupply)}원 포함)` : ""}`);
    if (rentTotal >= RENT_LIMIT) reasons.push(`임대·유흥 공급대가 ${won(rentTotal)}원 ≥ 4,800만원(제61조①3호·4호 단서)`);
  }
  const total = base + Math.max(0, i.otherSupply);
  if (i.otherSupply > 0) steps.push(`사업장 합계 ${won(base)} + ${won(i.otherSupply)} = ${won(total)}원 (제61조①4호)`);
  if (total >= SIMPLE_LIMIT) reasons.push(`공급대가 ${won(total)}원 ≥ 1억400만원(제61조①, 영 제109조①)`);
  else steps.push(`${won(total)}원 < 1억400만원(영 제109조①)`);

  if (i.acquired) {
    // 영 제109조②8호 단서: 다른 배제 사유가 없고 양수 이후 공급대가가 1억400만원 미달이면 배제하지 않는다
    if (reasons.length === 0 && i.acquiredSupply < SIMPLE_LIMIT) steps.push(`일반과세자에게서 양수했지만 양수 뒤 공급대가 ${won(i.acquiredSupply)}원 < 1억400만원이라 배제 안 됨(영 제109조②8호 단서)`);
    else reasons.push("일반과세자로부터 양수한 사업(영 제109조②8호)");
  }

  const ok = reasons.length === 0;
  steps.push(ok ? "배제 사유 없음 → 간이과세 적용 대상" : `배제 사유 ${reasons.length}개 → 일반과세`);
  return { ok, base, months, reasons, period, steps, exemptHint: ok && total < RENT_LIMIT };
}
