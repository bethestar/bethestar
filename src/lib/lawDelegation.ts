// 법령 본문의 위임 문구("대통령령으로 정하는", "기획재정부령으로 정하는" 등)를 하위 법령 조문에 연결한다.
//
// 연결 원칙 (정확도가 우선이라 확실하지 않으면 특정 조문을 고르지 않는다):
// 1. 후보: 국가법령정보센터 3단비교(위임조문, target=thdCmp knd=2)가 그 조의 위임을 받았다고 표시한 하위 법령 조문만 쓴다.
// 2. 특정: 후보 조문의 각 항에서 상위 법령 인용("법 제20조제1항제6호", 시행규칙에서는 시행령을 "영 제38조제2항")을 찾아
//    위임 문구가 있는 자리(조·항·호·목)와 똑같이 가리키는 항을 고른다.
//    - 같은 자리에 위임 문구가 여럿이면, 하위 법령이 따옴표로 옮겨 적은 문구("대통령령으로 정하는 …")가
//      다른 위임 문구와 일치하는 항은 뺀다.
//    - 똑같이 가리키는 항이 없으면, 더 넓게 가리키는 인용("법 제20조")은 그 범위 안에서 아직 연결되지 않은
//      위임 문구가 딱 하나일 때만 그 문구에 연결한다.
// 3. 그래도 정하지 못하면 특정 조문 대신 3단비교의 후보 조문 목록만 보여 준다.
//
// 이 파일은 서버·브라우저 양쪽에서 쓰므로 런타임 의존성이 없다.

import type { LawArticle, LawDocument, LawLine, LawLoc } from "./lawGoKr";

export type DelegateLevel = "decree" | "rule";

export interface DelegationTarget {
  level: DelegateLevel;
  docId: string;
  docName: string;
  anchor: string; // a38
  label: string; // 제38조
  title: string;
  /** articleUnits() 기준 항 순번. 비어 있으면 조문 전체가 아니라 "목록"으로만 보여 준다. */
  units: number[];
  /** 하위 법령이 상위 조문을 가리킨 인용 (예: "법 제20조제1항제6호") */
  cites: string[];
}

/** 위임 행정규칙(훈령·고시·예규) 하나. lawGoKr.ts 의 AdmRuleInfo 와 같은 모양 (이 파일은 브라우저에서도 쓰여 따로 적는다). */
export interface AdmRuleTarget {
  serial: string;
  title: string;
  kind: string;
  no: string;
  effectiveAt: string;
  url: string;
  status: "current" | "unverified";
  original?: string;
}

export interface PhraseLink {
  start: number;
  end: number;
  /** admrul: "○○부장관이 정하는" 같은 문구 → 위임 행정규칙 (admrules 에 목록) */
  level: DelegateLevel | "admrul";
  /** matched: 인용으로 특정함, list: 특정하지 못해 3단비교 후보 목록만 */
  status: "matched" | "list";
  /** 시행령 화면의 후보: 같은 법률 조문에 함께 묶인 시행규칙 조문 */
  sibling?: boolean;
  targets: DelegationTarget[];
  /** level 이 admrul 일 때 국가법령정보센터 위임 법령 조회(lsDelegated)가 이 문구에 연결한 행정규칙 */
  admrules?: AdmRuleTarget[];
}

/** /api/law-article 응답 */
export interface LawArticleResponse {
  docName: string;
  label: string;
  title: string;
  /** 조 안의 일부만 보일 때 그 위치 ("제1항제2호나목") */
  part?: string;
  /** 인용했지만 현행 조문에 없는 항·호 ("제3호", "제2항·제3항") */
  missing?: string;
  /** 삭제된 조문 */
  deleted?: boolean;
  /** 이 사이트에서 그 법령을 보는 주소 (메뉴에 있는 법령만) */
  sitePath?: string;
  units: { hang?: number; lines: { depth: number; text: string; links?: PhraseLink[]; figs?: LawLine["figs"] }[] }[];
  /** 펼친 상자 안에서 한 번 더 펼치기 위한 정보 (조문 인용·위임 문구 링크) */
  nest?: {
    level: "law" | "decree" | "rule";
    self: { id: string; name: string };
    anchors: string[];
    family: Partial<Record<"law" | "decree" | "rule", { id: string; name: string; href: string }>>;
    hrefs: Partial<Record<DelegateLevel, string>>;
  };
}

/** 조문 앵커 → 줄 번호 → 위임 문구 링크 */
export type DelegationMap = Record<string, Record<number, PhraseLink[]>>;

// ───────────────────────── 화면 텍스트 ─────────────────────────

/** 첫 줄의 "제n조(제목)" 머리말은 조문 제목과 겹치므로 뺀다. */
export function stripArticleHead(text: string): string {
  return text.replace(/^제\d+조(?:의\d+)?\s*(?:\([^)]*\))?\s*/, "");
}

/** 화면에 보이는 줄 텍스트 (위임 문구의 위치도 이 텍스트 기준). */
export function displayLineText(line: LawLine, index: number): string {
  return index === 0 ? stripArticleHead(line.text) : line.text;
}

/** 조문을 항 단위로 나눈다. 항 번호가 없는 조문은 한 덩어리. 머리말만 있는 첫 줄(제목)은 버린다. */
export function articleUnits(article: LawArticle): { hang?: number; lines: { line: LawLine; index: number }[] }[] {
  const units: { hang?: number; lines: { line: LawLine; index: number }[] }[] = [];
  article.lines.forEach((line, index) => {
    const hang = line.loc?.hang;
    const last = units[units.length - 1];
    if (!last || (hang !== undefined && hang !== last.hang)) units.push({ hang, lines: [{ line, index }] });
    else last.lines.push({ line, index });
  });
  return units
    .map((u) => ({ ...u, lines: u.lines.filter(({ line, index }) => displayLineText(line, index).trim() !== "" || line.figs?.length) }))
    .filter((u) => u.lines.length > 0);
}

/** ["2","3"] → "제2항·제3항", ["2","3","4"] → "제2항부터 제4항까지", 가지번호 "2-2" → "제2호의2" */
function joinNos(nos: string[], unit: "항" | "호"): string {
  const one = (n: string) => {
    const [a, b] = n.split("-");
    return `제${a}${unit}${b ? `의${b}` : ""}`;
  };
  const plain = nos.every((n) => /^\d+$/.test(n));
  const consecutive = plain && nos.every((n, i) => i === 0 || Number(n) === Number(nos[i - 1]) + 1);
  if (nos.length > 2 && consecutive) return `${one(nos[0])}부터 ${one(nos[nos.length - 1])}까지`;
  return nos.map(one).join("·");
}

/**
 * 호가 표 안에 들어 있는 조문(인지세법 제3조제1항 등)은 호를 줄로 나누지 못한다.
 * 그때 "없는 호"라고 안내하면 틀리므로, 표(선 문자)나 그림이 있는 범위에서는 호 안내를 하지 않는다.
 */
function hasTable(units: ReturnType<typeof articleUnits>): boolean {
  return units.some((u) => u.lines.some(({ line }) => /[┌┬┐├┼┤└┴┘│─]/.test(line.text) || (line.figs?.length ?? 0) > 0));
}

/**
 * 인용 위치(항·호·목)에 맞는 조문 부분을 고른다. /api/law-article 과 링크 점검(links:check)이 같이 쓴다.
 * missing: 인용했지만 현행 조문에 없는 항·호 (개정으로 번호가 바뀐 경우 등). 화면 상자 아래 안내한다.
 */
export function pickArticleParts(
  art: LawArticle,
  { want = [], hangs = [], hos = [], mok }: { want?: number[]; hangs?: number[]; hos?: string[]; mok?: string },
): { picked: ReturnType<typeof articleUnits>; part: string; missing?: string } {
  const ho = hos.length === 1 ? hos[0] : undefined;
  const all = articleUnits(art);
  let picked = want.length ? want.filter((n) => n < all.length).map((n) => all[n]) : all;
  let part = "";
  // 인용했지만 현행 조문에 없는 항·호 (개정으로 번호가 바뀐 경우 등). 화면에 안내한다.
  const missing: string[] = [];
  if (hangs.length) {
    const h = all.filter((u) => u.hang !== undefined && hangs.includes(u.hang));
    const lost = hangs.filter((n) => !h.some((u) => u.hang === n)).map(String);
    if (lost.length) missing.push(joinNos(lost, "항"));
    if (h.length) {
      picked = h;
      // 원문에 있는 항만 제목에 쓴다 (인용한 항이 삭제·이동된 경우)
      part = joinNos(hangs.filter((n) => h.some((u) => u.hang === n)).map(String), "항");
    }
  }
  // 호·목까지 인용했으면 그 호(목)만. 못 찾으면 위 단계(항·조) 그대로.
  if (ho) {
    const pick = (withMok: boolean) =>
      picked
        .map((u) => ({ ...u, lines: u.lines.filter(({ line }) => line.loc?.ho === ho && (!withMok || line.loc?.mok === mok)) }))
        .filter((u) => u.lines.length);
    const byMok = mok ? pick(true) : [];
    const byHo = byMok.length ? byMok : pick(false);
    if (!byHo.length && !hasTable(picked)) missing.push(joinNos([ho], "호"));
    if (byHo.length) {
      picked = byHo;
      const [n, b] = ho.split("-");
      part += `제${n}호${b ? `의${b}` : ""}${byMok.length ? `${mok}목` : ""}`;
    }
  }
  if (hos.length > 1) {
    const byHo = picked
      .map((u) => ({ ...u, lines: u.lines.filter(({ line }) => line.loc?.ho !== undefined && hos.includes(line.loc.ho)) }))
      .filter((u) => u.lines.length);
    const lost = hos.filter((n) => !byHo.some((u) => u.lines.some(({ line }) => line.loc?.ho === n)));
    if (lost.length && !hasTable(picked)) missing.push(joinNos(lost, "호"));
    if (byHo.length) {
      picked = byHo;
      part += joinNos(hos.filter((n) => byHo.some((u) => u.lines.some(({ line }) => line.loc?.ho === n))), "호");
    }
  }
  return { picked, part, missing: missing.length ? missing.join(", ") : undefined };
}

/** 조 키 "20", "9-2" (앵커 a20, a9-2 와 같은 꼴) */
function articleKey(anchor: string): string {
  return anchor.replace(/^a/, "");
}

function keyLabel(key: string): string {
  const [n, b] = key.split("-");
  return `제${n}조${b ? `의${b}` : ""}`;
}

// ───────────────────────── 위임 문구 찾기 ─────────────────────────

export interface Phrase {
  start: number;
  end: number;
  level: DelegateLevel;
  text: string;
}

/**
 * "대통령령으로 정하는", "대통령령이 정하는", "기획재정부령으로 정한다", "총리령으로 정하는" …
 * 링크는 "…령으로 정하는"까지(어절 끝)만 건다.
 */
const PHRASE_RE = /(?<![가-힣])(대통령령|총리령|[가-힣]{1,12}부령)(?:으로|이)\s?정[가-힣]*/g;

export function findPhrases(text: string): Phrase[] {
  const out: Phrase[] = [];
  for (const m of text.matchAll(PHRASE_RE)) {
    const start = m.index ?? 0;
    out.push({ start, end: start + m[0].length, level: m[1] === "대통령령" ? "decree" : "rule", text: m[0] });
  }
  return out;
}

// ───────────────────────── 상위 법령 인용 찾기 ─────────────────────────

export interface Cite {
  art: string; // "20", "9-2"
  hang?: number;
  ho?: string; // "6", "22-2"
  mok?: string;
  quote?: string; // 인용 바로 뒤 "…"에 옮겨 적은 상위 법령 문구
  text: string; // 화면 표시용 "법 제20조제1항제6호"
}

type Level = "art" | "hang" | "ho" | "mok";
const LEVELS: Level[] = ["art", "hang", "ho", "mok"];

const TOKEN_RE: Record<Level, RegExp> = {
  art: /^제\s?(\d+)조(?:의(\d+))?/,
  hang: /^제(\d+)항/,
  ho: /^제(\d+)호(?:의(\d+))?/,
  mok: /^([가-힣])목/,
};

type Ref = Partial<Record<Level, string>>;

function readRef(s: string, inherit: Ref): { ref: Ref; len: number; first?: Level; last?: Level } {
  let pos = 0;
  const ref: Ref = {};
  let first: Level | undefined;
  let last: Level | undefined;
  for (const lv of LEVELS) {
    const m = s.slice(pos).match(TOKEN_RE[lv]);
    if (!m) {
      if (first) continue; // 중간 단계를 건너뛸 수 있다 (제20조제6호)
      continue;
    }
    if (!first) first = lv;
    last = lv;
    ref[lv] = lv === "mok" ? m[1] : `${parseInt(m[1], 10)}${m[2] ? `-${parseInt(m[2], 10)}` : ""}`;
    pos += m[0].length;
  }
  if (!first) return { ref, len: 0 };
  // 시작 단계보다 위는 앞 인용에서 물려받는다 (제20조제1항 및 제3항 → 제20조제3항).
  const out: Ref = {};
  for (const lv of LEVELS) {
    if (LEVELS.indexOf(lv) < LEVELS.indexOf(first)) {
      if (inherit[lv] !== undefined) out[lv] = inherit[lv];
    } else if (ref[lv] !== undefined) out[lv] = ref[lv];
  }
  return { ref: out, len: pos, first, last };
}

function refText(prefix: string, r: Ref): string {
  const [an, ab] = (r.art ?? "").split("-");
  const [hn, hb] = (r.ho ?? "").split("-");
  return (
    `${prefix} 제${an}조${ab ? `의${ab}` : ""}` +
    (r.hang ? `제${r.hang}항` : "") +
    (r.ho ? `제${hn}호${hb ? `의${hb}` : ""}` : "") +
    (r.mok ? `${r.mok}목` : "")
  );
}

/**
 * 하위 법령 문장에서 상위 법령 인용을 찾는다. prefix 는 시행령에서 법률을 가리키는 "법", 시행규칙에서 시행령을 가리키는 "영".
 * "같은 법 제…"·"동법 제…"(다른 법률)와 "「○○법」 제…"(앞 글자가 한글·」)는 인용으로 보지 않는다.
 */
export function findCites(text: string, prefix: "법" | "영"): Cite[] {
  const out: Cite[] = [];
  const head = new RegExp(`(?<![가-힣」』])${prefix}\\s?(?=제\\s?\\d+조)`, "g");
  for (const m of text.matchAll(head)) {
    const at = m.index ?? 0;
    const before = text.slice(Math.max(0, at - 3), at);
    if (/(같은|동)\s?$/.test(before)) continue;
    let pos = at + m[0].length;
    const chain: Ref[] = [];
    let prev: Ref = {};
    for (;;) {
      const r = readRef(text.slice(pos), prev);
      if (!r.len || !r.ref.art) break;
      pos += r.len;
      // 범위: 제1호부터 제3호까지
      const range = text.slice(pos).match(/^\s*부터\s*/);
      if (range && r.last) {
        const r2 = readRef(text.slice(pos + range[0].length), r.ref);
        const until = text.slice(pos + range[0].length + r2.len).match(/^\s*까지/);
        if (r2.len && until && r2.first === r.last && /^\d+$/.test(r.ref[r.last] ?? "") && /^\d+$/.test(r2.ref[r.last] ?? "")) {
          const lv = r.last;
          const from = parseInt(r.ref[lv]!, 10);
          const to = parseInt(r2.ref[lv]!, 10);
          if (to >= from && to - from < 100) for (let i = from; i <= to; i++) chain.push({ ...r.ref, [lv]: String(i) });
          pos += range[0].length + r2.len + until[0].length;
          prev = r2.ref;
        } else {
          chain.push(r.ref);
          prev = r.ref;
        }
      } else {
        chain.push(r.ref);
        prev = r.ref;
      }
      const conj = text.slice(pos).match(/^\s*(?:및|또는|ㆍ|·|,|、|와|과)\s*(?=제\s?\d|[가-힣]목)/);
      if (!conj) break;
      pos += conj[0].length;
    }
    if (!chain.length) continue;
    const q = text.slice(pos).match(/^\s*(?:에서|의)?\s*[“"]([^”"]{2,300})[”"]/);
    for (const r of chain) {
      out.push({
        art: r.art!,
        hang: r.hang ? parseInt(r.hang, 10) : undefined,
        ho: r.ho,
        mok: r.mok,
        quote: q?.[1].trim(),
        text: refText(prefix, r),
      });
    }
  }
  return out;
}

// ───────────────────────── 연결 ─────────────────────────

function depthOf(x: { hang?: number; ho?: string; mok?: string }): number {
  return (x.hang !== undefined ? 1 : 0) + (x.ho !== undefined ? 1 : 0) + (x.mok !== undefined ? 1 : 0);
}

/** 인용 c 가 자리 L 을 정확히 가리키는지 */
function exactly(c: Cite, art: string, L: LawLoc): boolean {
  return c.art === art && c.hang === L.hang && c.ho === L.ho && c.mok === L.mok;
}

/** 인용 c 가 자리 L 을 포함하는 더 넓은 범위를 가리키는지 (정확히 같은 경우 제외) */
function covers(c: Cite, art: string, L: LawLoc): boolean {
  if (c.art !== art) return false;
  if (c.hang !== undefined && c.hang !== L.hang) return false;
  if (c.ho !== undefined && c.ho !== L.ho) return false;
  if (c.mok !== undefined && c.mok !== L.mok) return false;
  return depthOf(c) < depthOf(L);
}

interface Unit {
  article: LawArticle;
  index: number;
  cites: Cite[];
}

interface PagePhrase extends Phrase {
  article: string; // anchor
  line: number;
  loc: LawLoc;
  /** 위임 문구가 있는 줄 전체 (하위 법령의 따옴표 문구와 비교) */
  lineText: string;
}

/**
 * 하위 법령이 따옴표로 옮겨 적은 상위 법령 문구 q 가 이 위임 문구를 감싸는지.
 * 예: q = "사업장을 갖추는 등 대통령령으로 정하는 경우" 는 줄 안의 그 자리에 있는 "대통령령으로 정하는" 만 감싼다.
 * 띄어쓰기 차이는 무시한다.
 */
function quoteIs(q: string | undefined, p: PagePhrase): boolean {
  if (!q) return false;
  const nq = q.replace(/\s+/g, "");
  if (nq.length < 4) return false;
  const nl = p.lineText.replace(/\s+/g, "");
  const at = p.lineText.slice(0, p.start).replace(/\s+/g, "").length; // 공백을 뺀 위치
  for (let i = nl.indexOf(nq); i >= 0; i = nl.indexOf(nq, i + 1)) {
    if (i <= at && at < i + nq.length) return true;
  }
  return false;
}

export interface DelegationInput {
  /** 지금 보는 법령 (법률 또는 시행령) */
  page: LawDocument;
  pageLevel: "law" | "decree";
  /** 하위 법령 문서 */
  targets: Partial<Record<DelegateLevel, LawDocument>>;
  /** 3단비교 행 (법률 조 → 시행령 조·시행규칙 조) */
  rows: { law: string; decree: string[]; rule: string[] }[];
}

/** 페이지 조 키 → 레벨별 3단비교 후보 조 키 */
function candidatesFor(input: DelegationInput): Map<string, Partial<Record<DelegateLevel, string[]>>> {
  const out = new Map<string, Partial<Record<DelegateLevel, string[]>>>();
  if (input.pageLevel === "law") {
    for (const r of input.rows) out.set(r.law, { decree: r.decree, rule: r.rule });
  } else {
    // 시행령 조 D 의 시행규칙 후보 = 3단비교에서 D 와 같은 법률 조에 묶인 시행규칙 조
    for (const r of input.rows) {
      for (const d of r.decree) {
        const prev = out.get(d)?.rule ?? [];
        out.set(d, { rule: [...new Set([...prev, ...r.rule])] });
      }
    }
  }
  return out;
}

export function buildDelegationMap(input: DelegationInput): DelegationMap {
  const map: DelegationMap = {};
  const cands = candidatesFor(input);
  const prefix = input.pageLevel === "law" ? "법" : "영";

  // 하위 법령 조문의 항별 인용 (필요한 조만, 한 번씩)
  const unitCache = new Map<string, Unit[]>();
  const targetArticles: Partial<Record<DelegateLevel, Map<string, LawArticle>>> = {};
  for (const lv of ["decree", "rule"] as DelegateLevel[]) {
    const doc = input.targets[lv];
    if (!doc) continue;
    targetArticles[lv] = new Map(
      doc.items.filter((i): i is LawArticle => i.kind === "article" && !i.deleted).map((a) => [articleKey(a.anchor), a]),
    );
  }
  const unitsOf = (lv: DelegateLevel, key: string): Unit[] => {
    const ck = `${lv}:${key}`;
    const hit = unitCache.get(ck);
    if (hit) return hit;
    const art = targetArticles[lv]?.get(key);
    const units: Unit[] = art
      ? articleUnits(art).map((u, index) => ({
          article: art,
          index,
          cites: findCites(u.lines.map(({ line, index: i }) => displayLineText(line, i)).join("\n"), prefix),
        }))
      : [];
    unitCache.set(ck, units);
    return units;
  };

  for (const item of input.page.items) {
    if (item.kind !== "article" || item.deleted) continue;
    const key = articleKey(item.anchor);
    const cand = cands.get(key);
    if (!cand) continue;

    const phrases: PagePhrase[] = [];
    item.lines.forEach((line, i) => {
      const text = displayLineText(line, i);
      for (const p of findPhrases(text)) {
        // 시행령 화면에서는 시행규칙 위임(부령)만 연결한다.
        if (input.pageLevel === "decree" && p.level !== "rule") continue;
        if (!input.targets[p.level] || !(cand[p.level]?.length)) continue;
        phrases.push({ ...p, article: item.anchor, line: i, loc: line.loc ?? {}, lineText: text });
      }
    });
    if (!phrases.length) continue;

    // 1단계: 정확히 같은 자리를 인용한 항
    const exact = new Map<PagePhrase, Unit[]>();
    for (const p of phrases) {
      const sameLoc = phrases.filter((o) => o !== p && o.level === p.level && o.line === p.line);
      const hits: Unit[] = [];
      const quoted: Unit[] = [];
      for (const ck of cand[p.level] ?? []) {
        for (const u of unitsOf(p.level, ck)) {
          const cs = u.cites.filter((c) => exactly(c, key, p.loc));
          if (!cs.length) continue;
          // 같은 줄의 다른 위임 문구를 옮겨 적은 항은 그 문구 몫이다.
          const mine = cs.some((c) => quoteIs(c.quote, p));
          const others = cs.some((c) => sameLoc.some((o) => quoteIs(c.quote, o)));
          if (others && !mine) continue;
          hits.push(u);
          if (mine) quoted.push(u);
        }
      }
      // 이 문구를 그대로 옮겨 적어 정의한 항이 있으면 그 항만 (같은 호를 인용하는 다른 해석 규정은 뺀다).
      exact.set(p, quoted.length ? quoted : hits);
    }

    // 2단계: 넓은 인용 — 그 범위 안에서 아직 연결되지 않은 같은 종류의 문구가 하나뿐일 때만
    const result = new Map<PagePhrase, Unit[]>(exact);
    const unresolved = phrases.filter((p) => !exact.get(p)!.length);
    for (const p of unresolved) {
      const hits: Unit[] = [];
      const quoted: Unit[] = [];
      for (const ck of cand[p.level] ?? []) {
        for (const u of unitsOf(p.level, ck)) {
          const cs = u.cites.filter((c) => covers(c, key, p.loc));
          if (!cs.length) continue;
          if (cs.some((c) => quoteIs(c.quote, p))) {
            quoted.push(u);
            continue;
          }
          const ok = cs.some((c) => {
            if (c.quote && unresolved.some((o) => o !== p && quoteIs(c.quote, o))) return false;
            const claimants = unresolved.filter((o) => o.level === p.level && covers(c, key, o.loc));
            return claimants.length === 1 && claimants[0] === p;
          });
          if (ok) hits.push(u);
        }
      }
      result.set(p, quoted.length ? quoted : hits);
    }

    for (const p of phrases) {
      const units = result.get(p)!;
      const doc = input.targets[p.level]!;
      let link: PhraseLink;
      if (units.length) {
        const byArticle = new Map<string, DelegationTarget>();
        for (const u of units) {
          const a = u.article;
          const t =
            byArticle.get(a.anchor) ??
            ({ level: p.level, docId: doc.id, docName: doc.name, anchor: a.anchor, label: a.label, title: a.title, units: [], cites: [] } as DelegationTarget);
          t.units.push(u.index);
          for (const c of u.cites) if (exactly(c, key, p.loc) || covers(c, key, p.loc)) if (!t.cites.includes(c.text)) t.cites.push(c.text);
          byArticle.set(a.anchor, t);
        }
        link = { start: p.start, end: p.end, level: p.level, status: "matched", targets: [...byArticle.values()] };
      } else {
        const list = (cand[p.level] ?? [])
          .map((ck) => targetArticles[p.level]?.get(ck))
          .filter((a): a is LawArticle => Boolean(a))
          .map((a) => ({ level: p.level, docId: doc.id, docName: doc.name, anchor: a.anchor, label: a.label, title: a.title, units: [], cites: [] }));
        if (!list.length) continue;
        // 시행령 화면: 3단비교는 법률 조 단위로 묶여 있어 "이 시행령 조의 위임을 받은 시행규칙"이 아니라
        // "같은 법률 조문에 함께 묶인 시행규칙"이다. 화면에서 그렇게 밝힌다 (사용자 요청 2026-12-08: 후보라도 보여 주기).
        link = { start: p.start, end: p.end, level: p.level, status: "list", targets: list, sibling: input.pageLevel === "decree" || undefined };
      }
      ((map[p.article] ??= {})[p.line] ??= []).push(link);
    }
  }
  return map;
}

// ───────────────────────── 위임 행정규칙 문구 ─────────────────────────

/** "제4조제1항제1호의2" → { hang: 1, ho: "1-2" } (조만 있으면 빈 객체) */
export function parseJoLoc(loc: string): LawLoc {
  const out: LawLoc = {};
  const h = loc.match(/제\d+항/);
  if (h) out.hang = parseInt(h[0].slice(1), 10);
  const ho = loc.match(/제(\d+)호(?:의(\d+))?/);
  if (ho) out.ho = ho[2] ? `${ho[1]}-${ho[2]}` : ho[1];
  const mok = loc.match(/([가-하])목/);
  if (mok) out.mok = mok[1];
  return out;
}

/** 링크텍스트를 줄에서 찾는 정규식. 가운뎃점은 ·ㆍ. 를 같게, 띄어쓰기는 있든 없든 맞춘다. */
function linkTextRe(t: string): RegExp {
  const esc = [...t.replace(/\s+/g, "")]
    .map((c) => (/[·ㆍ.・]/.test(c) ? "[·ㆍ.・]" : c.replace(/[\\^$*+?()[\]{}|]/g, "\\$&")))
    .join("\\s*");
  return new RegExp(esc, "g");
}

export interface AdmRulePhrase {
  jo: string;
  loc: string;
  linkText: string;
  lineText: string;
  rules: AdmRuleTarget[];
}

/**
 * 위임 법령 조회가 준 (조·조항호목·링크텍스트) 를 화면 줄에 붙인다.
 * 그 조의 줄 중 조항호목과 같은 자리(항·호·목)에 있는 줄에서 링크텍스트를 찾고, 없으면 그 조 전체에서 찾는다.
 * 한 줄에 같은 문구가 여럿이면 라인텍스트가 있는 자리의 것을 고른다. 못 찾으면 링크를 만들지 않는다.
 */
export function buildAdmRuleMap(page: LawDocument, phrases: AdmRulePhrase[]): DelegationMap {
  const map: DelegationMap = {};
  const arts = new Map(
    page.items.filter((i): i is LawArticle => i.kind === "article" && !i.deleted).map((a) => [articleKey(a.anchor), a]),
  );
  for (const ph of phrases) {
    const art = arts.get(ph.jo);
    if (!art || !ph.rules.length) continue;
    const want = parseJoLoc(ph.loc);
    const re = linkTextRe(ph.linkText);
    const lineRe = ph.lineText ? linkTextRe(ph.lineText) : undefined;
    const rows = art.lines.map((line, i) => ({ i, loc: line.loc ?? {}, text: displayLineText(line, i) }));
    const exact = rows.filter(
      (r) =>
        (want.hang === undefined || r.loc.hang === want.hang) &&
        (want.ho ?? undefined) === (r.loc.ho ?? undefined) &&
        (want.mok ?? undefined) === (r.loc.mok ?? undefined),
    );
    const near = rows.filter(
      (r) => (want.hang === undefined || r.loc.hang === want.hang) && (want.ho === undefined || r.loc.ho === want.ho),
    );
    let placed = false;
    for (const pool of [exact, near, rows]) {
      for (const r of pool) {
        const hits = [...r.text.matchAll(re)];
        if (!hits.length) continue;
        let hit = hits[0];
        if (hits.length > 1 && lineRe) {
          const ln = [...r.text.matchAll(lineRe)][0];
          if (ln) hit = hits.find((h) => h.index! >= ln.index! && h.index! < ln.index! + ln[0].length) ?? hit;
        }
        const start = hit.index!;
        const end = start + hit[0].length;
        const list = ((map[art.anchor] ??= {})[r.i] ??= []);
        const same = list.find((l) => l.start === start && l.end === end && l.level === "admrul");
        if (same) {
          for (const rule of ph.rules) if (!same.admrules!.some((x) => x.serial === rule.serial)) same.admrules!.push(rule);
        } else if (!list.some((l) => l.start < end && start < l.end)) {
          list.push({ start, end, level: "admrul", status: "matched", targets: [], admrules: [...ph.rules] });
        }
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  return map;
}

/** 두 링크 지도를 합친다. 겹치는 문구는 먼저 있던 링크를 남긴다. */
export function mergeLinkMaps(a?: DelegationMap, b?: DelegationMap): DelegationMap | undefined {
  if (!a) return b;
  if (!b) return a;
  const out: DelegationMap = {};
  for (const src of [a, b]) {
    for (const [anchor, lines] of Object.entries(src)) {
      for (const [ln, links] of Object.entries(lines)) {
        const list = ((out[anchor] ??= {})[Number(ln)] ??= []);
        for (const l of links) if (!list.some((x) => x.start < l.end && l.start < x.end)) list.push(l);
        list.sort((x, y) => x.start - y.start);
      }
    }
  }
  return out;
}

export { keyLabel };
