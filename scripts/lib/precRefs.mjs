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

/** @typedef {"law"|"decree"|"rule"} Level */
/** @typedef {{ level: Level, article: string, anchor: string, detail: string, old: boolean }} PrecRef */

const HANGUL = /[가-힣]/;

/** 괄호(중첩 포함)를 건너뛴 위치. s[i] 가 "(" 가 아니면 i 그대로. */
/** "제1호 (가)목" → "제1호 가목" */
function cleanDetail(d) {
  return d.trim().replace(/\(([가-힣])\)목/g, "$1목").replace(/\s+/g, " ");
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
 * @returns {PrecRef[]}
 */
export function parsePrecRefs(text, names) {
  const s = String(text ?? "").replace(/\s+/g, " ");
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
    let j = skipParen(s, i + hit[1].length);
    while (s[j] === " ") j++;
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
        out.push({ level, article, anchor: current.anchor, detail, old });
      } else if (current && /^제\d+(?:항|호)/.test(rest)) {
        const sub = SUB.exec(rest);
        if (!sub) break;
        out.push({ level, article: current.article, anchor: current.anchor, detail: cleanDetail(sub[0]), old });
        j += sub[0].length;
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
      const same = /^같은\s?법(?:\s(시행령|시행규칙))?\s(?=제\d)/.exec(next);
      if (same && level === "law") {
        if (same[1] === "시행령") level = "decree";
        else if (same[1] === "시행규칙") level = "rule";
        if (!names[level]) break;
        current = null;
        j = k + same[0].length;
        continue;
      }
      break;
    }
    i = Math.max(j, i + 1);
  }
  return out;
}

/** 같은 판례 안의 같은 조 인용을 하나로 합친다: anchor → { detail: "제1항 제1호 · 제5항", old } */
export function mergeRefs(refs) {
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
