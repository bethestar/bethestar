// 조문 두 판을 비교해 바뀐 부분을 표시한다 (조문 연혁 상자·개정 법령 시행 일정 비교).
// 줄(항·호·목) 단위로 먼저 맞추고, 짝이 된 줄 안에서 낱말 단위로 다시 맞춘다.
// 선 문자 표·계산식 상자·산식 이미지는 글자 단위로 비교하지 않는다(줄마다 쪼개져 표가 깨진다).
// 한 덩어리(block)로 보고, 같으면 그대로, 다르면 개정 전 덩어리(삭제)와 개정 후 덩어리(추가)를 통째로 보인다.

import { looksLikeTable, parseTableGrid, splitBoxTables, type LawFig, type LawSegment } from "./lawBox";

export type DiffPart = { t: "same" | "add" | "del"; s: string };
/** 표·계산식·산식 이미지 덩어리. 화면은 법령 본문과 같은 부품(BoxTable·FormulaBox·FigureImage)으로 그린다. */
export type DiffBlock = Exclude<LawSegment, { kind: "text" }>;
export type DiffLine = { depth: number; parts: DiffPart[]; kind: "same" | "add" | "del" | "mod"; block?: DiffBlock };

type Line = { depth: number; text: string; block?: DiffBlock };

/** "<개정 2020. 8. 18., 2021. 12. 8.>" 같은 개정 표시. 판마다 달라 비교에서는 뺀다. */
export const AMEND_NOTE = /\s*<(?:개정|신설|전문개정|본조신설|제목개정|삭제|타법개정)[^>]*>/g;

/** 비교할 조문 줄: 화면에 보이는 글(조 머리말을 뗀 글)과 산식 이미지 자리. */
export type LawDiffInput = { depth: number; text: string; figs?: LawFig[] };

/**
 * 덩어리를 견줄 열쇠. 판마다 표 테두리 폭·칸 맞춤 공백이 달라서 띄어쓰기·선 문자는 뺀다.
 * 표는 칸을 읽어 칸 글자끼리 견준다. 원문 상자는 칸 안 줄바꿈 자리가 판마다 달라
 * 줄을 그대로 이어 붙이면 같은 표도 다른 글이 된다(소득세법 시행령 제167조의3 "분 당구"/"분당구").
 */
const squash = (s: string) => s.replace(/[\s\u2500-\u257F]/g, "");
function blockKey(b: DiffBlock): string {
  if (b.kind === "table" && looksLikeTable(b.lines)) {
    const rows = parseTableGrid(b.lines);
    if (rows) return `\u0000grid|${rows.map((r) => r.map((c) => `${c.rowSpan}x${c.colSpan}:${squash(c.text)}`).join("|")).join("/")}`;
  }
  return `\u0000${b.kind}|${squash(b.lines.join(""))}`;
}

/** 줄을 글 조각·덩어리 조각으로 편다. 개정 표시는 글 조각에서만 뺀다(산식 이미지 자리가 글 끝에서 센 줄 수라서). */
export function expandLawLines(lines: LawDiffInput[], stripNotes = true): Line[] {
  const out: Line[] = [];
  for (const l of lines) {
    for (const seg of splitBoxTables(l.text, l.figs)) {
      if (seg.kind === "text") {
        const text = (stripNotes ? seg.text.replace(AMEND_NOTE, "") : seg.text).trim();
        if (text) out.push({ depth: l.depth, text });
      } else out.push({ depth: l.depth, text: blockKey(seg), block: seg });
    }
  }
  return out;
}

/** 비교 없이 한 판만 보일 때(직전 판이 없을 때). */
export function sameLawLines(lines: LawDiffInput[]): DiffLine[] {
  return expandLawLines(lines, false).map((l) => ({ depth: l.depth, kind: "same" as const, parts: l.block ? [] : [{ t: "same" as const, s: l.text }], block: l.block }));
}

/** 이전 판 → 이 판. 표·계산식·산식 이미지는 덩어리로 견준다. */
export function diffLawLines(before: LawDiffInput[], after: LawDiffInput[]): DiffLine[] {
  return diffLines(expandLawLines(before), expandLawLines(after));
}

/** 가장 긴 공통 부분열로 a·b 를 맞춘 짝 목록. [i, j] 는 a[i] === b[j]. */
function lcsPairs<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): [number, number][] {
  const n = a.length;
  const m = b.length;
  // 길이표. 조문 하나의 줄·낱말 수는 수천 이하라 (n+1)(m+1) 표로 충분하다.
  const w = m + 1;
  const dp = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = eq(a[i], b[j]) ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (eq(a[i], b[j])) {
      out.push([i, j]);
      i++;
      j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
    else j++;
  }
  return out;
}

/** 낱말(띄어쓰기 포함) 단위로 나눈다. 숫자·한글 덩어리 사이의 문장부호도 따로 뗀다. */
function tokens(s: string): string[] {
  return s.match(/\s+|[0-9A-Za-z가-힣ㆍ·]+|[^\s0-9A-Za-z가-힣ㆍ·]/g) ?? [];
}

const MAX_CELLS = 4_000_000;

export function diffWords(before: string, after: string): DiffPart[] {
  const a = tokens(before);
  const b = tokens(after);
  // 앞뒤 같은 부분은 표 없이 바로 떼어 낸다.
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const am = a.slice(pre, a.length - suf);
  const bm = b.slice(pre, b.length - suf);
  const parts: DiffPart[] = [];
  const push = (t: DiffPart["t"], s: string) => {
    if (!s) return;
    const last = parts[parts.length - 1];
    if (last && last.t === t) last.s += s;
    else parts.push({ t, s });
  };
  push("same", a.slice(0, pre).join(""));
  if ((am.length + 1) * (bm.length + 1) > MAX_CELLS) {
    push("del", am.join(""));
    push("add", bm.join(""));
  } else {
    let i = 0;
    let j = 0;
    for (const [pi, pj] of lcsPairs(am, bm, (x, y) => x === y)) {
      push("del", am.slice(i, pi).join(""));
      push("add", bm.slice(j, pj).join(""));
      push("same", am[pi]);
      i = pi + 1;
      j = pj + 1;
    }
    push("del", am.slice(i).join(""));
    push("add", bm.slice(j).join(""));
  }
  push("same", a.slice(a.length - suf).join(""));
  return cleanup(parts);
}

/**
 * 바뀐 곳 사이에 낀 짧은 같은 부분("이에", 띄어쓰기)은 바뀐 덩어리에 합친다.
 * 낱말 단위 맞춤은 흔한 낱말을 여기저기서 짝지어 "삭제·추가·삭제·추가"로 잘게 쪼개는데, 읽기 어렵다.
 * 합친 뒤에는 한 덩어리 안에서 지운 글을 먼저, 넣은 글을 뒤에 둔다.
 */
function cleanup(parts: DiffPart[]): DiffPart[] {
  const SHORT = 6; // 공백을 뺀 글자 수
  let changed = true;
  let cur = parts;
  while (changed) {
    changed = false;
    const out: DiffPart[] = [];
    for (let i = 0; i < cur.length; i++) {
      const p = cur[i];
      const prevChanged = i > 0 && cur[i - 1].t !== "same";
      const nextChanged = i < cur.length - 1 && cur[i + 1].t !== "same";
      if (p.t === "same" && prevChanged && nextChanged && p.s.replace(/\s/g, "").length <= SHORT) {
        out.push({ t: "del", s: p.s }, { t: "add", s: p.s });
        changed = true;
      } else out.push(p);
    }
    // 이어진 바뀐 덩어리를 지운 글 하나·넣은 글 하나로 묶는다.
    const merged: DiffPart[] = [];
    for (let i = 0; i < out.length; ) {
      if (out[i].t === "same") {
        const last = merged[merged.length - 1];
        if (last && last.t === "same") last.s += out[i].s;
        else merged.push({ ...out[i] });
        i++;
        continue;
      }
      let del = "";
      let add = "";
      while (i < out.length && out[i].t !== "same") {
        if (out[i].t === "del") del += out[i].s;
        else add += out[i].s;
        i++;
      }
      if (del) merged.push({ t: "del", s: del });
      if (add) merged.push({ t: "add", s: add });
    }
    cur = merged;
  }
  return cur;
}

/** 두 낱말 묶음이 얼마나 닮았나 (0~1). 바뀐 줄끼리 짝지을 때 쓴다. */
function similar(x: string, y: string): number {
  const a = new Set(tokens(x).filter((t) => t.trim()));
  const b = new Set(tokens(y).filter((t) => t.trim()));
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const t of a) if (b.has(t)) common++;
  return (2 * common) / (a.size + b.size);
}

/** 이전 판(before) → 이 판(after). 결과는 이 판의 줄 순서를 따르고, 지워진 줄은 그 자리에 끼워 넣는다. */
export function diffLines(before: Line[], after: Line[]): DiffLine[] {
  const pairs = lcsPairs(before, after, (x, y) => x.text === y.text);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  const flushGap = (bi: number, bj: number) => {
    const dels = before.slice(i, bi);
    const adds = after.slice(j, bj);
    const pushDel = (x: Line) => out.push({ depth: x.depth, kind: "del", parts: x.block ? [] : [{ t: "del", s: x.text }], block: x.block });
    let d = 0;
    for (const add of adds) {
      if (add.block) {
        // 덩어리는 낱말 비교를 하지 않는다. 같은 자리의 개정 전 덩어리를 먼저(삭제), 개정 후 덩어리를 뒤에(추가) 둔다.
        let k = d;
        while (k < dels.length && !dels[k].block) k++;
        if (k < dels.length) {
          for (; d < k; d++) pushDel(dels[d]);
          // 개정 전·후 덩어리는 같은 들여쓰기로 나란히 둔다(판마다 줄 깊이가 달라 왼쪽이 어긋나지 않게).
          pushDel({ ...dels[d], depth: add.depth });
          d++;
        }
        out.push({ depth: add.depth, kind: "add", parts: [], block: add.block });
        continue;
      }
      // 같은 자리의 바뀐 줄끼리는 닮았으면 한 줄로 묶어 낱말 단위로 보여 준다.
      let k = d;
      while (k < dels.length && (dels[k].block || similar(dels[k].text, add.text) < 0.4)) k++;
      if (k < dels.length) {
        for (; d < k; d++) pushDel(dels[d]);
        out.push({ depth: add.depth, kind: "mod", parts: diffWords(dels[d].text, add.text) });
        d++;
      } else {
        out.push({ depth: add.depth, kind: "add", parts: [{ t: "add", s: add.text }] });
      }
    }
    for (; d < dels.length; d++) pushDel(dels[d]);
  };
  for (const [pi, pj] of pairs) {
    flushGap(pi, pj);
    const a = after[pj];
    out.push({ depth: a.depth, kind: "same", parts: a.block ? [] : [{ t: "same", s: a.text }], block: a.block });
    i = pi + 1;
    j = pj + 1;
  }
  flushGap(before.length, after.length);
  return out;
}
