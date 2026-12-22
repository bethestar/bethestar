// 법령 본문의 선 문자 상자(┌─┐ │ └─┘)를 읽는다. 표는 칸(합친 칸 포함)으로, 계산식은 항목·연산자·분수로.
//
// 법령정보센터 원문은 한글·한자·선 문자·× 같은 기호를 2칸, 숫자·영문·공백을 1칸으로 치는 고정폭 글꼴 기준으로
// 공백을 채워 줄을 맞춘다. 글자마다 이 폭을 매겨 칸 위치(x)를 되살린 뒤 읽는다.
//
// 표: 위 테두리에 ┬ 가 있거나 줄 안쪽에 │ 가 있는 상자. 선 문자를 벽으로 보고 벽으로 막힌 빈 영역 하나를 칸 하나로 본다.
//     영역들의 왼쪽·위쪽 경계로 열·행 경계를 만들어 colSpan·rowSpan 을 구한다 (부가가치세법 시행령 제8조 같은 합친 칸 표).
// 계산식: 그 밖의 상자. 빈 줄로 식을 나누고, 식마다
//   ① 모든 줄에서 2칸 이상 비어 있는 세로 띠로 항목을 가르고 (─ 는 빈칸으로 본다)
//   ② ─ 줄이 걸치는 띠는 묶어 분수로 — 분자·분모는 같은 방법으로 다시 읽는다 (겹분수·분모 안 연산)
//   ③ × ÷ + − = ( ) 하나뿐인 띠는 연산자로, 나머지는 여러 줄을 이어 한 문장으로.
// 못 읽으면 null → 화면은 글자마다 1칸/2칸 폭을 지켜 원문 모양 그대로 그린다.
// 확인한 예: 법인세법 시행령 제2조제7항·제53조제2항·제94조, 소득세법 시행령 제160조, 지방세법 제11조,
//           부가가치세법 시행령 제8조(합친 칸 표), 지방세법 시행규칙 제75조(여러 줄 식).

/** 원문 고정폭 글꼴에서 2칸을 차지하는 글자인가. */
export function isWide(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  return (
    (c >= 0x1100 && c <= 0x115f) || // 한글 자모
    (c >= 0x2e80 && c <= 0xa4cf) || // CJK 기호·한자·한글 호환 자모·전각 공백(3000)
    (c >= 0xac00 && c <= 0xd7a3) || // 한글 음절
    (c >= 0xf900 && c <= 0xfaff) ||
    (c >= 0xfe30 && c <= 0xfe4f) ||
    (c >= 0xff00 && c <= 0xff60) || // 전각 ＝ ＋ （ ） 등
    (c >= 0xffe0 && c <= 0xffe6) ||
    (c >= 0x2500 && c <= 0x257f) || // 선 문자
    (c >= 0x25a0 && c <= 0x25ff) || // ■ □ ○ 등
    (c >= 0x2190 && c <= 0x22ff) || // 화살표·수학 기호(≤ ≥ ≠)
    (c >= 0x2460 && c <= 0x24ff) || // ① ②
    (c >= 0x2160 && c <= 0x217f) || // Ⅰ Ⅱ
    c === 0x00d7 || // ×
    c === 0x00b0 || // °
    c === 0x00a7 || // §
    c === 0x203b || // ※
    c === 0x2103 || // ℃
    c === 0x2030 || // ‰
    c === 0x2032 ||
    c === 0x2033 ||
    c === 0x00f7 || // ÷
    c === 0x00b1 || // ±
    c === 0x00b7 || // ·
    c === 0x2026 ||
    (c >= 0x2018 && c <= 0x201d)
  );
}

/** 원문 칸 맞춤 그대로 그리기 위한 글자 목록(넓은 글자는 wide=true). */
export function boxCells(line: string): { ch: string; wide: boolean }[] {
  const out: { ch: string; wide: boolean }[] = [];
  for (const ch of line) {
    if (ch === "　") out.push({ ch: " ", wide: true });
    else out.push({ ch, wide: isWide(ch) });
  }
  return out;
}

/** 한 줄 → 칸 배열. 2칸 글자는 [글자, ""], 빈칸은 " ". */
function toCells(line: string): string[] {
  const cells: string[] = [];
  for (const ch of line) {
    if (ch === "　") cells.push(" ", " ");
    else if (isWide(ch)) cells.push(ch, "");
    else cells.push(/\s/.test(ch) ? " " : ch);
  }
  return cells;
}

/** 2칸 글자의 둘째 칸("")은 앞 글자로 본다. */
function baseAt(row: string[], x: number): string {
  let i = x;
  while (i > 0 && row[i] === "") i--;
  return row[i] ?? " ";
}

const BOX_CHARS = /[\u2500-\u257f]/;
const DASH = /[─━═]/;
const VERT = /[│┃║]/;
const UNIT_AFTER_NUMBER = /^[억만천원%배년월일개항호조목]/;

/** 여러 줄 → 한 문장. full 인 줄(칸 끝까지 찬 줄)은 다음 줄과 띄어 쓰지 않는다. */
function joinLines(parts: { text: string; full?: boolean; near?: boolean; br?: boolean }[]): string {
  let out = "";
  let glueNext = false;
  let nearNext = false;
  for (const p of parts) {
    const t = p.text.replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (!out) out = t;
    else if (p.br) out += "\n" + t;
    else {
      // 조사·어미로 끝난 줄은 낱말이 끝난 것으로 본다 ("거래소의" + "지정창고").
      const midWord = glueNext && /[가-힣\d]$/.test(out) && !/[의에은는이가을를와과도로및등한된인적며]$/.test(out) && /^[가-힣]/.test(t);
      // "ㆍ" 로 이은 이름 목록에서 한두 글자만 남기고 바뀐 줄은 끝이 4칸까지 비어도 낱말 중간이다
      // ("성남시 수정구ㆍ중원구ㆍ분" + "당구", 소득세법 시행령 제167조의3 2026. 2. 27. 판).
      const midList = nearNext && /ㆍ[가-힣]{1,2}$/.test(out) && /^[가-힣]/.test(t);
      const unit = (/[\d만억천]$/.test(out) && UNIT_AFTER_NUMBER.test(t)) || (/\d\.?$/.test(out) && /^\d/.test(t) && glueNext);
      out += midWord || midList || unit ? t : " " + t;
    }
    glueNext = Boolean(p.full);
    nearNext = Boolean(p.near);
  }
  return out;
}

// ───────────────────────── 표 ─────────────────────────

export type BoxTableCell = { text: string; rowSpan: number; colSpan: number; formula?: FormulaPart[][]; head?: boolean };

export function looksLikeTable(lines: string[]): boolean {
  if (lines.some((l) => /^\s*[┌┏╔][^┐┓╗]*[┬┳┯╤╦]/.test(l))) return true;
  return lines.some((l) => /^\s*[│┃].*\S.*[│┃].*[│┃]\s*$/.test(l) || /^\s*[│┃├].*[┼]/.test(l));
}

/** 선 문자 표 → 행마다 칸 목록(합친 칸은 rowSpan·colSpan). 못 읽으면 null. */
export function parseTableGrid(lines: string[]): BoxTableCell[][] | null {
  const rows = lines.map((l) => toCells(l.trim()));
  if (rows.length < 2) return null;
  const W0 = Math.max(...rows.map((r) => r.length));
  // 조문 글이 나뉘어 위·아래 테두리가 빠진 상자도 있다 → 테두리 줄을 채워 넣는다.
  const hasTop = /[┌┏╔]/.test(rows[0][0] ?? "");
  if (!hasTop) rows.unshift(new Array<string>(W0).fill("┼"));
  if (!/[└┗╚]/.test(rows[rows.length - 1][0] ?? "")) rows.push(new Array<string>(W0).fill("┼"));
  const H = rows.length;
  const W = W0;
  // ─ 는 양 끝이 이음 문자(├┼┤┬┴ 등)에 닿은 줄만 벽이다. 칸 안의 분수 선(───)은 글로 본다.
  const JOINT = { test: (c: string) => BOX_CHARS.test(c) && !DASH.test(c) && !VERT.test(c) };
  const wall = rows.map((r) => {
    const w = Array.from({ length: W }, (_, x) => x >= r.length || (BOX_CHARS.test(baseAt(r, x)) && !DASH.test(baseAt(r, x))));
    let x = 0;
    while (x < r.length) {
      if (!DASH.test(baseAt(r, x)) || r[x] === " ") {
        x++;
        continue;
      }
      let e = x;
      while (e < r.length && DASH.test(baseAt(r, e)) && r[e] !== " ") e++;
      const left = x > 0 && JOINT.test(baseAt(r, x - 1));
      const right = e < r.length && JOINT.test(baseAt(r, e));
      if (left && right) for (let i = x; i < e; i++) w[i] = true;
      x = e;
    }
    return w;
  });
  // 줄마다 오른쪽 테두리 뒤는 상자 밖이다.
  rows.forEach((r, y) => {
    let last = r.length - 1;
    while (last > 0 && !BOX_CHARS.test(baseAt(r, last))) last--;
    for (let x = last + 1; x < W; x++) wall[y][x] = true;
  });
  const seen = rows.map(() => new Array<boolean>(W).fill(false));
  type Region = { y0: number; y1: number; x0: number; x1: number; n: number };
  const regions: Region[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (wall[y][x] || seen[y][x]) continue;
      const reg: Region = { y0: y, y1: y, x0: x, x1: x, n: 0 };
      const stack: [number, number][] = [[y, x]];
      seen[y][x] = true;
      while (stack.length) {
        const [cy, cx] = stack.pop()!;
        reg.n++;
        reg.y0 = Math.min(reg.y0, cy);
        reg.y1 = Math.max(reg.y1, cy);
        reg.x0 = Math.min(reg.x0, cx);
        reg.x1 = Math.max(reg.x1, cx);
        for (const [ny, nx] of [
          [cy + 1, cx],
          [cy - 1, cx],
          [cy, cx + 1],
          [cy, cx - 1],
        ]) {
          if (ny < 0 || ny >= H || nx < 0 || nx >= W || wall[ny][nx] || seen[ny][nx]) continue;
          seen[ny][nx] = true;
          stack.push([ny, nx]);
        }
      }
      regions.push(reg);
    }
  }
  if (regions.length < 2) return null;
  // 칸은 직사각형이어야 한다. 아니면 벽이 어긋난 것(글자 폭 규칙이 안 맞는 표).
  if (regions.some((r) => r.n !== (r.y1 - r.y0 + 1) * (r.x1 - r.x0 + 1))) return null;
  const xs = [...new Set(regions.map((r) => r.x0))].sort((a, b) => a - b);
  const ys = [...new Set(regions.map((r) => r.y0))].sort((a, b) => a - b);
  const span = (bounds: number[], a: number, b: number) => bounds.filter((v) => v >= a && v <= b).length;
  const out: BoxTableCell[][] = ys.map(() => []);
  for (const r of [...regions].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
    const sub = rows.slice(r.y0, r.y1 + 1).map((row) => row.slice(r.x0, r.x1 + 1));
    // 칸 끝까지 찬 줄은 낱말 중간에서 바뀐 줄로 보고 다음 줄과 붙여 쓴다 ("…50퍼센트 이상인 경" + "우").
    const cw = r.x1 - r.x0 + 1;
    const used = (c: string[]) => {
      let e = c.length;
      while (e > 0 && (c[e - 1] === " " || c[e - 1] === undefined)) e--;
      return e;
    };
    const full = (c: string[]) => used(c) >= cw - 2;
    // "A: …", "※ …", "1. …" 로 시작하는 줄은 칸 안에서도 새 줄로 둔다 (표 아래 "비고" 칸).
    const br = (c: string[]) => /^\s*(?:[A-Z]\s?[:：]|[※*]|\d{1,2}\.\s|[가나다라마바사아자차카타파하]\.\s)/.test(c.join(""));
    const cell: BoxTableCell = { text: joinLines(sub.map((c) => ({ text: c.join(""), full: full(c), near: used(c) >= cw - 4, br: br(c) }))), rowSpan: span(ys, r.y0, r.y1), colSpan: span(xs, r.x0, r.x1) };
    if (sub.some((c) => /[─━]{3,}/.test(c.join("")))) {
      // 칸 안에 분수가 있는 계산식
      const f = parseBlocks(sub);
      if (!f) return null;
      cell.formula = f;
      cell.text = "";
    }
    out[ys.indexOf(r.y0)].push(cell);
  }
  if (xs.length < 2 && ys.length < 2) return null;
  // 맨 윗줄은 위 테두리가 있고 세로로 합친 칸이 없을 때만 머리글로 본다 (조문 글이 나뉜 표 조각은 머리글이 없다).
  if (hasTop && out.length > 1 && out[0].every((c) => c.rowSpan === 1)) out[0].forEach((c) => (c.head = true));
  return out;
}

// ───────────────────────── 계산식 ─────────────────────────

export type FormulaPart =
  | { kind: "text"; text: string }
  | { kind: "op"; text: string }
  | { kind: "frac"; num: FormulaPart[]; den: FormulaPart[] };

/** 계산식 상자 → 식 목록(빈 줄로 나뉜 식마다 항목 목록). 못 읽으면 null. */
export function parseFormula(lines: string[]): FormulaPart[][] | null {
  if (looksLikeTable(lines)) return null;
  const inner: string[][] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[┌┏└┗]/.test(line)) continue; // 위·아래 테두리
    if (!/^[│┃├┣]/.test(line)) return null;
    const body = line.slice(1).replace(/[│┃┤┫]$/, "");
    if (/[│┃┌┐└┘┬┴┼]/.test(body)) return null;
    inner.push(toCells(body.replace(/[├┤┣┫]/g, " ")));
  }
  const out = parseBlocks(inner);
  if (!out) return null;
  if (out.length === 1 && out[0].length > 1 && !out[0].some((p) => p.kind !== "text")) return null;
  return out;
}

/** 칸 배열 줄들 → 식 목록. */
function parseBlocks(inner: string[][]): FormulaPart[][] | null {
  if (!inner.length) return null;
  const width = Math.max(...inner.map((r) => r.length));
  const blankRow = (r: string[]) => r.every((c) => c === " " || c === "");
  const hasRule = (r: string[]) => /[─━]{3,}/.test(r.join(""));
  // 빈 줄로 식을 나눈다. 단 분수 선 줄이 빈 줄 바로 앞뒤에 있으면 분자·분모 사이의 빈 줄이라 나누지 않는다.
  const segs: string[][][] = [];
  let cur: string[][] = [];
  for (const r of inner) {
    if (blankRow(r)) {
      if (cur.length) segs.push(cur);
      cur = [];
    } else cur.push(r);
  }
  if (cur.length) segs.push(cur);
  if (!segs.length) return null;
  const blocks: string[][][] = [segs[0]];
  for (let i = 1; i < segs.length; i++) {
    const prev = blocks[blocks.length - 1];
    if (hasRule(prev[prev.length - 1]) || hasRule(segs[i][0])) prev.push(...segs[i]);
    else blocks.push(segs[i]);
  }
  // "A: …", "B: …", "* …" 같은 기호 설명 줄은 따로 한 줄로 둔다 (지방세법 시행령 제75조).
  const LEGEND = /^\s*(?:[*※]|[A-Za-z가-힣]{1,2}\s?[:：])/;
  const split: string[][][] = [];
  for (const b of blocks) {
    if (b.some(hasRule) || b.filter((r) => LEGEND.test(r.join(""))).length < 1) {
      split.push(b);
      continue;
    }
    let curB: string[][] = [];
    for (const r of b) {
      if (LEGEND.test(r.join("")) && curB.length) {
        split.push(curB);
        curB = [];
      }
      curB.push(r);
    }
    if (curB.length) split.push(curB);
  }
  const out: FormulaPart[][] = [];
  for (const b of split) {
    const parts = parseRegion(b, width);
    if (!parts || !parts.length) return null;
    out.push(splitText(parts));
  }
  return out;
}

const OPS = new Set(["×", "x", "÷", "+", "-", "−", "=", "＝", "＋", "－", "·", "≥", "≤", "<", ">", "≠", "(", ")", "（", "）", "{", "}", "[", "]"]);

/** 칸 배열 줄들(같은 열 범위) → 항목 목록. edgeWidth 를 주면 그 폭까지 찬 줄은 다음 줄과 붙여 쓴다. */
function parseRegion(rowsIn: string[][], edgeWidth?: number): FormulaPart[] | null {
  const blank = (c: string | undefined) => c === undefined || c === " ";
  const rows = rowsIn.filter((r) => r.some((c) => !blank(c)));
  if (!rows.length) return [];
  const width = Math.max(...rows.map((r) => r.length));
  const isDash = (r: string[], x: number) => x < r.length && DASH.test(baseAt(r, x)) && !blank(r[x]);
  const textBlank = (r: string[], x: number) => blank(r[x]) || isDash(r, x);

  // ① 세로 띠
  const emptyCol = Array.from({ length: width }, (_, x) => rows.every((r) => textBlank(r, x)));
  const bands: [number, number][] = [];
  let x = 0;
  while (x < width) {
    if (emptyCol[x]) {
      x++;
      continue;
    }
    let end = x;
    while (end < width) {
      if (!emptyCol[end]) {
        end++;
        continue;
      }
      let run = end;
      while (run < width && emptyCol[run]) run++;
      if (run - end >= 2 || run >= width) break;
      end = run;
    }
    bands.push([x, end]);
    x = end;
  }
  if (!bands.length) return null;

  // ② 분수 선(─ 이 3칸 이상 이어진 곳)이 걸치는 띠를 묶는다.
  type Rule = { row: number; s: number; e: number };
  type Group = { from: number; to: number; rules: Rule[] };
  let groups: Group[] = bands.map(([a, b]) => ({ from: a, to: b, rules: [] }));
  rows.forEach((r, ri) => {
    let s = -1;
    for (let cx = 0; cx <= r.length; cx++) {
      const d = cx < r.length && isDash(r, cx);
      if (d && s < 0) s = cx;
      if (!d && s >= 0) {
        const rule = { row: ri, s, e: cx };
        s = -1;
        if (rule.e - rule.s < 3) continue;
        const hit = groups.filter((g) => Math.min(rule.e, g.to) - Math.max(rule.s, g.from) >= Math.min(2, g.to - g.from));
        if (!hit.length) continue;
        const merged: Group = { from: hit[0].from, to: hit[hit.length - 1].to, rules: hit.flatMap((g) => g.rules).concat(rule) };
        const i0 = groups.indexOf(hit[0]);
        groups = [...groups.slice(0, i0), merged, ...groups.slice(groups.indexOf(hit[hit.length - 1]) + 1)];
      }
    }
  });

  const single = groups.length === 1;
  const parts: FormulaPart[] = [];
  for (const g of groups) {
    const slice = (r: string[]) => r.slice(g.from, g.to);
    if (g.rules.length) {
      const main = g.rules.reduce((a, b) => (b.e - b.s > a.e - a.s ? b : a));
      const num = parseRegion(rows.slice(0, main.row).map(slice));
      const den = parseRegion(rows.slice(main.row + 1).map(slice));
      if (!num || !den || !num.length || !den.length) return null;
      // 분수 선과 같은 줄에 붙은 연산자(예: "=────", "×────")는 분수 앞에 둔다.
      const rest = slice(rows[main.row]).filter((c, i, arr) => !isDash(arr, i)).join("").trim();
      if (rest && !OPS.has(rest)) return null;
      if (rest) parts.push({ kind: "op", text: rest });
      parts.push({ kind: "frac", num: splitText(num), den: splitText(den) });
      continue;
    }
    // 좁은 칸에서는 낱말 중간에서 줄을 바꾼다. 둘 이상의 줄이 칸 끝까지 찼으면 글자 단위 줄바꿈으로 보고,
    // 끝까지 찬 줄은 다음 줄과 붙여 쓴다 (예: "법 제95조 제1" + "항에 따른 양" → "제1항에 따른 양…").
    const ends = rows.map((r) => {
      const seg = slice(r);
      let e = seg.length;
      while (e > 0 && blank(seg[e - 1])) e--;
      return e;
    });
    const edge = Math.max(...ends);
    const charWrap = ends.filter((e) => e >= edge - 1).length >= 2;
    const text = joinLines(
      rows.map((r, ri) => {
        const seg = slice(r);
        const boxEdge = single && edgeWidth !== undefined && g.from + ends[ri] >= edgeWidth - 1;
        return { text: seg.join(""), full: boxEdge || (charWrap && ends[ri] >= edge - 1) };
      }),
    );
    if (!text) continue;
    if (BOX_CHARS.test(text)) return null;
    parts.push(OPS.has(text) ? { kind: "op", text } : { kind: "text", text });
  }
  return parts;
}

/** 글 항목 앞뒤의 "X =", "… ×" 같은 연산자를 떼어 낸다. */
function splitText(parts: FormulaPart[]): FormulaPart[] {
  const out: FormulaPart[] = [];
  for (const p of parts) {
    if (p.kind !== "text") {
      out.push(p);
      continue;
    }
    let t = p.text;
    const pre: FormulaPart[] = [];
    const post: FormulaPart[] = [];
    const lhs = t.match(/^(.{1,40}?) ?[=＝] ?(.+)$/);
    if (lhs && !/[(（{[]/.test(lhs[1])) {
      pre.push({ kind: "text", text: lhs[1] }, { kind: "op", text: "=" });
      t = lhs[2];
    }
    const lead = t.match(/^([×÷+−＋－＝]) ?(.+)$/);
    if (lead) {
      pre.push({ kind: "op", text: lead[1] });
      t = lead[2];
    }
    const tail = t.match(/^(.+?) ?([×÷+\-−＋－=＝])$/);
    if (tail) {
      post.push({ kind: "op", text: tail[2] });
      t = tail[1];
    }
    out.push(...pre, { kind: "text", text: t }, ...post);
  }
  return out;
}

// ───────────────────────── 상자 없는 계산식 ─────────────────────────
//
// 선 문자 상자 없이 줄바꿈만으로 적힌 계산식이 있다. 원문 화면은 항목을 좌우로 놓고 가운데 연산자를 두지만
// API 글에는 칸 위치가 없어 항목 줄·연산자 줄이 위에서 아래로 이어져 온다. 예: 법인세법 시행규칙 제10조의2제2항제2호
//   "해당 외국법인이 / 소유하고 있는 주주법인의 / … 차지하는 비율 / × / 주주법인이 소유하고 있는 / … / 차지하는 비율"
// 연산자 한 글자뿐인 줄을 찾아 그 앞뒤로 이어진 짧은 줄을 항목으로 묶는다. 잘못 묶지 않게
//   ① 앞 글에 "산식"·"계산식"·"계산한" 이 있고 ② 항목 줄은 짧고(40자 이하) 문장 끝("…다.")·번호("1." "가." "①")로 시작하지 않으며
//   ③ 연산자 줄이 맨 앞·맨 끝이 아니고 항목마다 줄이 8개 이하이며
//   ④ 여러 줄 항목은 마지막 줄 말고는 모두 조사·어미("…이" "…의" "…있는" "…에서")로 끝나 한 문장이 줄바꿈된 것일 때만 계산식으로 본다.
//      API 글에는 분수 선이 없어 "총공사비누적액 / 총공사예정비" 같은 분수(법인세법 시행규칙 제34조·제44조·제45조·제66조, 2026-12 노트북 전수 점검)를
//      한 문장으로 붙여 버리면 식이 틀려지므로, 그런 곳은 하나라도 있으면 그 식 전체를 바꾸지 않고 원래 줄 그대로 둔다.

const PLAIN_OP = /^[×xX÷+＋\-−－=＝]$/;
const PLAIN_MENTION = /산식|계산식|계산한|계산하/;

function plainItemLine(l: string): boolean {
  const t = l.trim();
  if (!t || t.length > 40) return false;
  if (PLAIN_OP.test(t)) return false;
  if (/다\.(?:\s*(?:<[^>]*>|\[[^\]]*\]))*$/.test(t)) return false;
  if (/^(?:\d+(?:의\d+)?\.|[가-힣]\.|[①-⑳㉑-㉟]|\(\d+\)|[※<[]|제\d+(?:조|항|호))/.test(t)) return false;
  if (/^[┌├└│┃┏┣┗─━]/.test(t)) return false;
  return true;
}

/** 여러 줄 항목이 한 문장을 줄바꿈한 것인가 (마지막 줄 말고는 조사·어미로 끝남). */
const WRAP_END = /(?:[이가의은는을를에와과로도며고서]|있는|하는|되는|및|또는)$/;
function wrappedSentence(lines: string[]): boolean {
  return lines.slice(0, -1).every((l) => WRAP_END.test(l.trim()));
}

/** 줄 안의 법제처 산식 이미지 (flSeq). 글 끝에서 tail 줄 앞에서 끝나고 size 줄을 차지한다(이미지 속 글자). size 0 이면 글자 없는 이미지. */
export interface LawFig {
  seq: string;
  tail: number;
  size: number;
}

export type PlainFormula = { start: number; end: number; parts: FormulaPart[] };

/** 줄 목록에서 상자 없는 계산식 구간을 찾는다. end 는 마지막 줄 다음 위치. anyContext: 앞 글의 "산식" 언급을 따지지 않는다(산식 이미지 속 글자). */
export function findPlainFormulas(lines: string[], anyContext = false): PlainFormula[] {
  const out: PlainFormula[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!PLAIN_OP.test(lines[i].trim())) {
      i++;
      continue;
    }
    // 연산자 줄 앞의 항목 줄
    let start = i;
    while (start > 0 && plainItemLine(lines[start - 1]) && i - (start - 1) <= 8) start--;
    const prevEnd = out.length ? out[out.length - 1].end : 0;
    if (start === i || start < prevEnd || (!anyContext && !PLAIN_MENTION.test(lines.slice(0, start).join("\n")))) {
      i++;
      continue;
    }
    // 연산자·항목을 번갈아 읽는다.
    let ok = wrappedSentence(lines.slice(start, i));
    const parts: FormulaPart[] = [{ kind: "text", text: lines.slice(start, i).map((l) => l.trim()).join(" ") }];
    let j = i;
    while (j < lines.length && PLAIN_OP.test(lines[j].trim())) {
      parts.push({ kind: "op", text: lines[j].trim() });
      let k = j + 1;
      while (k < lines.length && plainItemLine(lines[k]) && k - j <= 8) k++;
      if (k === j + 1 || !wrappedSentence(lines.slice(j + 1, k))) ok = false;
      if (k === j + 1) break;
      parts.push({ kind: "text", text: lines.slice(j + 1, k).map((l) => l.trim()).join(" ") });
      j = k;
    }
    if (!ok) {
      // 못 읽는 식은 이어진 항목·연산자 줄을 통째로 건너뛴다 (식 일부만 카드로 만들지 않게).
      while (j < lines.length && (plainItemLine(lines[j]) || PLAIN_OP.test(lines[j].trim()))) j++;
      i = Math.max(j, i + 1);
      continue;
    }
    out.push({ start, end: j, parts });
    i = j;
  }
  return out;
}

// ───────────────────────── 한 줄 나누기 (화면 LawLineText 용) ─────────────────────────

const BOX_LINE = /^[┌┬┐├┼┤└┴┘│─━┃┏┓┗┛┣┫┳┻╋\s]*[┌├└│┃┏┣┗]/;

export type LawSegment =
  | { kind: "text"; text: string; offset: number }
  | { kind: "table"; lines: string[] }
  | { kind: "formula"; parts: FormulaPart[]; lines: string[] }
  | { kind: "image"; seq: string; lines: string[] };

/**
 * 줄 단위로 나눠 선 문자 표 덩어리와 일반 글을 가른다. offset 은 원래 문자열에서의 시작 위치.
 * figs(법제처 산식 이미지 자리, lib/lawGoKr lawTextFigs)를 주면 이미지 속 글자가 선 문자 상자가 아닌 곳은
 * 한 문장짜리 항목·연산자로만 된 식이면 카드로, 아니면 원본 이미지로 바꾼다. 이미지 속 글자는 분수선이 빠지고 순서가 원문과 다를 수 있어서다.
 */
export function splitBoxTables(text: string, figs?: LawFig[]): LawSegment[] {
  const out: LawSegment[] = [];
  const all = text.split("\n");
  // 이미지 자리: 줄 번호 → 이미지 (글 끝에서 센 자리를 앞에서 센 자리로)
  const figAt = new Map<number, { seq: string; end: number }[]>();
  for (const f of figs ?? []) {
    const end = all.length - f.tail;
    const start = end - f.size;
    if (start < 0 || end > all.length) continue;
    const inner = all.slice(start, end);
    if (inner.some((l) => BOX_LINE.test(l))) continue; // 선 문자 상자는 지금처럼 표·계산식 카드로
    figAt.set(start, [...(figAt.get(start) ?? []), { seq: f.seq, end }]);
  }
  let pos = 0;
  let buf: { start: number; lines: string[] } | null = null;
  let table: string[] | null = null;
  const flushText = () => {
    if (buf && buf.lines.length) out.push({ kind: "text", text: buf.lines.join("\n"), offset: buf.start });
    buf = null;
  };
  const flushTable = () => {
    if (table && table.length) out.push({ kind: "table", lines: table });
    table = null;
  };
  for (let i = 0; i < all.length || figAt.has(i); ) {
    const here = figAt.get(i);
    if (here) {
      figAt.delete(i);
      flushText();
      flushTable();
      let end = i;
      for (const f of here) {
        const inner = all.slice(i, f.end);
        const found = inner.length ? findPlainFormulas(inner, true) : [];
        const whole = found.length === 1 && found[0].start === 0 && found[0].end === inner.length;
        out.push(whole ? { kind: "formula", parts: found[0].parts, lines: inner } : { kind: "image", seq: f.seq, lines: inner });
        end = Math.max(end, f.end);
      }
      for (; i < end; i++) pos += all[i].length + 1;
      continue;
    }
    const line = all[i];
    if (BOX_LINE.test(line)) {
      flushText();
      (table ??= []).push(line);
    } else {
      flushTable();
      (buf ??= { start: pos, lines: [] }).lines.push(line);
    }
    pos += line.length + 1;
    i++;
  }
  flushText();
  flushTable();
  return out;
}

