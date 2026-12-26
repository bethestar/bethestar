import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { inLane, withSlot } from "./drfQueue";
import { later, lawStoreConfigured, readStored, writeStored } from "./lawStore";
import { knownTribunalIds, searchTribunalDb, tribunalStoreKey } from "./tribunalDb";
import type { LawFig } from "./lawBox";
import { parseAdmRuleDocument, type AdmRuleDocument } from "./admRuleDoc";
export type { LawFig };

// 국가법령정보센터 Open API (법제처) — https://open.law.go.kr
// 인증값 OC 는 서버 환경변수 LAW_GO_KR_OC 에서만 읽고, 화면·링크에 노출하지 않는다.
//
// 2026-11 실제 호출로 확인한 내용:
// - 법령 본문: /DRF/lawService.do?target=law&type=JSON&ID=<법령ID> → { 법령: { 기본정보, 조문: { 조문단위[] }, 별표: { 별표단위[] }, ... } }
// - 조문단위.조문여부: "전문"(편·장·절 제목) | "조문". 항·호·목은 객체 하나 또는 배열로 온다.
// - 응답이 최대 5MB 정도라 fetch 캐시(2MB 제한)에는 넣지 않는다. 필요한 부분만 추린 결과를
//   (1) 서버 메모리에 하루, (2) Next.js 데이터 캐시(unstable_cache)에 1MB 조각으로 나눠 하루 동안 둔다.
//   Vercel 은 요청마다 다른 서버 인스턴스가 뜰 수 있어 메모리 캐시만으로는 자주 비어 있었다.
//   데이터 캐시는 인스턴스·배포가 바뀌어도 남으므로 두 번째 방문부터는 law.go.kr 을 부르지 않는다.
// - 판례 목록: /DRF/lawSearch.do?target=prec, 상세: /DRF/lawService.do?target=prec (대법원 출처만 JSON 상세가 온다).
// - 기본통칙·집행기준은 이 API(행정규칙 포함)에서 찾을 수 없었다.
// - law.go.kr 은 해외 IP 에서 간헐적으로 연결이 끊겨 재시도한다.

const BASE = "https://www.law.go.kr";
const DAY = 24 * 60 * 60 * 1000;

export type LawLevel = "law" | "decree" | "rule";

/** 메뉴의 세목 id → 법령ID (lawSearch 로 확인한 현행 법령). */
/** 판례 검색어: 법령명 전체보다 세목명이 대법원 판례(사건명 "법인세등부과처분취소" 등)까지 잘 잡는다 (실호출 비교). */
export const CASE_QUERY: Record<string, string> = {
  "corporate-tax": "법인세",
  "income-tax": "소득세",
  "vat": "부가가치세",
  "tax-incentive": "조세특례제한법",
  "inheritance-gift-tax": "상속세",
  "comprehensive-real-estate-tax": "종합부동산세",
  "local-tax": "지방세",
  "national-tax-basic": "국세기본법",
  "international-tax": "국제조세",
};

export const TAX_LAW_IDS: Record<string, Record<LawLevel, { id: string; name: string }>> = {
  "corporate-tax": {
    law: { id: "001563", name: "법인세법" },
    decree: { id: "003608", name: "법인세법 시행령" },
    rule: { id: "007229", name: "법인세법 시행규칙" },
  },
  "income-tax": {
    law: { id: "001565", name: "소득세법" },
    decree: { id: "003956", name: "소득세법 시행령" },
    rule: { id: "007507", name: "소득세법 시행규칙" },
  },
  vat: {
    law: { id: "001571", name: "부가가치세법" },
    decree: { id: "003666", name: "부가가치세법 시행령" },
    rule: { id: "007289", name: "부가가치세법 시행규칙" },
  },
  "tax-incentive": {
    law: { id: "001584", name: "조세특례제한법" },
    decree: { id: "004920", name: "조세특례제한법 시행령" },
    rule: { id: "008218", name: "조세특례제한법 시행규칙" },
  },
  "inheritance-gift-tax": {
    law: { id: "001561", name: "상속세 및 증여세법" },
    decree: { id: "003814", name: "상속세 및 증여세법 시행령" },
    rule: { id: "007388", name: "상속세 및 증여세법 시행규칙" },
  },
  "comprehensive-real-estate-tax": {
    law: { id: "009873", name: "종합부동산세법" },
    decree: { id: "009968", name: "종합부동산세법 시행령" },
    rule: { id: "009967", name: "종합부동산세법 시행규칙" },
  },
  "local-tax": {
    law: { id: "001649", name: "지방세법" },
    decree: { id: "005077", name: "지방세법 시행령" },
    rule: { id: "008334", name: "지방세법 시행규칙" },
  },
  "national-tax-basic": {
    law: { id: "001586", name: "국세기본법" },
    decree: { id: "002884", name: "국세기본법 시행령" },
    rule: { id: "006741", name: "국세기본법 시행규칙" },
  },
  "international-tax": {
    law: { id: "000603", name: "국제조세조정에 관한 법률" },
    decree: { id: "002942", name: "국제조세조정에 관한 법률 시행령" },
    rule: { id: "006780", name: "국제조세조정에 관한 법률 시행규칙" },
  },
};

export class LawApiError extends Error {}

export function lawApiConfigured(): boolean {
  return Boolean(process.env.LAW_GO_KR_OC?.trim());
}

// ───────────────────────── HTTP ─────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 한 번 기다리는 시간과, 다시 시도까지 합쳐 기다리는 시간. */
export interface DrfWait {
  each: number;
  total: number;
}
/** 법령 본문처럼 큰 응답(최대 ~5MB). */
const WAIT_DEFAULT: DrfWait = { each: 60_000, total: Infinity };
/** 검색 목록(평소 1초 안팎). 응답이 없으면 20초쯤에서 멈추고 "시간 초과"로 알린다. */
const WAIT_SEARCH: DrfWait = { each: 10_000, total: 18_000 };
/** 새벽 수집의 결정문 한 건. 늦는 한 건이 그날 수집 시간을 다 쓰지 않게 짧게 끊고 나중에 다시 받는다. */
export const WAIT_FILL: DrfWait = { each: 12_000, total: 12_000 };

function drf(
  path: "lawService.do" | "lawSearch.do",
  params: Record<string, string | number>,
  wait: DrfWait = WAIT_DEFAULT,
): Promise<unknown> {
  return withSlot(() => drfOnce(path, params, wait));
}

async function drfOnce(
  path: "lawService.do" | "lawSearch.do",
  params: Record<string, string | number>,
  wait: DrfWait,
): Promise<unknown> {
  const oc = process.env.LAW_GO_KR_OC?.trim();
  if (!oc) throw new LawApiError("LAW_GO_KR_OC 환경변수가 설정되지 않았습니다.");
  const qs = new URLSearchParams({ OC: oc, type: "JSON" });
  for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
  const url = `${BASE}/DRF/${path}?${qs}`;

  let lastErr: unknown;
  const startedAt = Date.now();
  for (let attempt = 0; attempt < 3 && Date.now() - startedAt < wait.total; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), wait.each);
    try {
      // 응답이 커서(최대 ~5MB) Next 데이터 캐시에 넣지 않는다. 대신 아래 메모리 캐시를 쓴다.
      const res = await fetch(url, { cache: "no-store", redirect: "manual", signal: ac.signal });
      const text = await res.text();
      if (!res.ok) throw new LawApiError(`국가법령정보센터 응답 오류 (HTTP ${res.status})`);
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        // 인증 실패 등은 HTML/XML 로 온다. 원문에는 OC 가 섞일 수 있어 그대로 노출하지 않는다.
        throw new LawApiError("국가법령정보센터 응답을 해석하지 못했습니다. OC 값과 API 신청 상태를 확인하세요.");
      }
      // 인증 실패는 JSON 으로도 온다: {"result":"사용자 정보 검증에 실패하였습니다.","msg":"…IP주소 및 도메인주소를 등록해 주세요."}
      // 빈 결과로 보고 캐시에 넣지 않도록 오류로 바꾼다.
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const o = parsed as Record<string, unknown>;
        const keys = Object.keys(o);
        if (typeof o.result === "string" && keys.every((k) => k === "result" || k === "msg") && /실패|오류/.test(o.result)) {
          throw new LawApiError("국가법령정보센터 사용자 인증에 실패했어요. 잠시 뒤 다시 시도해 주세요.");
        }
      }
      return parsed;
    } catch (err) {
      lastErr = err;
      if (err instanceof LawApiError) throw err;
      await sleep(800 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw new LawApiError(`국가법령정보센터에 연결하지 못했습니다${lastErr instanceof Error && lastErr.name === "AbortError" ? " (시간 초과)" : ""}.`);
}

/** 법령 본문 조회(lawService.do)를 그대로 부른다. 조문 연혁(src/lib/lawHistory.ts)용. */
export function lawService(params: Record<string, string | number>): Promise<unknown> {
  return drf("lawService.do", params);
}

/** 법령 목록 검색(lawSearch.do)을 그대로 부른다. 홈 화면 "세법 개정·시행" 목록용. */
export function lawSearch(params: Record<string, string | number>): Promise<unknown> {
  return drf("lawSearch.do", params);
}

/** 같은 키는 TTL 동안 한 번만 가져온다 (동시 요청도 하나로 합침). 실패하면 캐시하지 않는다. */
const memo = new Map<string, { at: number; value: Promise<unknown> }>();
function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
  const value = load();
  memo.set(key, { at: Date.now(), value });
  value.catch(() => memo.delete(key));
  if (memo.size > 200) memo.delete(memo.keys().next().value as string);
  return value;
}

// ───────────────────────── 텍스트 정리 ─────────────────────────

function asArray<T>(v: T | T[] | null | undefined): T[] {
  if (v === null || v === undefined || v === "") return [];
  return Array.isArray(v) ? v : [v];
}

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** 문자열·중첩 배열을 하나의 텍스트로. <br> 은 줄바꿈, 다른 태그는 제거, 엔티티 해석. */
export function lawText(v: unknown): string {
  return lawTextFigs(v).text;
}

const FIG_OPEN = "\u0001FIG:";
const FIG_CLOSE = "\u0001/FIG\u0001";

/**
 * lawText 와 같은 글 + 글 안의 산식 이미지 자리.
 * 법제처 원문의 산식·표 일부는 이미지다. API 는 <img src="…flDownload.do?flSeq=N" alt="imgN">이미지 속 글자</img> 로 주는데
 * 이미지 속 글자는 분수선 없이 칸마다 한 줄씩이라(법인세법 시행규칙 제34조·제45조 등, 2026-12 노트북 전수 점검: 187개 법령 img 786개,
 * 선 문자 상자 739·줄글 39·빈 것 8) 화면은 이 자리를 알아야 원본 이미지를 보여 줄 수 있다.
 * 목내용 등은 줄 배열로 와서 <img>·</img> 가 다른 칸에 있을 수 있어 배열을 먼저 이어 붙인 뒤 찾는다.
 */
export function lawTextFigs(v: unknown): { text: string; figs?: LawFig[] } {
  const raw = Array.isArray(v) ? (v as unknown[]).flat(Infinity).map(String).join("\n") : String(v ?? "");
  const lines = raw
    .replace(/<img\b[^>]*?flSeq=(\d+)[^>]*>/gi, (_m, seq: string) => `\n${FIG_OPEN}${seq}\u0001\n`)
    .replace(/<\/img\s*>/gi, `\n${FIG_CLOSE}\n`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[A-Za-z][^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .split("\n")
    // 선 문자 표·계산식 상자 줄은 칸 맞춤 공백을 남긴다 (LawLineText 가 칸 위치로 표·계산식을 읽는다).
    .map((l) => (/^\s*[┌├└│┃┏┣┗]/.test(l) ? l.replace(/\t/g, " ").trim() : l.replace(/[ \t　]+/g, " ").trim()))
    .filter(Boolean);
  const out: string[] = [];
  const open: { seq: string; start: number }[] = [];
  const spans: { seq: string; start: number; end: number }[] = [];
  for (const l of lines) {
    if (l.startsWith(FIG_OPEN)) open.push({ seq: l.slice(FIG_OPEN.length).replace(/\u0001$/, ""), start: out.length });
    else if (l === FIG_CLOSE) {
      const o = open.pop();
      if (o) spans.push({ ...o, end: out.length });
    } else out.push(l);
  }
  // 닫는 태그가 없으면 글 끝까지 (2026-12 전수 점검에서는 없었다).
  for (const o of open) spans.push({ ...o, end: out.length });
  const text = out.join("\n");
  if (!spans.length) return { text };
  // 자리는 글 끝에서 센다: 화면은 첫 줄의 "제n조(제목)" 머리말을 떼고 보여 주는데, 뒤에서 세면 그래도 맞다.
  spans.sort((a, b) => a.start - b.start);
  return { text, figs: spans.map((f) => ({ seq: f.seq, tail: out.length - f.end, size: f.end - f.start })) };
}

// ───────────────────────── 법령 본문 ─────────────────────────

export interface LawHeading {
  kind: "heading";
  key: string;
  level: number; // 0 편, 1 장, 2 절, 3 관
  text: string;
}

/** 줄이 속한 항·호·목 (위임 문구 연결에 쓴다). 항이 하나뿐인 조문은 hang 이 없다. */
export interface LawLoc {
  hang?: number; // ① → 1
  ho?: string; // "6", "22-2" (제22호의2)
  mok?: string; // "가"
}

export interface LawLine {
  depth: number; // 0 조문/항, 1 호, 2 목, 3 목 아래 1)·2)(행정규칙)
  text: string;
  loc?: LawLoc;
  figs?: LawFig[];
}

export interface LawArticle {
  kind: "article";
  key: string;
  anchor: string; // a2, a2-2
  label: string; // 제2조의2
  title: string;
  lines: LawLine[];
  note: string; // [본조신설 …] 등
  deleted: boolean;
}

export interface LawAppendix {
  type: "별표" | "서식";
  key: string;
  label: string; // [별표 1], [별지 제3호의2서식]
  title: string;
  pdfUrl: string;
  fileUrl: string; // HWP 등 원본 파일
  source: string; // 어느 법령(법/시행령/시행규칙)에 속하는지
}

/**
 * 부칙 하나. 법제처 법령 본문 응답의 법령.부칙.부칙단위(배열 또는 객체 하나)에서 읽는다.
 * 부칙내용은 줄 배열(중첩될 수 있음)이고 첫 줄이 "부칙 <제21548호,2026.4.21>" 같은 머리말이라 떼어 낸다.
 * 2026-12 korean-law 도구로 확인: 소득세법 부칙 115건(5만 자 넘음) → 화면은 현행본 부칙 하나만 펼치고 나머지는 누를 때 받는다.
 */
export interface LawAddendum {
  key: string; // 공포일-공포번호 (같은 것이 또 있으면 -순번)
  no: string; // 공포번호 (앞 0 제거)
  date: string; // 공포일 YYYY-MM-DD
  /** 다른 법령을 고치며 붙은 부칙이면 그 법령 이름 (머리말 "부칙(정부조직법) <제21065호,2025.10.1>") */
  via?: string;
  lines: string[];
}

export interface LawDocument {
  id: string;
  name: string;
  kind: string; // 법률 / 대통령령 / 총리령·부령
  ministry: string;
  promulgatedAt: string; // YYYY-MM-DD
  promulgationNo: string;
  effectiveAt: string;
  amendType: string;
  items: (LawHeading | LawArticle)[];
  appendices: LawAppendix[];
  /** 부칙 (최근 공포부터). 옛 저장본에는 없을 수 있다. */
  addenda?: LawAddendum[];
  sourceUrl: string; // 국가법령정보센터 공개 페이지
  /** 법제처 현행본에 조문이 없어 본문이 있는 마지막 판을 대신 보여 줄 때, 그 현행본의 정보. */
  currentWithoutBody?: { promulgationNo: string; promulgatedAt: string; effectiveAt: string };
}

function ymd(s: unknown): string {
  const m = String(s ?? "").match(/^(\d{4})(\d{2})(\d{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : String(s ?? "");
}

type Raw = Record<string, unknown>;

function contentOf(v: unknown): string {
  if (v && typeof v === "object" && !Array.isArray(v) && "content" in (v as Raw)) return String((v as Raw).content ?? "");
  return String(v ?? "");
}

function headingLevel(text: string): number {
  const m = text.match(/^제\s*\d+(?:의\d+)?\s*(편|장|절|관)/);
  return m ? { 편: 0, 장: 1, 절: 2, 관: 3 }[m[1] as "편" | "장" | "절" | "관"] : 1;
}

/** 항번호 "①" → 1 (①~⑳, ㉑~㉟, ㊱~㊿). */
function hangNo(v: unknown): number | undefined {
  const c = String(v ?? "").trim().codePointAt(0);
  if (c === undefined) return undefined;
  if (c >= 0x2460 && c <= 0x2473) return c - 0x2460 + 1;
  if (c >= 0x3251 && c <= 0x325f) return c - 0x3251 + 21;
  if (c >= 0x32b1 && c <= 0x32bf) return c - 0x32b1 + 36;
  // ⑳ 다음은 "<21>"·"(21)" 처럼 올 수 있어 숫자만 읽는다.
  const m = String(v).match(/\d+/);
  return m ? parseInt(m[0], 10) : undefined;
}

/**
 * 호번호 → "6" / "22-2" (제22호의2).
 * 실제 응답(2026-12 소득세법 제17조 확인)은 가지번호 호를 호번호 "5." + 호가지번호 "3" 으로 따로 준다.
 * 호번호에 "22의2." 로 붙어 오는 경우도 받는다.
 */
function hoNo(v: unknown, branch?: unknown): string | undefined {
  const m = String(v ?? "").trim().match(/^(\d+)(?:의(\d+))?/);
  if (!m) return undefined;
  const b = m[2] ?? (String(branch ?? "").match(/\d+/) ?? [])[0];
  const bn = b ? parseInt(b, 10) : 0;
  return `${parseInt(m[1], 10)}${bn ? `-${bn}` : ""}`;
}

/** 목번호 "가." → "가". */
function mokNo(v: unknown): string | undefined {
  const m = String(v ?? "").trim().match(/^([가-힣])/);
  return m ? m[1] : undefined;
}

function parseArticle(u: Raw): LawArticle {
  const no = String(u["조문번호"] ?? "");
  const branch = String(u["조문가지번호"] ?? "").replace(/^0+/, "");
  const label = `제${no}조${branch ? `의${branch}` : ""}`;
  const lines: LawLine[] = [];
  const add = (depth: number, v: unknown, loc: LawLoc) => {
    const { text, figs } = lawTextFigs(v);
    if (text || figs) lines.push({ depth, text, loc, ...(figs ? { figs } : {}) });
    return text;
  };
  const head = add(0, u["조문내용"], {});
  for (const hang of asArray(u["항"] as Raw | Raw[])) {
    const h = hangNo(hang["항번호"]);
    add(0, hang["항내용"], { hang: h });
    for (const ho of asArray(hang["호"] as Raw | Raw[])) {
      const hn = hoNo(ho["호번호"], ho["호가지번호"]);
      add(1, ho["호내용"], { hang: h, ho: hn });
      for (const mok of asArray(ho["목"] as Raw | Raw[])) {
        add(2, mok["목내용"], { hang: h, ho: hn, mok: mokNo(mok["목번호"]) });
      }
    }
  }
  return {
    kind: "article",
    key: String(u["조문키"] ?? label),
    anchor: `a${no}${branch ? `-${branch}` : ""}`,
    label,
    title: lawText(u["조문제목"]),
    lines,
    note: lawText(u["조문참고자료"]),
    deleted: /^제\d+조(?:의\d+)?\s*삭제/.test(head),
  };
}

function firstLink(v: unknown): string {
  const s = Array.isArray(v) ? String(v[0] ?? "") : String(v ?? "");
  // 여러 개일 때 "['/LSW/…', '/LSW/…']" 문자열로 오는 경우가 있다.
  const m = s.match(/\/LSW\/[^'",\]\s]+/);
  return m ? `${BASE}${m[0]}` : "";
}

function parseAddenda(root: Raw): LawAddendum[] {
  const seen = new Map<string, number>();
  return asArray((root["부칙"] as Raw | undefined)?.["부칙단위"] as Raw | Raw[])
    .map((u) => {
      const no = String(u["부칙공포번호"] ?? "").replace(/\D/g, "").replace(/^0+/, "");
      const date = ymd(u["부칙공포일자"]);
      const lines = lawText(u["부칙내용"]).split("\n").filter(Boolean);
      // 머리말 줄("부칙 <제n호, 날짜>", "부칙(정부조직법) <…>", "부 칙")은 화면이 번호·날짜로 따로 쓰므로 뺀다.
      // 괄호 속 법령 이름은 다른 법령 개정으로 붙은 부칙이라는 뜻이라 via 로 남긴다 (2026-12 노트북 실호출 확인).
      const head = lines[0]?.match(/^부\s*칙\s*(?:\(([^)]*)\))?\s*(?:<[^>]*>)?\s*$/);
      if (head) lines.shift();
      const via = head?.[1]?.trim() || undefined;
      return { no, date, via, lines };
    })
    .filter((a) => a.lines.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.no) - Number(a.no))
    .map((a) => {
      const base = `${a.date.replace(/-/g, "")}-${a.no || "0"}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return { key: n ? `${base}-${n}` : base, ...a };
    });
}

function parseAppendix(b: Raw, source: string): LawAppendix {
  const type = String(b["별표구분"]) === "서식" ? "서식" : "별표";
  const no = String(parseInt(String(b["별표번호"] ?? "0"), 10) || "");
  const branch = String(parseInt(String(b["별표가지번호"] ?? "0"), 10) || "");
  const label = type === "별표" ? `[별표 ${no}${branch ? `의${branch}` : ""}]` : `[별지 제${no}호${branch ? `의${branch}` : ""}서식]`;
  return {
    type,
    key: `${source}-${String(b["별표키"] ?? label)}`,
    label,
    title: lawText(b["별표제목"]),
    pdfUrl: firstLink(b["별표서식PDF파일링크"]),
    fileUrl: firstLink(b["별표서식파일링크"]),
    source,
  };
}

export function parseLawDocument(json: unknown, fallbackId: string): LawDocument {
  const root = (json as Raw)?.["법령"] as Raw | undefined;
  if (!root) {
    const msg = typeof (json as Raw)?.["Law"] === "string" ? String((json as Raw)["Law"]) : "";
    throw new LawApiError(`법령 본문을 찾지 못했습니다${msg ? `: ${msg}` : ""}.`);
  }
  const info = (root["기본정보"] ?? {}) as Raw;
  const name = String(info["법령명_한글"] ?? "");
  const items: (LawHeading | LawArticle)[] = [];
  for (const u of asArray((root["조문"] as Raw | undefined)?.["조문단위"] as Raw | Raw[])) {
    if (u["조문여부"] === "전문") {
      const text = lawText(u["조문내용"]);
      if (text) items.push({ kind: "heading", key: String(u["조문키"] ?? text), level: headingLevel(text), text });
    } else {
      items.push(parseArticle(u));
    }
  }
  const appendices = asArray((root["별표"] as Raw | undefined)?.["별표단위"] as Raw | Raw[]).map((b) => parseAppendix(b, name));
  return {
    id: String(info["법령ID"] ?? fallbackId),
    name,
    kind: contentOf(info["법종구분"]),
    ministry: contentOf(info["소관부처"]),
    promulgatedAt: ymd(info["공포일자"]),
    promulgationNo: String(info["공포번호"] ?? ""),
    effectiveAt: ymd(info["시행일자"]),
    amendType: String(info["제개정구분"] ?? ""),
    items,
    appendices,
    addenda: parseAddenda(root),
    sourceUrl: `${BASE}/법령/${encodeURIComponent(name)}`,
  };
}

// ───────────────────────── 공유 캐시 (Next.js 데이터 캐시) ─────────────────────────

/** 데이터 캐시 갱신 주기(초). 지나면 먼저 저장된 값을 보여 주고 뒤에서 새로 받아 온다. */
const CACHE_SECONDS = 86400;
/** 데이터 캐시 항목 하나의 크기 제한(2MB)보다 작게 자른다. 한글은 UTF-8 로 3바이트라 글자 수 50만(약 1.5MB) 이하. */
const PART_CHARS = 500_000;

/** law.go.kr 에서 받아 파싱한 법령 (메모리 캐시: 같은 인스턴스 안에서 동시 요청을 하나로 합침). */
/**
 * 영구 저장소가 있으면 거기서 먼저 찾는다(src/lib/lawStore.ts). 이 함수는 아래 데이터 캐시(unstable_cache) 안에서만 불린다.
 * 저장소 읽기를 데이터 캐시 밖에서 하면 페이지가 매 요청 새로 그리는(동적) 페이지로 바뀌므로 꼭 안쪽에 둔다.
 */
function loadLawDocument(lawId: string): Promise<LawDocument> {
  return cached(`law-raw:${lawId}`, DAY, () =>
    lawStoreConfigured() ? storedOrFetch(`law-v3-${lawId}`, () => fetchLawDocument(lawId)) : fetchLawDocument(lawId),
  );
}

async function fetchLawDocument(lawId: string): Promise<LawDocument> {
  const doc = parseLawDocument(await drf("lawService.do", { target: "law", ID: lawId }), lawId);
  return withBodyFallback(doc, (path, params) => drf(path, params));
}

type DrfFetch = (path: "lawService.do" | "lawSearch.do", params: Record<string, string>) => Promise<unknown>;

/**
 * 법제처 현행본에 조문이 하나도 없으면(예: 교통ㆍ에너지ㆍ환경세법. 2026-12 확인: 현행본 시행 2026.1.2 에는
 * "…은 이를 폐지한다." 한 줄뿐이지만, 부칙 <제4667호> 제2조에 따라 2027.12.31 까지 효력이 있다)
 * 시행일자 연혁 목록에서 오늘 이전 시행본을 최근 것부터 받아, 조문이 있는 첫 판을 돌려준다.
 * 그 판에는 currentWithoutBody 로 현행본 정보를 붙여 화면이 안내 문구를 띄우게 한다. 못 찾으면 원래 문서 그대로.
 */
export async function withBodyFallback(doc: LawDocument, fetchDrf: DrfFetch): Promise<LawDocument> {
  if (doc.items.some((i) => i.kind === "article") || !doc.name) return doc;
  const json = (await fetchDrf("lawSearch.do", { target: "eflaw", query: doc.name, nw: "1", display: "100" })) as Raw;
  const list = asArray(((json?.["LawSearch"] ?? {}) as Raw)["law"] as Raw | Raw[] | undefined);
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const cands = list
    .filter((l) => String(l["법령ID"] ?? "") === doc.id && String(l["시행일자"] ?? "") <= today)
    .sort((a, b) => String(b["시행일자"]).localeCompare(String(a["시행일자"])) || Number(b["법령일련번호"]) - Number(a["법령일련번호"]));
  for (const c of cands.slice(0, 4)) {
    const mst = String(c["법령일련번호"] ?? "");
    if (!mst) continue;
    const prev = parseLawDocument(await fetchDrf("lawService.do", { target: "law", MST: mst }), doc.id);
    if (prev.items.some((i) => i.kind === "article")) {
      return {
        ...prev,
        currentWithoutBody: { promulgationNo: doc.promulgationNo, promulgatedAt: doc.promulgatedAt, effectiveAt: doc.effectiveAt },
      };
    }
  }
  return doc;
}

async function loadLawJson(lawId: string): Promise<{ json: string; version: string }> {
  const json = JSON.stringify(await loadLawDocument(lawId));
  return { json, version: createHash("sha1").update(json).digest("hex").slice(0, 16) };
}

const lawIndexCache = unstable_cache(
  async (lawId: string) => {
    const { json, version } = await loadLawJson(lawId);
    return { version, parts: Math.ceil(json.length / PART_CHARS) };
  },
  ["law-go-kr", "law-index", "v7"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

const lawPartCache = unstable_cache(
  async (lawId: string, version: string, part: number) => {
    const loaded = await loadLawJson(lawId);
    // 그 사이 법령이 바뀌었으면 다른 버전 조각이 섞이지 않게 실패시킨다 (실패는 캐시되지 않는다).
    if (loaded.version !== version) throw new Error("law version changed");
    return loaded.json.slice(part * PART_CHARS, (part + 1) * PART_CHARS);
  },
  ["law-go-kr", "law-part", "v7"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

async function getLawDocumentShared(lawId: string): Promise<LawDocument> {
  try {
    const { version, parts } = await lawIndexCache(lawId);
    const chunks = await Promise.all(Array.from({ length: parts }, (_, i) => lawPartCache(lawId, version, i)));
    return JSON.parse(chunks.join("")) as LawDocument;
  } catch (err) {
    if (err instanceof LawApiError) throw err;
    // 공유 캐시에 문제가 있으면 직접 받아 온다.
    return loadLawDocument(lawId);
  }
}

/** 저장소에 있으면 그 값(하루 지났으면 뒤에서 새로 받아 갱신), 없으면 받아서 돌려주고 저장. */
async function storedOrFetch<T>(key: string, load: () => Promise<T>): Promise<T> {
  const stored = await readStored<T>(key);
  if (stored) {
    if (Date.now() - stored.savedAt > DAY) later(async () => writeStored(key, await inLane("refresh", load)));
    return stored.value;
  }
  const value = await load();
  later(() => writeStored(key, value));
  return value;
}

/** 현행 법령 본문 (메모리 → 데이터 캐시(하루, 배포 때 비움) → 영구 저장소 → 법제처). */
export function getLawDocument(lawId: string): Promise<LawDocument> {
  return cached(`law:${lawId}`, DAY, () => getLawDocumentShared(lawId));
}

// ───────────────────────── 3단비교 (위임조문) ─────────────────────────

/** 법률 조 하나와, 국가법령정보센터 3단비교가 그 조의 위임을 받았다고 표시한 시행령·시행규칙 조. 조 키는 "20", "9-2"(제9조의2). */
export interface ThreeTierRow {
  law: string;
  decree: string[];
  rule: string[];
}

export interface ThreeTier {
  lawName: string;
  decreeName: string;
  ruleName: string;
  rows: ThreeTierRow[];
}

function joKey(no: unknown, branch: unknown): string | undefined {
  const n = parseInt(String(no ?? ""), 10);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const b = parseInt(String(branch ?? "0"), 10) || 0;
  return b ? `${n}-${b}` : String(n);
}

/**
 * 3단비교 응답(target=thdCmp, knd=2 위임조문) 파싱.
 * 구조: { LspttnThdCmpLawXService: { 기본정보: { 법령명, 시행령명, 시행규칙명 }, 위임조문삼단비교: { 법률조문: [{ 조번호, 조가지번호, 시행령조문, 시행규칙조문 }] } } }
 * 시행령조문·시행규칙조문은 객체 하나 또는 배열이고, 각 항목에 조번호·조가지번호·법령명이 있다.
 * 같은 법률 조가 여러 번 나올 수 있어 합친다. 법령명이 이 법의 시행령·시행규칙과 다른 항목(다른 법령)은 뺀다.
 */
export function parseThreeTier(json: unknown): ThreeTier {
  const svc = (json as Raw)?.["LspttnThdCmpLawXService"] as Raw | undefined;
  if (!svc) throw new LawApiError("3단비교 정보를 찾지 못했습니다.");
  const info = (svc["기본정보"] ?? {}) as Raw;
  // 운영 응답(2026-12 실호출)의 기본정보에는 시행령명·시행규칙명이 없고 법령명만 있다.
  // 그때는 "{법령명} 시행령/시행규칙"으로 본다. 실제 하위 법령 문서 이름과 다르면 getDelegationMap 이 링크를 만들지 않는다.
  const lawName = String(info["법령명"] ?? info["기준법령명"] ?? "").trim();
  const decreeName = String(info["시행령명"] ?? "").trim() || (lawName ? `${lawName} 시행령` : "");
  const ruleName = String(info["시행규칙명"] ?? "").trim() || (lawName ? `${lawName} 시행규칙` : "");
  const rows = new Map<string, { decree: Set<string>; rule: Set<string> }>();
  const sameLaw = (item: Raw, expected: string) => {
    const name = String(item["법령명"] ?? "").trim();
    return !name || !expected || name.replace(/\s+/g, "") === expected.replace(/\s+/g, "");
  };
  const raw = ((svc["위임조문삼단비교"] ?? {}) as Raw)["법률조문"] as Raw | Raw[] | undefined;
  for (const a of asArray(raw)) {
    const key = joKey(a["조번호"], a["조가지번호"]);
    if (!key) continue;
    const row = rows.get(key) ?? { decree: new Set<string>(), rule: new Set<string>() };
    rows.set(key, row);
    for (const d of asArray(a["시행령조문"] as Raw | Raw[])) {
      const k = joKey(d["조번호"], d["조가지번호"]);
      if (k && sameLaw(d, decreeName)) row.decree.add(k);
    }
    for (const r of asArray(a["시행규칙조문"] as Raw | Raw[])) {
      const k = joKey(r["조번호"], r["조가지번호"]);
      if (k && sameLaw(r, ruleName)) row.rule.add(k);
    }
  }
  return {
    lawName,
    decreeName,
    ruleName,
    rows: [...rows].map(([law, r]) => ({ law, decree: [...r.decree], rule: [...r.rule] })),
  };
}

/** 법률의 3단비교(위임조문). 응답이 최대 2MB 라 파싱한 작은 결과만 캐시한다 (메모리 + 데이터 캐시, 하루). */
export function getThreeTier(lawId: string): Promise<ThreeTier> {
  return cached(`thdcmp:${lawId}`, DAY, () => threeTierShared(lawId));
}

const threeTierShared = unstable_cache(
  async (lawId: string): Promise<ThreeTier> => {
    const load = async () => parseThreeTier(await drf("lawService.do", { target: "thdCmp", ID: lawId, knd: 2 }));
    return lawStoreConfigured() ? storedOrFetch(`thdcmp-${lawId}`, load) : load();
  },
  ["law-go-kr", "thdcmp", "v3"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

// ───────────────────────── 법령명 → 법령ID ─────────────────────────

/**
 * 본문에 「법령명」으로 인용된 법령의 법령ID. 현행 법령 검색(lawSearch target=law)에서 이름이 정확히 같은 것만 쓴다.
 * 못 찾으면 null.
 */
export function findLawIdByName(name: string): Promise<string | null> {
  const clean = name.replace(/\s+/g, " ").trim();
  return cached(`lawid:${clean}`, DAY, () => lawIdShared(clean));
}

const lawIdShared = unstable_cache(
  async (clean: string): Promise<string | null> => {
    const norm = clean.replace(/\s+/g, "");
    const json = (await drf("lawSearch.do", { target: "law", query: clean, display: 100 })) as Raw;
    const list = asArray(((json?.["LawSearch"] ?? {}) as Raw)["law"] as Raw | Raw[] | undefined);
    const hit = list.find((l) => String(l["법령명한글"] ?? "").replace(/\s+/g, "") === norm && String(l["현행연혁코드"] ?? "현행") === "현행");
    return hit ? String(hit["법령ID"] ?? "") || null : null;
  },
  ["law-go-kr", "lawid", "v2"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

// ───────────────────────── 판례 ─────────────────────────

export interface CaseSummary {
  id: string;
  caseNo: string;
  name: string;
  court: string;
  date: string;
  source: string; // 대법원 | 국세법령정보시스템 …
  kind: string;
  /** 국가법령정보 API 로 본문(JSON)을 받을 수 있는지. 국세법령정보시스템 출처는 받을 수 없다 (실호출 확인). */
  hasDetail: boolean;
  publicUrl: string;
}

/** 국가법령정보 API 가 본문을 주지 않는 판례 출처 (국세법령정보시스템은 실호출 확인, 지방세법령정보시스템은 같은 성격으로 추정). */
const NO_DETAIL_SOURCES = new Set(["국세법령정보시스템", "지방세법령정보시스템"]);

export interface CaseList {
  total: number;
  page: number;
  perPage: number;
  items: CaseSummary[];
}

export function searchCases(query: string, page = 1, perPage = 20): Promise<CaseList> {
  return cached(`prec:${query}:${page}:${perPage}`, 6 * 60 * 60 * 1000, () => searchCasesShared(query, page, perPage));
}

const searchCasesShared = unstable_cache(
  async (query: string, page: number, perPage: number): Promise<CaseList> => {
    const json = (await drf("lawSearch.do", { target: "prec", query, display: perPage, page })) as Raw;
    const root = (json["PrecSearch"] ?? {}) as Raw;
    const items = asArray(root["prec"] as Raw | Raw[]).map(parseCaseSummary);
    return { total: Number(root["totalCnt"] ?? items.length) || 0, page, perPage, items };
  },
  ["law-go-kr", "prec-search", "v2"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

function parseCaseSummary(p: Raw): CaseSummary {
  const id = String(p["판례일련번호"] ?? "");
  const caseNo = String(p["사건번호"] ?? "");
  const source = String(p["데이터출처명"] ?? "");
  // 국세법령정보시스템 출처는 법원명이 비어 있고 사건번호가 "서울행정법원-2025-구합-55962" 형태다.
  const courtFromNo = caseNo.includes("-") ? caseNo.split("-")[0] : "";
  return {
    id,
    caseNo,
    name: lawText(p["사건명"]),
    court: String(p["법원명"] || courtFromNo || source),
    date: dotDate(p["선고일자"]),
    source,
    kind: String(p["사건종류명"] ?? ""),
    hasDetail: !NO_DETAIL_SOURCES.has(source),
    publicUrl: casePublicUrl(id),
  };
}

// ───────────────────────── 예규·판례 탭 (법원별로 나눠 보기) ─────────────────────────
// 판례 목록 API 의 법원 거르기(org=400201 대법원)는 법원명 칸으로만 거른다. 국세법령정보시스템이 제공한
// 판결(사건번호 "대법원-2025-두-35939", 심리불속행 등)은 법원명이 비어 있어 빠진다
// (2026-12-12 실호출: '조세특례제한법' 판례명 검색 179건 중 사건번호상 대법원 판결이 앞 100건에만 18건인데, 대법원 거르기 결과는 4건).
// 그래서 판례명 검색 결과를 모두 받아 사건번호·법원명으로 직접 나눈다.

export type CourtTier = "supreme" | "lower";

/** 대법원 판결인지 하급심(고등·지방·행정법원, 지원)인지. 법원명이 없으면 사건번호 앞부분으로 본다. */
export function courtTier(c: Pick<CaseSummary, "court" | "caseNo">): CourtTier {
  const court = c.court.trim();
  if (court === "대법원" || /^대법원[-_ ]/.test(c.caseNo)) return "supreme";
  return "lower";
}

const ALL_CASES_PER_PAGE = 100; // 판례 목록 API 의 한 번에 받는 최대 건수
const ALL_CASES_MAX_PAGES = 120; // 1만2천 건까지 (2026-12-12 가장 많은 '소득세'가 5,456건)

/**
 * 판례명 검색 결과 전체 (선고일자 최신순). 메모리(하루) → 영구 저장소(하루 지나면 뒤에서 새로 받음) → 법제처.
 * 건수가 많아(소득세 5천여 건) Next 데이터 캐시(항목당 2MB)에는 넣지 않는다.
 */
export function getAllCases(query: string): Promise<CaseSummary[]> {
  return cached(`prec-all:${query}`, DAY, () =>
    lawStoreConfigured() ? storedOrFetch(`prec-all-v1-${hashKey(query)}`, () => fetchAllCases(query)) : fetchAllCases(query),
  );
}

function hashKey(s: string): string {
  return createHash("sha1").update(s).digest("hex").slice(0, 16);
}

async function fetchAllCases(query: string): Promise<CaseSummary[]> {
  const pageOf = async (page: number) => {
    const json = (await drf("lawSearch.do", { target: "prec", query, display: ALL_CASES_PER_PAGE, page, sort: "ddes" })) as Raw;
    const root = (json["PrecSearch"] ?? {}) as Raw;
    return { total: Number(root["totalCnt"] ?? 0) || 0, items: asArray(root["prec"] as Raw | Raw[]).map(parseCaseSummary) };
  };
  const first = await pageOf(1);
  const pages = Math.min(ALL_CASES_MAX_PAGES, Math.ceil(first.total / ALL_CASES_PER_PAGE));
  // drf 가 동시 호출 수를 제한하므로 한꺼번에 걸어 둬도 된다.
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => pageOf(i + 2)));
  const seen = new Set<string>();
  const all: CaseSummary[] = [];
  for (const c of [first, ...rest].flatMap((p) => p.items)) {
    if (!c.id || seen.has(c.id)) continue;
    seen.add(c.id);
    all.push(c);
  }
  // 페이지 사이에 새 판례가 들어와 순서가 밀려도 최신순이 되게 다시 정렬한다.
  return all.sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
}

export type ListSort = "new" | "old";

/** 법원별 판례 목록 한 쪽. counts 는 대법원·하급심 건수. */
export async function getCasesByTier(
  query: string,
  tier: CourtTier,
  sort: ListSort,
  page: number,
  perPage = 20,
  keyword = "",
): Promise<CaseList & { counts: Record<CourtTier, number> }> {
  const all = await getAllCases(query);
  // 결과 내 검색: 띄어쓴 낱말이 모두 사건명이나 사건번호에 들어간 것만 (판례 API 의 띄어쓰기 AND 와 같게)
  const terms = keyword.toLowerCase().split(/\s+/).filter(Boolean);
  const counts: Record<CourtTier, number> = { supreme: 0, lower: 0 };
  const picked: CaseSummary[] = [];
  for (const c of all) {
    if (terms.length) {
      const hay = `${c.name} ${c.caseNo} ${c.court}`.toLowerCase();
      if (!terms.every((t) => hay.includes(t))) continue;
    }
    const t = courtTier(c);
    counts[t]++;
    if (t === tier) picked.push(c);
  }
  if (sort === "old") picked.reverse();
  return { total: picked.length, page, perPage, items: picked.slice((page - 1) * perPage, page * perPage), counts };
}

// ───────────────────────── 법령해석 (국세청·행정안전부) ─────────────────────────
// 법제처 Open API 의 중앙부처 1차 해석: 국세청 target=ntsCgmExpc, 행정안전부(지방세) target=moisCgmExpc,
// 기획재정부(재정경제부) target=moefCgmExpc (목록만 제공, 본문 API 없음).
// 검색 변수: query, search(1 안건명 기본 / 2 본문), sort(lasc·ldes·dasc·ddes), display, page.
// 국세청 해석은 법제처 API 로 본문을 받을 수 없어 국세법령정보시스템(taxlaw.nts.go.kr) 상세 링크로 연다.
// 행정안전부 해석은 lawService.do target=moisCgmExpc 로 본문(질의요지·회답·이유)을 받는다.

export type InterpAgency = "nts" | "mois" | "moef";
const INTERP_TARGET: Record<InterpAgency, string> = { nts: "ntsCgmExpc", mois: "moisCgmExpc", moef: "moefCgmExpc" };

export interface InterpSummary {
  id: string; // 법령해석일련번호
  name: string; // 안건명
  no: string; // 안건번호
  date: string; // 해석일자 YYYY-MM-DD
  agency: string; // 해석기관
  /** 국세법령정보시스템 상세 주소 (국세청 해석만). 없으면 세무인 상세 화면으로 연다. */
  externalUrl: string;
}

export interface InterpList {
  total: number;
  page: number;
  perPage: number;
  items: InterpSummary[];
}

/** 목록 응답에서 key 를 가진 항목 배열을 찾는다. */
function itemsWith(root: Raw, key: string): Raw[] {
  for (const v of Object.values(root)) {
    const arr = asArray(v as Raw | Raw[]);
    if (arr.length && typeof arr[0] === "object" && arr[0] && key in (arr[0] as Raw)) return arr as Raw[];
  }
  return [];
}

function dotDate(v: unknown): string {
  const s = String(v ?? "").trim();
  const m = s.match(/^(\d{4})[.\-]?(\d{1,2})[.\-]?(\d{1,2})\.?$/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : s;
}

/**
 * 국세법령정보시스템·기획재정부 누리집 상세 주소만 바깥 링크로 쓴다
 * (법제처 DRF 주소에는 인증값이 섞여 있어 쓰지 않는다).
 */
function safeTaxlawUrl(v: unknown): string {
  const s = String(v ?? "").trim();
  return /^https:\/\/(taxlaw\.nts\.go\.kr|(www\.)?moef\.go\.kr)\/[^\s"<>]*$/.test(s) ? s : "";
}

/** body=true 면 본문까지 찾는다(search=2). 기본은 안건명(search=1). */
export function searchInterpretations(
  agency: InterpAgency,
  query: string,
  sort: ListSort,
  page = 1,
  perPage = 20,
  body = false,
): Promise<InterpList> {
  return cached(`interp:${agency}:${body ? "body" : "title"}:${query}:${sort}:${page}:${perPage}`, 6 * 60 * 60 * 1000, () =>
    searchInterpretationsShared(agency, query, sort, page, perPage, body),
  );
}

const searchInterpretationsShared = unstable_cache(
  async (agency: InterpAgency, query: string, sort: ListSort, page: number, perPage: number, body: boolean): Promise<InterpList> => {
    const json = await drf("lawSearch.do", {
      target: INTERP_TARGET[agency],
      query,
      search: body ? 2 : 1,
      sort: sort === "old" ? "dasc" : "ddes",
      display: perPage,
      page,
    }, WAIT_SEARCH);
    const root = firstObject(json);
    const items = itemsWith(root, "안건명").map((d) => ({
      id: String(d["법령해석일련번호"] ?? d["id"] ?? ""),
      name: lawText(d["안건명"]),
      no: lawText(d["안건번호"]),
      date: dotDate(d["해석일자"]),
      agency: lawText(d["해석기관명"] ?? d["해석기관"]),
      externalUrl: safeTaxlawUrl(d["법령해석상세링크"]),
    }));
    return { total: Number(root["totalCnt"] ?? items.length) || 0, page, perPage, items };
  },
  ["law-go-kr", "interp-search", "v3"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

export interface InterpDetail {
  id: string;
  name: string;
  no: string;
  date: string;
  agency: string;
  question: string; // 질의요지
  answer: string; // 회답
  reason: string; // 이유
}

/** 행정안전부 법령해석 본문. 없으면 null. */
export function getMoisInterpretation(id: string): Promise<InterpDetail | null> {
  return cached(`mois-detail:${id}`, DAY, () => getMoisInterpretationShared(id));
}

const getMoisInterpretationShared = unstable_cache(
  async (id: string): Promise<InterpDetail | null> => {
    const d = firstObject(await drf("lawService.do", { target: INTERP_TARGET.mois, ID: id }));
    if (!d["안건명"] && !d["질의요지"]) return null;
    return {
      id,
      name: lawText(d["안건명"]),
      no: lawText(d["안건번호"]),
      date: dotDate(d["해석일자"]),
      agency: lawText(d["해석기관명"] ?? d["해석기관"]),
      question: lawText(d["질의요지"]),
      answer: lawText(d["회답"]),
      reason: lawText(d["이유"]),
    };
  },
  ["law-go-kr", "mois-detail", "v2"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

export interface CaseDetail {
  id: string;
  caseNo: string;
  name: string;
  court: string;
  date: string;
  kind: string;
  verdictType: string;
  holdings: string; // 판시사항
  summary: string; // 판결요지
  refArticles: string; // 참조조문
  refCases: string; // 참조판례
  body: string; // 판례내용
  sourceUrl: string;
}

/** 판례 상세. 국세법령정보시스템 출처 등 상세가 제공되지 않으면 null. */
export function getCase(id: string): Promise<CaseDetail | null> {
  return cached(`prec-detail:${id}`, DAY, () => getCaseShared(id));
}

const getCaseShared = unstable_cache(
  async (id: string): Promise<CaseDetail | null> => {
    const json = (await drf("lawService.do", { target: "prec", ID: id })) as Raw;
    const d = json["PrecService"] as Raw | undefined;
    if (!d) return null;
    return {
      id,
      caseNo: String(d["사건번호"] ?? ""),
      name: lawText(d["사건명"]),
      court: String(d["법원명"] ?? ""),
      date: ymd(d["선고일자"]),
      kind: String(d["사건종류명"] ?? ""),
      verdictType: String(d["판결유형"] ?? ""),
      holdings: lawText(d["판시사항"]),
      summary: lawText(d["판결요지"]),
      refArticles: lawText(d["참조조문"]),
      refCases: lawText(d["참조판례"]),
      body: lawText(d["판례내용"]),
      sourceUrl: casePublicUrl(id),
    };
  },
  ["law-go-kr", "prec-detail", "v2"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

/** 국가법령정보센터 공개 판례 페이지. API 의 HTML 상세(type=HTML)가 이 주소를 iframe 으로 띄운다 (실호출 확인). */
export function casePublicUrl(id: string): string {
  return `${BASE}/LSW/precInfoP.do?precSeq=${encodeURIComponent(id)}&mode=0`;
}

/** 국세법령정보시스템 (기본통칙·집행기준·예규 원문). */
export const NTS_TAXLAW_URL = "https://taxlaw.nts.go.kr";

// ───────────────────────── 사이트 검색 (상단 검색창) ─────────────────────────
// 2026-12-10 open.law.go.kr 활용가이드로 확인한 요청 변수:
// - 법령 목록(target=law): search=1 법령명(기본) / 2 본문검색. 결과는 법령 단위(조문 단위 아님).
// - 판례 목록(target=prec): search=1 판례명(기본) / 2 본문, org=400201 대법원 / 400202 하위법원, sort=ddes 선고일자 내림차순(기본).
// - 조세심판원 재결례 목록(target=ttSpecialDecc): search=1 재결례명(기본) / 2 본문, sort 기본은 재결례명 오름차순이라 ddes(의결일자 내림차순)를 준다.
// - 검색어의 띄어쓰기는 AND 로 처리된다(판례 실호출: 양도소득세 3,408건 / 비과세 796건 / 둘 다 73건).
// 정확도순 정렬 옵션은 세 API 모두 없다.

export interface LawHit {
  id: string; // 법령ID
  name: string;
  kind: string; // 법률 | 대통령령 | 기획재정부령 …
  ministry: string;
  effectiveAt: string;
}

export interface LawHitList {
  total: number;
  page: number;
  perPage: number;
  items: LawHit[];
}

/** 현행 법령 검색. scope "name" 은 법령명, "body" 는 본문(조문 내용)에서 찾는다. */
export function searchLaws(query: string, scope: "name" | "body", page = 1, perPage = 20): Promise<LawHitList> {
  return cached(`lawsearch:${scope}:${query}:${page}:${perPage}`, 6 * 60 * 60 * 1000, () =>
    searchLawsShared(query, scope, page, perPage),
  );
}

const searchLawsShared = unstable_cache(
  async (query: string, scope: "name" | "body", page: number, perPage: number): Promise<LawHitList> => {
    const json = (await drf("lawSearch.do", {
      target: "law",
      query,
      search: scope === "body" ? 2 : 1,
      display: perPage,
      page,
    }, WAIT_SEARCH)) as Raw;
    const root = (json?.["LawSearch"] ?? {}) as Raw;
    const items = asArray(root["law"] as Raw | Raw[] | undefined).map((l) => ({
      id: String(l["법령ID"] ?? ""),
      name: lawText(l["법령명한글"]),
      kind: String(l["법령구분명"] ?? ""),
      ministry: String(l["소관부처명"] ?? ""),
      effectiveAt: ymd(l["시행일자"]),
    }));
    return { total: Number(root["totalCnt"] ?? items.length) || 0, page, perPage, items };
  },
  ["law-go-kr", "law-search", "v2"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

/** 국가법령정보센터 공개 법령 페이지 (법령명 주소). */
export function lawPublicUrl(name: string): string {
  return `${BASE}/법령/${encodeURIComponent(name.replace(/\s+/g, ""))}`;
}

export type CaseCourt = "supreme" | "lower";

/**
 * 판례 검색. court: 대법원 / 하위법원. 선고일자 최신순.
 * scope: body 는 본문검색(search=2), title 은 판례명(사건명) 검색(search=1).
 * 본문검색만으로는 사건명으로 찾을 수 없다: "기초노령연금및급여결정처분취소"는 판례명 검색 3건, 본문검색 0건 (2026-12-22 조회).
 */
export function searchCasesByCourt(
  query: string,
  court: CaseCourt,
  page = 1,
  perPage = 20,
  scope: "body" | "title" = "body",
): Promise<CaseList> {
  return cached(`precsearch:${scope}:${court}:${query}:${page}:${perPage}`, 6 * 60 * 60 * 1000, () =>
    searchCasesByCourtShared(query, court, page, perPage, scope),
  );
}

const searchCasesByCourtShared = unstable_cache(
  async (query: string, court: CaseCourt, page: number, perPage: number, scope: "body" | "title"): Promise<CaseList> => {
    const json = (await drf("lawSearch.do", {
      target: "prec",
      query,
      search: scope === "title" ? 1 : 2,
      org: court === "supreme" ? "400201" : "400202",
      sort: "ddes",
      display: perPage,
      page,
    }, WAIT_SEARCH)) as Raw;
    const root = (json["PrecSearch"] ?? {}) as Raw;
    const items = asArray(root["prec"] as Raw | Raw[]).map((p) => {
      const id = String(p["판례일련번호"] ?? "");
      const caseNo = String(p["사건번호"] ?? "");
      const source = String(p["데이터출처명"] ?? "");
      const courtFromNo = caseNo.includes("-") ? caseNo.split("-")[0] : "";
      return {
        id,
        caseNo,
        name: lawText(p["사건명"]),
        court: String(p["법원명"] || courtFromNo || source),
        date: dotDate(p["선고일자"]),
        source,
        kind: String(p["사건종류명"] ?? ""),
        hasDetail: !NO_DETAIL_SOURCES.has(source),
        publicUrl: casePublicUrl(id),
      };
    });
    return { total: Number(root["totalCnt"] ?? items.length) || 0, page, perPage, items };
  },
  ["law-go-kr", "prec-search-court", "v2"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

// ───────────────────────── 판례 심급 잇기 (전심·상급심 찾기) ─────────────────────────

/**
 * 사건번호로 판례를 찾는다 (심급 줄에서 전심·상급심 판결을 사이트 안 판례와 잇는 데 쓴다).
 * - body: 본문검색(search=2). 그 사건번호의 판결(두 출처 모두)과, 본문에서 그 번호를 전심으로 적은 상급심이 함께 나온다
 *   (2026-12-20 실호출: "2023누12751" → 대구고법 판결 2건(법원·국세청 출처) + 대법원 2025두32946).
 *   국세법령정보시스템 출처 판결의 본문은 검색되지 않아 그 출처의 상급심은 나오지 않는다.
 * - no: 사건번호 검색(nb). "2023누12751" 꼴만 맞는다 ("서울고등법원-2024-누-52986" 꼴은 0건).
 * 같은 번호를 다른 법원도 쓰므로 부르는 쪽에서 선고일·법원을 다시 견줘야 한다.
 */
export function findCasesByNo(caseNo: string, by: "body" | "no"): Promise<CaseSummary[]> {
  return cached(`prec-byno:${by}:${caseNo}`, 6 * 60 * 60 * 1000, () => findCasesByNoShared(caseNo, by));
}

const findCasesByNoShared = unstable_cache(
  async (caseNo: string, by: "body" | "no"): Promise<CaseSummary[]> => {
    const params: Record<string, string | number> =
      by === "body" ? { target: "prec", query: caseNo, search: 2, display: 50 } : { target: "prec", nb: caseNo, display: 50 };
    const json = (await drf("lawSearch.do", params)) as Raw;
    const root = (json["PrecSearch"] ?? {}) as Raw;
    return asArray(root["prec"] as Raw | Raw[]).map(parseCaseSummary);
  },
  ["law-go-kr", "prec-byno", "v1"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

/** 응답 최상위 키 이름이 문서에 없어(조세심판원) 첫 번째 객체 값을 쓴다. */
function firstObject(json: unknown): Raw {
  if (!json || typeof json !== "object") return {};
  for (const v of Object.values(json as Raw)) if (v && typeof v === "object" && !Array.isArray(v)) return v as Raw;
  return json as Raw;
}

/** 목록 응답에서 사건명을 가진 항목 배열을 찾는다. */
function listItems(root: Raw): Raw[] {
  for (const v of Object.values(root)) {
    const arr = asArray(v as Raw | Raw[]);
    if (arr.length && typeof arr[0] === "object" && arr[0] && "사건명" in (arr[0] as Raw)) return arr as Raw[];
  }
  return [];
}

export interface TribunalSummary {
  id: string;
  name: string;
  claimNo: string; // 청구번호
  decidedAt: string; // 의결일자
  kind: string; // 재결구분명
}

export interface TribunalList {
  total: number;
  page: number;
  perPage: number;
  items: TribunalSummary[];
  /** 법제처에 연결하지 못해, 보관해 둔 이 날짜 이후 결정에서만 찾은 결과 */
  onlySince?: string;
}

/** 조세심판원 재결례 본문 검색. 의결일자 최신순. */
export function searchTribunal(
  query: string,
  page = 1,
  perPage = 20,
  opts: { titleOnly?: boolean; sort?: ListSort } = {},
): Promise<TribunalList> {
  const search = opts.titleOnly ? 1 : 2;
  const sort = opts.sort === "old" ? "dasc" : "ddes";
  return cached(`ttsearch:${search}:${sort}:${query}:${page}:${perPage}`, 6 * 60 * 60 * 1000, () =>
    searchTribunalShared(query, page, perPage, search, sort),
  );
}

/** 캐시를 거치지 않는 목록 호출 (새벽 수집용). */
export async function fetchTribunalList(query: string, page: number, perPage: number, search = 2, sort = "ddes"): Promise<TribunalList> {
  const json = await drf("lawSearch.do", { target: "ttSpecialDecc", query, search, sort, display: perPage, page }, WAIT_SEARCH);
  const root = firstObject(json);
  const items = listItems(root).map((d) => ({
    id: String(d["특별행정심판재결례일련번호"] ?? d["행정심판재결례일련번호"] ?? d["id"] ?? ""),
    name: lawText(d["사건명"]),
    claimNo: String(d["청구번호"] ?? ""),
    decidedAt: String(d["의결일자"] ?? "").replace(/\./g, "-"),
    kind: String(d["재결구분명"] ?? ""),
  }));
  return { total: Number(root["totalCnt"] ?? items.length) || 0, page, perPage, items };
}

const searchTribunalShared = unstable_cache(fetchTribunalList, ["law-go-kr", "tt-search", "v2"], {
  revalidate: 6 * 60 * 60,
  tags: ["law-go-kr"],
});

// 법제처 ttSpecialDecc 검색은 낱말을 여러 개 넣으면 띄어쓰기까지 포함한 한 문구로 찾는다
// (2026-12-15 실호출: "분양 상생임대주택" 0건, "상생임대주택" 5건(조심 2026서2935 포함), "분양" 2,242건,
//  따옴표로 낱말마다 묶어도 0건). 그래서 여러 낱말이면 건수가 가장 적은 낱말로 목록을 받고,
// 사건명·청구번호에 나머지 낱말이 없으면 본문(getTribunal, 하루 캐시)을 열어 모든 낱말이 들어간 결정만 남긴다.
const TRIBUNAL_MULTI_MAX = 200; // 본문까지 확인하는 후보 수 상한 (최신순 앞에서부터)

export interface TribunalMultiList extends TribunalList {
  /** 목록을 받은 낱말 */
  pivot: string;
  /** 그 낱말이 들어간 결정 전체 건수 */
  candidates: number;
  /** 실제로 확인한 후보 수 (candidates 보다 작으면 최신 결정 일부만 확인) */
  checked: number;
  /** 이 날짜 이후 결정은 보관소(src/lib/tribunalDb.ts)에서 빠짐없이 찾았다 */
  since?: string;
}

/** 여러 낱말이 모두 (제목·청구번호·본문 어디든) 들어간 조세심판원 결정. 의결일자 최신순. */
export function searchTribunalAllTerms(terms: string[], page = 1, perPage = 20): Promise<TribunalMultiList> {
  const key = terms.join("\u0001");
  return cached(`ttmulti:${key}`, 6 * 60 * 60 * 1000, () => searchTribunalAllTermsShared(key)).then(
    (all) => pageOf(all, page, perPage),
    async (err) => {
      // 법제처가 멈췄을 때만 여기로 온다. 이 결과는 캐시에 넣지 않는다.
      const kept = await searchTribunalKept(terms, page, perPage);
      if (!kept) throw err;
      return { ...kept, pivot: "", candidates: 0, checked: 0 };
    },
  );
}

/** 보관해 둔 최근 결정에서만 찾는다 (법제처에 연결하지 못했을 때). 보관소도 못 쓰면 null. */
export async function searchTribunalKept(terms: string[], page: number, perPage: number): Promise<TribunalList | null> {
  const db = await searchTribunalDb(terms);
  if (!db) return null;
  return { total: db.total, page, perPage, items: db.items.slice((page - 1) * perPage, page * perPage), onlySince: db.since };
}

/**
 * searchTribunalAllTerms 의 빠른 앞 단계: 본문은 열지 않고 사건명·청구번호에 모든 낱말이 든 결정만.
 * 목록 호출 몇 번(보통 2~4번)이라 수 초 안에 끝난다. 본문 확인(최대 200건)이 끝나기 전에 먼저 보여 주는 용도.
 * 최근 결정 보관소에서 찾은 것이 있으면 그것(본문까지 확인한 결과)을 먼저 보인다.
 * 여기서 찾은 결정은 전체 결과에도 반드시 들어 있다(전체 결과는 같은 후보에서 제목 일치 + 본문 일치).
 */
export async function searchTribunalTitleTerms(terms: string[], page = 1, perPage = 20): Promise<TribunalMultiList> {
  // 보관해 둔 최근 결정은 본문까지 바로 찾는다. 하나도 없을 때만 제목 일치로 넘어간다.
  const db = await searchTribunalDb(terms);
  if (db?.items.length) return pageOf({ ...db, page: 1, perPage: 0, pivot: "", candidates: 0, checked: 0 }, page, perPage);
  const key = terms.join("\u0001");
  let p: TribunalMultiPool;
  try {
    p = await tribunalMultiPool(key);
  } catch (err) {
    if (!db) throw err; // 보관소는 읽었으면 그 결과(0건)로 두고, 이어지는 전체 결과가 기준일을 알린다
    return pageOf({ ...db, page: 1, perPage: 0, pivot: "", candidates: 0, checked: 0 }, page, perPage);
  }
  const items = p.pool.filter((it) => p.hasAll(`${it.name} ${it.claimNo}`));
  return pageOf(
    { total: items.length, page: 1, perPage: items.length, items, pivot: p.pivot, candidates: p.candidates, checked: p.pool.length },
    page,
    perPage,
  );
}

function pageOf(all: TribunalMultiList, page: number, perPage: number): TribunalMultiList {
  return { ...all, page, perPage, items: all.items.slice((page - 1) * perPage, page * perPage) };
}

interface TribunalMultiPool {
  terms: string[];
  pivot: string;
  candidates: number;
  pool: TribunalSummary[];
  hasAll: (text: string) => boolean;
}

/** 건수가 가장 적은 낱말로 받은 최신 후보(최대 TRIBUNAL_MULTI_MAX건). 목록 호출은 searchTribunal 캐시를 탄다. */
function tribunalMultiPool(key: string): Promise<TribunalMultiPool> {
  return cached(`ttpool:${key}`, 6 * 60 * 60 * 1000, async () => {
    const terms = key.split("\u0001");
    const firsts = await Promise.all(terms.map((t) => searchTribunal(t, 1, 100)));
    let pick = 0;
    firsts.forEach((f, i) => {
      if (f.total < firsts[pick].total) pick = i;
    });
    const pivot = terms[pick];
    const candidates = firsts[pick].total;
    const list = candidates ? [...firsts[pick].items] : [];
    for (let p = 2; candidates && list.length < Math.min(candidates, TRIBUNAL_MULTI_MAX); p++) {
      const more = await searchTribunal(pivot, p, 100);
      if (!more.items.length) break;
      list.push(...more.items);
    }
    const norm = (s: string) => s.replace(/\s+/g, "");
    const need = terms.map(norm);
    const hasAll = (text: string) => {
      const t = norm(text);
      return need.every((w) => t.includes(w));
    };
    return { terms, pivot, candidates, pool: list.slice(0, TRIBUNAL_MULTI_MAX), hasAll };
  });
}

const searchTribunalAllTermsShared = unstable_cache(
  async (key: string): Promise<TribunalMultiList> => {
    const { pivot, candidates, pool, hasAll } = await tribunalMultiPool(key);
    const ids = pool.map((it) => it.id);
    // 보관소에 있는 결정은 거기서 본문까지 확인했으므로 다시 열지 않는다. 둘 중 하나라도 못 읽으면 모두 법제처에서 연다.
    const [found, known] = await Promise.all([searchTribunalDb(key.split("\u0001")), knownTribunalIds(ids)]);
    const db = found && known ? found : null;
    if (!candidates) return { total: 0, page: 1, perPage: 0, items: [], pivot, candidates, checked: 0 };

    const keep: boolean[] = new Array(pool.length).fill(false);
    const inDb = db ? known! : new Set<string>();
    let next = 0;
    const worker = async () => {
      while (next < pool.length) {
        const i = next++;
        const it = pool[i];
        if (inDb.has(it.id)) continue;
        if (hasAll(`${it.name} ${it.claimNo}`)) {
          keep[i] = true;
          continue;
        }
        try {
          const d = await inLane("scan", () => getTribunal(it.id));
          if (d) keep[i] = hasAll([d.name, d.claimNo, d.summary, d.order, d.claim, d.reason, d.relatedLaws, d.refDecisions].join(" "));
        } catch {
          // 본문을 못 받은 결정은 뺀다
        }
      }
    };
    await Promise.all(Array.from({ length: 10 }, worker));
    const older = pool.filter((_, i) => keep[i]);
    if (!db) return { total: older.length, page: 1, perPage: older.length, items: older, pivot, candidates, checked: pool.length };
    const items = [...db.items, ...older].sort((a, b) => b.decidedAt.localeCompare(a.decidedAt) || Number(b.id) - Number(a.id));
    return { total: items.length, page: 1, perPage: items.length, items, pivot, candidates, checked: pool.length, since: db.since };
  },
  ["law-go-kr", "tt-multi", "v3"],
  { revalidate: 6 * 60 * 60, tags: ["law-go-kr"] },
);

export interface TribunalDetail {
  id: string;
  name: string;
  claimNo: string;
  decidedAt: string;
  agency: string; // 처분청
  taxItem: string; // 세목
  kind: string; // 재결례유형명
  summary: string; // 재결요지
  order: string; // 주문
  claim: string; // 청구취지
  reason: string; // 이유
  relatedLaws: string; // 관련법령
  refDecisions: string; // 참조결정
}

/** 법제처 자료에 사건명이 비어 있는 결정의 제목 자리에 쓰는 글자. */
export const NO_TRIBUNAL_NAME = "제목 없는 결정";

/** 조세심판원 재결례 본문. 없으면 null. 법제처에서 못 받으면 보관해 둔 최근 결정 원문을 쓴다. */
export async function getTribunal(id: string): Promise<TribunalDetail | null> {
  try {
    return await cached(`tt-detail:${id}`, DAY, () => getTribunalShared(id));
  } catch (err) {
    const kept = await readStored<TribunalDetail>(tribunalStoreKey(id));
    if (kept) return kept.value;
    throw err;
  }
}

/** 캐시를 거치지 않는 본문 호출 (새벽 수집용). */
export async function fetchTribunalDetail(id: string, wait?: DrfWait): Promise<TribunalDetail | null> {
  const d = firstObject(await drf("lawService.do", { target: "ttSpecialDecc", ID: id }, wait));
  // 사건명 없이 주문·이유만 오는 결정이 있다(2026-12-25 실측: 최근 1,197건 중 11건, 예 2105107).
  if (!["사건명", "재결요지", "주문", "이유"].some((k) => lawText(d[k]))) return null;
  return {
    id,
    name: lawText(d["사건명"]),
    claimNo: String(d["청구번호"] ?? d["사건번호"] ?? ""),
    decidedAt: ymd(d["의결일자"]),
    agency: lawText(d["처분청"]),
    taxItem: lawText(d["세목"]),
    kind: lawText(d["재결례유형명"]),
    summary: lawText(d["재결요지"]),
    order: lawText(d["주문"]),
    claim: lawText(d["청구취지"]),
    reason: lawText(d["이유"]),
    relatedLaws: lawText(d["관련법령"]),
    refDecisions: lawText(d["참조결정"]),
  };
}

const getTribunalShared = unstable_cache((id: string) => fetchTribunalDetail(id), ["law-go-kr", "tt-detail", "v3"], {
  revalidate: CACHE_SECONDS,
  tags: ["law-go-kr"],
});

// ───────────────────────── 위임 행정규칙 (훈령·고시·예규) ─────────────────────────
//
// 위임 법령 조회(target=lsDelegated, ID=법령ID). 2026-12-13 실호출로 확인한 구조:
// { lsDelegated: { 법령: { 법령정보, 위임조문정보: [{ 조정보: { 조문번호, 조문가지번호 },
//   위임정보: { 위임구분, 위임행정규칙조문정보: { 위임행정규칙제목, 위임행정규칙일련번호, 라인텍스트, 링크텍스트, 조항호목 } } }] } } }
// 항목이 하나면 객체, 여럿이면 배열로 온다.
// 주의: 같은 날 국가법령정보센터 웹 화면의 '위임행정규칙' 목록은 현행본(2026년 고시·훈령 제417호)을 보여 주는데
// 이 API 는 옛 판 일련번호(2022~2024년 고시, 훈령 옛 판)를 돌려줬다. 그래서 resolveAdmRule 로 현행본을 다시 찾는다.

/** 법령 조문의 위임 문구 하나가 가리키는 행정규칙 (API 가 준 그대로) */
export interface DelegatedAdmRule {
  /** 조 키 "3", "4-2" */
  jo: string;
  /** 조항호목 "제4조제1항제1호의2" */
  loc: string;
  linkText: string;
  lineText: string;
  serial: string;
  title: string;
}

/** 화면에 보여 줄 행정규칙 */
export interface AdmRuleInfo {
  serial: string;
  title: string;
  /** 훈령·예규·고시 … */
  kind: string;
  /** 발령번호 (예: 행정안전부훈령 제417호) */
  no: string;
  /** 시행일 YYYY-MM-DD */
  effectiveAt: string;
  url: string;
  /**
   * current: 국가법령정보센터가 현행으로 표시한 판 (위임 정보의 일련번호이거나 같은 행정규칙ID 의 현행본)
   * unverified: 현행본을 확인하지 못해 위임 정보 그대로 (옛 판일 수 있음)
   */
  status: "current" | "unverified";
  /** 위임 정보가 가리킨 원래 행정규칙 제목 (현행본과 다를 때) */
  original?: string;
}

function findDeep(v: unknown, test: (o: Raw) => boolean, depth = 0): Raw | undefined {
  if (!v || typeof v !== "object" || depth > 6) return undefined;
  if (!Array.isArray(v) && test(v as Raw)) return v as Raw;
  for (const x of Array.isArray(v) ? v : Object.values(v as Raw)) {
    const hit = findDeep(x, test, depth + 1);
    if (hit) return hit;
  }
  return undefined;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

export function parseDelegatedAdmRules(json: unknown): DelegatedAdmRule[] {
  const law = findDeep(json, (o) => "위임조문정보" in o);
  if (!law) throw new LawApiError("위임 법령 정보를 찾지 못했습니다.");
  const out: DelegatedAdmRule[] = [];
  for (const row of asArray(law["위임조문정보"] as Raw | Raw[])) {
    const jo = (row["조정보"] ?? {}) as Raw;
    const key = joKey(jo["조문번호"], jo["조문가지번호"]);
    if (!key) continue;
    for (const info of asArray(row["위임정보"] as Raw | Raw[])) {
      for (const a of asArray(info["위임행정규칙조문정보"] as Raw | Raw[])) {
        const serial = str(a["위임행정규칙일련번호"]);
        const linkText = str(a["링크텍스트"]);
        if (!/^\d+$/.test(serial) || !linkText) continue;
        out.push({
          jo: key,
          loc: str(a["조항호목"]),
          linkText,
          lineText: str(a["라인텍스트"]),
          serial,
          title: str(a["위임행정규칙제목"]),
        });
      }
    }
  }
  return out;
}

/** 법령의 위임 행정규칙 목록 (작은 결과만 캐시, 하루) */
export function getDelegatedAdmRules(lawId: string): Promise<DelegatedAdmRule[]> {
  return cached(`lsdeleg:${lawId}`, DAY, () => delegatedAdmRulesShared(lawId));
}

const delegatedAdmRulesShared = unstable_cache(
  async (lawId: string): Promise<DelegatedAdmRule[]> => {
    const load = async () => parseDelegatedAdmRules(await drf("lawService.do", { target: "lsDelegated", ID: lawId }));
    return lawStoreConfigured() ? storedOrFetch(`lsdeleg-${lawId}`, load) : load();
  },
  ["law-go-kr", "lsdeleg", "v2"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

function ymd8(v: unknown): string {
  const d = str(v).replace(/\D/g, "");
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : "";
}

export function admRulePublicUrl(serial: string): string {
  return `${BASE}/admRulInfoP.do?admRulSeq=${serial}`;
}

/** 행정규칙 본문 조회(target=admrul) 응답의 기본정보 */
interface AdmRuleBase {
  serial: string;
  id: string;
  title: string;
  kind: string;
  no: string;
  issuedAt: string;
  effectiveAt: string;
  current?: boolean;
}

export function parseAdmRuleBase(json: unknown): AdmRuleBase | undefined {
  const b = findDeep(json, (o) => "행정규칙명" in o && ("행정규칙일련번호" in o || "행정규칙ID" in o));
  if (!b) return undefined;
  const cur = str(b["현행여부"]);
  const kind = str(b["행정규칙종류"]);
  const no = str(b["발령번호"]);
  return {
    serial: str(b["행정규칙일련번호"]),
    id: str(b["행정규칙ID"]),
    title: str(b["행정규칙명"]),
    kind,
    no: no && kind && !no.includes(kind) ? `${str(b["소관부처명"])}${kind} 제${no.replace(/^제|호$/g, "")}호` : no,
    issuedAt: ymd8(b["발령일자"]),
    effectiveAt: ymd8(b["시행일자"]),
    current: cur ? /^(Y|현행)$/.test(cur) : undefined,
  };
}

/**
 * 위임 정보가 가리킨 행정규칙의 현행본.
 * 행정규칙일련번호는 판(版)마다 새로 붙고, 행정규칙ID 는 개정·연도별 재고시를 거쳐도 같은 계보 번호다
 * (2026-12-13 실호출: 2022년 오피스텔 고시와 2026년 고시가 같은 ID 80260, 기준가격 정기·재산정 고시도 같은 ID 80259).
 * 1. 일련번호로 본문 조회 → 현행여부 Y 이면 그대로
 * 2. 아니면 같은 행정규칙ID(LID)로 조회 → 현행본
 * 3. 확인하지 못하면 위임 정보 그대로(unverified)
 */
export function resolveAdmRule(serial: string, title: string): Promise<AdmRuleInfo> {
  return cached(`admrule:${serial}`, DAY, () => admRuleShared(serial, title));
}

const admRuleShared = unstable_cache(
  async (serial: string, title: string): Promise<AdmRuleInfo> => {
    const load = () => resolveAdmRuleNow(serial, title);
    return lawStoreConfigured() ? storedOrFetch(`admrule-${serial}`, load) : load();
  },
  ["law-go-kr", "admrule", "v2"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);

async function resolveAdmRuleNow(serial: string, title: string): Promise<AdmRuleInfo> {
  const toInfo = (b: AdmRuleBase, status: AdmRuleInfo["status"]): AdmRuleInfo => ({
    serial: b.serial || serial,
    title: b.title || title,
    kind: b.kind,
    no: b.no,
    effectiveAt: b.effectiveAt,
    url: admRulePublicUrl(b.serial || serial),
    status,
    original: b.serial && b.serial !== serial && b.title !== title ? title : undefined,
  });
  let base: AdmRuleBase | undefined;
  try {
    base = parseAdmRuleBase(await drf("lawService.do", { target: "admrul", ID: serial }));
    if (base?.current) return toInfo(base, "current");
    if (base?.id) {
      const now = parseAdmRuleBase(await drf("lawService.do", { target: "admrul", LID: base.id }));
      if (now?.serial && now.current) return toInfo(now, "current");
    }
  } catch {
    // 아래에서 위임 정보 그대로 보여 준다.
  }
  return base
    ? toInfo(base, "unverified")
    : { serial, title, kind: "", no: "", effectiveAt: "", url: admRulePublicUrl(serial), status: "unverified" };
}

// ───────────────────────── 행정규칙(고시) 본문 → 법령 화면 ─────────────────────────

/**
 * 행정규칙 현행본 본문을 법령 화면(LawText)이 그리는 꼴로 (회계 메뉴의 중소기업회계기준 등).
 * 행정규칙ID(LID)로 조회하면 개정·재고시가 있어도 현행본이 온다(2026-12-20 노트북 실호출: 41522·61007·54853 현행여부 Y).
 * 메모리 → 데이터 캐시(하루) → 영구 저장소 → 법제처 순서는 getLawDocument 와 같다.
 * 저장하는 것은 원문이 아니라 읽은 결과라, lib/admRuleDoc 의 나누는 규칙을 바꾸면 세 키의 버전(v2)을 함께 올린다.
 */
export type { AdmRuleDocument };
export function getAdmRuleDocument(admRuleId: string): Promise<AdmRuleDocument> {
  return cached(`admrul-doc-v4:${admRuleId}`, DAY, () => admRuleDocShared(admRuleId));
}

const admRuleDocShared = unstable_cache(
  async (admRuleId: string): Promise<AdmRuleDocument> => {
    const load = async () => parseAdmRuleDocument(await drf("lawService.do", { target: "admrul", LID: admRuleId }), admRulePublicUrl);
    return lawStoreConfigured() ? storedOrFetch(`admrul-doc-v4-${admRuleId}`, load) : load();
  },
  ["law-go-kr", "admrul-doc", "v4"],
  { revalidate: CACHE_SECONDS, tags: ["law-go-kr"] },
);
