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
 * 인용한 판본이 start(YYYY-MM-DD) 보다 앞서는가.
 * gap: 법령명 뒤 괄호 부분 "(2009. 12. 31. 법률 제9897호로 개정되기 전의 것)" / "(1974.12.24.법률 제2705호)"
 */
function citedBefore(gap, old, start, date) {
  // 날짜가 여럿이면 마지막 것: "(1994. 12. 22. … 전문 개정되어 1995. 12. 29. … 개정되기 전의 것)"
  const m = [...gap.matchAll(/(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/g)].pop();
  if (m) {
    const d = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    // "…개정되기 전의 것": 그 날짜 전날까지의 판본 → 날짜가 시작일 이하면 앞섬
    // "(1974.12.24. 법률 …)": 그날 공포된 판본 → 시작일보다 앞이면 앞섬
    return /전의\s*것/.test(gap) ? d <= start : d < start;
  }
  if (!date) return false;
  // 판본 표시가 없으면 선고일로 가늠한다. 바뀐 직후 선고된 판례는 바뀌기 전 사건(옛 법)이 많아 보수적으로 뺀다:
  // 표시 없음은 시작일 + 2년, "구" 만 붙은 경우는 시작일 + 5년 전에 선고됐으면 앞선 판본으로 본다.
  const y = Number(start.slice(0, 4)) + (old ? 5 : 2);
  return date < `${y}${start.slice(4)}`;
}

/**
 * 인용한 조문이 지금 어느 조문인가.
 * (1) 법령 전체의 번호 체계가 바뀌기 전(opts.cutoffs[level]) 판본 → 알 수 없음(renumbered)
 * (2) 그 번호의 조문이 다른 번호로 옮겨졌고("[제1조에서 이동 <2009. 12. 31.>]", opts.moved) 옮기기 전 판본 → 옮겨 간 조문
 * (3) 지금 그 번호의 조문이 새로 생긴 날("[본조신설 …]", "[…에서 이동 …]", opts.since) 전 판본 → 다른 조문(renumbered)
 *     예: 소득세법 제1조(목적)는 2009. 12. 31. 신설되고 종전 제1조는 제2조로 옮겨졌다.
 * @returns {{ anchor: string, renumbered: boolean }}
 */
function resolveAnchor(gap, old, level, anchor, opts) {
  const cutoff = opts.cutoffs?.[level];
  if (cutoff && (/전(?:문|부)\s*개정되기\s*전/.test(gap) || citedBefore(gap, old, cutoff, opts.date))) {
    return { anchor, renumbered: true };
  }
  const move = opts.moved?.[level]?.[anchor];
  if (move && citedBefore(gap, old, move.date, opts.date)) return { anchor: move.to, renumbered: false };
  const since = opts.since?.[level]?.[anchor];
  return { anchor, renumbered: since ? citedBefore(gap, old, since, opts.date) : false };
}

/** 앵커 a104-3 → "제104조의3" */
const joLabel = (anchor) => { const [n, m] = anchor.slice(1).split("-"); return `제${n}조${m ? `의${m}` : ""}`; };

/** 앵커 a104-3 → 조 표기 104의3 */
const articleOf = (anchor) => anchor.slice(1).replace("-", "의");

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
function takeNote(s, i, names, out, level, opts) {
  let j = i;
  while (s[j] === " ") j++;
  if (s[j] !== "(") return i;
  const end = skipParen(s, j);
  let inner = s.slice(j + 1, end - 1).trim();
  // "(현행 삭제)": 지금은 없는 조항이므로 바로 앞 인용을 뺀다
  if (/^현행\s*삭제/.test(inner) && out.length) out[out.length - 1] = { ...out[out.length - 1], renumbered: true };
  // "(현행 제104조 제4항 제1호 참조)" 처럼 법령명이 없으면 지금 인용 중인 법령의 현행 조문
  if (/^현행\s*제\d/.test(inner)) inner = `${names[level]} ${inner.replace(/^현행\s*/, "")}`;
  if (Object.values(names).some((n) => inner.includes(n))) {
    // "현행"은 판결 선고 당시의 현행이다. 그 뒤 법령이 전부개정됐거나 조문이 옮겨졌으면 지금 번호와 다르므로
    // 선고일 판본을 인용한 것으로 보고 같은 기준(cutoffs·moved·since)을 적용한다. 선고일이 없으면 지금 법으로 본다.
    const sub = opts?.date ? { ...opts, asOf: opts.date } : {};
    for (const r of parsePrecRefs(inner.replace(/^현행\s*/, ""), names, sub)) out.push(r);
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
  // "제34조의 2" → "제34조의2"
  out = out.replace(/조의\s+(\d)/g, "조의$1");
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
const SUB = /^(?:\s*제\d+항(?:의\d+)?|\s*제\d+호(?:의\d+)?|\s*\(?[가-힣]\)?목|\s*(?:본문|단서|후단|전단|각\s*호(?:\s*외의\s*부분)?|괄호\s*부분))+/;

/**
 * @param {string} text 참조조문 원문
 * @param {Record<Level, string>} names 법령 묶음 이름 { law: "소득세법", decree: "소득세법 시행령", rule: "소득세법 시행규칙" }
 * @param {{ date?: string, cutoffs?: Partial<Record<Level, string>>, since?: Partial<Record<Level, Record<string, string>>>, moved?: Partial<Record<Level, Record<string, { to: string, date: string }>>> }} [opts]
 *   date: 선고일 YYYY-MM-DD, cutoffs: 지금 조문 번호 체계가 시작된 날, since: 조문 앵커 → 그 번호로 생긴 날, moved: 옛 앵커 → 옮겨 간 앵커·날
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
    // 판본 표시 없는 "현행" 인용(takeNote): 선고일 판본 → "(YYYY. M. D. 현행)" 으로 보고 판단
    if (opts.asOf && !/\d{4}/.test(gap)) gap = `(${opts.asOf.replace(/-/g, ". ")}. 현행)`;
    /** 인용한 판본이 지금 번호 체계보다 앞서는지 */
    /** 인용 한 건을 담는다 (옮겨진 조문이면 지금 위치로) */
    const push = (lv, anchor, detail) => {
      const r = resolveAnchor(gap, old, lv, anchor, opts);
      // 옮겨진 조문은 옛 번호를 함께 적는다 (항·호 번호는 옛 조문 기준이라 지금과 다를 수 있음)
      const moved = r.anchor !== anchor;
      out.push({
        level: lv,
        article: articleOf(r.anchor),
        anchor: r.anchor,
        detail: moved ? `종전 ${joLabel(anchor)}${detail ? ` ${detail}` : ""}` : detail,
        old: old || moved,
        renumbered: r.renumbered,
      });
    };
    let current = null; // 지금 조 { article, anchor }
    // 항목 반복
    for (;;) {
      const rest = s.slice(j);
      const art = ART.exec(rest);
      if (art) {
        current = { anchor: `a${art[1]}${art[2] ? `-${art[2]}` : ""}` };
        j += art[0].length;
        const sub = SUB.exec(s.slice(j));
        const detail = sub ? cleanDetail(sub[0]) : "";
        if (sub) j += sub[0].length;
        push(level, current.anchor, detail);
        j = takeNote(s, j, names, out, level, opts);
      } else if (current && /^제\d+(?:항|호)/.test(rest)) {
        const sub = SUB.exec(rest);
        if (!sub) break;
        push(level, current.anchor, cleanDetail(sub[0]));
        j = takeNote(s, j + sub[0].length, names, out, level, opts);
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
    if (!r.old && !e.current) {
      // 지금 법 인용이 있으면 항·호도 지금 법 기준으로만 보인다 (옛 판본의 항·호 번호는 다를 수 있음)
      e.current = true;
      e.details = [];
    }
    if (r.detail && (r.old ? !e.current : true) && !e.details.includes(r.detail)) e.details.push(r.detail);
    e.old = e.old && r.old;
  }
  // "제1항 제1호" 와 "제1항 제1호 가목" 이 함께 있으면 더 자세한 쪽만 남긴다
  for (const e of map.values()) e.details = e.details.filter((d) => !e.details.some((o) => o !== d && o.startsWith(`${d} `)));
  return [...map.values()];
}
