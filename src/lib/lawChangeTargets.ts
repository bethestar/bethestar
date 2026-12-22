// 연도별 세법 개정(/tax/changes)이 지켜보는 법령. 서버·브라우저 공통(브라우저는 법령ID 목록만 쓴다).
// 법령ID는 src/lib/lawGoKr.ts TAX_LAW_IDS·src/lib/otherLawIds.ts 와 같은 값이다.
// 「빈집 및 소규모주택 정비에 관한 특례법」은 메뉴에 없어 2026-12-18 korean-law 법령검색으로 확인한 ID를 넣었다
// (법 012805·시행령 013079·시행규칙 013080, 2027-09-09 시행 타법개정으로 「소규모주택정비에 관한 특례법」으로 제명 변경 예정).

export type ChangeGroup = "tax" | "realty";
export type ChangeLevel = "law" | "decree" | "rule";

export interface ChangeLaw {
  key: string;
  group: ChangeGroup;
  name: string;
  ids: Record<ChangeLevel, string>;
}

export const CHANGE_GROUPS: { id: ChangeGroup; label: string }[] = [
  { id: "tax", label: "세법" },
  { id: "realty", label: "부동산 법령" },
];

export const CHANGE_LAWS: ChangeLaw[] = [
  { key: "income-tax", group: "tax", name: "소득세법", ids: { law: "001565", decree: "003956", rule: "007507" } },
  { key: "corporate-tax", group: "tax", name: "법인세법", ids: { law: "001563", decree: "003608", rule: "007229" } },
  { key: "vat", group: "tax", name: "부가가치세법", ids: { law: "001571", decree: "003666", rule: "007289" } },
  { key: "inheritance-gift-tax", group: "tax", name: "상속세 및 증여세법", ids: { law: "001561", decree: "003814", rule: "007388" } },
  { key: "comprehensive-real-estate-tax", group: "tax", name: "종합부동산세법", ids: { law: "009873", decree: "009968", rule: "009967" } },
  { key: "national-tax-basic", group: "tax", name: "국세기본법", ids: { law: "001586", decree: "002884", rule: "006741" } },
  { key: "tax-incentive", group: "tax", name: "조세특례제한법", ids: { law: "001584", decree: "004920", rule: "008218" } },
  { key: "local-tax", group: "tax", name: "지방세법", ids: { law: "001649", decree: "005077", rule: "008334" } },
  { key: "local-tax-basic", group: "tax", name: "지방세기본법", ids: { law: "011177", decree: "011277", rule: "011312" } },
  { key: "local-tax-incentive", group: "tax", name: "지방세특례제한법", ids: { law: "011178", decree: "011278", rule: "011311" } },
  { key: "real-estate-price-disclosure", group: "realty", name: "부동산 가격공시에 관한 법률", ids: { law: "001827", decree: "005036", rule: "008306" } },
  { key: "housing", group: "realty", name: "주택법", ids: { law: "001809", decree: "004949", rule: "008242" } },
  { key: "rental-business", group: "realty", name: "민간임대주택에 관한 특별법", ids: { law: "000243", decree: "004552", rule: "007899" } },
  { key: "real-estate-transaction-report", group: "realty", name: "부동산 거래신고 등에 관한 법률", ids: { law: "012480", decree: "012790", rule: "012794" } },
  { key: "national-land-planning", group: "realty", name: "국토의 계획 및 이용에 관한 법률", ids: { law: "009294", decree: "009419", rule: "009469" } },
  { key: "urban-renewal", group: "realty", name: "도시 및 주거환경정비법", ids: { law: "009410", decree: "009521", rule: "009524" } },
  { key: "small-housing-renewal", group: "realty", name: "빈집 및 소규모주택 정비에 관한 특례법", ids: { law: "012805", decree: "013079", rule: "013080" } },
  { key: "building", group: "realty", name: "건축법", ids: { law: "001823", decree: "002118", rule: "006191" } },
];

export const LEVEL_SUFFIX: Record<ChangeLevel, string> = { law: "", decree: " 시행령", rule: " 시행규칙" };

/** 지켜보는 법령ID 전부 (법령 화면의 "시행예정" 칩이 이 법령에서만 조회한다). */
export const TRACKED_LAW_IDS: ReadonlySet<string> = new Set(CHANGE_LAWS.flatMap((l) => Object.values(l.ids)));

/** 화면에 쓰는 자료 모양 (API 응답). */
export interface ChangeArticleMeta {
  anchor: string; // a89, a89-2
  label: string; // 제89조의2
  title: string;
  /** mod: 바뀜, add: 새로 생김, del: 삭제 */
  kind: "mod" | "add" | "del";
}

export interface ChangePromulgation {
  mst: string;
  promulgatedAt: string; // YYYYMMDD
  no: string; // 공포번호
  type: string; // 일부개정·타법개정…
}

export interface ChangeDoc {
  lawId: string;
  level: ChangeLevel;
  /** 시행일 기준 법령명 (제명이 바뀌면 새 이름) */
  name: string;
  /** 제명이 바뀌는 개정이면 지금 이름 */
  formerName?: string;
  href: string; // 사이트 안 본문 주소 (없으면 국가법령정보센터)
  promulgations: ChangePromulgation[];
  articles: ChangeArticleMeta[];
  /** 이 판 비교를 아직 만들지 못함(처음 조회 중) */
  pending?: boolean;
}

export interface ChangeDate {
  date: string; // YYYYMMDD 시행일
  docs: ChangeDoc[];
}

export interface ChangeIndex {
  group: ChangeGroup;
  today: string; // YYYYMMDD (한국 날짜)
  dates: ChangeDate[];
  /** 공포된 시행예정 개정이 없는 법 (법·시행령·시행규칙 모두 없음) */
  quiet: string[];
  pending: boolean;
}

export interface ChangeDetail {
  name: string;
  label: string;
  title: string;
  /** 개정 전 조문 제목 (바뀌었으면 화면에 표시) */
  beforeTitle: string;
  date: string;
  kind: ChangeArticleMeta["kind"];
  lines: import("./textDiff").DiffLine[];
  promulgations: ChangePromulgation[];
  /** 근거 부칙 (공포본별) */
  addenda: { no: string; date: string; lines: string[] }[];
  href: string;
}

/** "20270101" → "2027. 1. 1." */
export function dotDate(ymd: string): string {
  return /^\d{8}$/.test(ymd) ? `${+ymd.slice(0, 4)}. ${+ymd.slice(4, 6)}. ${+ymd.slice(6)}.` : ymd;
}
/** 한국 날짜 YYYYMMDD (브라우저에서도 쓴다: 목록·칩 응답은 CDN 에 며칠 남을 수 있어 시행 전·후는 보는 날 기준으로 가른다). */
export function koreaToday(now = Date.now()): string {
  return new Date(now + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, "");
}
/** 응답에 실린 날짜와 브라우저 날짜 중 늦은 날 (CDN 에 남은 옛 응답이어도 시행된 개정을 "시행예정"으로 보이지 않게). */
export function viewDay(served?: string): string {
  const mine = koreaToday();
  return served && served > mine ? served : mine;
}
/** "20270101" → "2027.1.1" (칩용 짧은 표기) */
export function shortDate(ymd: string): string {
  return /^\d{8}$/.test(ymd) ? `${+ymd.slice(0, 4)}.${+ymd.slice(4, 6)}.${+ymd.slice(6)}` : ymd;
}

/** 연도별 개정을 모으기 시작하는 날. 이날 이후 시행분은 시행된 뒤에도 목록에 남는다 (2026-12-22 사용자 결정: 2026은 넣지 않음). */
export const FIRST_DAY = "20270101";

/** YYYYMMDD 에 days 일을 더한 날. */
export function shiftDay(ymd: string, days: number): string {
  const d = new Date(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

/** 견주는 창의 첫날: 2027-01-01, 다만 내일이 더 이르면 내일 (아직 시행 전인 2026년분은 시행 전까지 보이게). */
export function windowStart(today: string): string {
  const tomorrow = shiftDay(today, 1);
  return tomorrow < FIRST_DAY ? tomorrow : FIRST_DAY;
}

/** 칩 날짜 고르기: 시행 전 날짜가 있으면 그중 가장 이른 날, 모두 지났으면 가장 늦은 날. */
export function pickChipDate(cur: string | undefined, next: string, today: string): string {
  if (!cur) return next;
  const curUp = cur > today;
  const nextUp = next > today;
  if (curUp !== nextUp) return curUp ? cur : next;
  return curUp ? (next < cur ? next : cur) : next > cur ? next : cur;
}
