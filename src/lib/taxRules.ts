import "server-only";

// 기본통칙·세법집행기준·지방세 운영예규 데이터
// 원자료: scripts/fetch-nts-rules.mjs (국세청 국세법령정보시스템, 국가법령정보센터 행정규칙) → data/nts
// 변환:   scripts/build-nts-rules.mjs → src/data/tax-rules/<메뉴 id>.json (통칙·운영예규), src/data/exec-standards/<메뉴 id>.json (집행기준)

export interface TaxRuleHeading {
  kind: "heading";
  level: number; // 0 편, 1 장, 2 절, 3 관
  text: string;
}

export interface TaxRule {
  kind: "rule";
  no: string; // 통칙 2-0…1, 집행기준 1의2-2-1, 운영예규 법2…시행령2-1
  anchor: string; // r2-0-1 (통칙·운영예규), e1_2-2-1 (집행기준)
  lawArticle: string; // 2, 2의2 (관련 법 조문)
  lawAnchor: string; // 법 조문 앵커 a2, a2-2
  decreeArticle?: string; // 관련 시행령 조문 (번호에 시행령 조문이 있을 때)
  decreeAnchor?: string;
  /** 통칙 번호의 법 조문이 개정으로 옮겨져 현행 조문과 다를 수 있음 (이유). 있으면 조문 연결을 하지 않는다. scripts/lib/staleLinks.mjs */
  lawStale?: string;
  /** 같은 뜻, 시행령 조문 */
  decreeStale?: string;
  ruleArticle?: string; // 운영예규 번호에 시행규칙 조문이 있을 때
  title: string;
  paragraphs: RuleParagraph[];
  deleted: boolean;
}

/** 표·사례 상자 한 줄: 글자 묶음과 본문 폭 대비 x 위치(%) — 집행기준 PDF 의 칸 배치를 그대로 옮긴 것 */
/** 상자 한 줄의 글자 조각: x 는 본문 폭 %, f 는 원문 글자 크기(pt, 상자 기본 크기와 다를 때만) */
export type RuleBoxLine = { x: number; s: string; f?: number; w?: number }[];

/** 문단: 글, 소제목("사례" 등), 표·사례 상자, 칸 표(사무처리규정 원문의 표) */
/**
 * 집행기준 표 칸: p 는 칸 안 문단. 문단 글의 "{^1)^}" 은 위첨자(주석 번호), "\n" 은 원문 줄바꿈, 맨 앞 "{>1}" 은 들여쓰기 단계.
 * cs·rs 는 합친 칸 수(colSpan·rowSpan), h 는 머리 칸. 합친 칸은 왼쪽 위 줄에만 있다.
 */
export interface RuleGridCell {
  /** 문단 글, 또는 칸 안에 든 작은 표 */
  p: (string | { grid: RuleGrid } | RuleDrawnBox)[];
  cs?: number;
  rs?: number;
  h?: 1;
}

/** 집행기준 PDF 의 표 — 테두리 선으로 칸을 나눈 것 (scripts/lib/execTable.mjs). cols 는 칸 폭(%) */
export interface RuleGrid {
  cols: number[];
  rows: RuleGridCell[][];
  /** 원문에서 본문보다 좁게 들여 쓴 표: 폭·왼쪽 들여쓰기(본문 폭 %) */
  w?: number;
  x?: number;
}

/**
 * 선을 그리는 상자(분수·시간 흐름 그림 등): 줄마다 세로 위치 ys(pt), 선 rules [x0 %, y0 pt, x1 %, y1 pt], 본문 글자 크기 fs(pt),
 * 폭 w(pt, 없으면 본문 폭). 표 칸 안의 분수도 같은 모양으로 넣는다.
 */
/** frames: 둥근 모서리 네모·타원 테두리, marks: 화살촉 같은 작은 채운 도형 꼭짓점 [x %, y pt, …] */
export type RuleDrawnBox = { box: RuleBoxLine[]; ys: number[]; rules: RuleLine[]; fills?: RuleRect[]; frames?: RuleRect[]; marks?: number[][]; polys?: RulePoly[]; br?: RuleBracket[]; fs?: number; w?: number };
/** 여러 줄에 걸친 큰 괄호 [모양, x0 %, x1 %, 위 y pt, 아래 y pt] */
export type RuleBracket = ["[" | "]" | "(" | ")", number, number, number, number];
/** 선 [x0 %, y0 pt, x1 %, y1 pt, 점선이면 1] */
export type RuleLine = [number, number, number, number] | [number, number, number, number, number];
/** 색 채운 네모 [x0 %, y0 pt, x1 %, y1 pt] */
export type RuleRect = [number, number, number, number] | [number, number, number, number, string];
/** 네모가 아닌 채운 도형(둥근 칸, 꺾인 화살표 줄): 색, 꼭짓점 [x %, y pt, …] */
export type RulePoly = { c: string; p: number[] };

export type RuleParagraph = string | { sub: string } | { box: RuleBoxLine[]; ys?: number[]; rules?: RuleLine[]; fills?: RuleRect[]; frames?: RuleRect[]; marks?: number[][]; polys?: RulePoly[]; br?: RuleBracket[]; fs?: number; plain?: 1 } | { table: string[][] } | { grid: RuleGrid };

/** bsc 통칙, exe 집행기준, local 지방세 운영예규, office 국세청 사무처리규정(훈령) */
export type RuleKind = "bsc" | "exe" | "local" | "office";

export interface TaxRuleDoc {
  id: string;
  kind?: RuleKind; // 없으면 bsc
  lawName: string;
  title: string; // 법인세법 2024년 기본통칙
  year: number;
  /** 원문 위치 설명 */
  source: string;
  /** 원문 주소 (국세법령정보시스템·국가법령정보센터) */
  sourceUrl?: string;
  /** 원자료를 받은 날 (YYYY-MM-DD) */
  fetchedAt?: string;
  ruleCount: number;
  items: (TaxRuleHeading | TaxRule)[];
}

/** 메뉴 법령 id → 통칙(지방세는 운영예규) 데이터. scripts/build-nts-rules.mjs 가 만든 파일을 여기에 등록한다. */
const RULE_LOADERS: Record<string, () => Promise<unknown>> = {
  "corporate-tax": () => import("@/data/tax-rules/corporate-tax.json"),
  "income-tax": () => import("@/data/tax-rules/income-tax.json"),
  "individual-consumption-tax": () => import("@/data/tax-rules/individual-consumption-tax.json"),
  "inheritance-gift-tax": () => import("@/data/tax-rules/inheritance-gift-tax.json"),
  "international-tax": () => import("@/data/tax-rules/international-tax.json"),
  "liquor-tax": () => import("@/data/tax-rules/liquor-tax.json"),
  "local-tax": () => import("@/data/tax-rules/local-tax.json"),
  "local-tax-basic": () => import("@/data/tax-rules/local-tax-basic.json"),
  "local-tax-collection": () => import("@/data/tax-rules/local-tax-collection.json"),
  "local-tax-incentive": () => import("@/data/tax-rules/local-tax-incentive.json"),
  "national-tax-basic": () => import("@/data/tax-rules/national-tax-basic.json"),
  "national-tax-collection": () => import("@/data/tax-rules/national-tax-collection.json"),
  "stamp-tax": () => import("@/data/tax-rules/stamp-tax.json"),
  "tax-incentive": () => import("@/data/tax-rules/tax-incentive.json"),
  "vat": () => import("@/data/tax-rules/vat.json"),
};

/** 메뉴 법령 id → 집행기준 데이터 */
const EXEC_LOADERS: Record<string, () => Promise<unknown>> = {
  "comprehensive-real-estate-tax": () => import("@/data/exec-standards/comprehensive-real-estate-tax.json"),
  "corporate-tax": () => import("@/data/exec-standards/corporate-tax.json"),
  "income-tax": () => import("@/data/exec-standards/income-tax.json"),
  "individual-consumption-tax": () => import("@/data/exec-standards/individual-consumption-tax.json"),
  "inheritance-gift-tax": () => import("@/data/exec-standards/inheritance-gift-tax.json"),
  "international-tax": () => import("@/data/exec-standards/international-tax.json"),
  "liquor-tax": () => import("@/data/exec-standards/liquor-tax.json"),
  "national-tax-basic": () => import("@/data/exec-standards/national-tax-basic.json"),
  "national-tax-collection": () => import("@/data/exec-standards/national-tax-collection.json"),
  "securities-transaction-tax": () => import("@/data/exec-standards/securities-transaction-tax.json"),
  "stamp-tax": () => import("@/data/exec-standards/stamp-tax.json"),
  "tax-incentive": () => import("@/data/exec-standards/tax-incentive.json"),
  "vat": () => import("@/data/exec-standards/vat.json"),
};

export function hasTaxRules(lawId: string): boolean {
  return lawId in RULE_LOADERS;
}

export function hasExecStandards(lawId: string): boolean {
  return lawId in EXEC_LOADERS;
}

async function load(loaders: Record<string, () => Promise<unknown>>, lawId: string): Promise<TaxRuleDoc | null> {
  const fn = loaders[lawId];
  if (!fn) return null;
  const mod = (await fn()) as { default: TaxRuleDoc };
  return mod.default;
}

export function getTaxRules(lawId: string): Promise<TaxRuleDoc | null> {
  return load(RULE_LOADERS, lawId);
}

export function getExecStandards(lawId: string): Promise<TaxRuleDoc | null> {
  return load(EXEC_LOADERS, lawId);
}

export interface RuleRef {
  no: string;
  title: string;
  anchor: string;
}

export interface ArticleRelated {
  /** 통칙(지방세는 운영예규) */
  rules?: RuleRef[];
  /** 집행기준 */
  exec?: RuleRef[];
}

function byArticle(doc: TaxRuleDoc | null, level: "law" | "decree", into: Record<string, ArticleRelated>, key: keyof ArticleRelated) {
  for (const it of doc?.items ?? []) {
    if (it.kind !== "rule" || it.deleted) continue;
    const anchor = level === "law" ? it.lawAnchor : it.decreeAnchor;
    if (!anchor) continue;
    // 개정 전 조문 번호일 수 있는 통칙은 현행 조문 아래에 붙이지 않는다
    if (level === "law" ? it.lawStale : it.decreeStale) continue;
    ((into[anchor] ??= {})[key] ??= []).push({ no: it.no, title: it.title, anchor: it.anchor });
  }
}

/**
 * 조문 앵커(a2) → 그 조문에 딸린 통칙·집행기준 (삭제된 항목 제외).
 * 법률 화면은 번호의 법 조문, 시행령 화면은 번호의 시행령 조문으로 묶는다 (통칙 "12-17…2" → 법 제12조, 시행령 제17조).
 */
export async function getRelatedByArticle(lawId: string, level: "law" | "decree"): Promise<Record<string, ArticleRelated>> {
  const map: Record<string, ArticleRelated> = {};
  byArticle(await getTaxRules(lawId), level, map, "rules");
  byArticle(await getExecStandards(lawId), level, map, "exec");
  return map;
}
