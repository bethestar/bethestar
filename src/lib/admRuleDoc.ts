import type { LawAddendum, LawAppendix, LawArticle, LawDocument, LawHeading, LawLine } from "./lawGoKr";

/**
 * 행정규칙(고시·훈령) 본문 응답(target=admrul) → 법령 화면(LawText)이 그리는 LawDocument.
 *
 * 2026-12-20 노트북 실호출(중소기업회계기준 41522·공익법인회계기준 61007·공동주택 회계처리기준 54853)로 확인한 구조:
 *   { AdmRulService: { 행정규칙기본정보, 조문내용: string[], 부칙, 별표: { 별표단위[] }, 첨부파일 } }
 * - 조문내용: 장 제목("제1장 총칙")이 따로 한 항목. 조문 항목 안에 줄바꿈이 없고
 *   항(①)·호("1.")·목("가.")이 구분자 없이 이어 붙어 있다 ("…다음 각 목과 같이 구분하여 표시한다.가. 사업수익나. 사업비용").
 *   그래서 번호를 순서대로(①→②, 1.→2., 가.→나.) 따라가며 그 자리에서만 나눈다. 글자는 하나도 버리지 않는다.
 * - 부칙: 부칙공포일자·부칙공포번호·부칙내용이 문자열(41522) 또는 같은 길이의 배열(61007·54853).
 * - 별표단위: 별표제목·별표번호·별표가지번호·별표구분("서식"·"별지"·"별표")·별표서식파일링크·별표서식PDF파일링크(없을 수 있음).
 * - 첨부파일: 첨부파일명[]·첨부파일링크[] (http://law.go.kr/… 절대 주소).
 */

type Raw = Record<string, unknown>;

const BASE = "https://www.law.go.kr";
const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
const MOK = "가나다라마바사아자차카타파하";

export interface AdmRuleAttachment {
  name: string;
  url: string;
}

export interface AdmRuleDocument extends LawDocument {
  /** 고시 원본 파일(개정문·고시안 PDF·HWP 등) */
  attachments: AdmRuleAttachment[];
}

function s(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && !Array.isArray(v) && "content" in (v as Raw)) return String((v as Raw).content ?? "");
  return String(v);
}

function list(v: unknown): unknown[] {
  if (v === null || v === undefined || v === "") return [];
  return Array.isArray(v) ? v : [v];
}

function ymd(v: unknown): string {
  const d = s(v).replace(/\D/g, "");
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : "";
}

/** 상대 주소(/LSW/…)·http 주소를 https://www.law.go.kr/… 로. */
function absUrl(v: unknown): string {
  const raw = Array.isArray(v) ? s(v[0]) : s(v);
  const u = raw.trim();
  if (!u) return "";
  if (u.startsWith("/")) return `${BASE}${u}`;
  return u.replace(/^https?:\/\/(www\.)?law\.go\.kr/, BASE);
}

interface Mark {
  at: number;
  depth: 0 | 1 | 2 | 3;
  hang?: number;
  ho?: number;
  mok?: number;
  sub?: number;
  /** 호 가지번호(2의2 → 2) */
  branch?: number;
}

/**
 * 한 줄로 이어 붙은 조문 본문에서 항·호·목이 시작하는 자리를 찾는다.
 * - 항: 다음 차례 원문자(처음은 ①)
 * - 호: 다음 차례 "n." (처음은 "1."). 앞이 숫자이거나 "2018. 1." 같은 날짜면 호가 아니다. 뒤에 글자나 공백이 와야 한다.
 *   첫 "1."은 문장 끝(".", ":", ")", 공백) 뒤에서만 시작한다.
 * - 목: 지금 호 안에서 다음 차례 "가." (처음은 "가."). 뒤에 공백이 와야 한다. 첫 "가."는 문장 끝·공백 뒤이거나,
 *   앞 낱말에 붙어 있으면 같은 호 안에 "나. "가 이어 나올 때만 시작한다.
 *   "가. 사업수익나. 사업비용"처럼 앞 글자가 한글이어도 차례가 맞으면 나눈다.
 * - 목 아래: 지금 목 안에서 다음 차례 "1)" (처음은 "1)"). 첫 "1)"은 문장 끝·공백 뒤이거나, 같은 목 안에 "2)"가 이어 나올 때만.
 * 문장 끝에는 개정 표시 "<개정 2022. 5. 3.>"의 ">"도 든다(외부감사 및 회계 등에 관한 규정 제14조⑨ "…있다.<개정 …>1. …").
 */
export function findMarks(text: string): Mark[] {
  const marks: Mark[] = [];
  let hang = 0;
  let ho = 0;
  let mok = 0;
  let sub = 0;
  // 괄호 깊이: "(… 업무를 말한다. 이하 같다)"처럼 괄호 안의 "다."·"1." 등은 호·목 기호가 아니다(외부감사규정 제23조①1호나목).
  let paren = 0;
  const startOk = (i: number) => i === 0 || /[.:)\]\s」』>〉]/.test(text[i - 1]);
  // 공동주택 회계처리기준처럼 "1. 지출결의서가. 지출결의서의 …나. 참고란에는 …" — 첫 "가."가 앞 낱말에 붙어 있으면
  // 같은 호 안(다음 호·항 번호 전)에 "나. "가 이어 나올 때만 목으로 본다 ("평가. " 같은 낱말 끝과 구별).
  const mokFollows = (i: number) => {
    const rest = text.slice(i + 2);
    const stops = [rest.indexOf(`${ho + 1}.`), CIRCLED[hang] ? rest.indexOf(CIRCLED[hang]) : -1].filter((x) => x >= 0);
    const scope = stops.length ? rest.slice(0, Math.min(...stops)) : rest;
    return /나\.\s/.test(scope);
  };
  // 목 아래 "1)"이 앞 낱말에 붙어 있으면("…사람1) 재무…사람2) 「고등교육법」…") 같은 목 안에 "2)"가 이어 나올 때만 나눈다.
  const subFollows = (i: number) => {
    const rest = text.slice(i + 2);
    const stops = [rest.indexOf(`${MOK[mok]}.`), rest.indexOf(`${ho + 1}.`), CIRCLED[hang] ? rest.indexOf(CIRCLED[hang]) : -1].filter((x) => x >= 0);
    const scope = stops.length ? rest.slice(0, Math.min(...stops)) : rest;
    return /(^|\D)2\)/.test(scope);
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    // 항 (괄호 깊이를 0으로 되돌린다: 닫히지 않은 괄호가 뒤 항까지 막지 않게)
    const nextHang = CIRCLED[hang];
    if (nextHang && ch === nextHang) {
      hang += 1;
      ho = 0;
      mok = 0;
      sub = 0;
      paren = 0;
      marks.push({ at: i, depth: 0, hang });
      continue;
    }
    if (ch === "(" || ch === "（") paren += 1;
    if (paren > 0) {
      if (ch === ")" || ch === "）") paren -= 1;
      continue;
    }
    // 호
    const hoStr = `${ho + 1}.`;
    if (text.startsWith(hoStr, i) && (i === 0 || !/\d/.test(text[i - 1]))) {
      const after = text[i + hoStr.length];
      const before = text.slice(Math.max(0, i - 4), i);
      const dateLike = /\d\.\s*$/.test(before);
      const okAfter = after !== undefined && !/\d/.test(after);
      if (okAfter && !dateLike && (ho > 0 || startOk(i))) {
        ho += 1;
        mok = 0;
        sub = 0;
        marks.push({ at: i, depth: 1, hang: hang || undefined, ho });
        i += hoStr.length - 1;
        continue;
      }
    }
    // 호 가지번호 "2의2." (지금 호 번호 뒤에 붙는 것만)
    if (ho > 0 && !/\d/.test(text[i - 1] ?? "")) {
      const m = /^(\d+)의(\d+)\.(?!\d)/.exec(text.slice(i, i + 12));
      if (m && Number(m[1]) === ho) {
        mok = 0;
        sub = 0;
        marks.push({ at: i, depth: 1, hang: hang || undefined, ho, branch: Number(m[2]) });
        i += m[0].length - 1;
        continue;
      }
    }
    // 목
    const nextMok = MOK[mok];
    if (ho > 0 && nextMok && ch === nextMok && text[i + 1] === "." && /\s/.test(text[i + 2] ?? "") && (mok > 0 || startOk(i) || mokFollows(i))) {
      mok += 1;
      sub = 0;
      marks.push({ at: i, depth: 2, hang: hang || undefined, ho, mok });
      i += 1;
      continue;
    }
    // 목 아래 1) 2)
    const subStr = `${sub + 1})`;
    if (mok > 0 && text.startsWith(subStr, i) && (i === 0 || !/[\d(（]/.test(text[i - 1])) && (sub > 0 || startOk(i) || subFollows(i))) {
      sub += 1;
      marks.push({ at: i, depth: 3, hang: hang || undefined, ho, mok, sub });
      i += subStr.length - 1;
      continue;
    }
  }
  return marks;
}

/** 이어 붙은 본문을 항·호·목 줄로 나눈다. 첫 줄(머리말)은 depth 0. */
export function splitClauses(text: string): LawLine[] {
  const marks = findMarks(text);
  const lines: LawLine[] = [];
  const head = text.slice(0, marks[0]?.at ?? text.length).trim();
  lines.push({ depth: 0, text: head, loc: {} });
  marks.forEach((m, k) => {
    const end = marks[k + 1]?.at ?? text.length;
    const t = text.slice(m.at, end).trim();
    const loc = { ...(m.hang ? { hang: m.hang } : {}), ...(m.ho ? { ho: m.branch ? `${m.ho}-${m.branch}` : String(m.ho) } : {}), ...(m.mok ? { mok: MOK[m.mok - 1] } : {}) };
    lines.push({ depth: m.depth, text: t, loc: loc as LawLine["loc"] });
  });
  return lines;
}

const ARTICLE_HEAD = /^제\s*(\d+)\s*조(?:\s*의\s*(\d+))?\s*(?:\(([^)]*)\))?/;
const HEADING = /^제\s*\d+\s*(편|장|절|관)(?:\s|$)/;

function parseArticle(text: string, idx: number): LawArticle {
  const m = text.match(ARTICLE_HEAD)!;
  const no = m[1];
  const branch = m[2] ?? "";
  const label = `제${no}조${branch ? `의${branch}` : ""}`;
  const headLen = m[0].length;
  const lines = splitClauses(text.slice(headLen));
  // 첫 줄은 법령 응답처럼 "제n조(제목) …" 머리말을 붙여 둔다 (화면이 머리말을 떼고 그린다).
  lines[0] = { ...lines[0], text: `${m[0]}${lines[0].text ? ` ${lines[0].text}` : ""}` };
  return {
    kind: "article",
    key: `art-${idx}-${label}`,
    anchor: `a${no}${branch ? `-${branch}` : ""}`,
    label,
    title: (m[3] ?? "").trim(),
    lines,
    note: "",
    deleted: /^\s*삭제/.test(text.slice(headLen)),
  };
}

/** 부칙 내용 "부칙 <제2013-29호,2013. 2. 1.>제1조(시행일) …제2조(…) ① …" → 줄들 (머리말 뺌). */
export function splitAddendumBody(body: string): string[] {
  const text = body.replace(/^\s*부\s*칙\s*(?:\([^)]*\))?\s*(?:<[^>]*>)?\s*/, "");
  // 조 단위로 먼저 자른다: 제1조( → 제2조( … 차례대로만
  const starts: number[] = [];
  let k = 1;
  for (let i = 0; i < text.length; i++) {
    const re = new RegExp(`^제${k}조\\s*\\(`);
    if (re.test(text.slice(i, i + 12))) {
      starts.push(i);
      k += 1;
    }
  }
  const parts = starts.length && starts[0] === 0 ? starts.map((st, j) => text.slice(st, starts[j + 1] ?? text.length)) : [text];
  const out: string[] = [];
  for (const part of parts) {
    const m = part.match(ARTICLE_HEAD);
    const headLen = m && starts.length ? m[0].length : 0;
    const lines = splitClauses(part.slice(headLen));
    lines.forEach((l, i) => {
      const t = i === 0 && headLen ? `${part.slice(0, headLen)} ${l.text}`.trim() : l.text;
      if (t) out.push(l.depth === 2 ? `  ${t}` : t);
    });
  }
  return out;
}

function parseAddenda(root: Raw): LawAddendum[] {
  const b = (root["부칙"] ?? {}) as Raw;
  const bodies = list(b["부칙내용"]).map(s);
  const dates = list(b["부칙공포일자"]).map(s);
  const nos = list(b["부칙공포번호"]).map(s);
  const seen = new Map<string, number>();
  return bodies
    .map((body, i) => ({ no: (nos[i] ?? "").replace(/^0+/, ""), date: ymd(dates[i]), lines: splitAddendumBody(body) }))
    .filter((a) => a.lines.length > 0)
    .sort((a, b2) => b2.date.localeCompare(a.date))
    .map((a) => {
      const base = `${a.date.replace(/-/g, "")}-${a.no || "0"}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return { key: n ? `${base}-${n}` : base, no: a.no, date: a.date, lines: a.lines };
    });
}

function parseAppendices(root: Raw, source: string): LawAppendix[] {
  const units = list(((root["별표"] ?? {}) as Raw)["별표단위"]) as Raw[];
  return units.map((u, i) => {
    const kind = s(u["별표구분"]);
    const type: LawAppendix["type"] = kind === "별표" ? "별표" : "서식";
    const n = parseInt(s(u["별표번호"]), 10);
    const br = parseInt(s(u["별표가지번호"]), 10);
    const num = Number.isFinite(n) ? `${n}${br ? `의${br}` : ""}` : "";
    const label = type === "별표" ? `[별표 ${num}]` : `[별지 제${num}호서식]`;
    return {
      type,
      key: `${source}-${s(u["별표키"]) || i}`,
      label,
      title: s(u["별표제목"]),
      pdfUrl: absUrl(u["별표서식PDF파일링크"]),
      fileUrl: absUrl(u["별표서식파일링크"]),
      source,
    };
  });
}

function parseAttachments(root: Raw): AdmRuleAttachment[] {
  const a = (root["첨부파일"] ?? {}) as Raw;
  const names = list(a["첨부파일명"]).map(s);
  const links = list(a["첨부파일링크"]).map((v) => absUrl(v));
  return names.map((name, i) => ({ name, url: links[i] ?? "" })).filter((x) => x.name && x.url);
}

export class AdmRuleParseError extends Error {}

export function parseAdmRuleDocument(json: unknown, publicUrl: (serial: string) => string): AdmRuleDocument {
  const root = (json as Raw)?.["AdmRulService"] as Raw | undefined;
  const info = (root?.["행정규칙기본정보"] ?? undefined) as Raw | undefined;
  if (!root || !info) throw new AdmRuleParseError("행정규칙 본문을 찾지 못했습니다.");
  const name = s(info["행정규칙명"]).replace(/\s*고시$/, "");
  const items: (LawHeading | LawArticle)[] = [];
  list(root["조문내용"]).forEach((v, idx) => {
    const text = s(v).trim();
    if (!text) return;
    if (ARTICLE_HEAD.test(text) && !HEADING.test(text)) items.push(parseArticle(text, idx));
    else if (HEADING.test(text)) {
      const lv = text.match(HEADING)![1] as "편" | "장" | "절" | "관";
      items.push({ kind: "heading", key: `h-${idx}`, level: { 편: 0, 장: 1, 절: 2, 관: 3 }[lv], text });
    } else {
      // 조 머리말이 없는 항목(조문형식이 아닌 규칙): 줄로 나눠 하나의 덩어리로 둔다.
      items.push({ kind: "article", key: `p-${idx}`, anchor: `p${idx}`, label: "", title: "", lines: splitClauses(text), note: "", deleted: false });
    }
  });
  const kind = s(info["행정규칙종류"]);
  const no = s(info["발령번호"]).replace(/^제|호$/g, "");
  const serial = s(info["행정규칙일련번호"]);
  return {
    id: `admrul-${s(info["행정규칙ID"])}`,
    name,
    kind,
    ministry: s(info["소관부처명"]),
    promulgatedAt: ymd(info["발령일자"]),
    promulgationNo: no ? `${kind} 제${no}호` : "",
    effectiveAt: ymd(info["시행일자"]),
    amendType: s(info["제개정구분명"]),
    items,
    appendices: parseAppendices(root, name),
    addenda: parseAddenda(root),
    sourceUrl: publicUrl(serial),
    attachments: parseAttachments(root),
  };
}
