/**
 * 취득세 감면 · 부담부증여 · 추징 (acquisitionTax.ts 의 calcAcq 위에 얹는 계산)
 *
 * 근거(2026.12.25. 현행본 + 2027.1.1. 시행예정본 법률 제22158호 대조. 아래 감면 조문은 두 판이 같다):
 * [감면] 지방세특례제한법(지특법)
 * - 제36조의3 생애최초: 12억원 이하 유상거래, 제11조①8호 세율로 산출(제13조의2 중과 안 함), 200만원(소형 비아파트·인구감소지역 300만원) 공제.
 *   공동취득은 주택 전체 감면액이 300만원·200만원 이하(②). 2028.12.31.까지.
 * - 제36조의5 출산·양육: 12억원 이하, 제11조① 세율로 산출한 세액에서 500만원 공제. 2028.12.31.까지.
 * - 제75조의5④⑤ 인구감소지역·관심지역 주택: 25%(한도 75만원) + 조례 25%p까지(합계 한도 150만원). 2028.12.31.까지. 시행령 제35조의6.
 * - 제33조의3④⑤ 지방 준공 후 미분양 아파트: 25% + 조례 25%p까지. 2026.12.31.까지.
 * - 제33조② 서민주택: 40㎡ 이하·1억원 미만(시행령 제15조②) 면제. 2027.12.31.까지.
 * - 제36조의4① 전세사기피해주택: 200만원 공제. 2026.12.31.까지.
 * - 제31조의3② 장기일반·공공지원 민간임대: 60㎡ 이하 면제, 60~85㎡ 20호 이상 50%. 3억원(수도권 6억원) 초과 제외. 2027.12.31.까지.
 * - 제16조 농어촌 주택개량: 280만원 공제. 2027.12.31.까지.
 * - 제6조① 자경농민 농지 50%(2026.12.31.까지), 제6조④ 귀농인 농지 50%(2027.12.31.까지).
 * - 제177조의2①: 면제라도 산출한 취득세가 200만원을 넘으면 85%만 감면. 제16조·제33조②·제36조의3①1호·제36조의5는 예외(2호).
 *   제36조의3①2호·제36조의4 는 200만원 이하일 때만 면제라 1호가목 예외에 든다.
 * - 제180조: 둘 이상이면 감면세액이 큰 것 하나만.
 * - 추징 사유를 따로 정하지 않고 용도 요건도 없는 제33조의3④·제36조의4①은 제178조①(직접 사용)도 걸리지 않는 것으로 본다.
 * [감면 때 부가세]
 * - 지방교육세: 지방세법 제151조①1호다목1) 감면율만큼 감면. 정액 공제는 감면율을 정하지 않아 견해가 갈린다.
 *   여기서는 (감면세액 ÷ 산출세액) 비율로 줄이는 실무 기준을 쓰고, 줄이지 않는 문언 기준과의 차이(eduGap)를 함께 준다.
 * - 농어촌특별세: 감면세액 × 20%(법 제5조①1호) + 표준세율을 2%로 보고 지특법까지 적용해 산출한 취득세액 × 10%(6호).
 *   85㎡ 이하 서민주택은 감면분·과세분 모두 비과세(제4조9호·11호, 조심 2020지3406). 시행령 제4조①3호(농지)·⑦5호(지특법 제16조①·제31조의3②·제33조②)는 감면분 비과세.
 * [부담부증여]
 * - 지방세법 제7조⑫: 채무액은 유상. 배우자·직계존비속이면 제7조⑪을 적용해 채무를 갚을 능력이 증명될 때만 유상, 아니면 전부 증여.
 *   이때 ⑪4호 단서(시가인정액과 3억원·30% 차이)는 적용하지 않는다(행정안전부 회신 2026.5.26., 법제처 일련번호 2805251).
 * - 과세표준 제10조의2⑥: 채무액은 유상, 시가인정액 − 채무액은 무상. 채무액은 시가인정액 한도(시행령 제14조의4①).
 * - 유상 부분 세율은 주택 전체 가액으로 정한다(조심 2026방2736, 2026.10.8. 기각). 중과는 받는 사람 세대의 주택 수(부동산세제과-1529, 2021.6.8.).
 * [추징]
 * - 지방세법 제20조③: 사유 발생일부터 60일 안에 감면 없이 산출한 세액 − 이미 낸 세액을 신고·납부. 세율에 제13조의2(중과)도 들어간다.
 * - 이자상당액: 감면세액 × (당초 납부기한 다음 날 ~ 사유 발생일) × 1일 10만분의 22 (지특법 제178조②, 시행령 제123조의2, 지방세기본법 시행령 제34조①).
 * - 60일을 넘기면 무신고가산세 20%(지방세기본법 제53조①, 1·3·6개월 안 신고는 50·30·20% 감면 제57조②2호),
 *   납부지연가산세 1일 10만분의 22(제55조①1호, 이자상당액 포함, 한도 75%). 지방교육세는 무신고가산세 없음(지방세법 제153조①).
 *   농특세는 국세기본법 제47조의2①(무신고가산세 제외)·제47조의4①1호. 법정납부기한이 2027.1.1. 이후면 납부일까지,
 *   그 전이면 납부일 전날까지 센다(법률 제22143호 부칙 제5조①).
 * - 이미 낸 농특세가 더 많으면 돌려받을 금액이지 취득세와 상계하지 않는다(조심 2023지4333, 2025.9.3.).
 * - 일시적 2주택 미처분: 처분기간이 지난 날부터 60일 안에 8% 세율로 신고·납부(지방세법 제20조②, 시행령 제34조9호). 이자상당액 규정은 없다.
 */
import { shiftDeadline } from "../../data/tax-tables/holidays.ts";
import { calcAcq, temp2Years, type AcqInput, type AcqResult } from "./acquisitionTax.ts";
import { sameDayAfter } from "./period.ts";

type OkAcq = Extract<AcqResult, { ok: true }>;
export interface Trio {
  acq: number;
  edu: number;
  farm: number;
}

const W = (n: number) => n.toLocaleString("ko-KR");
const floor10 = (n: number) => Math.floor(n / 10) * 10;
const MAN = 10_000;
const EOK = 100_000_000;
const DAY = 86_400_000;
/** 곱해도 정수 오차가 없게 a × b ÷ c 를 버림 */
const mulDiv = (a: number, b: number, c: number) => Number((BigInt(a) * BigInt(b)) / BigInt(c));

export const trioOf = (r: OkAcq): Trio => ({ acq: r.rows[0].amount, edu: r.rows[1].amount, farm: r.rows[2].amount });
export const sumTrio = (t: Trio) => t.acq + t.edu + t.farm;

/* ── 날짜 ── */
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
/** n개월 뒤 같은 날(없으면 말일). 민법 제160조 */
export function monthsAfter(d: string, n: number): string {
  const [y, m, day] = d.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}
const yearsAfter = (d: string, n: number) => {
  const r = sameDayAfter(d, n);
  return r.date ?? r.monthEnd;
};
const monthEndAfter = (d: string, n: number) => {
  const [y, m] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m + n, 0)).toISOString().slice(0, 10);
};
export const dot = (d: string) => d.split("-").map(Number).join(".") + ".";

/** 취득세 신고·납부 기한(지방세법 제20조①, 휴일은 지방세기본법 제24조①) */
export function filingDue(acqDate: string, cause: AcqInput["cause"]): string {
  const raw = cause === "gift" ? monthEndAfter(acqDate, 3) : cause === "inherit" ? monthEndAfter(acqDate, 6) : addDays(acqDate, 60);
  return shiftDeadline(raw).date;
}

/* ── 감면 ── */
export type ReliefKey = "first" | "birth" | "pop" | "unsold" | "small40" | "jeonse" | "rental60" | "rental85" | "rural" | "farmer" | "returnFarm";

export interface ReliefInput {
  key: ReliefKey;
  acqDate: string;
  /** 채운 요건(RELIEFS[key].needs 의 key) */
  met: string[];
  /** 수도권 */
  metro: boolean;
  /** 생애최초 300만원 유형: 소형 비아파트(small) · 인구감소지역(pop) */
  firstType: "general" | "small" | "pop";
  /** 인구감소지역 감면: 수도권 밖 인구감소지역이면 out(12억원), 그 밖은 etc(3억원) */
  popArea: "out" | "etc";
  /** 조례로 더해 주는 감면율(%p, 0~25) */
  extraPct: number;
  /** 공동취득자도 같은 감면을 받음 → 정액·한도를 지분만큼 */
  joint: boolean;
  /** 농어촌 주택개량: 농가주택(농특세법 시행령 제4조⑥) */
  farmHome: boolean;
}

type Reason = {
  key: string;
  label: string;
  /** within: 기간 안에 하면 추징, late: 기간이 지나도록 하지 않으면 추징, never: 추징하지 않음 */
  type: "within" | "late" | "never";
  start?: "acq" | "use";
  /** 출발점이 useLabel 과 다르면 그 이름(귀농일) */
  startLabel?: string;
  years?: number;
  months?: number;
  /** 기간의 끝 날도 포함(이내) */
  inclusive?: boolean;
  law: string;
};

export interface ReliefDef {
  key: ReliefKey;
  label: string;
  short: string;
  jo: string;
  until: string;
  causes: AcqInput["cause"][];
  kinds: AcqInput["kind"][];
  corp?: boolean;
  needs: { key: string; label: string }[];
  /** 추징 기간의 출발점이 사용(거주·임대·경작) 시작일인 감면의 칸 이름 */
  useLabel?: string;
  reasons: Reason[];
}

const NEVER: Reason[] = [{ key: "transfer", label: "상속·수용·신탁으로 넘어감", type: "never", law: "지특법 시행령 제1조의2" }];
const HOME3 = (jo: string): Reason[] => [
  { key: "sell", label: "팔거나 증여함", type: "within", start: "acq", years: 3, inclusive: true, law: jo },
  { key: "rent", label: "임대하거나 다른 용도로 씀", type: "within", start: "acq", years: 3, inclusive: true, law: jo },
  { key: "spouse", label: "배우자에게 지분을 넘김", type: "never", law: jo },
  ...NEVER,
];
const LIVE2 = (jo: string): Reason[] => [
  { key: "notMove", label: "3개월 안에 들어가 살지 않음", type: "late", start: "acq", months: 3, law: `${jo}1호` },
  { key: "leave", label: "살다가 나감", type: "within", start: "use", years: 2, law: `${jo}2호` },
  { key: "sell", label: "팔거나 증여·임대함", type: "within", start: "use", years: 2, law: `${jo}3호` },
  ...NEVER,
];

export const RELIEFS: ReliefDef[] = [
  {
    key: "first",
    label: "생애최초 주택",
    short: "생애최초",
    jo: "제36조의3",
    until: "2028-12-31",
    causes: ["buy"],
    kinds: ["house"],
    needs: [
      { key: "none", label: "본인·배우자 모두 집을 가진 적 없음" },
      { key: "live", label: "직접 살 집" },
      { key: "adult", label: "대한민국 국민인 성년" },
    ],
    reasons: HOME3("지특법 제36조의3④"),
  },
  {
    key: "birth",
    label: "출산·양육 주택",
    short: "출산·양육",
    jo: "제36조의5",
    until: "2028-12-31",
    causes: ["buy", "inherit", "gift", "build"],
    kinds: ["house"],
    needs: [
      { key: "born", label: "출산일부터 5년 안(또는 출산 전 1년 안)에 취득" },
      { key: "one", label: "1가구 1주택(3개월 안에 되는 경우 포함)" },
      { key: "live", label: "자녀와 함께 살 집" },
      { key: "once", label: "이 자녀로 처음 받는 감면" },
    ],
    reasons: HOME3("지특법 제36조의5②"),
  },
  {
    key: "pop",
    label: "인구감소·관심지역 주택",
    short: "인구감소지역",
    jo: "제75조의5",
    until: "2028-12-31",
    causes: ["buy", "build"],
    kinds: ["house"],
    needs: [
      { key: "area", label: "인구감소지역·관심지역(아래 제외 지역 아님)" },
      { key: "one", label: "무주택이거나 1주택(입주권·분양권 포함)" },
      { key: "other", label: "가진 집과 다른 시·군·구" },
    ],
    reasons: [
      { key: "sell", label: "팔거나 증여함", type: "within", start: "acq", years: 3, inclusive: true, law: "지특법 제75조의5⑥" },
      { key: "rent", label: "임대하거나 다른 용도로 씀", type: "never", law: "지특법 제75조의5⑥" },
      ...NEVER,
    ],
  },
  {
    key: "unsold",
    label: "지방 준공 후 미분양 아파트",
    short: "지방 미분양",
    jo: "제33조의3",
    until: "2026-12-31",
    causes: ["buy"],
    kinds: ["house"],
    needs: [
      { key: "seller", label: "사업주체에게서 처음 사는 준공 후 미분양 아파트" },
      { key: "vacant", label: "실제 입주 기간 1년 미만" },
      { key: "area", label: "수도권 밖, 전용 85㎡ 이하" },
    ],
    reasons: [],
  },
  {
    key: "small40",
    label: "40㎡ 이하 서민주택",
    short: "서민주택",
    jo: "제33조",
    until: "2027-12-31",
    causes: ["buy"],
    kinds: ["house"],
    needs: [
      { key: "size", label: "전용(연면적) 40㎡ 이하" },
      { key: "one", label: "1가구 1주택(60일 안에 종전 집을 파는 경우 포함)" },
      { key: "live", label: "전입신고하고 계속 살 집" },
    ],
    useLabel: "살기 시작한 날",
    reasons: LIVE2("지특법 제33조③"),
  },
  {
    key: "jeonse",
    label: "전세사기피해주택",
    short: "전세사기 피해",
    jo: "제36조의4",
    until: "2026-12-31",
    causes: ["buy", "inherit", "gift", "build"],
    kinds: ["house", "other"],
    needs: [{ key: "victim", label: "전세사기피해자가 그 피해주택을 취득" }],
    reasons: [],
  },
  {
    key: "rental60",
    label: "등록임대 60㎡ 이하",
    short: "등록임대",
    jo: "제31조의3",
    until: "2027-12-31",
    causes: ["buy"],
    kinds: ["house", "other"],
    corp: true,
    needs: [
      { key: "size", label: "전용 60㎡ 이하 공동주택·오피스텔" },
      { key: "reg", label: "60일 안에 장기일반·공공지원 민간임대로 등록" },
      { key: "first", label: "건축주에게서 처음 사는 빈 집" },
      { key: "apt", label: "매입임대로 등록하는 아파트가 아님" },
    ],
    useLabel: "임대의무기간 시작일",
    reasons: [
      { key: "sell", label: "팔거나 증여·임대 외 용도로 씀", type: "within", start: "use", years: 10, law: "지특법 제31조의3③2호가목" },
      { key: "cancel", label: "임대사업자 등록이 말소됨", type: "within", start: "use", years: 10, law: "지특법 제31조의3③2호나목" },
      { key: "allowed", label: "부도·경제적 사정 등으로 허가받아 양도·말소", type: "never", law: "지특법 시행령 제13조의2①, 민간임대주택법 제43조④" },
      ...NEVER,
    ],
  },
  {
    key: "rental85",
    label: "등록임대 60㎡ 초과 85㎡ 이하(20호 이상)",
    short: "등록임대 20호",
    jo: "제31조의3",
    until: "2027-12-31",
    causes: ["buy"],
    kinds: ["house"],
    corp: true,
    needs: [
      { key: "size", label: "전용 60㎡ 초과 85㎡ 이하 임대주택" },
      { key: "twenty", label: "20호 이상 취득하거나 보유(10년 이상 임대)" },
      { key: "reg", label: "60일 안에 장기일반·공공지원 민간임대로 등록" },
      { key: "first", label: "건축주에게서 처음 사는 빈 집" },
      { key: "apt", label: "매입임대로 등록하는 아파트가 아님" },
    ],
    useLabel: "임대의무기간 시작일",
    reasons: [
      { key: "sell", label: "팔거나 증여·임대 외 용도로 씀", type: "within", start: "use", years: 10, law: "지특법 제31조의3③2호가목" },
      { key: "cancel", label: "임대사업자 등록이 말소됨", type: "within", start: "use", years: 10, law: "지특법 제31조의3③2호나목" },
      { key: "allowed", label: "부도·경제적 사정 등으로 허가받아 양도·말소", type: "never", law: "지특법 시행령 제13조의2①, 민간임대주택법 제43조④" },
      ...NEVER,
    ],
  },
  {
    key: "rural",
    label: "농어촌 주택개량",
    short: "주택개량",
    jo: "제16조",
    until: "2027-12-31",
    causes: ["build"],
    kinds: ["house"],
    needs: [
      { key: "plan", label: "생활환경정비사업의 주택개량 대상자로 선정" },
      { key: "size", label: "연면적 150㎡ 이하(증축은 기존 면적 합산)" },
      { key: "live", label: "본인과 가족이 계속 살 집" },
      { key: "metro", label: "과밀억제권역이면 그 시·군·구에 1년 이상 거주" },
    ],
    useLabel: "살기 시작한 날",
    reasons: LIVE2("지특법 제16조②"),
  },
  {
    key: "farmer",
    label: "자경농민 농지",
    short: "자경농민",
    jo: "제6조",
    until: "2026-12-31",
    causes: ["buy", "inherit", "gift"],
    kinds: ["farm"],
    needs: [
      { key: "farm2", label: "2년 이상 직접 농사(또는 후계·청년창업 농업경영인)" },
      { key: "income", label: "직전 연도 농업 외 소득이 직불금 기준 금액(2026.11.13.부터 4,300만원 이상에서 고시) 미만" },
      { key: "near", label: "농지가 있는 시·군·구, 붙은 시·군·구 또는 30km 안에 거주" },
      { key: "zone", label: "도시지역 밖(녹지·개발제한구역은 가능), 면적 한도 안" },
    ],
    useLabel: "직접 농사를 시작한 날",
    reasons: [
      { key: "notUse", label: "2년이 지나도록 직접 농사짓지 않음", type: "late", start: "acq", years: 2, law: "지특법 제6조①1호" },
      { key: "sell", label: "팔거나 증여·다른 용도로 씀", type: "within", start: "use", years: 2, law: "지특법 제6조①2호" },
      ...NEVER,
    ],
  },
  {
    key: "returnFarm",
    label: "귀농인 농지",
    short: "귀농인",
    jo: "제6조",
    until: "2027-12-31",
    causes: ["buy", "inherit", "gift"],
    kinds: ["farm"],
    needs: [
      { key: "move", label: "농촌 밖 1년 이상 거주·1년 이상 농사 안 짓다가 농촌으로 전입" },
      { key: "when", label: "귀농일부터 3년 안에 취득(취득 뒤 60일 안에 귀농 포함)" },
      { key: "near", label: "농지가 있는 시·군·구, 붙은 시·군·구 또는 30km 안에 거주" },
      { key: "zone", label: "도시지역 밖(녹지·개발제한구역은 가능), 면적 한도 안" },
    ],
    useLabel: "직접 농사를 시작한 날",
    reasons: [
      { key: "notUse", label: "2년이 지나도록 직접 농사짓지 않음", type: "late", start: "acq", years: 2, law: "지특법 제6조④3호" },
      { key: "sell", label: "팔거나 증여·다른 용도로 씀", type: "within", start: "use", years: 3, law: "지특법 제6조④4호" },
      { key: "moveOut", label: "농지에서 먼 곳으로 주소를 옮김(시·군·구, 붙은 시·군·구, 30km 밖)", type: "within", start: "use", startLabel: "귀농일", years: 3, inclusive: true, law: "지특법 제6조④1호" },
      ...NEVER,
    ],
  },
];
export const reliefDef = (key: ReliefKey) => RELIEFS.find((d) => d.key === key)!;
/** 지금 입력(원인·물건·취득자)에서 고를 수 있는 감면 */
export const reliefChoices = (i: Pick<AcqInput, "who" | "cause" | "kind">) => RELIEFS.filter((d) => d.causes.includes(i.cause) && d.kinds.includes(i.kind) && (i.who === "person" || d.corp));

export type ReliefResult =
  | { ok: false; reasons: string[] }
  | {
      ok: true;
      def: ReliefDef;
      /** 감면 전(감면 조문이 정한 산출세액 기준) */
      before: Trio;
      after: Trio;
      /** 취득세 감면세액 */
      cut: number;
      cutLabel: string;
      steps: string[];
      notes: string[];
      /** 정액 공제에서 지방교육세를 줄이지 않는 문언 기준이면 더 낼 금액 */
      eduGap: number;
    };

const wholeOf = (i: AcqInput) => i.wholePrice ?? (i.sharePct === null ? i.price : Math.floor((i.price * 100) / i.sharePct));

export function calcRelief(base: AcqInput, q: ReliefInput): ReliefResult {
  const def = reliefDef(q.key);
  const bad: string[] = [];
  if (!def.causes.includes(base.cause) || !def.kinds.includes(base.kind) || (base.who === "corp" && !def.corp)) return { ok: false, reasons: ["지금 고른 취득 원인·물건·취득자에는 없는 감면입니다."] };
  if (!q.acqDate) bad.push("취득일을 넣어 주세요.");
  else if (q.acqDate > def.until) bad.push(`${dot(def.until)}까지 취득한 경우만 감면합니다(지특법 ${def.jo}).`);
  else if (q.acqDate < "2026-01-01") bad.push("2026년 1월 1일 이후 취득부터 계산합니다.");
  const missing = def.needs.filter((n) => !q.met.includes(n.key));
  const whole = wholeOf(base);
  const cap = (limit: number, name: string) => {
    if (whole > limit) bad.push(`${name} ${W(limit / EOK)}억원을 넘습니다(전체 ${W(whole)}원).`);
  };
  const local = q.metro ? 6 * EOK : 3 * EOK;

  if (q.key === "first" || q.key === "birth") cap(12 * EOK, "취득가액");
  if (q.key === "pop") {
    cap(q.popArea === "out" ? 12 * EOK : 3 * EOK, "취득가액");
    if (base.adjusted) bad.push("조정대상지역 주택은 빠집니다(지특법 시행령 제35조의6④3호).");
    if (base.cause === "buy" && base.houses > 2) bad.push("이 집을 사기 전에 2주택 이상이면 받을 수 없습니다(지특법 제75조의5④).");
  }
  if (q.key === "unsold") cap(6 * EOK, "취득가액");
  if (q.key === "small40" && whole >= EOK) bad.push(`취득가액이 1억원 미만이어야 합니다(전체 ${W(whole)}원, 지특법 시행령 제15조②).`);
  if (q.key === "rental60" || q.key === "rental85") cap(local, `${q.metro ? "수도권" : "수도권 밖"} 한도`);
  if (bad.length) return { ok: false, reasons: bad };
  if (missing.length) return { ok: false, reasons: missing.map((m) => `남은 요건: ${m.label}`) };

  // 감면 조문이 정한 산출세액: 생애최초·출산은 지방세법 제11조① 세율(중과 안 함)
  const plain = q.key === "first" || q.key === "birth";
  const small = base.small || ["unsold", "small40", "rental60", "rental85"].includes(q.key);
  const input: AcqInput = { ...base, small, ...(plain ? { excluded: true, giftOver3: false } : {}) };
  const r = calcAcq(input);
  if (!r.ok) return { ok: false, reasons: [r.message] };
  const before = trioOf(r);
  if (before.acq === 0) return { ok: false, reasons: ["낼 취득세가 없어 감면할 것도 없습니다."] };

  // 생애최초·출산은 감면 조문이 일반세율로 산출하게 한 것이라 "중과 제외 주택" 줄 대신 그 조문을 적는다
  const wasHeavy = plain && !base.excluded && (() => { const x = calcAcq(base); return x.ok && x.heavy; })();
  const steps: string[] = [
    ...(wasHeavy ? [`[감면 전] 중과하지 않고 지방세법 제11조① 세율로 산출 (지특법 ${def.jo}①)`] : []),
    ...r.steps.filter((x) => !(plain && !base.excluded && x.startsWith("중과 제외 주택"))).map((x) => `[감면 전] ${x}`),
  ];
  const notes: string[] = [];
  const shareNum = base.sharePct ?? 100;
  // 정액·한도를 지분만큼: 공동취득자도 감면받을 때
  const byShare = (limit: number) => (q.joint && base.sharePct !== null ? Math.floor((limit * shareNum) / 100) : limit);
  if (q.joint && base.sharePct !== null) notes.push("공동취득자도 감면을 받으므로 주택 한 채의 감면액을 지분만큼 나눴습니다.");

  let flat: number | null = null;
  let ratePct = 0;
  let limit = Infinity;
  let cutLabel = "";
  if (q.key === "first") {
    const wants300 = q.firstType !== "general";
    const fits = q.firstType === "pop" || (q.firstType === "small" && whole <= local);
    flat = byShare((wants300 && fits ? 300 : 200) * MAN);
    if (q.firstType === "small" && !fits) notes.push(`소형 비아파트 300만원은 취득가액 ${q.metro ? "6억원(수도권)" : "3억원(수도권 밖)"} 이하일 때만이라 200만원으로 계산했습니다.`);
  } else if (q.key === "birth") flat = byShare(500 * MAN);
  else if (q.key === "jeonse") flat = byShare(200 * MAN);
  else if (q.key === "rural") flat = byShare(280 * MAN);
  else if (q.key === "pop" || q.key === "unsold") {
    const extra = Math.min(25, Math.max(0, q.extraPct));
    ratePct = 25 + extra;
    if (q.key === "pop") limit = byShare((extra > 0 ? 150 : 75) * MAN);
  } else if (q.key === "small40") ratePct = 100;
  else if (q.key === "rental60") {
    ratePct = before.acq > 200 * MAN ? 85 : 100;
    if (ratePct === 85) notes.push("면제 대상이지만 취득세가 200만원을 넘어 85%만 감면합니다(지특법 제177조의2①). 같은 사람에게서 1년 안에 산 부동산은 취득세를 합쳐 200만원을 따집니다.");
  } else ratePct = 50;

  /** 조례 추가 감면이 있어도 기본 25%분은 75만원 한도 */
  const cutOf = (amount: number) => {
    if (flat !== null) return Math.min(flat, amount);
    const bps = Math.round(ratePct * 100);
    if (q.key !== "pop") return mulDiv(amount, bps, 10_000);
    const basic = Math.min(mulDiv(amount, 2500, 10_000), byShare(75 * MAN));
    const more = mulDiv(amount, bps - 2500, 10_000);
    return Math.min(basic + more, limit);
  };

  const cutRaw = cutOf(before.acq);
  const acq = floor10(before.acq - cutRaw);
  const cut = before.acq - acq;
  if (flat !== null) {
    cutLabel = `${W(flat / MAN)}만원 공제`;
    steps.push(`감면세액 = 산출세액 ${W(before.acq)}원과 ${W(flat)}원 중 작은 금액 = ${W(cut)}원 (지특법 ${def.jo})`);
  } else {
    cutLabel = ratePct === 100 ? "면제" : `${ratePct}% 감면`;
    steps.push(`감면세액 = ${W(before.acq)} × ${ratePct}%${limit !== Infinity ? `, 한도 ${W(limit)}원` : ""} = ${W(cut)}원 (지특법 ${def.jo}${ratePct === 85 ? ", 제177조의2①" : ""})`);
  }
  steps.push(`낼 취득세 = ${W(before.acq)} − ${W(cut)} = ${W(acq)}원`);

  // 지방교육세
  // 비율 감면인데 한도에 걸리지 않으면 감면율 그대로, 정액 공제이거나 한도에 걸리면 실제 감면 비율
  const eduByRate = flat === null && cutRaw === mulDiv(before.acq, Math.round(ratePct * 100), 10_000);
  const edu = eduByRate ? floor10(before.edu - mulDiv(before.edu, Math.round(ratePct * 100), 10_000)) : floor10(mulDiv(before.edu, acq, before.acq));
  steps.push(
    eduByRate
      ? `지방교육세 = ${W(before.edu)} × (100% − ${ratePct}%) = ${W(edu)}원 (지방세법 제151조①1호다목1))`
      : `지방교육세 = ${W(before.edu)} × 낼 취득세 ${W(acq)} ÷ 산출세액 ${W(before.acq)} = ${W(edu)}원 (감면된 비율만큼 줄임)`,
  );
  const eduGap = eduByRate ? 0 : before.edu - edu;

  // 농어촌특별세
  const homeFree = (base.kind === "house" && small) || (q.key === "rural" && q.farmHome);
  let farm = 0;
  if (homeFree) steps.push(`농어촌특별세 = 0원, 감면분·과세분 모두 비과세 (농어촌특별세법 제4조9호·11호${q.key === "rural" && q.farmHome && !small ? ", 농가주택" : ""}, 조심 2020지3406)`);
  else {
    const std = mulDiv(base.price, 2, 100);
    // 중과면 표준세율 자리만 2%로 바꾼다: 중과 취득세 − 과세표준 × (4% − 2%)
    const t2 = r.heavy ? before.acq - std : std;
    const free = before.farm === 0; // 상속 1가구 1주택(제4조10의4호)
    const left = free ? 0 : t2 - cutOf(t2);
    const cutFree = ["farmer", "returnFarm", "rental60", "rental85", "small40", "rural"].includes(q.key);
    farm = floor10(mulDiv(left, 10, 100) + (cutFree ? 0 : mulDiv(cut, 20, 100)));
    if (!free) steps.push(`농특세 과세분 = (2% 기준 세액 ${W(t2)} − 감면 ${W(cutOf(t2))}) × 10% = ${W(mulDiv(left, 10, 100))}원 (농어촌특별세법 제5조①6호)`);
    steps.push(cutFree ? `농특세 감면분 = 비과세 (농어촌특별세법 시행령 제4조${def.kinds[0] === "farm" ? "①3호" : "⑦5호"})` : `농특세 감면분 = 감면세액 ${W(cut)} × 20% = ${W(mulDiv(cut, 20, 100))}원 (농어촌특별세법 제5조①1호)`);
    steps.push(`농어촌특별세 = ${W(farm)}원`);
  }
  return { ok: true, def, before, after: { acq, edu, farm }, cut, cutLabel, steps, notes, eduGap };
}

/* ── 부담부증여 ── */
export interface BurdenInput {
  /** 증여받는 부동산(지분이면 지분)의 시가인정액 */
  base: AcqInput;
  /** 넘겨받는 채무 */
  debt: number;
  /** 증여자가 배우자·직계존비속 */
  family: boolean;
  /** 채무를 갚을 소득·재산이 증명됨 */
  proven: boolean;
}
export type BurdenResult =
  | { ok: false; message: string }
  | {
      ok: true;
      /** 유상 부분(없으면 null) */
      paid: OkAcq | null;
      free: OkAcq | null;
      paidBase: number;
      freeBase: number;
      total: Trio;
      /** 전부 증여로 볼 때 */
      allGift: Trio;
      /** 유상 세율을 채무액만으로 정하자는 주장대로면 줄어드는 금액 */
      debtOnlyGap: number;
      steps: string[];
      notes: string[];
    };

export function calcBurden(q: BurdenInput): BurdenResult {
  const { base } = q;
  if (base.cause !== "gift") return { ok: false, message: "증여를 고른 때만 계산합니다." };
  const gift = calcAcq(base);
  if (!gift.ok) return gift;
  if (!(q.debt > 0)) return { ok: false, message: "넘겨받는 채무액을 넣어 주세요." };
  const allGift = trioOf(gift);
  const steps: string[] = [];
  const notes: string[] = [];
  if (q.family && !q.proven) {
    steps.push("배우자·직계존비속의 부담부증여에서 채무를 갚을 능력이 증명되지 않음 → 채무액도 증여로 봄 (지방세법 제7조⑪·⑫ 단서)");
    return { ok: true, paid: null, free: gift, paidBase: 0, freeBase: base.price, total: allGift, allGift, debtOnlyGap: 0, steps, notes };
  }
  const paidBase = Math.min(q.debt, base.price);
  const freeBase = base.price - paidBase;
  if (q.debt > base.price) notes.push(`채무액은 시가인정액 ${W(base.price)}원까지만 유상으로 봅니다(지방세법 시행령 제14조의4①).`);
  steps.push(`유상 부분 = 채무액 ${W(paidBase)}원, 무상 부분 = ${W(base.price)} − ${W(paidBase)} = ${W(freeBase)}원 (지방세법 제10조의2⑥)`);
  const buy: AcqInput = { ...base, cause: "buy", price: paidBase, sharePct: null, wholePrice: wholeOf(base) };
  const paid = calcAcq(buy);
  if (!paid.ok) return paid;
  let free: OkAcq | null = null;
  if (freeBase > 0) {
    const f = calcAcq({ ...base, price: freeBase, sharePct: null });
    if (!f.ok) return f;
    free = f;
  }
  // 면세점(50만원)은 한 번의 취득으로 보아 전체 가액으로 따진다 → 한쪽만 50만원 이하여도 과세
  if (base.price > 500_000 && (paidBase <= 500_000 || (freeBase > 0 && freeBase <= 500_000))) return { ok: false, message: "유상·무상 부분이 각각 50만원을 넘는 금액이어야 계산합니다." };
  const a = trioOf(paid);
  const b = free ? trioOf(free) : { acq: 0, edu: 0, farm: 0 };
  const total = { acq: a.acq + b.acq, edu: a.edu + b.edu, farm: a.farm + b.farm };
  let debtOnlyGap = 0;
  if (base.kind === "house" && !paid.heavy) {
    const only = calcAcq({ ...buy, wholePrice: undefined });
    if (only.ok) debtOnlyGap = paid.total - only.total;
  }
  return { ok: true, paid, free, paidBase, freeBase, total, allGift, debtOnlyGap, steps, notes };
}

/* ── 추징·추가 납부 ── */
/** 1일 이자율(지방세기본법 시행령 제34조①, 국세기본법 시행령 제27조의4) */
export const DAILY = { num: 22, den: 100_000 };
/** 국세 납부지연가산세를 납부일까지 세기 시작하는 법정납부기한(국세기본법 제47조의4①, 법률 제22143호 부칙 제5조①) */
const FARM_LATE_TO_PAYDATE_FROM = "2027-01-01";

export interface ClawInput {
  acqDate: string;
  /** 추징 사유(relief.def.reasons 의 key). 일시적 2주택은 "temp2" */
  reason: string;
  /** 사유 발생일(late·temp2 는 기한에서 정해져 쓰지 않음) */
  causeDate: string;
  /** 임대 중인 집을 사서 임차인이 남은 기간(1년 이내) 산 경우 임대차 만료일 */
  leaseEnd: string;
  /** 거주·임대·경작 시작일 */
  useDate: string;
  /** 추징분 신고·납부일. 비우면 기한 안에 내는 것으로 */
  payDate: string;
  /** 일부만 해당하면 그 비율(%) */
  partPct: number;
  /** 파산선고·천재지변 등(시행령 제123조의2②) */
  noInterest: boolean;
}
export type ClawResult =
  | { ok: false; message: string }
  | { ok: true; hit: false; why: string }
  | {
      ok: true;
      hit: true;
      why: string;
      causeDate: string;
      due: string;
      /** 본세(취득세·교육세·농특세 증가분). 농특세는 음수면 돌려받을 금액 */
      tax: Trio;
      interest: number;
      interestDays: number;
      /** 기한을 넘겼을 때 */
      noFile: number;
      noFileCutPct: number;
      late: number;
      lateDays: number;
      /** 낼 금액(농특세 환급은 빼지 않음) */
      total: number;
      farmRefund: number;
      steps: string[];
    };

/** 2025년 이전에 감면받은 집(생애최초·출산): 감면받은 금액을 그대로 받아 추징분만 계산 */
export interface PastRelief {
  key: "first" | "birth";
  /** 감면받은 취득세 · 함께 줄어든 지방교육세 */
  acq: number;
  edu: number;
  /** 당초 납부기한(비우면 취득일로 계산) */
  due: string;
}
/** 부칙(법률 제21309호) 제5조②·제6조②: 2026.1.1. 이후 생긴 사유는 새 추징 규정. 취득일부터 3년이라 2023년 취득분부터 닿는다 */
export const PAST_FROM = { first: "2023-01-01", birth: "2024-01-01" } as const;
export const isPast = (key: string, acqDate: string): key is "first" | "birth" => (key === "first" || key === "birth") && !!acqDate && acqDate < "2026-01-01";

/** 감면받은 뒤 추징, 또는 일시적 2주택 처분기한을 넘긴 때의 추가 납부 */
export function calcClaw(base: AcqInput, relief: Extract<ReliefResult, { ok: true }> | null, q: ClawInput, past?: PastRelief): ClawResult {
  if (!q.acqDate) return { ok: false, message: "취득일을 넣어 주세요." };
  if (past && q.acqDate < PAST_FROM[past.key]) return { ok: false, message: `${dot(PAST_FROM[past.key])} 이후 취득한 집부터 계산합니다.` };
  if (past && !(past.acq > 0)) return { ok: false, message: "감면받은 취득세를 넣어 주세요." };
  const def = past ? reliefDef(past.key) : relief?.def;
  let causeDate = q.causeDate;
  let why = "";
  let full: AcqResult | null = null;
  let paid: Trio = { acq: 0, edu: 0, farm: 0 };
  const steps: string[] = [];
  if (def) {
    const reason = def.reasons.find((x) => x.key === q.reason);
    if (!reason) return { ok: false, message: "추징 사유를 골라 주세요." };
    if (reason.type === "never") return { ok: true, hit: false, why: `${reason.label}: 추징하지 않습니다(${reason.law}).` };
    // 임차인이 살고 있던 집: 남은 기간이 1년 이내일 때만 만료일부터 센다
    const leaseOk = (def.key === "first" || def.key === "birth") && q.leaseEnd > q.acqDate && q.leaseEnd <= yearsAfter(q.acqDate, 1);
    const start = reason.start === "use" ? q.useDate : leaseOk ? q.leaseEnd : q.acqDate;
    if (!start) return { ok: false, message: `${reason.startLabel ?? def.useLabel ?? "시작일"}을 넣어 주세요.` };
    if (start < q.acqDate && reason.start === "acq") return { ok: false, message: "날짜 순서를 확인해 주세요." };
    const end = reason.months ? monthsAfter(start, reason.months) : yearsAfter(start, reason.years!);
    if (reason.type === "late") {
      causeDate = addDays(end, 1);
      why = `${dot(end)}까지 하지 않아 ${dot(causeDate)}에 추징 사유가 생깁니다(${reason.law}).`;
    } else {
      if (!causeDate) return { ok: false, message: "추징 사유가 생긴 날을 넣어 주세요." };
      if (past && causeDate < "2026-01-01") return { ok: false, message: "2026년 1월 1일 이후 생긴 추징 사유부터 계산합니다(지특법 부칙 제21309호 제5조②·제6조②)." };
      if (causeDate < q.acqDate) return { ok: false, message: "사유가 생긴 날이 취득일보다 빠릅니다." };
      const hit = reason.inclusive ? causeDate <= end : causeDate < end;
      const base0 = reason.start === "use" ? (reason.startLabel ?? def.useLabel) : leaseOk ? "임대차 만료일" : "취득일";
      if (!hit) return { ok: true, hit: false, why: `${base0} ${dot(start)}부터 ${reason.years}년이 지나 추징하지 않습니다(${reason.law}).` };
      why = `${base0} ${dot(start)}부터 ${reason.years}년(${dot(end)}) 안이라 추징합니다(${reason.law}).`;
    }
    if (relief) full = calcAcq({ ...base, small: base.small || ["unsold", "small40", "rental60", "rental85"].includes(def.key) });
    if (relief) paid = relief.after;
  } else {
    if (!(base.cause === "buy" && base.kind === "house" && base.who === "person" && base.houses === 2 && base.adjusted && base.temp2 && !base.excluded)) return { ok: false, message: "감면을 고르거나 일시적 2주택일 때 계산합니다." };
    const y = temp2Years(base);
    const end = yearsAfter(q.acqDate, y);
    causeDate = addDays(end, 1);
    why = `${dot(end)}까지 종전 주택등을 처분하지 않으면 ${dot(causeDate)}부터 8% 세율 대상입니다(지방세법 제20조②, 시행령 제34조9호).`;
    const now = calcAcq(base);
    if (!now.ok) return now;
    paid = trioOf(now);
    full = calcAcq({ ...base, temp2: false });
  }
  if (full && !full.ok) return full;
  const all: Trio = full?.ok ? trioOf(full) : { acq: past?.acq ?? 0, edu: past?.edu ?? 0, farm: 0 };
  const part = def ? Math.min(100, Math.max(0, q.partPct)) : 100;
  if (!(part > 0)) return { ok: false, message: "추징 비율은 0%보다 크게 넣어 주세요." };
  const bps = Math.round(part * 100);
  const portion = (n: number) => (n < 0 ? -floor10(mulDiv(-n, bps, 10_000)) : floor10(mulDiv(n, bps, 10_000)));
  const tax: Trio = { acq: portion(all.acq - paid.acq), edu: portion(all.edu - paid.edu), farm: portion(all.farm - paid.farm) };
  const tail = part < 100 ? ` × ${part}%` : "";
  if (past) {
    steps.push(`취득세 = 감면받은 ${W(all.acq)}${tail} = ${W(tax.acq)}원 (지특법 ${def?.jo}, 지방세법 제20조③)`);
    steps.push(`지방교육세 = 줄었던 ${W(all.edu)}${tail} = ${W(tax.edu)}원`);
  } else {
    steps.push(`취득세 = 감면·특례 없이 산출한 ${W(all.acq)} − 이미 낸 ${W(paid.acq)}${tail} = ${W(tax.acq)}원 (지방세법 제20조${relief ? "③" : "②"})`);
    steps.push(`지방교육세 = ${W(all.edu)} − ${W(paid.edu)}${tail} = ${W(tax.edu)}원`);
    if (all.farm || paid.farm) steps.push(`농어촌특별세 = ${W(all.farm)} − ${W(paid.farm)}${tail} = ${W(tax.farm)}원${tax.farm < 0 ? " → 돌려받을 금액" : ""}`);
  }

  let interest = 0;
  let interestDays = 0;
  if (def && !q.noInterest) {
    const first = past?.due || filingDue(q.acqDate, past ? "buy" : base.cause);
    interestDays = Math.max(0, daysBetween(first, causeDate));
    interest = floor10(mulDiv(tax.acq, interestDays * DAILY.num, DAILY.den));
    steps.push(`이자상당액 = 취득세 ${W(tax.acq)} × ${W(interestDays)}일(${dot(addDays(first, 1))} ~ ${dot(causeDate)}) × 10만분의 22 = ${W(interest)}원 (지특법 제178조②, 시행령 제123조의2)`);
  } else if (def) steps.push("이자상당액 = 0원, 파산선고·천재지변 등 부득이한 사유 (지특법 시행령 제123조의2②)");
  else steps.push("이자상당액 = 0원, 일시적 2주택 추가 납부에는 이자상당액 규정이 없음");

  const due = shiftDeadline(addDays(causeDate, 60)).date;
  let noFile = 0;
  let noFileCutPct = 0;
  let late = 0;
  let lateDays = 0;
  if (q.payDate && q.payDate < causeDate) return { ok: false, message: "추징분 납부일이 사유 발생일보다 빠릅니다." };
  if (q.payDate && q.payDate > due) {
    noFileCutPct = q.payDate <= monthsAfter(due, 1) ? 50 : q.payDate <= monthsAfter(due, 3) ? 30 : q.payDate <= monthsAfter(due, 6) ? 20 : 0;
    noFile = floor10(mulDiv(tax.acq, 20 * (100 - noFileCutPct), 10_000));
    lateDays = daysBetween(due, q.payDate);
    const lateOf = (n: number, days: number) => (n > 0 ? floor10(Math.min(mulDiv(n, days * DAILY.num, DAILY.den), mulDiv(n, 75, 100))) : 0);
    const l1 = lateOf(tax.acq + interest, lateDays);
    const l2 = lateOf(tax.edu, lateDays);
    // 농특세(국세)는 법정납부기한이 2027.1.1. 이후면 납부일까지, 그 전이면 납부일 전날까지 센다. 75% 한도 규정은 지방세에만 있다
    const farmDays = due >= FARM_LATE_TO_PAYDATE_FROM ? lateDays : lateDays - 1;
    const l3 = tax.farm > 0 ? floor10(mulDiv(tax.farm, farmDays * DAILY.num, DAILY.den)) : 0;
    late = l1 + l2 + l3;
    steps.push(`무신고가산세 = 취득세 ${W(tax.acq)} × 20%${noFileCutPct ? ` × (100% − ${noFileCutPct}%)` : ""} = ${W(noFile)}원 (지방세기본법 제53조①${noFileCutPct ? ", 제57조②2호" : ""})`);
    steps.push(`납부지연가산세 = 취득세(이자 포함) ${W(l1)} + 지방교육세 ${W(l2)}${l3 ? ` + 농특세 ${W(l3)}${farmDays === lateDays ? "" : `(납부일 전날까지 ${W(farmDays)}일)`}` : ""} = ${W(late)}원, 기한 다음 날부터 ${W(lateDays)}일 × 10만분의 22 (지방세기본법 제55조①1호${l3 ? ", 농특세는 국세기본법 제47조의4①1호" : ""})`);
  }
  const farmRefund = tax.farm < 0 ? -tax.farm : 0;
  const total = tax.acq + tax.edu + Math.max(0, tax.farm) + interest + noFile + late;
  return { ok: true, hit: true, why, causeDate, due, tax, interest, interestDays, noFile, noFileCutPct, late, lateDays, total, farmRefund, steps };
}
