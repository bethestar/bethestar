/**
 * 외화 원화 환산 — 용도별 기준일과 근거, 환산 계산(브라우저·서버 공용).
 *
 * 환율: 수출입은행 환율 API의 KFTC_DEAL_BAS_R(서울외국환중개 매매기준율).
 *   세법의 "기준환율 또는 재정환율"이 외국환거래규정 제1-2조 7호의 매매기준율·재정된 매매기준율을 말한다는 것은
 *   국세청 집행기준(국제조세 92-130-3)의 용어 풀이를 따른다.
 * 공휴일: 직전일 환율(소득세법 기본통칙 39-97…1, 법인세법 기본통칙 42-76…2). 두 통칙은 외화자산·부채의 발생일에 관한 것이라
 *   다른 세목에도 같은 방법을 쓰는 것은 해석이다(화면에 적는다).
 * 조문은 2026-12-23 국가법령정보센터 현행본(korean-law 도구)으로 확인했다.
 * 해외주식: 국세청 해석 국제세원-229(2010.5.10.)를 따른다. 해석 당시 해외주식은 소득세법 제118조의2 3호(국외자산)였고 2019.12.31. 삭제돼
 *   지금은 제94조①3호다목의 양도소득이다. 시행령 제178조의5를 준용한다는 조문은 찾지 못해, 화면에 이 해석을 적용 기준으로 밝힌다.
 * 관세 과세가격은 관세청 과세환율을 쓰므로 이 도구의 범위가 아니다.
 */

export type FxUseId = "vat" | "overseas" | "stock" | "wage" | "ftc-income" | "ftc-corp" | "corp-fx" | "inherit" | "account" | "etc";

export interface FxUse {
  id: FxUseId;
  label: string;
  /** 날짜 칸 이름 */
  dateLabel: string;
  /** 날짜 칸 도움말 */
  dateHint: string;
  /** 결과 아래에 보일 주의 */
  note?: string;
  basis: { text: string; href: string }[];
}

const income = (sec: string, a: string) => `/tax/income-tax/${sec}#${a}`;
const corp = (sec: string, a: string) => `/tax/corporate-tax/${sec}#${a}`;

export const FX_USES: FxUse[] = [
  {
    id: "vat",
    label: "부가가치세 공급가액",
    dateLabel: "공급시기",
    dateHint: "대금을 받은 날이 아니라 공급시기예요",
    note: "공급시기 전에 받아 원화로 바꿨다면 환율로 계산하지 않고 실제 바꾼 금액이 공급가액이에요(시행령 제59조 1호).",
    basis: [
      { text: "외화로 받은 대가의 환산 — 부가가치세법 시행령 제59조", href: "/tax/vat/enforcement-decree#a59" },
      { text: "공급가액 — 부가가치세법 제29조③1호 단서", href: "/tax/vat/law#a29" },
    ],
  },
  {
    id: "overseas",
    label: "국외자산(부동산 등) 양도",
    dateLabel: "받은 날·지출한 날",
    dateHint: "양도가액은 받은 날, 취득가액·경비는 지출한 날",
    note: "양도가액과 취득가액·필요경비를 각각 그날 환율로 환산해요. 장기할부는 양도일·취득일을 받은 날·지출한 날로 봐요(시행령 제178조의5②).",
    basis: [
      { text: "국외자산 양도차익의 외화환산 — 소득세법 시행령 제178조의5", href: income("enforcement-decree", "a178-5") },
      { text: "위임 규정 — 소득세법 제118조의4②", href: income("law", "a118-4") },
    ],
  },
  {
    id: "stock",
    label: "해외주식 양도",
    dateLabel: "결제대금 입금일·출금일",
    dateHint: "체결일이 아니라 계좌에서 돈이 나가고 들어온 날",
    note: "계좌 입출금일 환율, 2010년 국세청 해석(국제세원-229) 기준이에요. 취득가액은 매수대금이 나간 날, 양도가액은 매도대금이 들어온 날 환율로 각각 환산해요.",
    basis: [
      { text: "해외주식 양도차익의 환율 — 국세청 국제세원-229(2010.5.10.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000143498" },
      { text: "해외주식의 양도소득 — 소득세법 제94조①3호다목", href: income("law", "a94") },
      { text: "해석이 근거로 든 외화환산 규정 — 소득세법 시행령 제178조의5", href: income("enforcement-decree", "a178-5") },
    ],
  },
  {
    id: "wage",
    label: "외화로 받은 급여",
    dateLabel: "급여를 받은 날",
    dateHint: "정기급여일보다 늦게 받았으면 정기급여일",
    basis: [{ text: "외화 급여의 원화환산기준 — 소득세법 시행규칙 제16조①", href: income("enforcement-rules", "a16") }],
  },
  {
    id: "ftc-income",
    label: "외국납부세액(소득세)",
    dateLabel: "외국세액을 납부한 날",
    dateHint: "외국에 세금을 낸 날",
    basis: [{ text: "외국납부세액의 원화환산 — 소득세법 시행규칙 제60조②", href: income("enforcement-rules", "a60") }],
  },
  {
    id: "ftc-corp",
    label: "외국납부세액(법인세)",
    dateLabel: "외국세액을 납부한 날",
    dateHint: "아직 안 냈으면 사업연도 종료일",
    note: "사업연도 중 확정됐지만 미납한 세액은 종료일 환율로 환산해요. 종료일 뒤에 확정돼 나눠 내는 세액은 확정일 이후 처음 납부하는 날의 환율로 할 수 있어요(시행규칙 제48조②).",
    basis: [{ text: "외국납부세액 공제시의 환율적용 — 법인세법 시행규칙 제48조", href: corp("enforcement-rules", "a48") }],
  },
  {
    id: "corp-fx",
    label: "법인 외화자산·부채 평가",
    dateLabel: "평가 기준일",
    dateHint: "신고한 방법에 따라 사업연도 종료일 또는 취득·발생일",
    note: "사업연도 종료일 환율은 그 평가방법을 신고한 법인이 써요. 신고 전에는 취득일·발생일 환율이에요(시행령 제76조②). 금융회사는 제76조①에 따라요.",
    basis: [
      { text: "외화자산 및 부채의 평가 — 법인세법 시행령 제76조", href: corp("enforcement-decree", "a76") },
      { text: "평가기준이 되는 매매기준율 — 법인세법 시행규칙 제39조의2", href: corp("enforcement-rules", "a39-2") },
    ],
  },
  {
    id: "inherit",
    label: "상속·증여 재산 평가",
    dateLabel: "평가기준일",
    dateHint: "상속개시일 또는 증여일",
    basis: [{ text: "외화자산 및 부채의 평가 — 상속세 및 증여세법 시행령 제58조의4", href: "/tax/inheritance-gift-tax/enforcement-decree#a58-4" }],
  },
  {
    id: "account",
    label: "해외금융계좌 신고 잔액",
    dateLabel: "매월 말일",
    dateHint: "잔액을 계산할 달의 말일",
    note: "계좌마다 매월 말일 잔액을 그날 환율로 환산해 더해요. 달마다 환산하려면 PC의 여러 건 탭이 편해요.",
    basis: [{ text: "해외금융계좌 잔액 산출방법 — 국제조세조정에 관한 법률 시행령 제93조①", href: "/tax/international-tax/enforcement-decree#a93" }],
  },
  {
    id: "etc",
    label: "그 밖의 환산",
    dateLabel: "환율 기준일",
    dateHint: "환산할 날. 이 날의 기준환율·재정환율로 계산해요",
    basis: [],
  },
];

export const fxUse = (id: string): FxUse => FX_USES.find((u) => u.id === id) ?? FX_USES[0];

/** 모든 용도에 함께 붙는 근거 */
export const FX_COMMON_BASIS = [
  { text: "기준환율·재정환율 — 외국환거래법 제5조①", href: "/other-laws/finance-forex-law/foreign-exchange#a5" },
  { text: "공휴일이면 직전일 환율 — 소득세법 기본통칙 39-97…1", href: income("general-rules", "r39-97-1") },
  { text: "공휴일이면 직전일 환율 — 법인세법 기본통칙 42-76…2", href: corp("general-rules", "r42-76-2") },
  { text: "매매기준율·재정된 매매기준율의 뜻 — 국제조세 집행기준 92-130-3", href: "/tax/international-tax/execution-standards#e92-130-3" },
];

/* ── 통화 ─────────────────────────────────────────── */

/** 자주 쓰는 순서. 수출입은행 응답의 CUR_UNIT 에서 (100)을 뗀 코드 */
export const CURRENCIES: { code: string; name: string }[] = [
  { code: "USD", name: "미국 달러" },
  { code: "EUR", name: "유로" },
  { code: "JPY", name: "일본 엔" },
  { code: "CNH", name: "중국 위안" },
  { code: "GBP", name: "영국 파운드" },
  { code: "HKD", name: "홍콩 달러" },
  { code: "SGD", name: "싱가포르 달러" },
  { code: "AUD", name: "호주 달러" },
  { code: "CAD", name: "캐나다 달러" },
  { code: "CHF", name: "스위스 프랑" },
  { code: "NZD", name: "뉴질랜드 달러" },
  { code: "THB", name: "태국 바트" },
  { code: "IDR", name: "인도네시아 루피아" },
  { code: "MYR", name: "말레이시아 링깃" },
  { code: "SEK", name: "스웨덴 크로나" },
  { code: "NOK", name: "노르웨이 크로네" },
  { code: "DKK", name: "덴마크 크로네" },
  { code: "AED", name: "아랍에미리트 디르함" },
  { code: "SAR", name: "사우디 리얄" },
  { code: "KWD", name: "쿠웨이트 디나르" },
  { code: "BHD", name: "바레인 디나르" },
  { code: "BND", name: "브루나이 달러" },
  // 아래는 수출입은행 API가 주지 않아 한국은행 ECOS에서 받는 통화(ECOS_ITEMS, 2015년부터)
  { code: "TWD", name: "대만 달러" },
  { code: "VND", name: "베트남 동" },
  { code: "PHP", name: "필리핀 페소" },
  { code: "INR", name: "인도 루피" },
];
/** 100단위로 고시하는 통화 */
const PER_100 = new Set(["JPY", "IDR", "VND"]);
export const defaultUnit = (cur: string) => (PER_100.has(cur) ? 100 : 1);
const CODES = new Set(CURRENCIES.map((c) => c.code));
const ALIAS: Record<string, string> = { CNY: "CNH", RMB: "CNH", 달러: "USD", 미국달러: "USD", 유로: "EUR", 엔: "JPY", 엔화: "JPY", 위안: "CNH", 위안화: "CNH", 파운드: "GBP" };

/** "usd", "JPY(100)", "CNY", "달러" → 이 도구의 통화 코드. 모르면 null */
export function currencyCode(raw: string): string | null {
  const s = raw.trim().replace(/\(100\)/, "").replace(/\s+/g, "").toUpperCase();
  const c = ALIAS[s] ?? s;
  return CODES.has(c) ? c : null;
}

/* ── 환율 응답 ─────────────────────────────────────── */

/** rate 는 unit 단위당 원화(문자열, 쉼표 없음). 예: JPY → { rate: "912.35", unit: 100 } */
export interface FxRate {
  rate: string;
  unit: number;
  /** 한국은행 ECOS에서 받은 값. 없으면 수출입은행 API */
  src?: "bok";
}
export type FxRates = Record<string, FxRate>;

/** 통화의 고시 환율. 위안은 2016년부터 CNH로 고시하고 그 전 자료에는 CNY로 들어 있다(서울외국환중개 안내) */
export const rateOf = (rates: FxRates, cur: string): FxRate | undefined => rates[cur] ?? (cur === "CNH" ? rates.CNY : undefined);

/** 수출입은행 응답 → 통화별 서울외국환중개 매매기준율. 값이 없으면 null(비영업일·고시 전). */
export function parseEximRows(rows: unknown): FxRates | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const out: FxRates = {};
  for (const r of rows as Record<string, unknown>[]) {
    // 명세는 대문자, 실제 응답은 소문자 이름이라 둘 다 받는다
    const get = (k: string) => String(r?.[k] ?? r?.[k.toUpperCase()] ?? "").trim();
    const m = get("cur_unit").match(/^([A-Z]{3})(?:\((\d+)\))?$/);
    const rate = get("kftc_deal_bas_r").replace(/,/g, "");
    if (!m || m[1] === "KRW" || !/^\d+(\.\d+)?$/.test(rate) || Number(rate) <= 0) continue;
    out[m[1]] = { rate, unit: m[2] ? Number(m[2]) : 1 };
  }
  return Object.keys(out).length ? out : null;
}

/** 한국은행 ECOS 통계표 731Y001(주요국 통화의 대원화환율, 작성기관 서울외국환중개)의 항목. 자료는 2015-01-02부터 있다 */
const ECOS_ITEMS: Record<string, { cur: string; unit: number }> = {
  "0000031": { cur: "TWD", unit: 1 },
  "0000034": { cur: "PHP", unit: 1 },
  "0000035": { cur: "VND", unit: 100 },
  "0000037": { cur: "INR", unit: 1 },
};
export const ECOS_FROM = "2015-01-02";

/** ECOS StatisticSearch 응답 → 수출입은행 API에 없는 통화. 그날 자료가 없으면 null, 읽을 수 없는 응답이면 undefined */
export function parseEcos(json: unknown, date: string): FxRates | null | undefined {
  const o = json as { RESULT?: { CODE?: string }; StatisticSearch?: { row?: Record<string, unknown>[] } } | null;
  if (o?.RESULT?.CODE === "INFO-200") return null;
  const rows = o?.StatisticSearch?.row;
  if (!Array.isArray(rows)) return undefined;
  const out: FxRates = {};
  for (const r of rows) {
    const item = ECOS_ITEMS[String(r.ITEM_CODE1)];
    const rate = String(r.DATA_VALUE ?? "").replace(/,/g, "").trim();
    if (!item || String(r.TIME) !== date.replaceAll("-", "") || !/^\d+(\.\d+)?$/.test(rate) || Number(rate) <= 0) continue;
    out[item.cur] = { rate, unit: item.unit, src: "bok" };
  }
  return Object.keys(out).length ? out : null;
}

/** GET /api/fx?date= 의 응답 */
export type FxResponse =
  | { ok: true; date: string; applied: string; rates: FxRates; gap?: boolean; partial?: boolean }
  | { ok: false; date: string; code: FxErrorCode; message: string };
export type FxErrorCode = "date" | "future" | "pending" | "none" | "quota" | "key" | "unavailable";

/* ── 날짜 ─────────────────────────────────────────── */

export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
export const isWeekend = (iso: string) => weekday(iso) === 0 || weekday(iso) === 6;
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}.${m}.${d}(${DOW[weekday(iso)]})`;
};

/** "2026-12-19", "2026.12.19", "2026. 12. 19.", "20261219", "2026년 12월 19일" → ISO. 아니면 null */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  const m = s.match(/^(\d{4})(\d{2})(\d{2})$/) ?? s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?$/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return isIsoDate(iso) ? iso : null;
}

/* ── 환산 ─────────────────────────────────────────── */

const DEC = /^\d{1,12}(\.\d{1,6})?$/;
export const cleanNum = (s: string) => s.replace(/[,\s]/g, "");
/** 쓸 수 있는 양수인가 */
export const isAmount = (s: string) => DEC.test(cleanNum(s)) && Number(cleanNum(s)) > 0;

/** 외화금액 × 환율 ÷ 고시단위, 원 미만 버림. 소수 오차가 없게 정수로 계산한다. 넣은 값이 잘못되면 null */
export function toKrw(amount: string, rate: string, unit: number): bigint | null {
  if (!isAmount(amount) || !isAmount(rate) || !Number.isInteger(unit) || unit < 1) return null;
  const split = (s: string) => {
    const [i, d = ""] = cleanNum(s).split(".");
    return { n: BigInt(i + d), d: d.length };
  };
  const a = split(amount);
  const r = split(rate);
  return (a.n * r.n) / (BigInt(unit) * BigInt("1" + "0".repeat(a.d + r.d)));
}

/** 1234567.5 → "1,234,567.5" (입력 중인 소수점도 그대로 둔다) */
export function commaNum(raw: string): string {
  const s = cleanNum(raw);
  if (!s) return "";
  const [i, d] = s.split(".");
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (d === undefined ? "" : `.${d}`);
}
/** 입력칸에서 숫자와 소수점 하나만 남긴다(정수 12자리·소수 maxDec자리) */
export function typeNum(raw: string, maxDec: number): string {
  const s = raw.replace(/[^\d.]/g, "");
  const dot = s.indexOf(".");
  if (dot < 0) return s.replace(/^0+(?=\d)/, "").slice(0, 12);
  return `${s.slice(0, dot).replace(/^0+(?=\d)/, "").slice(0, 12) || "0"}.${s.slice(dot + 1).replace(/\./g, "").slice(0, maxDec)}`;
}

/* ── 여러 건 ───────────────────────────────────────── */

export interface FxRow {
  id: number;
  memo: string;
  date: string;
  cur: string;
  amount: string;
  /** 직접 고친 환율(고시단위당). 비우면 고시 환율 */
  manual: string;
}
export const MAX_ROWS = 300;

/** 엑셀에서 복사한 줄(탭 구분: 날짜·통화·금액·메모). 제목 줄은 건너뛰고, 못 읽은 줄 번호를 돌려준다. */
export function parsePaste(text: string): { rows: Omit<FxRow, "id">[]; bad: number[] } {
  const rows: Omit<FxRow, "id">[] = [];
  const bad: number[] = [];
  text
    .replace(/\r/g, "")
    .split("\n")
    .forEach((line, i) => {
      if (!line.trim()) return;
      const c = line.split("\t").map((x) => x.trim());
      const date = parseDate(c[0] ?? "");
      const cur = currencyCode(c[1] ?? "");
      const amount = cleanNum(c[2] ?? "");
      if (date && cur && isAmount(amount)) rows.push({ memo: c[3] ?? "", date, cur, amount, manual: "" });
      else if (!(rows.length === 0 && bad.length === 0 && !/\d/.test(line))) bad.push(i + 1);
    });
  return { rows, bad };
}

/** 서식 파일에서 읽은 칸 값 → 붙여넣기와 같은 글자. 날짜 칸은 엑셀이 UTC 자정으로 준다 */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return "";
    // 날짜 칸에 20261221처럼 숫자만 치면 엑셀은 1900년부터 센 날수로 읽는다. 넣은 숫자로 되돌린다
    if (v.getUTCFullYear() > 9999) return String(Math.round(v.getTime() / 86_400_000) + 25569);
    return v.toISOString().slice(0, 10);
  }
  // 수식 계산에서 생긴 0.30000000000000004 같은 꼬리를 없앤다
  if (typeof v === "number") return Number.isFinite(v) ? String(Number(v.toFixed(6))) : "";
  if (typeof v === "object") {
    const o = v as { result?: unknown; richText?: { text: string }[]; text?: unknown };
    if (o.richText) return o.richText.map((t) => t.text).join("");
    return cellText(o.result ?? o.text);
  }
  return String(v).replace(/[\t\r\n]+/g, " ").trim();
}
