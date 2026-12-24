/**
 * 종합부동산세 계산 (주택분 · 토지분) — 2026년 귀속(과세기준일 2026.6.1.)
 *
 * 근거(2026.12.15. 국가법령정보센터 현행본으로 확인):
 * - 종합부동산세법 제8조① 주택 과세표준 = (공시가격 합계 − 공제) × 공정시장가액비율.
 *   공제: 1세대 1주택자 12억원, 제9조②3호 세율 법인 0원, 그 밖 9억원.
 *   시행령 제2조의4① 주택 공정시장가액비율 100분의 60, ② 토지 100분의 100.
 * - 법 제8조④ 1주택 + (다른 주택 부속토지 · 일시적 2주택 신규주택 · 상속주택 · 지방 저가주택)도 1세대 1주택자.
 *   시행령 제4조의2(일시적 2주택 2·3년, 상속주택, 지방 저가주택 4억원 이하).
 * - 조세특례제한법 제71조의2②(인구감소지역주택, 2024.1.4.~2026.12.31. 취득)·제98조의9②(수도권 밖 준공후미분양주택,
 *   2024.1.10.~2026.12.31. 취득): 1주택 + 그 주택도 1세대 1주택자. 주택 수에서 뺌(시행령 제4조의3③3호바목).
 *   세액공제에서 그 주택분 산출세액을 빼는 규정은 2027년(개정법 제9조⑦5·6호)부터 — 2026년(현행 제9조⑦)은 4종만 열거해 빼지 않음.
 *   조특법 개정 법률 제22159호(2026.12.22. 공포, 2027.1.1. 시행): 취득 기한 §71의2 2029.12.31.(수도권 밖 일반 지역 추가)·§98의9 2027.12.31.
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
 *
 * ── 2027년 귀속(법률 제22153호, 2026.12.22. 공포) ─────────────
 * 근거: 종합부동산세법 일부개정 법률 제22153호(2026.12.22. 공포, 국회 대안 제2223417호). 부칙 제1조 2027.1.1. 시행
 *   (제14조 토지 세율표만 2028.1.1.), 제2조 시행 이후 납세의무 성립분부터. 국가법령정보센터 시행예정본(2027.1.1.)과 대조함.
 *   제8조①4호 "그 밖의 자" 공제 계산식은 원문에 그림으로만 실려 글자 대조를 못 함 → 의안 원문 문구로 계산(확실하지 않음).
 * - 제7조① 납세의무자: 공시가격 합계가 1세대 1주택자 14억원(1호), 법인 0원(2호), 그 밖의 자 9억원(3호)을 "초과"하는 자.
 *   공제(제8조①)가 더 작아도 이 금액 이하면 세금이 없다(2026년까지는 공제액 = 기준이라 따로 볼 일이 없었음).
 *   조특법 제71조의2②·제98조의9②(법률 제22159호)는 "제7조제1항제1호에 따른 1세대 1주택자"로 보므로 14억원.
 *   공동명의 특례(제10조의2①)와 제8조⑤ 특례주택은 과세표준·세율·세액에서만 1세대 1주택자로 본다고 적어 3호(9억원)로 계산하고,
 *   14억원을 쓰면 달라지는 구간(12억 초과~14억 이하 비거주)은 화면에 함께 적는다.
 * - 제8조① 공정시장가액비율 하한 100분의 70. 공제: 1세대 1주택자 거주 14억·비거주 12억(1호),
 *   공동명의 1주택 거주 9억·비거주 6억(2호), 법인 9억(제9조②1·2호)·0원(3호),
 *   그 밖의 자 4억원 + 5억원 × 거주주택가액 ÷ 주택가액합계액(4호). ② 부득이한 사유는 거주로 봄(4회 한도).
 *   ⑦ 거주 판정·공제금액 계산방법은 대통령령(미정).
 * - 제9조①1호 2027년: 2주택 이하 0.5·0.7·1.3·1.5·2.0·2.7·3.5%, 3주택 이상은 2호 표(0.5·0.7·1.3·2.0·3.0·4.0·5.0%).
 *   ②3호 법인 2027년 2주택 이하 3.5%, 3주택 이상 5%.
 * - 제9조⑤ 세액공제 합계 80% 한도, 공제액 600만원(2027년 800만원) 초과분은 없는 것으로 봄.
 *   ⑧ 거주기간 5·10·15년 20·40·50%. ⑨ 2027년만 보유 5·10·15년 10·20·25%와 비교해 큰 금액. ⑩ 부득이 기간 4년 이내 포함.
 * - 제10조의2 공동명의 1주택: 1세대 1주택자로 보아 계산, ② 세무서장이 각자 합산액과 1인 계산액 중 적은 금액으로 결정.
 * - 시행령 미개정(2026.12.22. 현재): 종부세 공정시장가액비율(현행 영 제2조의4① 60%는 새 하한보다 낮음 → 사용자가 넣음,
 *   기본 70%: 2026.8.3. 정부 세제개편안 "내년 70%로 일괄 상향" 보도). 재산세 1세대 1주택 43~45%(지방세법 시행령 제109조①2호 단서)는
 *   2026년분만 정해져 있어 기본은 본문 60%, 사용자가 '43~45% 유지'를 고르면 그 비율(2023~2026년 매년 연장된 비율).
 */

export type Who = "person" | "corp";
/** one: 1세대 1주택(단독) · couple: 부부 공동명의 1주택 · onePlus: 1주택 + 특례주택(법 §8④) · other: 그 밖 */
export type Status = "one" | "couple" | "onePlus" | "other";
/** 법 제8조④ 특례주택 종류 */
/** pop: 인구감소지역주택(조특법 §71의2②) · unsold: 수도권 밖 준공후미분양주택(조특법 §98의9②) */
export type Special = "none" | "land" | "temp" | "inherit" | "local" | "pop" | "unsold";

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
  /** 2027년 거주기간별 공제율 */
  resRate: number;
  creditRate: number;
  credit: number;
  tax: number;
  /** 2027년 납세의무 기준(개정법 제7조①) 이하라 세금이 없으면 그 기준금액, 아니면 null */
  exempt: number | null;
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

/** 재산세 공정시장가액비율(%) — 지방세법 시행령 제109조①2호(2025·2026년 같음).
 *  special=false: 1세대 1주택 특례비율을 쓰지 않는 해(2027년 — 단서가 2026년분까지만 정함) */
export function propRatio(price: number, one: boolean, special = true): number {
  if (!one || !special) return 60;
  if (price <= 300_000_000) return 43;
  if (price <= 600_000_000) return 44;
  return 45;
}

/** 주택 한 채 재산세(내 지분, 10원 미만 버림). 시가표준액은 주택 전체 기준 */
export function housePropTax(price: number, shareBp: number, one: boolean, ratioSpecial = true): number {
  const r = propRatio(price, one, ratioSpecial);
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

/** 2027년 거주기간별 공제율 — 개정법 제9조⑧ */
export const resRateOf = (y: number) => (y >= 15 ? 50 : y >= 10 ? 40 : y >= 5 ? 20 : 0);
/** 2027년 한시 보유기간별 공제율 — 개정법 제9조⑨2호 */
export const holdRate2027Of = (y: number) => (y >= 15 ? 25 : y >= 10 ? 20 : y >= 5 ? 10 : 0);

/** 종부세법 개정법 제9조①1호가목(2027년 2주택 이하) */
export const CRT_LE2_2027: Brackets = [
  [300_000_000, 50],
  [600_000_000, 70],
  [1_200_000_000, 130],
  [2_500_000_000, 150],
  [5_000_000_000, 200],
  [9_400_000_000, 270],
  [Infinity, 350],
];
/** 종부세법 개정법 제9조①2호(2027년 3주택 이상, 2028년 이후 단일 세율) */
export const CRT_ALL_2028: Brackets = [
  [300_000_000, 50],
  [600_000_000, 70],
  [1_200_000_000, 130],
  [2_500_000_000, 200],
  [5_000_000_000, 300],
  [9_400_000_000, 400],
  [Infinity, 500],
];

export type TaxYear = 2025 | 2026 | 2027;
type YearRules = {
  year: TaxYear;
  day: string;
  /** 종부세 주택 공정시장가액비율(%) */
  ratio: number;
  le2: Brackets;
  ge3: Brackets;
  le2Label: string;
  ge3Label: string;
  /** 법인 세율(천분율) */
  corpLe2: number;
  corpGe3: number;
  /** 재산세 1세대 1주택 특례비율(43~45%) 적용 여부 */
  propSpecial: boolean;
};
const RULES_2026: YearRules = {
  year: 2026,
  day: "2026-06-01",
  ratio: 60,
  le2: CRT_LE2,
  ge3: CRT_GE3,
  le2Label: "2주택 이하 누진세율(0.5~2.7%)",
  ge3Label: "3주택 이상 누진세율(0.5~5.0%)",
  corpLe2: 27,
  corpGe3: 50,
  propSpecial: true,
};
const RULES_2025: YearRules = { ...RULES_2026, year: 2025, day: "2025-06-01" };
const rules2027 = (ratio: number, propSpecial: boolean): YearRules => ({
  year: 2027,
  day: "2027-06-01",
  ratio,
  le2: CRT_LE2_2027,
  ge3: CRT_ALL_2028,
  le2Label: "2027년 2주택 이하 누진세율(0.5~3.5%)",
  ge3Label: "2027년 3주택 이상 누진세율(0.5~5.0%)",
  corpLe2: 35,
  corpGe3: 50,
  propSpecial,
});
/** 세액공제 한도액 — 개정법 제9조⑤ 단서(2027년 800만원). 2026년은 한도액 없음 */
const CREDIT_CAP: Partial<Record<TaxYear, number>> = { 2027: 8_000_000 };


const SPECIAL_LABEL: Record<Special, string> = {
  none: "",
  land: "다른 주택 부속토지",
  temp: "일시적 2주택 신규주택",
  inherit: "상속주택",
  local: "지방 저가주택",
  pop: "인구감소지역 주택",
  unsold: "지방 준공후미분양주택",
};

/** 신청 뒤 변동이 없으면 다음 해부터 신청을 생략할 수 있다는 안내(종부세령 제4조의2⑤ · 조특령 제68조의2④ · 제98조의8④) */
const reapplyNote = (y: TaxYear, special: Special) =>
  ` 한 번 신청하면 신청 내용에 변동이 없는 한 다음 해부터는 신청하지 않아도 됩니다(${y === 2027 ? "현행 " : ""}${special === "pop" ? "조세특례제한법 시행령 제68조의2④" : special === "unsold" ? "조세특례제한법 시행령 제98조의8④" : "종합부동산세법 시행령 제4조의2⑤"}).`;

/* ── 주택분 한 사람 계산 ───────────────────────────────── */

type Unit = {
  price: number;
  shareBp: number; // 지분 × 100 (100% = 10000)
  shared: number; // 지분 공시가격
  propOne: boolean;
  propTax: number | null; // 고지액(내 지분)
  counts: boolean; // 세율용 주택 수에 넣음
  special: Special; // 1세대 1주택 세액공제에서 빼는 특례주택
  resident: boolean; // 2027년: 거주 주택(공제 계산)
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
  resRate: number;
  creditRate: number;
  creditBase: number;
  credit: number;
  creditCapped: boolean;
  tax: number;
  capped: boolean; // 재산세 공제가 부과액을 넘어 부과액으로 막았는지
  mixedRatio: boolean;
  /** 섞인 비율일 때 공시가격 가중 평균 비율(%) — 표시용 */
  mixedPct: number;
};

/** 공제 종류: one 1세대 1주택자 · coupleEach 공동명의 1주택 각자 · other 그 밖 */
type DeductKind = "one" | "coupleEach" | "other";

/** 2027년 주택분 납세의무 기준금액(이 금액을 넘어야 납세의무자) — 개정법 제7조①. 2026년은 기준이 따로 없어 null */
function liabilityLimit(r: YearRules, who: Who, oneByLaw: boolean): number | null {
  if (r.year !== 2027 || who === "corp") return null;
  return oneByLaw ? 1_400_000_000 : 900_000_000;
}

/** 주택분 공제금액 — 현행 제8조①(2026), 개정법 제8조①(2027) */
function deductOf(r: YearRules, who: Who, kind: DeductKind, units: Unit[], resident: boolean): { amt: number; label: string } {
  if (who === "corp") return { amt: 0, label: "(법인)" };
  if (r.year !== 2027) return kind === "one" ? { amt: 1_200_000_000, label: "(1세대 1주택자)" } : { amt: 900_000_000, label: "" };
  if (kind === "one") return resident ? { amt: 1_400_000_000, label: "(1세대 1주택자 · 거주)" } : { amt: 1_200_000_000, label: "(1세대 1주택자 · 비거주)" };
  if (kind === "coupleEach") return resident ? { amt: 900_000_000, label: "(공동명의 1주택 · 거주)" } : { amt: 600_000_000, label: "(공동명의 1주택 · 비거주)" };
  // 4억 + 5억 × 거주주택가액 ÷ 주택가액합계액 (거주주택가액은 지분 공시가격으로 계산 — 개정법 제8조⑦ 시행령 공포 전)
  const sum = units.reduce((a, u) => a + u.shared, 0);
  const res = units.filter((u) => u.resident).reduce((a, u) => a + u.shared, 0);
  const extra = sum > 0 ? Number((B(500_000_000) * B(res)) / B(sum)) : 0;
  return { amt: 400_000_000 + extra, label: res > 0 ? "(4억 + 5억 × 거주주택 비율)" : "(4억 · 거주주택 없음)" };
}

function core(
  units: Unit[],
  opt: { who: Who; oneHouse: boolean; age: number | null; held: number | null; resYears?: number | null; useGivenProp: boolean; r?: YearRules; deduct?: number; exempt?: boolean },
): Core {
  const r = opt.r ?? RULES_2026;
  const sum = units.reduce((a, u) => a + u.shared, 0);
  const deduct = opt.deduct ?? (opt.who === "corp" ? 0 : opt.oneHouse ? 1_200_000_000 : 900_000_000);
  const base = opt.exempt ? 0 : Math.max(0, Math.floor(((sum - deduct) * r.ratio) / 100));
  const houseCount = units.filter((u) => u.counts).length;
  const heavy = houseCount >= 3;
  let gross: number;
  if (opt.who === "corp") gross = Math.floor((base * (heavy ? r.corpGe3 : r.corpLe2)) / 1000);
  else gross = prog(heavy ? r.ge3 : r.le2, base);

  // 재산세 부과액
  let propAuto = false;
  const props = units.map((u) => {
    if (opt.useGivenProp && u.propTax !== null) return u.propTax;
    propAuto = true;
    return housePropTax(u.price, u.shareBp, u.propOne, r.propSpecial);
  });
  const propTotal = props.reduce((a, b) => a + b, 0);

  // 재산세 공제(시행령 제4조의3①). 분자 = 과세표준 × 비율 × 4/1000, 분모 = 누진(Σ 지분공시가 × 비율)
  // 비율이 주택마다 다르면(1주택 특례 + 일반) 분자 비율은 주택별 비율을 공시가격(지분 반영)으로 가중 평균
  // = Σ(지분공시가 × 비율) ÷ Σ지분공시가 — 국세청 서면-2023-부동산-2107(부동산납세과-924, 2024.6.17.).
  // 분모도 같은 비율(① 감면 후 공시가격 × 재산세 비율 = Σ지분공시가 × 비율)에 누진세율 — 별지 제35호서식 작성방법 7.
  const S = units.reduce((a, u) => a + B(u.shared) * B(propRatio(u.price, u.propOne, r.propSpecial)), B(0)); // Σ shared×r (÷100 = 재산세 과표 합계)
  const ratios = new Set(units.map((u) => propRatio(u.price, u.propOne, r.propSpecial)));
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
      // 산식상 비율(분자÷분모)은 늘 1보다 작아 실제로는 걸리지 않음 — 법 제9조③ '부과된 세액' 범위를 지키는 안전장치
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
  let resRate = 0;
  let creditRate = 0;
  let creditBase = 0;
  let credit = 0;
  let creditCapped = false;
  if (opt.who === "person" && opt.oneHouse && afterProp > 0) {
    ageRate = opt.age === null ? 0 : ageRateOf(opt.age);
    if (r.year === 2027) {
      // 개정법 제9조⑧·⑨: 거주기간별 공제율과 (2027년 한시) 보유기간별 공제율 중 큰 쪽
      resRate = opt.resYears == null ? 0 : resRateOf(opt.resYears);
      holdRate = opt.held === null ? 0 : holdRate2027Of(opt.held);
      creditRate = Math.min(80, ageRate + Math.max(resRate, holdRate));
    } else {
      holdRate = opt.held === null ? 0 : holdRateOf(opt.held);
      creditRate = Math.min(80, ageRate + holdRate);
    }
    // 제9조⑦·⑨ 특례주택분 산출세액 제외. 조특법 주택(pop·unsold)은 2027년(개정법 제9조⑦5·6호)부터 뺌
    const specialSum = units.filter((u) => u.special !== "none" && (r.year === 2027 || (u.special !== "pop" && u.special !== "unsold"))).reduce((a, u) => a + u.shared, 0);
    creditBase = specialSum > 0 ? Math.floor((afterProp * (sum - specialSum)) / sum) : afterProp;
    credit = Math.floor((creditBase * creditRate) / 100);
    const cap = CREDIT_CAP[r.year];
    if (cap !== undefined && credit > cap) {
      credit = cap;
      creditCapped = true;
    }
  }
  const tax = afterProp - credit;
  return { sum, deduct, base, houseCount, heavy, gross, propTotal, propAuto, propCredit, afterProp, ageRate, holdRate, resRate, creditRate, creditBase, credit, creditCapped, tax, capped, mixedRatio, mixedPct: sum > 0 ? Number((S * B(1000)) / B(sum)) / 1000 : 0 };
}

function finish(
  label: string,
  c: Core,
  opt: { who: Who; oneHouse: boolean; age: number | null; held: number | null; capMode: Detail["capMode"]; prevTotal: number | null; extraSteps?: string[]; warnings: string[]; r?: YearRules; deductLabel?: string; exempt?: number | null },
): Detail {
  const r = opt.r ?? RULES_2026;
  const steps: string[] = [];
  const warnings = [...opt.warnings];
  const rateName = opt.who === "corp" ? `법인 ${c.heavy ? "3주택 이상" : "2주택 이하"} ${(c.heavy ? r.corpGe3 : r.corpLe2) / 10}%` : c.heavy ? r.ge3Label : r.le2Label;
  const dLabel = opt.deductLabel ?? (opt.who === "corp" ? "(법인)" : opt.oneHouse ? "(1세대 1주택자)" : "");
  const exempt = opt.exempt ?? null;
  if (exempt !== null) {
    steps.push(`공시가격 합계(지분 반영) ${won(c.sum)}원이 납세의무 기준 ${eok(exempt)}을 넘지 않아 2027년 종합부동산세가 없습니다(개정법 제7조①${exempt === 1_400_000_000 ? "1호 1세대 1주택자" : "3호 그 밖의 자"}).`);
  } else {
    steps.push(`공시가격 합계(지분 반영) ${won(c.sum)}원 − 공제 ${eok(c.deduct)}${dLabel} = ${won(Math.max(0, c.sum - c.deduct))}원`);
    steps.push(`과세표준 = ${won(Math.max(0, c.sum - c.deduct))}원 × 공정시장가액비율 ${r.ratio}% = ${won(c.base)}원`);
    if (c.base === 0) steps.push("과세표준이 0원이라 종합부동산세가 없습니다.");
    else {
      steps.push(`세율용 주택 수 ${c.houseCount}채 → ${rateName}, 산출세액 ${won(c.gross)}원`);
      steps.push(`재산세 공제 = 재산세 ${won(c.propTotal)}원${c.propAuto ? "(자동 계산)" : ""} × (과세표준 × 재산세 비율${c.mixedRatio ? `(공시가격 가중 평균 ${c.mixedPct.toFixed(3)}%)` : ""} × 0.4%) ÷ (공시가격 합계 기준 재산세 상당액) = ${won(c.propCredit)}원`);
      steps.push(`재산세 공제 후 산출세액 ${won(c.gross)} − ${won(c.propCredit)} = ${won(c.afterProp)}원`);
      if (opt.oneHouse && opt.who === "person") {
        if (c.creditRate > 0 && r.year === 2027) {
          const pick = Math.max(c.resRate, c.holdRate);
          steps.push(
            `1세대 1주택자 세액공제: 연령 ${c.ageRate}% + max(거주 ${c.resRate}%, 보유 ${c.holdRate}%) = ${c.creditRate}%${c.ageRate + pick > 80 ? "(한도 80%)" : ""}${c.creditBase !== c.afterProp ? `, 특례주택분 뺀 ${won(c.creditBase)}원` : ""} × ${c.creditRate}% = ${won(c.credit)}원${c.creditCapped ? "(공제 한도 800만원)" : ""}`,
          );
        } else if (c.creditRate > 0)
          steps.push(
            `1세대 1주택자 세액공제: 연령 ${c.ageRate}% + 보유 ${c.holdRate}% = ${c.creditRate}%${c.ageRate + c.holdRate > 80 ? "(한도 80%)" : ""}${c.creditBase !== c.afterProp ? `, 특례주택분 뺀 ${won(c.creditBase)}원` : ""} × ${c.creditRate}% = ${won(c.credit)}원`,
          );
        else steps.push(r.year === 2027 ? "1세대 1주택자 세액공제: 만 60세 미만 · 거주·보유 5년 미만이라 없음" : "1세대 1주택자 세액공제: 만 60세 미만 · 보유 5년 미만이라 없음");
      }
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
  if (c.mixedRatio && c.base > 0 && r.propSpecial) warnings.push(`재산세 공정시장가액비율이 다른 주택(1세대 1주택 특례 43~45%와 일반 60%)이 섞여 있어, 재산세 공제에는 주택별 비율을 공시가격(지분 반영)으로 가중 평균한 ${c.mixedPct.toFixed(3)}%를 적용했습니다(국세청 서면-2023-부동산-2107, 2024.6.17.).`);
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
    resRate: c.resRate,
    creditRate: c.creditRate,
    credit: c.credit,
    tax: c.tax,
    exempt,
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
  opt: {
    who: Who;
    oneHouse: boolean;
    birth: string;
    acquired: string;
    prevPrices: (number | null)[];
    prevTotal: number | null;
    warnings: string[];
    r?: YearRules;
    kind?: DeductKind;
    resident?: boolean;
    resYears?: number | null;
    /** 개정법 제7조①1호의 1세대 1주택자(14억원 기준). 공동명의 특례·제8조⑤ 특례주택은 false */
    oneByLaw?: boolean;
  },
): Detail {
  const r = opt.r ?? RULES_2026;
  const prevR = r.year === 2027 ? RULES_2026 : RULES_2025;
  const kind: DeductKind = opt.kind ?? (opt.oneHouse ? "one" : "other");
  const isOne = opt.who === "person" && opt.oneHouse;
  const age = isOne ? ageAt(opt.birth, r.day) : null;
  const held = isOne ? yearsHeld(opt.acquired, r.day) : null;
  const ded = deductOf(r, opt.who, kind, units, opt.resident ?? false);
  const limit = liabilityLimit(r, opt.who, opt.oneByLaw ?? false);
  const exempt = limit !== null && units.reduce((a, u) => a + u.shared, 0) <= limit ? limit : null;
  const c = core(units, { who: opt.who, oneHouse: opt.oneHouse, age, held, resYears: opt.resYears ?? null, useGivenProp: true, r, deduct: ded.amt, exempt: exempt !== null });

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
      const pAge = isOne ? ageAt(opt.birth, prevR.day) : null;
      const pHeld = isOne ? yearsHeld(opt.acquired, prevR.day) : null;
      const pDed = deductOf(prevR, opt.who, kind, prevUnits, opt.resident ?? false);
      const pc = core(prevUnits, { who: opt.who, oneHouse: opt.oneHouse, age: pAge, held: pHeld, useGivenProp: false, r: prevR, deduct: pDed.amt });
      prevTotal = pc.propTotal + pc.tax;
      capMode = "auto";
      extraSteps.push(`(직전 연도 세액상당액) ${r.year === 2027 ? "2026년 공시가격·2026년 법령" : "작년 공시가격"} ${won(pc.sum)}원 기준 재산세 ${won(pc.propTotal)}원 + 종부세 ${won(pc.tax)}원 = ${won(prevTotal)}원`);
    } else if (opt.prevTotal !== null && opt.prevTotal > 0) {
      prevTotal = opt.prevTotal;
      capMode = "manual";
    } else capMode = "none";
  }
  const warnings = [...opt.warnings];
  if (r.year === 2027 && isOne && c.creditRate > c.ageRate) warnings.push("거주·보유기간 세액공제는 9월 16일~30일에 관할 세무서에 신청해야 받습니다(개정법 제9조⑫).");
  if (r.year === 2027 && isOne && !opt.oneByLaw && c.sum <= 1_400_000_000 && c.tax > 0)
    warnings.push("납세의무 기준은 문언대로 9억원(개정법 제7조①3호)으로 계산했습니다. 1세대 1주택자로 보는 규정(개정법 제8조⑤·제10조의2①)이 제7조①1호의 14억원 기준에도 적용된다고 해석하면 이 경우 세금은 0원입니다. 시행령이 개정되면 바뀔 수 있습니다.");
  if (isOne && exempt === null && (age === null || held === null)) warnings.push("생년월일·취득일을 넣으면 1세대 1주택자 세액공제(연령·보유)를 계산합니다.");
  return finish(label, c, { who: opt.who, oneHouse: opt.oneHouse, age, held, capMode, prevTotal, extraSteps, warnings, r, deductLabel: ded.label, exempt });
}

/** 2027년 비교 계산에 더 넣는 값 */
export type Ext2027 = {
  /** 주택별 2027.6.1. 공시가격(주택 전체). null이면 2026년과 같다고 봄 */
  prices: (number | null)[];
  /** 주택별 거주 여부(개정법 제8조①·②, 거주 판정은 시행령 미정) */
  resident: boolean[];
  /** 1세대 1주택자 거주기간(년, 부득이 사유 기간 4년 이내 포함) */
  resYears: number | null;
  /** 2027년 종부세 공정시장가액비율(%) — 법정 범위 70~100, 시행령 미정(정부 발표 70%) */
  ratio: number;
  /** 2027년 재산세 1세대 1주택 공정시장가액비율 43~45%가 이어진다고 볼지(지방세법 시행령 미정, 기본 false = 현행 본문 60%) */
  propSpecial?: boolean;
};

export function calcHouseTax(i: HouseTaxIn): HouseTaxOut {
  return houseTax(i, RULES_2026, null);
}

/** 2027년 귀속(법률 제22153호). 세부담 상한은 2026년 공시가격·2026년 법령으로 직전 연도 세액상당액을 다시 계산 */
export function calcHouseTax2027(i: HouseTaxIn, e: Ext2027): HouseTaxOut {
  if (!(e.ratio >= 70 && e.ratio <= 100)) return { ok: false, message: "2027년 공정시장가액비율은 70%~100% 사이로 넣어 주세요(개정법 제8조①)." };
  const houses = i.houses.map((h, k) => ({ ...h, prevPrice: h.price > 0 ? h.price : null, price: e.prices[k] ?? h.price, propTax: null }));
  return houseTax({ ...i, houses, prevTotal: null }, rules2027(e.ratio, e.propSpecial ?? false), e);
}

function houseTax(i: HouseTaxIn, r: YearRules, e: Ext2027 | null): HouseTaxOut {
  const resOf = (k: number) => (e ? (e.resident[k] ?? false) : false);
  const idx = i.houses.map((h, k) => (h.price > 0 ? k : -1)).filter((k) => k >= 0);
  const hs = idx.map((k) => i.houses[k]);
  const resAt = idx.map(resOf);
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
  const unitOf = (h: HouseIn, k: number): Unit => {
    const shareBp = shareBpOf(h.sharePct);
    const special: Special = status === "onePlus" ? h.special : "none";
    // 시행령 제4조의3③3호: 상속주택 등(나), 일시적 2주택 신규주택(라), 지방 저가주택(마), 준공후미분양·인구감소지역 주택(바)은 주택 수에서 뺌
    const counts = !(h.excluded || special === "temp" || special === "local" || special === "inherit" || special === "pop" || special === "unsold");
    return { price: h.price, shareBp, shared: Math.floor((h.price * shareBp) / 10000), propOne: i.who === "person" && h.propOne, propTax: h.propTax, counts, special, resident: resAt[k] };
  };
  const yr = { r, resYears: e ? e.resYears : null };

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
      resident: resAt[0],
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
        ...yr,
        kind: "coupleEach",
        resident: resAt[0],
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
      warnings: [
        r.year === 2027
          ? "개정법 제10조의2②: 관할 세무서장이 부부 각자 합산액과 1인 계산액 중 적은 금액으로 결정할 수 있습니다. 9월 16일~30일에 신청해야 합니다(개정법 제10조의2③). 한 번 신청하면 다음 해부터는 신청 내용이 바뀐 경우에만 변경신청을 합니다(현행 시행령 제5조의2⑤)."
          : "특례를 받으려면 9월 16일~30일에 관할 세무서에 공동명의 1주택자 신청을 해야 합니다(법 제10조의2②). 한 번 신청하면 다음 해부터는 신청 내용이 바뀐 경우에만 변경신청을 합니다(시행령 제5조의2⑤).",
      ],
      ...yr,
      kind: "one",
      resident: resAt[0],
    });
    const separate: Detail = {
      ...each[0],
      label: `부부 각자 과세(각 ${eok(each[0].deduct)} 공제)`,
      sum: each[0].sum + each[1].sum,
      base: each[0].base + each[1].base,
      gross: each[0].gross + each[1].gross,
      propTotal: each[0].propTotal + each[1].propTotal,
      propCredit: each[0].propCredit + each[1].propCredit,
      afterProp: each[0].afterProp + each[1].afterProp,
      tax: each[0].tax + each[1].tax,
      exempt: each[0].exempt !== null && each[1].exempt !== null ? each[0].exempt : null,
      capExcess: each[0].capExcess + each[1].capExcess,
      prevTotal: each[0].prevTotal === null || each[1].prevTotal === null ? null : each[0].prevTotal + each[1].prevTotal,
      capLimit: each[0].capLimit === null || each[1].capLimit === null ? null : each[0].capLimit + each[1].capLimit,
      crt: each[0].crt + each[1].crt,
      farm: each[0].farm + each[1].farm,
      total: sumEach,
      installment: each[0].installment + each[1].installment,
      deduct: each[0].deduct + each[1].deduct,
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

  const units = hs.map((h, k) => unitOf(h, k));
  const oneHouse = i.who === "person" && (status === "one" || status === "onePlus");
  if (status === "onePlus") {
    for (const h of hs) {
      if (h.special === "pop" || h.special === "unsold")
        warnings.push(
          r.year === 2027
            ? `${SPECIAL_LABEL[h.special]}: ${h.special === "pop" ? "2024.1.4.~2029.12.31. 취득분(2027년부터 인구감소지역·인구감소관심지역 밖의 수도권 밖 지역 주택도 포함)" : "2024.1.10.~2027.12.31. 취득분"}이 대상이며, 9월 16일~30일에 관할 세무서에 신청해야 합니다(조세특례제한법 ${h.special === "pop" ? "제71조의2②·③" : "제98조의9②·③"}, 2026.12.22. 개정 법률 제22159호).${reapplyNote(2027, h.special)}`
            : `${SPECIAL_LABEL[h.special]}: ${h.special === "pop" ? "2024.1.4." : "2024.1.10."}~2026.12.31. 취득분이 대상이며, 9월 16일~30일에 관할 세무서에 신청해야 합니다(조세특례제한법 ${h.special === "pop" ? "제71조의2③" : "제98조의9③"}). 2027년부터 취득 기한이 늘어납니다(법률 제22159호).${reapplyNote(2026, h.special)}`,
        );
      else if (r.year === 2027 && h.special === "local") warnings.push("지방 저가주택: 2027년분부터 1세대 1주택자 적용 신청 대상이 아닙니다(개정법 제8조⑥은 일시적 2주택·상속주택만 신청하도록 정함).");
      else if (h.special !== "none" && h.special !== "land") warnings.push(`${SPECIAL_LABEL[h.special]}: 9월 16일~30일에 관할 세무서에 1세대 1주택자 적용 신청을 해야 합니다(${r.year === 2027 ? "개정법 제8조⑥" : "법 제8조⑤"}).${reapplyNote(r.year, h.special)}`);
    }
    if (r.year !== 2027 && hs.some((h) => h.special === "pop" || h.special === "unsold"))
      warnings.push("2026년분 세액공제는 인구감소지역·지방 준공후미분양 주택분도 넣어 계산했습니다(법 제9조⑦은 부속토지·대체취득·상속·지방 저가주택분만 빼도록 정함). 2027년분부터는 개정법 제9조⑦5·6호에 따라 이 주택분을 뺍니다.");
  }
  const mainK = Math.max(0, units.findIndex((u) => u.special === "none"));
  if (r.year === 2027 && i.who === "person" && !oneHouse)
    warnings.push("거주주택 가액은 거주 주택의 공시가격(지분 반영)으로 계산했습니다. 개정법 제8조⑦에 따른 시행령이 공포되면 계산 방법이 바뀔 수 있습니다.");
  const d = person(i.who === "corp" ? "법인" : oneHouse ? "1세대 1주택자" : "개인", units, {
    who: i.who,
    oneHouse,
    birth: i.birth,
    acquired: i.acquired,
    prevPrices: hs.map((h) => h.prevPrice),
    prevTotal: i.prevTotal,
    warnings,
    ...yr,
    resident: oneHouse ? resAt[mainK] : false,
    // 단독명의 1주택(제7조①1호)과 조특법 주택만 가진 경우(같은 호의 1세대 1주택자로 봄)만 14억원 기준
    oneByLaw: status === "one" || (status === "onePlus" && hs.every((h) => h.special === "none" || h.special === "pop" || h.special === "unsold")),
  });
  if (i.who === "corp" && d.tax > 0)
    d.warnings.push(
      r.year === 2027
        ? "법인(3.5%·5% 세율)은 기본공제와 세부담 상한이 없습니다(개정법 제8조①3호나목, 법 제10조 단서). 공익법인 등(9억원 공제)은 반영하지 않았습니다."
        : "법인(2.7%·5% 세율)은 기본공제와 세부담 상한이 없습니다(법 제8조①2호, 제10조 단서). 공익법인 등 일반 누진세율 법인은 반영하지 않았습니다.",
    );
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
