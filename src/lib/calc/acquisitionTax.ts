/**
 * 부동산 취득세 계산 (취득세 + 지방교육세 + 농어촌특별세)
 *
 * 근거(2026.12.14. 현행본으로 확인, 2026.12.25. 현행본·2027.1.1. 시행예정본 재확인):
 * - 지방세법 제11조① 표준세율: 상속 농지 23/1000·그 밖 28/1000(1호), 그 밖 무상 35/1000(2호),
 *   원시취득 28/1000(3호), 그 밖 원인 농지 30/1000·그 밖 40/1000(7호),
 *   유상 주택 8호: 6억 이하 10/1000, 6억 초과 9억 이하 (가액×2/3억−3)×1/100(소수점 다섯째자리 반올림),
 *   9억 초과 30/1000. 지분 취득은 전체 주택의 취득당시가액으로 세율을 정한다(8호 후단 계산식).
 * - 지방세법 제6조19호 중과기준세율 20/1000.
 * - 지방세법 제13조의2①: 법인 주택 = 40/1000 + 중과기준세율×400% (12%),
 *   1세대 2주택 조정·3주택 비조정 = 40/1000 + ×200% (8%), 3주택 이상 조정·4주택 이상 비조정 = 12%.
 *   일시적 2주택(시행령 제28조의5)은 제외. 중과 제외 주택은 시행령 제28조의2.
 *   처분 기한: 3년, 종전·신규 모두 조정대상지역이면 2년(2026.9.30. 개정). 2년은 2026.10.1. 이후 납세의무 성립분부터이고,
 *   종전 주택등 1개를 가진 채 2026.8.26. 이전에 신규 주택 매매·분양계약을 하고 계약금을 낸 사실이 증명되면 3년(부칙 대통령령 제36736호 제2조).
 *   입주권·분양권에 의한 주택은 그 주택 취득일부터 기산(시행령 제28조의5②).
 * - 지방세법 제17조①: 취득가액 50만원 이하는 취득세를 부과하지 않음(면세점).
 * - 지방세법 제13조의2②: 조정대상지역 시가표준액 3억원 이상(시행령 제28조의6①) 주택 무상취득 = 12%.
 *   1세대 1주택자의 주택을 배우자·직계존비속이 무상취득하는 경우 등 제외(시행령 제28조의6②).
 * - 지방세법 제15조①2호가목: 상속으로 인한 1가구 1주택(시행령 제29조) = 표준세율 − 중과기준세율.
 * - 지방세법 제151조①1호: 지방교육세 = 과세표준 × (표준세율 − 20/1000) × 20/100,
 *   8호 주택은 (해당 세율 × 50/100) × 20/100, 제13조의2 해당은 (40/1000 − 20/1000) × 20/100(나목).
 * - 농어촌특별세법 제5①6호: 표준세율을 20/1000으로 적용해 산출한 취득세액 × 10/100.
 *   제4조11호·시행령 제4조⑤: 국민주택 규모(전용 85㎡) 이하 주거용 건물과 부속토지 비과세.
 *   제4조10의4호: 지방세법 제15조①1~3호 취득세 비과세(상속 1가구 1주택 포함).
 * - 끝수: 지방회계법 제55조(지방세 10원 미만), 국고금 관리법 제47조①(농특세 10원 미만).
 *
 * 반영하지 않은 것: 사치성재산(제13조⑤)·대도시 법인(제13조①②) 중과, 비영리사업자 무상취득 28/1000,
 * 공유물 분할 등 그 밖 특례, 조례에 따른 세율 가감(제14조), 차량 등 부동산 외 물건.
 * 감면·부담부증여·추징은 acqRelief.ts 에서 이 계산 위에 얹는다.
 */

export type Who = "person" | "corp";
export type Cause = "buy" | "inherit" | "gift" | "build";
export type Kind = "house" | "farm" | "other";

export interface AcqInput {
  who: Who;
  cause: Cause;
  kind: Kind;
  /** 과세표준(취득당시가액). 지분 취득이면 내 지분 가액 */
  price: number;
  /** 지분 취득이면 지분율(%), 아니면 null */
  sharePct: number | null;
  /** 세율을 정하는 전체 주택 가액을 따로 넣을 때(부담부증여의 유상 부분). 없으면 price·sharePct로 구한다 */
  wholePrice?: number;
  /** 주택: 전용 85㎡ 이하 */
  small: boolean;
  /** 유상 주택(개인): 취득 후 세대 주택 수 1~4(4는 4 이상) */
  houses: number;
  /** 조정대상지역 */
  adjusted: boolean;
  /** 일시적 2주택 */
  temp2: boolean;
  /** 일시적 2주택: 종전 주택등도 조정대상지역 */
  temp2PrevAdjusted?: boolean;
  /** 일시적 2주택: 2026.9.30. 이전 취득이거나 2026.8.26. 이전 계약·계약금 지급(시행령 부칙 제36736호 제2조) */
  temp2OldRule?: boolean;
  /** 중과 제외 주택(시행령 제28조의2) */
  excluded: boolean;
  /** 상속: 1가구 1주택 특례 */
  inheritOneHouse: boolean;
  /** 증여: 시가표준액 3억원 이상 */
  giftOver3: boolean;
  /** 증여: 1세대 1주택자의 주택을 배우자·직계존비속이 받음 */
  giftFamilyOneHouse: boolean;
}

export interface TaxRow {
  key: "acq" | "edu" | "farm";
  label: string;
  /** 세율 표시(과세표준 대비, %) */
  ratePct: string;
  amount: number;
  note?: string;
}

export type AcqResult =
  | { ok: false; message: string }
  | {
      ok: true;
      mode: string;
      heavy: boolean;
      rows: TaxRow[];
      total: number;
      effPct: string;
      steps: string[];
      warnings: string[];
    };

const W = (n: number | bigint) => Number(n).toLocaleString("ko-KR");
/** 세율(만분율, 1% = 100bp)을 % 글자로 */
const pct = (bp: number, scale = 1) => {
  const v = bp / scale / 100;
  return `${Number(v.toFixed(4))}%`;
};
const B10 = BigInt(10);
const floor10 = (n: bigint) => Number((n / B10) * B10);
/** 과세표준 × 분자 ÷ 분모, 원 미만 버리고 10원 미만 버림 */
const tax = (p: number, num: number, den: number) => floor10((BigInt(p) * BigInt(num)) / BigInt(den));

const STD: Record<Exclude<Cause, "buy"> | "buyFarm" | "buyOther" | "inheritFarm", number> = {
  inherit: 280,
  inheritFarm: 230,
  gift: 350,
  build: 280,
  buyFarm: 300,
  buyOther: 400,
};

/** 지방세법 제11조①8호 유상 주택 세율(만분율). 전체 주택 가액 기준 */
export function houseRateBp(whole: number): number {
  if (whole <= 600_000_000) return 100;
  if (whole > 900_000_000) return 300;
  // (가액 × 2/3억 − 3) × 1/100 을 소수점 다섯째자리 반올림 → 만분율 = round(가액×2/3,000,000) − 300
  const two = BigInt(2);
  const n = BigInt(whole) * two;
  const d = BigInt(3_000_000);
  const r = (n * two + d) / (two * d); // 반올림
  return Number(r) - 300;
}

/** 면세점(지방세법 제17조①) */
const EXEMPT_LIMIT = 500_000;

/** 일시적 2주택 처분 기한(년) — 시행령 제28조의5①, 부칙(대통령령 제36736호) 제2조 */
export const temp2Years = (i: Pick<AcqInput, "temp2PrevAdjusted" | "temp2OldRule">): 2 | 3 => (i.temp2PrevAdjusted && !i.temp2OldRule ? 2 : 3);

export function calcAcq(i: AcqInput): AcqResult {
  if (!(i.price > 0)) return { ok: false, message: "과세표준(취득가액)을 넣어 주세요." };
  if (i.sharePct !== null && !(i.sharePct > 0 && i.sharePct <= 100)) return { ok: false, message: "지분율은 0%보다 크고 100% 이하로 넣어 주세요." };
  if (i.who === "corp" && i.cause === "inherit") return { ok: false, message: "법인은 상속으로 취득하지 않습니다. 취득 원인을 바꿔 주세요." };
  if (i.cause === "build" && i.kind === "farm") return { ok: false, message: "원시취득(신축)은 건물을 고르세요." };

  const P = i.price;
  if (P <= EXEMPT_LIMIT) {
    const zero = (key: TaxRow["key"], label: string): TaxRow => ({ key, label, ratePct: "없음", amount: 0 });
    return {
      ok: true,
      mode: "면세점 이하",
      heavy: false,
      rows: [zero("acq", "취득세"), zero("edu", "지방교육세"), zero("farm", "농어촌특별세")],
      total: 0,
      effPct: "0%",
      steps: [`취득가액 ${W(P)}원 ≤ 50만원 → 취득세를 부과하지 않음 (지방세법 제17조①)`],
      warnings: ["취득한 날부터 1년 안에 붙어 있는 토지·건축물을 또 취득하면 앞뒤 취득을 한 건으로 합쳐 50만원을 따집니다(지방세법 제17조②)."],
    };
  }
  const steps: string[] = [];
  const warnings: string[] = [];
  const house = i.kind === "house";
  let mode = "";
  let heavy = false;

  // 취득세(본세) 세율, 교육세·농특세 산식
  let acqNum: number; // 만분율 × scale
  const scale = 1;
  let eduNum: number; // 과세표준 대비 교육세율(만분율 × eduScale)
  let eduScale = 1;
  let farmNum: number; // 과세표준 대비 농특세율(만분율)
  let farmNote = "";
  let eduNote = "";

  if (i.cause === "buy" && house) {
    const whole = i.wholePrice ?? (i.sharePct === null ? P : Math.floor((P * 100) / i.sharePct));
    // 중과 판정
    let extra = 0; // 중과기준세율 배수(%)
    if (!i.excluded) {
      if (i.who === "corp") extra = 400;
      else if (i.houses >= 4) extra = 400;
      else if (i.houses === 3) extra = i.adjusted ? 400 : 200;
      else if (i.houses === 2 && i.adjusted && !i.temp2) extra = 200;
    }
    if (extra > 0) {
      heavy = true;
      acqNum = 400 + (200 * extra) / 100;
      mode = i.who === "corp" ? "법인 주택 유상취득 중과" : `1세대 ${i.houses >= 4 ? "4주택 이상" : `${i.houses}주택`}${i.adjusted ? "(조정대상지역)" : "(조정대상지역 외)"} 중과`;
      steps.push(`중과 세율 = 4% + 중과기준세율 2% × ${extra}% = ${pct(acqNum)} (지방세법 제13조의2①${i.who === "corp" ? "1호" : extra === 200 ? "2호" : "3호"})`);
      eduNum = (200 * 20) / 100; // (4% − 2%) × 20%
      eduNote = "(4% − 2%) × 20%";
      farmNum = ((200 + (200 * extra) / 100) * 10) / 100;
      farmNote = `(2% + 2% × ${extra}%) × 10%`;
    } else {
      const r = houseRateBp(whole);
      acqNum = r;
      mode = "주택 유상취득 일반세율";
      if (i.wholePrice !== undefined) steps.push(`세율 판단 가액 = 전체 주택 ${W(whole)}원 (채무액만이 아니라 주택 전체 가액으로 봄, 조심 2026방2736)`);
      else if (i.sharePct !== null) steps.push(`세율 판단 가액(전체 주택) = 지분 가액 ${W(P)} ÷ ${i.sharePct}% = ${W(whole)}원 (지방세법 제11조①8호 후단)`);
      if (whole > 600_000_000 && whole <= 900_000_000) {
        steps.push(`세율 = (${W(whole)} × 2 ÷ 3억 − 3) × 1/100 → 소수점 다섯째자리 반올림 = ${pct(r)} (제11조①8호나목)`);
      } else {
        steps.push(`세율 = ${pct(r)} (제11조①8호${whole <= 600_000_000 ? "가" : "다"}목, ${whole <= 600_000_000 ? "6억원 이하" : "9억원 초과"})`);
      }
      if (i.who === "person" && i.houses === 2 && i.adjusted && i.temp2) steps.push("일시적 2주택 → 중과 제외 (지방세법 시행령 제28조의5)");
      if (i.excluded) steps.push("중과 제외 주택 → 일반세율 (지방세법 시행령 제28조의2)");
      eduNum = r * 50 * 20; // r × 50% × 20%
      eduScale = 100 * 100;
      eduNote = `${pct(r)} × 50% × 20%`;
      farmNum = (200 * 10) / 100;
      farmNote = "2% × 10%";
    }
  } else if (i.cause === "gift" && house && i.adjusted && i.giftOver3 && !i.giftFamilyOneHouse) {
    heavy = true;
    acqNum = 400 + 800;
    mode = "조정대상지역 3억원 이상 주택 무상취득 중과";
    steps.push("조정대상지역·시가표준액 3억원 이상 주택 무상취득 → 4% + 2% × 400% = 12% (지방세법 제13조의2②, 시행령 제28조의6①)");
    eduNum = 40;
    eduNote = "(4% − 2%) × 20%";
    farmNum = 100;
    farmNote = "(2% + 2% × 400%) × 10%";
  } else {
    const std =
      i.cause === "inherit" ? (i.kind === "farm" ? STD.inheritFarm : STD.inherit) : i.cause === "gift" ? STD.gift : i.cause === "build" ? STD.build : i.kind === "farm" ? STD.buyFarm : STD.buyOther;
    const jo = i.cause === "inherit" ? `1호${i.kind === "farm" ? "가" : "나"}목` : i.cause === "gift" ? "2호" : i.cause === "build" ? "3호" : `7호${i.kind === "farm" ? "가" : "나"}목`;
    eduNum = ((std - 200) * 20) / 100;
    eduNote = `(${pct(std)} − 2%) × 20%`;
    if (i.cause === "inherit" && house && i.inheritOneHouse) {
      acqNum = std - 200;
      mode = "상속 1가구 1주택 특례";
      steps.push(`세율 = 표준세율 ${pct(std)} − 중과기준세율 2% = ${pct(acqNum)} (지방세법 제15조①2호가목, 시행령 제29조)`);
      farmNum = 0;
      farmNote = "비과세(농어촌특별세법 제4조10의4호)";
    } else {
      acqNum = std;
      mode = { inherit: "상속", gift: "무상취득(증여)", build: "원시취득(신축)", buy: "유상취득" }[i.cause];
      steps.push(`세율 = ${pct(std)} (지방세법 제11조①${jo})`);
      if (i.cause === "gift" && house && i.adjusted && i.giftOver3 && i.giftFamilyOneHouse) steps.push("1세대 1주택자의 주택을 배우자·직계존비속 등이 받음 → 중과 제외 (시행령 제28조의6②1호)");
      farmNum = 20;
      farmNote = "2% × 10%";
    }
  }

  if (house && i.small && farmNum > 0) {
    farmNum = 0;
    farmNote = "비과세(전용 85㎡ 이하, 농어촌특별세법 제4조11호)";
  }

  const acq = tax(P, acqNum, 10_000 * scale);
  const edu = tax(P, eduNum, 10_000 * eduScale);
  const farm = tax(P, farmNum, 10_000);

  steps.push(`취득세 = ${W(P)} × ${pct(acqNum, scale)} = ${W(acq)}원 (10원 미만 버림)`);
  steps.push(`지방교육세 = ${W(P)} × ${eduNote} = ${W(edu)}원 (지방세법 제151조①1호${heavy ? "나목" : ""})`);
  steps.push(farmNum > 0 ? `농어촌특별세 = ${W(P)} × ${farmNote} = ${W(farm)}원 (농어촌특별세법 제5조①6호)` : `농어촌특별세 = 0원 — ${farmNote}`);

  if (house && i.cause === "buy" && i.who === "person" && i.houses >= 2 && !heavy && !i.excluded && !(i.houses === 2 && i.adjusted && i.temp2))
    warnings.push(`세대 주택 수를 ${i.houses}채로 계산했습니다. 이 수에는 조합원입주권·주택분양권과 주택으로 재산세가 나오는 오피스텔도 들어갑니다(지방세법 제13조의3).`);
  if (house && i.cause === "buy" && i.who === "person" && i.houses === 2 && i.adjusted && i.temp2)
    warnings.push(
      `신규 주택을 취득한 날부터 ${temp2Years(i)}년 안에 종전 주택등을 처분해야 합니다. ${
        !i.temp2PrevAdjusted
          ? "종전 주택등이 조정대상지역 밖이라 3년입니다"
          : i.temp2OldRule
            ? "둘 다 조정대상지역이지만 2026년 10월 1일 전 규정이 적용돼 3년입니다"
            : "둘 다 조정대상지역이고 2026년 10월 1일 이후 취득이라 2년입니다"
      }(지방세법 시행령 제28조의5①${i.temp2PrevAdjusted ? ", 부칙 제36736호 제2조" : ""}). 종전 주택등이 입주권·분양권이면 그 권리로 받은 주택을 취득한 날부터 셉니다(같은 조 ②).`,
    );
  if (i.sharePct !== null) warnings.push("지분 세액만 계산했습니다. 공동 취득자는 각자 자기 지분으로 따로 계산합니다.");

  const rows: TaxRow[] = [
    { key: "acq", label: "취득세", ratePct: pct(acqNum, scale), amount: acq },
    { key: "edu", label: "지방교육세", ratePct: pct(eduNum, eduScale), amount: edu },
    { key: "farm", label: "농어촌특별세", ratePct: farmNum > 0 ? pct(farmNum) : "비과세", amount: farm, note: farmNum > 0 ? undefined : farmNote },
  ];
  const total = acq + edu + farm;
  const effPct = `${Number(((total / P) * 100).toFixed(2))}%`;
  return { ok: true, mode, heavy, rows, total, effPct, steps, warnings };
}
