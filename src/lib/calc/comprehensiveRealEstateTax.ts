/**
 * 종합부동산세 계산 (주택분 · 토지분) — 2026년 귀속(과세기준일 2026.6.1.)
 *
 * 근거(2026.12.15. 국가법령정보센터 현행본으로 확인):
 * - 종합부동산세법 제8조① 주택 과세표준 = (공시가격 합계 − 공제) × 공정시장가액비율.
 *   공제: 1세대 1주택자 12억원, 제9조②3호 세율 법인 0원, 그 밖 9억원.
 *   시행령 제2조의4① 주택 공정시장가액비율 100분의 60, ② 토지 100분의 100.
 * - 법 제8조④ 1주택 + (다른 주택 부속토지 · 일시적 2주택 신규주택 · 상속주택 · 지방 저가주택)도 1세대 1주택자.
 *   시행령 제4조의2(일시적 2주택 2·3년, 상속주택, 지방 저가주택 4억원 이하).
 * - 법 제9조① 세율: 2주택 이하 0.5~2.7%, 3주택 이상 0.5~5.0%. ② 3호 법인 2.7% / 5.0%.
 * - 법 제9조③, 시행령 제4조의3① 재산세 공제:
 *     재산세 부과액 합계 × (종부세 과세표준 × 재산세 공정시장가액비율 × 재산세 표준세율)
 *                       ÷ (주택 합산 재산세 표준세율 상당액)
 *   분자 세율은 1천분의 4, 분모는 누진세율 적용 — 시행규칙 별지 제35호서식(2025.3.21. 개정) 작성요령.
 * - 시행령 제4조의3③ 주택 수: 공동소유 각자 1주택, 다가구 1주택, 상속주택 등(3호) 제외.
 * - 법 제9조⑤~⑨ 1세대 1주택자 세액공제: 연령 20·30·40%, 보유 20·40·50%, 합계 80% 한도.
 *   제8조④ 특례주택분 산출세액(공시가격 안분)은 빼고 공제.
 * - 법 제10조, 시행령 제5조 세부담 상한 150%(법인 2.7·5% 세율은 제외).
 *   직전 연도 세액상당액 = 올해 주택을 직전 연도에 가진 것으로 보고 직전 연도 법령으로 다시 계산
 *   (재산세 과세표준상한 제110조③·조례 가감 제111조③·도시지역분 제외, 1세대 1주택자는 직전 연도 연령·보유기간).
 * - 법 제10조의2, 시행령 제5조의2 부부 공동명의 1주택자 특례: 배우자 지분 합산, 재산세는 주택 전체,
 *   연령·보유기간은 신청자 기준.
 * - 지방세법 제110조①, 시행령 제109조①2호 재산세 공정시장가액비율: 주택 60%,
 *   2025·2026년 재산세 1세대 1주택 3억 이하 43%, 6억 이하 44%, 6억 초과 45%. 토지 70%.
 * - 지방세법 제111조①3호나목 주택 재산세율, 제111조의2 1세대 1주택 특례세율(시가표준액 9억원 이하).
 *   토지 제111조①1호가목(종합합산)·나목(별도합산).
 * - 법 제13조·제14조 토지: 종합합산 5억 공제·1~3%, 별도합산 80억 공제·0.5~0.7%. 시행령 제5조의3 재산세 공제
 *   (분자 세율 종합합산 0.5%, 별도합산 0.4% — 별지 제35호서식). 법 제15조 상한 150%.
 * - 농어촌특별세법 제5조①8호: 종합부동산세액 × 100분의 20.
 * - 법 제20조, 시행령 제16조 분납: 250만원 초과 5백만원 이하 → 250만원 초과분, 5백만원 초과 → 50% 이하.
 * - 끝수: 국고금 관리법 제47조① 10원 미만 버림(납부세액·농특세·재산세). 그 사이 금액은 원 미만 버림.
 *
 * 2025·2026년 계산 규정은 같다(종부세법 제8·9조 2023 개정 이후 동일, 지방세법 시행령 제109조 2025·2026 같은 비율).
 */

export type Who = "person" | "corp";
/** one: 1세대 1주택(단독) · couple: 부부 공동명의 1주택 · onePlus: 1주택 + 특례주택(법 §8④) · other: 그 밖 */
export type Status = "one" | "couple" | "onePlus" | "other";
/** 법 제8조④ 특례주택 종류 */
export type Special = "none" | "land" | "temp" | "inherit" | "local";

export type HouseIn = {
  /** 주택 전체 공시가격 */
  price: number;
  /** 내 지분(%) — 소수 둘째자리까지 */
  sharePct: number;
  /** 작년(2025.6.1.) 주택 전체 공시가격 — 세부담 상한 자동 계산용 */
  prevPrice: number | null;
  /** 올해 재산세 고지액(내 지분, 도시지역분·지방교육세 제외). 없으면 자동 계산 */
  propTax: number | null;
  /** 재산세 1세대 1주택 특례(비율 43~45%, 9억 이하 특례세율) */
  propOne: boolean;
  /** 주택 수에서 빼는 주택(시행령 §4의3③3호: 상속주택 등) */
  excluded: boolean;
  special: Special;
};

export type HouseTaxIn = {
  who: Who;
  status: Status;
  houses: HouseIn[];
  /** 생년월일 YYYY-MM-DD (1세대 1주택자) */
  birth: string;
  /** 주된 주택 취득일 YYYY-MM-DD (1세대 1주택자) */
  acquired: string;
  /** 직전 연도 총세액상당액을 직접 넣을 때 */
  prevTotal: number | null;
};

export type Detail = {
  label: string;
  /** 공시가격 합계(지분 반영) */
  sum: number;
  deduct: number;
  base: number;
  houseCount: number;
  rateName: string;
  gross: number;
  propTotal: number;
  propAuto: boolean;
  propCredit: number;
  afterProp: number;
  ageRate: number;
  holdRate: number;
  creditRate: number;
  credit: number;
  tax: number;
  capMode: "auto" | "manual" | "none" | "na";
  prevTotal: number | null;
  capLimit: number | null;
  capExcess: number;
  crt: number;
  farm: number;
  total: number;
  installment: number;
  steps: string[];
  warnings: string[];
};

export type HouseTaxOut = { ok: true; results: Detail[]; best: number } | { ok: false; message: string };

/* ── 공통 ──────────────────────────────────────────────── */

const B = BigInt;
const floor10 = (n: number) => Math.floor(n / 10) * 10;
const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");
const eok = (n: number) => {
  if (n >= 100_000_000 && n % 10_000_000 === 0) return `${n / 100_000_000}억원`;
  if (n >= 10_000 && n % 10_000 === 0) return `${(n / 10_000).toLocaleString("ko-KR")}만원`;
  return `${won(n)}원`;
};

/** 누진 구간 [상한, 세율(만분율)] — 마지막 상한은 Infinity */
type Brackets = [number, number][];

/** 과세표준 baseNum/baseDen 에 누진세율을 적용한 세액을 분수로(분모 = baseDen × 10000) */
function progNum(br: Brackets, baseNum: bigint, baseDen: bigint): bigint {
  let lo = B(0);
  let acc = B(0);
  for (const [hiN, bp] of br) {
    const hi = hiN === Infinity ? null : B(hiN) * baseDen;
    const top = hi === null || baseNum < hi ? baseNum : hi;
    if (top > lo) acc += (top - lo) * B(bp);
    if (hi === null || baseNum <= hi) break;
    lo = hi;
  }
  return acc;
}
/** 정수 과세표준에 누진세율 — 원 미만 버림 */
const prog = (br: Brackets, base: number) => Number(progNum(br, B(base), B(1)) / B(10000));

/** 종부세법 제9조①1호 */
export const CRT_LE2: Brackets = [
  [300_000_000, 50],
  [600_000_000, 70],
  [1_200_000_000, 100],
  [2_500_000_000, 130],
  [5_000_000_000, 150],
  [9_400_000_000, 200],
  [Infinity, 270],
];
/** 종부세법 제9조①2호 */
export const CRT_GE3: Brackets = [
  [300_000_000, 50],
  [600_000_000, 70],
  [1_200_000_000, 100],
  [2_500_000_000, 200],
  [5_000_000_000, 300],
  [9_400_000_000, 400],
  [Infinity, 500],
];
/** 지방세법 제111조①3호나목 */
const PROP_HOUSE: Brackets = [
  [60_000_000, 10],
  [150_000_000, 15],
  [300_000_000, 25],
  [Infinity, 40],
];
/** 지방세법 제111조의2① */
const PROP_HOUSE_ONE: Brackets = [
  [60_000_000, 5],
  [150_000_000, 10],
  [300_000_000, 20],
  [Infinity, 35],
];
/** 종부세법 제14조① · ④ */
const CRT_LAND_AGG: Brackets = [
  [1_500_000_000, 100],
  [4_500_000_000, 200],
  [Infinity, 300],
];
const CRT_LAND_SEP: Brackets = [
  [20_000_000_000, 50],
  [40_000_000_000, 60],
  [Infinity, 70],
];
/** 지방세법 제111조①1호가목 · 나목 */
const PROP_LAND_AGG: Brackets = [
  [50_000_000, 20],
  [100_000_000, 30],
  [Infinity, 50],
];
const PROP_LAND_SEP: Brackets = [
  [200_000_000, 20],
  [1_000_000_000, 30],
  [Infinity, 40],
];

export const crtRate = (base: number, heavy: boolean) => prog(heavy ? CRT_GE3 : CRT_LE2, base);

/** 재산세 공정시장가액비율(%) — 지방세법 시행령 제109조①2호(2025·2026년 같음) */
export function propRatio(price: number, one: boolean): number {
  if (!one) return 60;
  if (price <= 300_000_000) return 43;
  if (price <= 600_000_000) return 44;
  return 45;
}

/** 주택 한 채 재산세(내 지분, 10원 미만 버림). 시가표준액은 주택 전체 기준 */
export function housePropTax(price: number, shareBp: number, one: boolean): number {
  const r = propRatio(price, one);
  const special = one && price <= 900_000_000;
  // 과세표준 = price × r / 100, 세액 = 누진(과세표준) × 지분
  const num = progNum(special ? PROP_HOUSE_ONE : PROP_HOUSE, B(price) * B(r), B(100)); // ÷ (100 × 10000)
  const mine = (num * B(shareBp)) / (B(100) * B(10000) * B(10000));
  return floor10(Number(mine));
}

/** 기준일 현재 만 나이(출생일 산입: 생일 당일에 한 살 더) */
export function ageAt(birth: string, on: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
  const [by, bm, bd] = birth.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  let a = y - by;
  if (m < bm || (m === bm && d < bd)) a -= 1;
  return a;
}
/** 기준일 현재 보유 연수(취득일로부터 같은 날이 돌아오면 1년) */
export function yearsHeld(acq: string, on: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(acq)) return null;
  if (acq > on) return 0;
  return ageAt(acq, on);
}
export const ageRateOf = (age: number) => (age >= 70 ? 40 : age >= 65 ? 30 : age >= 60 ? 20 : 0);
export const holdRateOf = (y: number) => (y >= 15 ? 50 : y >= 10 ? 40 : y >= 5 ? 20 : 0);

const TAX_DAY = { 2026: "2026-06-01", 2025: "2025-06-01" } as const;

const SPECIAL_LABEL: Record<Special, string> = {
  none: "",
  land: "다른 주택 부속토지",
  temp: "일시적 2주택 신규주택",
  inherit: "상속주택",
  local: "지방 저가주택",
};

/* ── 주택분 한 사람 계산 ───────────────────────────────── */

type Unit = {
  price: number;
  shareBp: number; // 지분 × 100 (100% = 10000)
  shared: number; // 지분 공시가격
  propOne: boolean;
  propTax: number | null; // 고지액(내 지분)
  counts: boolean; // 세율용 주택 수에 넣음
  special: Special; // 1세대 1주택 세액공제에서 빼는 특례주택
};

type Core = {
  sum: number;
  deduct: number;
  base: number;
  houseCount: number;
  heavy: boolean;
  gross: number;
  propTotal: number;
  propAuto: boolean;
  propCredit: number;
  afterProp: number;
  ageRate: number;
  holdRate: number;
  creditRate: number;
  creditBase: number;
  credit: number;
  tax: number;
  capped: boolean; // 재산세 공제가 부과액을 넘어 부과액으로 막았는지
  mixedRatio: boolean;
};

function core(
  units: Unit[],
  opt: { who: Who; oneHouse: boolean; age: number | null; held: number | null; useGivenProp: boolean },
): Core {
  const sum = units.reduce((a, u) => a + u.shared, 0);
  const deduct = opt.who === "corp" ? 0 : opt.oneHouse ? 1_200_000_000 : 900_000_000;
  const base = Math.max(0, Math.floor(((sum - deduct) * 60) / 100));
  const houseCount = units.filter((u) => u.counts).length;
  const heavy = houseCount >= 3;
  let gross: number;
  if (opt.who === "corp") gross = Math.floor((base * (heavy ? 50 : 27)) / 1000);
  else gross = crtRate(base, heavy);

  // 재산세 부과액
  let propAuto = false;
  const props = units.map((u) => {
    if (opt.useGivenProp && u.propTax !== null) return u.propTax;
    propAuto = true;
    return housePropTax(u.price, u.shareBp, u.propOne);
  });
  const propTotal = props.reduce((a, b) => a + b, 0);

  // 재산세 공제(시행령 제4조의3①). 분자 = 과세표준 × 비율 × 4/1000, 분모 = 누진(Σ 지분공시가 × 비율)
  // 비율이 주택마다 다르면(1주택 특례 + 일반) 분자 비율은 재산세 과세표준 비율로 가중 평균(확실하지 않음)
  const S = units.reduce((a, u) => a + B(u.shared) * B(propRatio(u.price, u.propOne)), B(0)); // Σ shared×r (÷100 = 재산세 과표 합계)
  const ratios = new Set(units.map((u) => propRatio(u.price, u.propOne)));
  const mixedRatio = ratios.size > 1;
  let propCredit = 0;
  let capped = false;
  if (base > 0 && propTotal > 0 && sum > 0) {
    // 분자 Bn = base × (S / sum) / 100 × 4 / 1000
    // 분모 Dn = progNum(PROP_HOUSE, S, 100) / (100 × 10000)
    // 공제 = T × Bn / Dn = T × base × S × 4 × 100 × 10000 / (sum × 100 × 1000 × progNum)
    const D = progNum(PROP_HOUSE, S, B(100));
    if (D > B(0)) {
      // 법인(공제 0원)은 분자도 표준세율을 누진으로 적용: progNum(base × S/sum) — 홈택스 간이세액계산과 같음(2026-12-15 대조).
      // 개인은 공제액(9억·12억) × 비율이 3억(재산세 최고 구간)을 넘어 0.4% 한계세율과 같아진다(별지 제35호서식 작성방법 6).
      const num =
        opt.who === "corp"
          ? B(propTotal) * progNum(PROP_HOUSE, B(base) * S, B(sum) * B(100))
          : B(propTotal) * B(base) * S * B(4) * B(10000);
      const den = opt.who === "corp" ? B(sum) * D : B(sum) * B(1000) * D;
      propCredit = Number(num / den);
      if (propCredit > propTotal) {
        propCredit = propTotal;
        capped = true;
      }
    }
  }
  const afterProp = Math.max(0, gross - propCredit);

  // 1세대 1주택자 세액공제
  let ageRate = 0;
  let holdRate = 0;
  let creditRate = 0;
  let creditBase = 0;
  let credit = 0;
  if (opt.who === "person" && opt.oneHouse && afterProp > 0) {
    ageRate = opt.age === null ? 0 : ageRateOf(opt.age);
    holdRate = opt.held === null ? 0 : holdRateOf(opt.held);
    creditRate = Math.min(80, ageRate + holdRate);
    const specialSum = units.filter((u) => u.special !== "none").reduce((a, u) => a + u.shared, 0);
    creditBase = specialSum > 0 ? Math.floor((afterProp * (sum - specialSum)) / sum) : afterProp;
    credit = Math.floor((creditBase * creditRate) / 100);
  }
  const tax = afterProp - credit;
  return { sum, deduct, base, houseCount, heavy, gross, propTotal, propAuto, propCredit, afterProp, ageRate, holdRate, creditRate, creditBase, credit, tax, capped, mixedRatio };
}

function finish(label: string, c: Core, opt: { who: Who; oneHouse: boolean; age: number | null; held: number | null; capMode: Detail["capMode"]; prevTotal: number | null; extraSteps?: string[]; warnings: string[] }): Detail {
  const steps: string[] = [];
  const warnings = [...opt.warnings];
  const rateName = opt.who === "corp" ? (c.heavy ? "법인 3주택 이상 5%" : "법인 2주택 이하 2.7%") : c.heavy ? "3주택 이상 누진세율(0.5~5.0%)" : "2주택 이하 누진세율(0.5~2.7%)";
  steps.push(`공시가격 합계(지분 반영) ${won(c.sum)}원 − 공제 ${eok(c.deduct)}${opt.who === "corp" ? "(법인)" : opt.oneHouse ? "(1세대 1주택자)" : ""} = ${won(Math.max(0, c.sum - c.deduct))}원`);
  steps.push(`과세표준 = ${won(Math.max(0, c.sum - c.deduct))}원 × 공정시장가액비율 60% = ${won(c.base)}원`);
  if (c.base === 0) steps.push("과세표준이 0원이라 종합부동산세가 없습니다.");
  else {
    steps.push(`세율용 주택 수 ${c.houseCount}채 → ${rateName}, 산출세액 ${won(c.gross)}원`);
    steps.push(`재산세 공제 = 재산세 ${won(c.propTotal)}원${c.propAuto ? "(자동 계산)" : ""} × (과세표준 × 재산세 비율 × 0.4%) ÷ (공시가격 합계 기준 재산세 상당액) = ${won(c.propCredit)}원`);
    steps.push(`재산세 공제 후 산출세액 ${won(c.gross)} − ${won(c.propCredit)} = ${won(c.afterProp)}원`);
    if (opt.oneHouse && opt.who === "person") {
      if (c.creditRate > 0)
        steps.push(
          `1세대 1주택자 세액공제: 연령 ${c.ageRate}% + 보유 ${c.holdRate}% = ${c.creditRate}%${c.ageRate + c.holdRate > 80 ? "(한도 80%)" : ""}${c.creditBase !== c.afterProp ? `, 특례주택분 뺀 ${won(c.creditBase)}원` : ""} × ${c.creditRate}% = ${won(c.credit)}원`,
        );
      else steps.push("1세대 1주택자 세액공제: 만 60세 미만 · 보유 5년 미만이라 없음");
    }
  }
  let capLimit: number | null = null;
  let capExcess = 0;
  if (c.tax > 0 && opt.capMode !== "na" && opt.capMode !== "none" && opt.prevTotal !== null) {
    capLimit = Math.floor((opt.prevTotal * 150) / 100);
    const cur = c.propTotal + c.tax;
    capExcess = Math.max(0, Math.min(c.tax, cur - capLimit));
    steps.push(
      `세부담 상한: 올해 재산세 + 종부세 ${won(cur)}원, 직전 연도 ${won(opt.prevTotal)}원${opt.capMode === "auto" ? "(작년 공시가격으로 계산)" : "(직접 입력)"} × 150% = ${won(capLimit)}원 → ${capExcess > 0 ? `초과 ${won(capExcess)}원 뺌` : "넘지 않음"}`,
    );
  } else if (c.tax > 0 && opt.capMode === "none") {
    warnings.push("세부담 상한(직전 연도의 150%)은 넣지 않았습니다. 작년 공시가격을 모두 넣거나 직전 연도 총세액상당액을 넣으면 반영합니다.");
  }
  const crt = floor10(c.tax - capExcess);
  const farm = floor10((crt * 20) / 100);
  if (c.tax > 0) steps.push(`납부할 종합부동산세 ${won(crt)}원(10원 미만 버림), 농어촌특별세 ${won(crt)} × 20% = ${won(farm)}원`);
  const installment = crt > 5_000_000 ? Math.floor(crt / 2) : crt > 2_500_000 ? crt - 2_500_000 : 0;
  if (c.capped) warnings.push("재산세 공제 산식 결과가 재산세 부과액보다 커서 부과액만큼만 뺐습니다(확실하지 않음: 시행령 제4조의3①은 상한을 따로 정하지 않음).");
  if (c.mixedRatio && c.base > 0) warnings.push("재산세 공정시장가액비율이 다른 주택(1세대 1주택 특례 43~45%와 일반 60%)이 섞여 있어, 재산세 공제 분자의 비율은 재산세 과세표준 비율로 가중 평균했습니다(확실하지 않음).");
  return {
    label,
    sum: c.sum,
    deduct: c.deduct,
    base: c.base,
    houseCount: c.houseCount,
    rateName,
    gross: c.gross,
    propTotal: c.propTotal,
    propAuto: c.propAuto,
    propCredit: c.propCredit,
    afterProp: c.afterProp,
    ageRate: c.ageRate,
    holdRate: c.holdRate,
    creditRate: c.creditRate,
    credit: c.credit,
    tax: c.tax,
    capMode: opt.capMode,
    prevTotal: opt.prevTotal,
    capLimit,
    capExcess,
    crt,
    farm,
    total: crt + farm,
    installment,
    steps: [...(opt.extraSteps ?? []), ...steps],
    warnings,
  };
}

const shareBpOf = (pct: number) => Math.round(pct * 100);

function person(
  label: string,
  units: Unit[],
  opt: { who: Who; oneHouse: boolean; birth: string; acquired: string; prevPrices: (number | null)[]; prevTotal: number | null; warnings: string[] },
): Detail {
  const isOne = opt.who === "person" && opt.oneHouse;
  const age = isOne ? ageAt(opt.birth, TAX_DAY[2026]) : null;
  const held = isOne ? yearsHeld(opt.acquired, TAX_DAY[2026]) : null;
  const c = core(units, { who: opt.who, oneHouse: opt.oneHouse, age, held, useGivenProp: true });

  let capMode: Detail["capMode"] = "na";
  let prevTotal: number | null = null;
  const extraSteps: string[] = [];
  if (opt.who === "person" && c.tax > 0) {
    if (opt.prevPrices.length > 0 && opt.prevPrices.every((p) => p !== null && p > 0)) {
      // 시행령 제5조②: 올해 주택을 직전 연도에 가진 것으로 보고 직전 연도 법령(2025)으로 다시 계산
      const prevUnits = units.map((u, i) => {
        const p = opt.prevPrices[i] as number;
        return { ...u, price: p, shared: Math.floor((p * u.shareBp) / 10000), propTax: null };
      });
      const pAge = isOne ? ageAt(opt.birth, TAX_DAY[2025]) : null;
      const pHeld = isOne ? yearsHeld(opt.acquired, TAX_DAY[2025]) : null;
      const pc = core(prevUnits, { who: opt.who, oneHouse: opt.oneHouse, age: pAge, held: pHeld, useGivenProp: false });
      prevTotal = pc.propTotal + pc.tax;
      capMode = "auto";
      extraSteps.push(`(직전 연도 세액상당액) 작년 공시가격 ${won(pc.sum)}원 기준 재산세 ${won(pc.propTotal)}원 + 종부세 ${won(pc.tax)}원 = ${won(prevTotal)}원`);
    } else if (opt.prevTotal !== null && opt.prevTotal > 0) {
      prevTotal = opt.prevTotal;
      capMode = "manual";
    } else capMode = "none";
  }
  const warnings = [...opt.warnings];
  if (isOne && (age === null || held === null)) warnings.push("생년월일·취득일을 넣으면 1세대 1주택자 세액공제(연령·보유)를 계산합니다.");
  return finish(label, c, { who: opt.who, oneHouse: opt.oneHouse, age, held, capMode, prevTotal, extraSteps, warnings });
}

export function calcHouseTax(i: HouseTaxIn): HouseTaxOut {
  const hs = i.houses.filter((h) => h.price > 0);
  if (hs.length === 0) return { ok: false, message: "주택 공시가격을 넣어 주세요." };
  for (const h of hs) if (!(h.sharePct > 0 && h.sharePct <= 100)) return { ok: false, message: "지분은 0%보다 크고 100% 이하로 넣어 주세요." };
  const status: Status = i.who === "corp" ? "other" : i.status;

  if (status === "one" && hs.length !== 1) return { ok: false, message: "1세대 1주택(단독명의)은 주택을 1채만 넣어 주세요. 여러 채면 '1주택 + 특례주택'이나 '그 밖'을 고르세요." };
  if (status === "couple" && hs.length !== 1) return { ok: false, message: "부부 공동명의 1주택은 주택을 1채만 넣어 주세요." };
  if (status === "onePlus") {
    const mains = hs.filter((h) => h.special === "none");
    if (mains.length !== 1) return { ok: false, message: "'1주택 + 특례주택'은 특례 종류가 '없음'인 주된 주택이 정확히 1채여야 합니다." };
    if (hs.length < 2) return { ok: false, message: "특례주택(일시적 2주택·상속주택·지방 저가주택·부속토지)을 함께 넣어 주세요." };
  }

  const warnings: string[] = [];
  const unitOf = (h: HouseIn): Unit => {
    const shareBp = shareBpOf(h.sharePct);
    const special: Special = status === "onePlus" ? h.special : "none";
    // 시행령 제4조의3③3호: 상속주택 등(나), 일시적 2주택 신규주택(라), 지방 저가주택(마)은 주택 수에서 뺌
    const counts = !(h.excluded || special === "temp" || special === "local" || special === "inherit");
    return { price: h.price, shareBp, shared: Math.floor((h.price * shareBp) / 10000), propOne: i.who === "person" && h.propOne, propTax: h.propTax, counts, special };
  };

  if (status === "couple") {
    const h = hs[0];
    const a = shareBpOf(h.sharePct);
    const bShare = 10000 - a;
    const propWhole = h.propTax; // 공동명의는 주택 전체 재산세를 받는다
    const mk = (bp: number): Unit => ({
      price: h.price,
      shareBp: bp,
      shared: Math.floor((h.price * bp) / 10000),
      propOne: h.propOne,
      propTax: propWhole === null ? null : floor10((propWhole * bp) / 10000),
      counts: true,
      special: "none",
    });
    if (bShare <= 0) return { ok: false, message: "부부 공동명의는 신청자 지분을 100% 미만으로 넣어 주세요." };
    const prevA = h.prevPrice;
    const each = [mk(a), mk(bShare)].map((u, k) =>
      person(k === 0 ? `신청자(지분 ${h.sharePct}%)` : `배우자(지분 ${(bShare / 100).toString()}%)`, [u], {
        who: "person",
        oneHouse: false,
        birth: "",
        acquired: "",
        prevPrices: [prevA],
        prevTotal: null,
        warnings: [],
      }),
    );
    const sumEach = each.reduce((s, d) => s + d.total, 0);
    const whole = person("공동명의 1주택자 특례(신청자 기준)", [{ ...mk(10000), propTax: propWhole }], {
      who: "person",
      oneHouse: true,
      birth: i.birth,
      acquired: i.acquired,
      prevPrices: [prevA],
      prevTotal: i.prevTotal,
      warnings: ["특례를 받으려면 9월 16일~30일에 관할 세무서에 공동명의 1주택자 신청을 해야 합니다(법 제10조의2②)."],
    });
    const separate: Detail = {
      ...each[0],
      label: "부부 각자 과세(각 9억원 공제)",
      sum: each[0].sum + each[1].sum,
      base: each[0].base + each[1].base,
      gross: each[0].gross + each[1].gross,
      propTotal: each[0].propTotal + each[1].propTotal,
      propCredit: each[0].propCredit + each[1].propCredit,
      afterProp: each[0].afterProp + each[1].afterProp,
      tax: each[0].tax + each[1].tax,
      capExcess: each[0].capExcess + each[1].capExcess,
      prevTotal: each[0].prevTotal === null || each[1].prevTotal === null ? null : each[0].prevTotal + each[1].prevTotal,
      capLimit: each[0].capLimit === null || each[1].capLimit === null ? null : each[0].capLimit + each[1].capLimit,
      crt: each[0].crt + each[1].crt,
      farm: each[0].farm + each[1].farm,
      total: sumEach,
      installment: each[0].installment + each[1].installment,
      deduct: 1_800_000_000,
      steps: [
        ...each[0].steps.map((s) => `[신청자] ${s}`),
        ...each[1].steps.map((s) => `[배우자] ${s}`),
        `두 사람 합계 ${won(sumEach)}원`,
      ],
      warnings: [...new Set([...each[0].warnings, ...each[1].warnings])],
    };
    if (i.prevTotal !== null && h.prevPrice === null) whole.warnings.push("부부 각자 과세 쪽 세부담 상한은 작년 공시가격을 넣어야 계산합니다.");
    const results = [separate, whole];
    const best = whole.total < separate.total ? 1 : 0;
    return { ok: true, results, best };
  }

  const units = hs.map(unitOf);
  const oneHouse = i.who === "person" && (status === "one" || status === "onePlus");
  if (status === "onePlus") {
    for (const h of hs) if (h.special !== "none" && h.special !== "land") warnings.push(`${SPECIAL_LABEL[h.special]}: 9월 16일~30일에 관할 세무서에 1세대 1주택자 적용 신청을 해야 합니다(법 제8조⑤).`);
  }
  const d = person(i.who === "corp" ? "법인" : oneHouse ? "1세대 1주택자" : "개인", units, {
    who: i.who,
    oneHouse,
    birth: i.birth,
    acquired: i.acquired,
    prevPrices: hs.map((h) => h.prevPrice),
    prevTotal: i.prevTotal,
    warnings,
  });
  if (i.who === "corp" && d.tax > 0) d.warnings.push("법인(2.7%·5% 세율)은 기본공제와 세부담 상한이 없습니다(법 제8조①2호, 제10조 단서). 공익법인 등 일반 누진세율 법인은 반영하지 않았습니다.");
  return { ok: true, results: [d], best: 0 };
}

/* ── 토지분 ────────────────────────────────────────────── */

export type LandPartIn = { price: number; propTax: number | null; prevPrice: number | null; prevTotal: number | null };
export type LandPart = {
  kind: "agg" | "sep";
  label: string;
  price: number;
  deduct: number;
  base: number;
  gross: number;
  propTotal: number;
  propAuto: boolean;
  propCredit: number;
  tax: number;
  capMode: "auto" | "manual" | "none";
  prevTotal: number | null;
  capLimit: number | null;
  capExcess: number;
  crt: number;
  steps: string[];
};
export type LandTaxOut = { ok: true; parts: LandPart[]; crt: number; farm: number; total: number; installment: number; warnings: string[] } | { ok: false; message: string };

const LAND = {
  agg: { label: "종합합산 토지", deduct: 500_000_000, crt: CRT_LAND_AGG, prop: PROP_LAND_AGG, numBp: 50 },
  sep: { label: "별도합산 토지", deduct: 8_000_000_000, crt: CRT_LAND_SEP, prop: PROP_LAND_SEP, numBp: 40 },
} as const;

/** 토지 재산세(한 시·군·구로 보고 합산, 공정시장가액비율 70%, 10원 미만 버림) */
export function landPropTax(kind: "agg" | "sep", price: number): number {
  const n = progNum(LAND[kind].prop, B(price) * B(70), B(100));
  return floor10(Number(n / (B(100) * B(10000))));
}

function landCore(kind: "agg" | "sep", price: number, propGiven: number | null) {
  const L = LAND[kind];
  const base = Math.max(0, price - L.deduct); // 공정시장가액비율 100%
  const gross = prog(L.crt, base);
  const propAuto = propGiven === null;
  const propTotal = propGiven ?? landPropTax(kind, price);
  let propCredit = 0;
  if (base > 0 && propTotal > 0) {
    // 분자 = base × 70% × numBp/10000, 분모 = progNum(prop, price×70, 100) / (100×10000)
    const D = progNum(L.prop, B(price) * B(70), B(100));
    if (D > B(0)) {
      propCredit = Number((B(propTotal) * B(base) * B(70) * B(L.numBp)) / D);
      if (propCredit > propTotal) propCredit = propTotal;
    }
  }
  const tax = Math.max(0, gross - propCredit);
  return { base, gross, propAuto, propTotal, propCredit, tax };
}

export function calcLandTax(agg: LandPartIn, sep: LandPartIn): LandTaxOut {
  if (!(agg.price > 0) && !(sep.price > 0)) return { ok: false, message: "종합합산 또는 별도합산 토지 공시가격 합계를 넣어 주세요." };
  const parts: LandPart[] = [];
  const warnings: string[] = [];
  for (const [kind, p] of [
    ["agg", agg],
    ["sep", sep],
  ] as const) {
    if (!(p.price > 0)) continue;
    const L = LAND[kind];
    const c = landCore(kind, p.price, p.propTax);
    const steps: string[] = [];
    steps.push(`공시가격 합계 ${won(p.price)}원 − 공제 ${eok(L.deduct)} = 과세표준 ${won(c.base)}원(공정시장가액비율 100%)`);
    if (c.base > 0) {
      steps.push(`산출세액 ${won(c.gross)}원(${kind === "agg" ? "1~3%" : "0.5~0.7%"} 누진)`);
      steps.push(`재산세 공제 = 재산세 ${won(c.propTotal)}원${c.propAuto ? "(자동 계산)" : ""} × (과세표준 × 70% × ${L.numBp / 100}%) ÷ (공시가격 합계 기준 재산세 상당액) = ${won(c.propCredit)}원`);
    }
    let capMode: LandPart["capMode"] = "none";
    let prevTotal: number | null = null;
    if (c.tax > 0) {
      if (p.prevPrice !== null && p.prevPrice > 0) {
        const pc = landCore(kind, p.prevPrice, null);
        prevTotal = pc.propTotal + pc.tax;
        capMode = "auto";
        steps.unshift(`(직전 연도 세액상당액) 작년 공시가격 ${won(p.prevPrice)}원 기준 재산세 ${won(pc.propTotal)}원 + 종부세 ${won(pc.tax)}원 = ${won(prevTotal)}원`);
      } else if (p.prevTotal !== null && p.prevTotal > 0) {
        prevTotal = p.prevTotal;
        capMode = "manual";
      }
    }
    let capLimit: number | null = null;
    let capExcess = 0;
    if (prevTotal !== null) {
      capLimit = Math.floor((prevTotal * 150) / 100);
      capExcess = Math.max(0, Math.min(c.tax, c.propTotal + c.tax - capLimit));
      steps.push(`세부담 상한: 올해 ${won(c.propTotal + c.tax)}원, 직전 연도 ${won(prevTotal)}원 × 150% = ${won(capLimit)}원 → ${capExcess > 0 ? `초과 ${won(capExcess)}원 뺌` : "넘지 않음"}`);
    } else if (c.tax > 0) warnings.push(`${L.label}: 세부담 상한(150%)은 넣지 않았습니다. 작년 공시가격 합계를 넣으면 반영합니다.`);
    const crt = floor10(c.tax - capExcess);
    if (c.tax > 0) steps.push(`${L.label} 종부세 ${won(crt)}원`);
    parts.push({ kind, label: L.label, price: p.price, deduct: L.deduct, base: c.base, gross: c.gross, propTotal: c.propTotal, propAuto: c.propAuto, propCredit: c.propCredit, tax: c.tax, capMode, prevTotal, capLimit, capExcess, crt, steps });
  }
  const crt = parts.reduce((a, p) => a + p.crt, 0);
  const farm = floor10((crt * 20) / 100);
  const installment = crt > 5_000_000 ? Math.floor(crt / 2) : crt > 2_500_000 ? crt - 2_500_000 : 0;
  if (parts.some((p) => p.propAuto && p.base > 0)) warnings.push("토지 재산세는 시·군·구별로 합산해 매기므로, 여러 시·군·구에 토지가 있으면 고지서 재산세를 넣어야 정확합니다.");
  return { ok: true, parts, crt, farm, total: crt + farm, installment, warnings };
}
