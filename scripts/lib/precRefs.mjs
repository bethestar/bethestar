// 판례 "참조조문" 문장에서 특정 법령 묶음(법률·시행령·시행규칙)의 조문 인용을 골라낸다.
//
// 참조조문 예 (대법원 2025두32147, 국가법령정보센터 판례 본문):
//   [1] 소득세법 제97조 제1항 제1호 (가)목, 소득세법 시행령 제163조 제9항, 상속세 및 증여세법 제60조, 제76조 /
//   [3] 구 소득세법(2024. 12. 31. 법률 제20615호로 개정되기 전의 것) 제94조 제1항 제1호, 제97조 제1항 제1호, 제5항, …
// 규칙:
// - 법령명 뒤에 ", " 로 이어지는 항목 중 "제n조…" 는 같은 법령의 다른 조, "제n항·제n호" 만 있으면 바로 앞 조에 붙는다.
// - "같은 법 제n조" 는 바로 앞 법령, "같은 법 시행령/시행규칙" 은 그 법률의 시행령·시행규칙.
// - 그 밖의 말(다른 법령명, "/", "[2]")이 나오면 인용이 끝난다.
// - "구 " 가 붙은 법령명은 옛 법(old=true). 옛 법의 조문 번호는 지금 조문과 내용이 다를 수 있다.
// - 옛 판례 표기도 맞춘다: "소득세법시행령"(붙여 씀), "동법시행령"·"같은법시행령", "소득세법 (1974. …)제23조",
//   조 뒤 "(현행 제76조 참조)" 같은 괄호. (2026-12 소득세법 판례 1,947건 실데이터로 확인)
// - 조문 번호 체계: 법령이 전문(전부)개정되면 같은 번호라도 다른 조문이다. opts.cutoffs[level] (그 체계가 시작된 날)보다
//   앞선 판본을 인용했으면 renumbered=true. 판본은 괄호의 날짜("…개정되기 전의 것")나, 없으면 선고일로 정한다.

/** @typedef {"law"|"decree"|"rule"} Level */
/** @typedef {{ level: Level, article: string, anchor: string, detail: string, old: boolean }} PrecRef */

const HANGUL = /[가-힣]/;

/** 괄호(중첩 포함)를 건너뛴 위치. s[i] 가 "(" 가 아니면 i 그대로. */
/** "제1호 (가)목" → "제1호 가목" */
function cleanDetail(d) {
  return d.trim().replace(/\(([가-힣])\)목/g, "$1목").replace(/\s+/g, " ");
}

/**
 * 지금 조문 번호 체계보다 앞선 판본인가.
 * gap: 법령명 뒤 괄호 부분 "(2009. 12. 31. 법률 제9897호로 개정되기 전의 것)" / "(1974.12.24.법률 제2705호)"
 */
function isRenumbered(gap, old, level, opts) {
  const cutoff = opts.cutoffs?.[level];
  if (!cutoff) return false;
  if (/전(?:문|부)\s*개정되기\s*전/.test(gap)) return true;
  const m = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/.exec(gap);
  if (m) {
    const d = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    // "…개정되기 전의 것": 그 날짜 전날까지의 판본 → 날짜가 체계 시작일 이하면 옛 체계
    // "(1974.12.24. 법률 …)": 그날 공포된 판본 → 시작일보다 앞이면 옛 체계
    return /전의\s*것/.test(gap) ? d <= cutoff : d < cutoff;
  }
  if (!opts.date) return false;
  // 판본 표시가 없으면 선고일로 가늠한다. 체계가 바뀐 직후 선고된 판례는 바뀌기 전 사건(옛 법)이 많아 보수적으로 뺀다:
  // 표시 없음은 시작일 + 2년, "구" 만 붙은 경우는 시작일 + 5년 전에 선고됐으면 옛 체계로 본다.
  const y = Number(cutoff.slice(0, 4)) + (old ? 5 : 2);
  return opts.date < `${y}${cutoff.slice(4)}`;
}

/** 법령명 뒤 공백·괄호(개정 연혁)·공백을 건너뛴다. */
function skipGap(s, i) {
  let j = i;
  while (s[j] === " ") j++;
  j = skipParen(s, j);
  while (s[j] === " ") j++;
  return j;
}

/**
 * 조·항 뒤 괄호 설명 "(현행 제76조 제9항 참조)" 를 건너뛴다.
 * 괄호 안에 "현행 소득세법 제81조의9" 처럼 이 법령 묶음 이름이 있으면 그 조문도 (지금 법으로) 함께 담는다.
 */
function takeNote(s, i, names, out) {
  let j = i;
  while (s[j] === " ") j++;
  if (s[j] !== "(") return i;
  const end = skipParen(s, j);
  const inner = s.slice(j + 1, end - 1);
  if (Object.values(names).some((n) => inner.includes(n))) {
    for (const r of parsePrecRefs(inner.replace(/^현행\s*/, ""), names)) out.push({ ...r, old: false, renumbered: false });
  }
  return end;
}

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 표기 맞추기: 붙여 쓴 법령명 → 정해진 이름, 동법/같은법 → "같은 법" */
function normalize(s, names) {
  let out = s;
  for (const name of Object.values(names).sort((a, b) => b.length - a.length)) {
    const loose = name.split(" ").map(esc).join("\\s*");
    out = out.replace(new RegExp(loose, "g"), name);
  }
  return out.replace(/(?:동법|같은\s*법)\s*(시행령|시행규칙)?/g, (_, sub) => (sub ? `같은 법 ${sub}` : "같은 법"));
}

function skipParen(s, i) {
  if (s[i] !== "(") return i;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "(") depth++;
    else if (s[j] === ")" && --depth === 0) return j + 1;
  }
  return s.length;
}

const ART = /^제(\d+)조(?:의(\d+))?/;
const SUB = /^(?:\s*제\d+항|\s*제\d+호|\s*\(?[가-힣]\)?목|\s*(?:본문|단서|후단|전단|각\s*호(?:\s*외의\s*부분)?|괄호\s*부분))+/;

/**
 * @param {string} text 참조조문 원문
 * @param {Record<Level, string>} names 법령 묶음 이름 { law: "소득세법", decree: "소득세법 시행령", rule: "소득세법 시행규칙" }
 * @param {{ date?: string, cutoffs?: Partial<Record<Level, string>> }} [opts] date: 선고일 YYYY-MM-DD, cutoffs: 지금 조문 번호 체계가 시작된 날
 * @returns {PrecRef[]}
 */
export function parsePrecRefs(text, names, opts = {}) {
  const s = normalize(String(text ?? "").replace(/\s+/g, " "), names);
  /** @type {[Level, string][]} 긴 이름부터 (소득세법 시행령이 소득세법보다 먼저 맞게) */
  const order = Object.entries(names).sort((a, b) => b[1].length - a[1].length);
  /** @type {PrecRef[]} */
  const out = [];
  let i = 0;
  while (i < s.length) {
    // 법령명 찾기 (앞 글자가 한글이면 다른 법령 이름의 일부라 건너뜀)
    let hit = null;
    for (const [level, name] of order) {
      if (s.startsWith(name, i) && !(i > 0 && HANGUL.test(s[i - 1]))) {
        // "소득세법 시행령" 을 "소득세법" 으로 잘못 잡지 않게: 이름 바로 뒤가 한글이면 다른 이름
        const after = s[i + name.length];
        if (after && HANGUL.test(after)) continue;
        hit = [level, name];
        break;
      }
    }
    if (!hit) {
      i++;
      continue;
    }
    const old = /구\s?$/.test(s.slice(Math.max(0, i - 2), i));
    let level = /** @type {Level} */ (hit[0]);
    let j = skipGap(s, i + hit[1].length);
    let gap = s.slice(i + hit[1].length, j);
    /** 인용한 판본이 지금 번호 체계보다 앞서는지 */
    const renumberedFor = (lv) => isRenumbered(gap, old, lv, opts);
    let current = null; // 지금 조 { article, anchor }
    // 항목 반복
    for (;;) {
      const rest = s.slice(j);
      const art = ART.exec(rest);
      if (art) {
        const article = art[2] ? `${art[1]}의${art[2]}` : art[1];
        current = { article, anchor: `a${art[1]}${art[2] ? `-${art[2]}` : ""}` };
        j += art[0].length;
        const sub = SUB.exec(s.slice(j));
        const detail = sub ? cleanDetail(sub[0]) : "";
        if (sub) j += sub[0].length;
        j = takeNote(s, j, names, out);
        out.push({ level, article, anchor: current.anchor, detail, old, renumbered: renumberedFor(level) });
      } else if (current && /^제\d+(?:항|호)/.test(rest)) {
        const sub = SUB.exec(rest);
        if (!sub) break;
        out.push({ level, article: current.article, anchor: current.anchor, detail: cleanDetail(sub[0]), old, renumbered: renumberedFor(level) });
        j = takeNote(s, j + sub[0].length, names, out);
      } else {
        break;
      }
      // 다음 항목: ", " 뒤에 제… 또는 같은 법 …
      const m = /^\s*,\s*/.exec(s.slice(j));
      if (!m) break;
      const k = j + m[0].length;
      const next = s.slice(k);
      if (/^제\d+/.test(next)) {
        j = k;
        continue;
      }
      const same = /^같은 법(?: (시행령|시행규칙))?/.exec(next);
      if (same) {
        // "같은 법" 은 법률에서만, "같은 법 시행령/시행규칙" 은 법률·시행령 다음에서 그 법의 하위법령
        if (same[1] === "시행령" && level !== "rule") level = "decree";
        else if (same[1] === "시행규칙") level = "rule";
        else if (same[1] || level !== "law") break;
        if (!names[level]) break;
        const after = skipGap(s, k + same[0].length);
        if (!/^제\d/.test(s.slice(after))) break;
        const ownGap = s.slice(k + same[0].length, after);
        if (/\d{4}/.test(ownGap)) gap = ownGap; // 하위법령에 따로 판본 표시가 있으면 그것으로
        current = null;
        j = after;
        continue;
      }
      break;
    }
    i = Math.max(j, i + 1);
  }
  return out;
}

/** 같은 판례 안의 같은 조 인용을 하나로 합친다: anchor → { detail: "제1항 제1호 · 제5항", old }. 번호 체계가 다른 옛 인용은 뺀다. */
export function mergeRefs(refs) {
  refs = refs.filter((r) => !r.renumbered);
  /** @type {Map<string, { level: Level, anchor: string, article: string, details: string[], old: boolean, current: boolean }>} */
  const map = new Map();
  for (const r of refs) {
    const key = `${r.level}:${r.anchor}`;
    let e = map.get(key);
    if (!e) {
      e = { level: r.level, anchor: r.anchor, article: r.article, details: [], old: true, current: false };
      map.set(key, e);
    }
    if (r.detail && !e.details.includes(r.detail)) e.details.push(r.detail);
    if (!r.old) e.current = true;
    e.old = e.old && r.old;
  }
  // "제1항 제1호" 와 "제1항 제1호 가목" 이 함께 있으면 더 자세한 쪽만 남긴다
  for (const e of map.values()) e.details = e.details.filter((d) => !e.details.some((o) => o !== d && o.startsWith(`${d} `)));
  return [...map.values()];
}
