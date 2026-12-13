// 검색 결과 발췌: 판결문에서 검색어가 처음 나오는 곳 앞뒤를 잘라 보여 준다.
//
// 찾는 순서 (앞 단계에서 찾으면 뒤 단계는 보지 않는다)
//  1. 검색어 전체가 붙어 나오는 곳 ("상시근로자 수" → "상시근로자 수", "상시근로자수")
//  2. 띄어 쓴 낱말 중 하나가 나오는 곳 (두 글자 이상 낱말만. 한 글자 낱말 "수" 등은 어디에나 있어서 뺀다)
//  3. 네 글자 이상 낱말을 둘로 나눈 두 부분이 15자 안에 함께 나오는 곳 ("상시근로자" → "상시 4명의 근로자")
//     — 법제처 판례 본문검색은 "상시근로자 수"로 찾아도 이 문구가 그대로 없는 판결을 돌려준다
//       (2026-12-12 실호출: 대법원 2024도14708·2025두35058·2023추5122 판결문에 "상시근로자"가 없음).
//       이런 결과에서 왜 걸렸는지 보이도록 "비슷한 표현"으로 표시한다.
//  4. 셋 다 없으면 첫 칸(판시사항 등)의 앞부분을 "검색어 없음"으로 표시한다.
// 칸(판시사항 → 판결요지 → 참조조문 → 본문)은 판결문에 실린 순서대로 보고, 앞 칸에서 찾으면 거기서 멈춘다.

export interface SnippetSection {
  label: string;
  text: string;
}

export type SnippetKind = "exact" | "similar" | "none";

export interface Snippet {
  label: string; // 발췌한 칸 (판시사항·판결요지·본문 …)
  text: string; // 앞뒤 말줄임표 포함
  marks: [number, number][]; // text 안에서 강조할 [시작, 끝)
  kind: SnippetKind;
}

export interface SnippetSize {
  before: number; // 검색어 앞 글자 수
  after: number; // 검색어 뒤 글자 수
  lines: 2 | 3; // 화면에서 보여 줄 줄 수 (넘치면 …)
}

/** 미리보기에서 사용자가 고를 두 분량. */
export const SNIPPET_SIZES = {
  two: { before: 30, after: 80, lines: 2 },
  three: { before: 40, after: 140, lines: 3 },
} as const satisfies Record<string, SnippetSize>;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 글자 사이 띄어쓰기는 있어도 없어도 되게. */
const flex = (s: string) => [...s.replace(/\s+/g, "")].map(esc).join("\\s*");

interface Pattern {
  re: RegExp; // g 플래그
  /** 매치에서 강조할 부분: 그룹 번호 목록 (없으면 매치 전체) */
  groups?: number[];
}

function tiers(terms: string[]): { kind: SnippetKind; patterns: Pattern[] }[] {
  const words = terms.map((t) => t.trim()).filter(Boolean);
  const long = words.filter((w) => w.replace(/\s+/g, "").length >= 2);
  const out: { kind: SnippetKind; patterns: Pattern[] }[] = [];
  if (words.length > 1) out.push({ kind: "exact", patterns: [{ re: new RegExp(words.map(flex).join("\\s*"), "gi") }] });
  const singles = (long.length ? long : words).map((w) => ({ re: new RegExp(flex(w), "gi") }));
  out.push({ kind: "exact", patterns: singles });
  const splits: Pattern[] = [];
  for (const w of long) {
    const chars = [...w.replace(/\s+/g, "")];
    for (let i = 2; i <= chars.length - 2; i++) {
      const a = chars.slice(0, i).join("");
      const b = chars.slice(i).join("");
      splits.push({ re: new RegExp(`(${esc(a)})([^]{1,15}?)(${esc(b)})`, "gi"), groups: [1, 3] });
    }
  }
  if (splits.length) out.push({ kind: "similar", patterns: splits });
  return out;
}

interface Hit {
  index: number;
  length: number;
  marks: [number, number][]; // 원문 기준
}

function hitsOf(text: string, p: Pattern): Hit[] {
  const hits: Hit[] = [];
  p.re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = p.re.exec(text))) {
    if (!m[0]) {
      p.re.lastIndex++;
      continue;
    }
    let marks: [number, number][] = [[m.index, m.index + m[0].length]];
    if (p.groups) {
      marks = [];
      let at = m.index;
      for (let g = 1; g < m.length; g++) {
        const s = m[g] ?? "";
        if (p.groups.includes(g)) marks.push([at, at + s.length]);
        at += s.length;
      }
    }
    hits.push({ index: m.index, length: m[0].length, marks });
  }
  return hits;
}

/** 판결문 칸들에서 검색어가 처음 나오는 곳 앞뒤를 잘라 준다. 칸이 모두 비어 있으면 null. */
export function findSnippet(sections: SnippetSection[], terms: string[], size: SnippetSize): Snippet | null {
  const secs = sections.map((s) => ({ label: s.label, text: s.text.replace(/\s+/g, " ").trim() })).filter((s) => s.text);
  if (!secs.length) return null;

  for (const tier of tiers(terms)) {
    for (const sec of secs) {
      const all = tier.patterns.flatMap((p) => hitsOf(sec.text, p));
      if (!all.length) continue;
      const first = all.reduce((a, b) => (b.index < a.index ? b : a));
      const start = Math.max(0, first.index - size.before);
      const end = Math.min(sec.text.length, first.index + first.length + size.after);
      const head = start > 0 ? "…" : "";
      const tail = end < sec.text.length ? "…" : "";
      const marks = all
        .flatMap((h) => h.marks)
        .filter(([s, e]) => s >= start && e <= end)
        .map(([s, e]) => [s - start + head.length, e - start + head.length] as [number, number]);
      return { label: sec.label, text: head + sec.text.slice(start, end) + tail, marks: mergeMarks(marks), kind: tier.kind };
    }
  }
  const sec = secs[0];
  const len = size.before + size.after;
  return { label: sec.label, text: sec.text.slice(0, len) + (sec.text.length > len ? "…" : ""), marks: [], kind: "none" };
}

function mergeMarks(marks: [number, number][]): [number, number][] {
  const sorted = [...marks].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const m of sorted) {
    const last = out[out.length - 1];
    if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]);
    else out.push([m[0], m[1]]);
  }
  return out;
}
