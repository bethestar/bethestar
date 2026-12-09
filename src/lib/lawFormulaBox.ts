// 법령 본문의 선 문자 상자(┌─┐ │ └─┘) 가운데 표가 아닌 것, 곧 계산식 상자를 읽는다.
//
// 법령정보센터 원문은 한글·선 문자·× 를 2칸, 숫자·영문·공백을 1칸으로 치는 고정폭 글꼴 기준으로
// 공백을 채워 줄을 맞춘다. 예) 법인세법 시행령 제2조제7항, 제53조제2항, 소득세법 시행령 제160조제1항.
//   │  지급이자  ×  제1항 및 제49조제1항의 규정에 의한  │
//   │                자산가액의 합계액(총차입금을 한도로 한다)│
//   │              ───────────────────────│
//   │                총차입금                          │
// 이 칸 위치를 되살려
//   ① 모든 줄에서 2칸 이상 비어 있는 세로 띠로 항목(덩어리)을 가르고
//   ② ─ 만 있는 줄이 있는 덩어리는 분수(분자 / 분모)로
//   ③ × ÷ + - = 하나뿐인 덩어리는 연산자로
//   ④ 나머지는 여러 줄을 이어 한 문장으로 만든다.
// 이렇게 못 읽는 상자는 null 을 돌려 주고, 화면은 원문 칸 맞춤 그대로(글자마다 1칸/2칸 폭) 보여 준다.

export type FormulaPart =
  | { kind: "text"; text: string }
  | { kind: "op"; text: string }
  | { kind: "frac"; num: string; den: string };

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
    c === 0x00f7 || // ÷
    c === 0x00b1 || // ±
    c === 0x00b7 || // ·
    c === 0x2026 ||
    (c >= 0x2018 && c <= 0x201d)
  );
}

/** 한 줄을 칸 배열로. 2칸 글자는 첫 칸에 글자, 둘째 칸에 "" 를 둔다. 빈칸은 " ". */
function toCells(line: string): string[] {
  const cells: string[] = [];
  for (const ch of line) {
    if (ch === "　") cells.push(" ", " ");
    else if (isWide(ch)) cells.push(ch, "");
    else cells.push(/\s/.test(ch) ? " " : ch);
  }
  return cells;
}

const isBlank = (c: string | undefined) => c === undefined || c === " ";
const RULE = /^[─━]{2,}$/;
const OPS = new Set(["×", "÷", "+", "-", "−", "=", "＝", "＋", "－", "·"]);
const BORDER_ROW = /^[┌┬┐├┼┤└┴┘─━┏┓┗┛┣┫┳┻╋\s]+$/;

/** 상자 안쪽 줄들(바깥 │ 와 위·아래 테두리 줄 제외). 모양이 다르면 null. */
function innerRows(lines: string[]): string[] | null {
  const rows: string[] = [];
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    if (BORDER_ROW.test(line)) {
      // 맨 위·맨 아래 테두리만 허용. 가운데 ├──┤ 가 있으면 표다.
      if (/[├┼┤┬┴┣┫╋┳┻]/.test(line)) return null;
      continue;
    }
    const m = line.match(/^\s*[│┃](.*?)[│┃]?$/);
    if (!m) return null;
    if (/[│┃]/.test(m[1])) return null; // 안쪽 세로줄 = 표
    rows.push(m[1]);
  }
  return rows;
}

const UNIT_AFTER_NUMBER = /^[억만천원%배년월일개]/;

/** 여러 줄을 한 문장으로. edgeJoin 이 참인 줄은 칸 끝까지 찬 줄이라 다음 줄과 띄어 쓰지 않는다. */
function joinLines(parts: { text: string; full: boolean }[]): string {
  let out = "";
  for (const p of parts) {
    const t = p.text.replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (!out) out = t;
    else {
      const prev = out;
      const glue = /\d$/.test(prev) && UNIT_AFTER_NUMBER.test(t) ? "" : " ";
      out = prev + glue + t;
    }
    if (p.full) out += "\u0000"; // 다음 줄과 붙인다는 표시
  }
  return out.replace(/\u0000 ?/g, "").trim();
}

/**
 * 계산식 상자를 항목 목록으로. 읽을 수 없으면 null.
 * 항목이 text 하나뿐이면 상자 안 글이 한 문장이라는 뜻이다(예: "1주당 가액 ＝ … ÷ …").
 */
export function parseFormulaBox(lines: string[]): FormulaPart[] | null {
  const rowsRaw = innerRows(lines);
  if (!rowsRaw || !rowsRaw.length) return null;
  const rows = rowsRaw.map(toCells);
  const width = Math.max(...rows.map((r) => r.length));
  const isRule = rows.map((r) => RULE.test(r.join("").replace(/\s/g, "")));
  const textRows = rows.filter((_, i) => !isRule[i]);
  if (!textRows.length) return null;

  // ① 모든 글 줄에서 빈 칸 → 2칸 이상 이어지면 띠(경계).
  const emptyCol = Array.from({ length: width }, (_, x) => textRows.every((r) => isBlank(r[x])));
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
    bands.push([x, end]); // [시작, 끝)
    x = end;
  }
  if (!bands.length) return null;

  // ② 분수 선(─ 줄)이 걸치는 띠는 하나로 묶는다.
  type Group = { from: number; to: number; rules: number[] };
  const groups: Group[] = bands.map(([a, b]) => ({ from: a, to: b, rules: [] }));
  rows.forEach((r, ri) => {
    if (!isRule[ri]) return;
    const s = r.findIndex((c) => !isBlank(c));
    let e = r.length;
    while (e > 0 && isBlank(r[e - 1])) e--;
    const hit = groups.filter((g) => Math.min(e, g.to) - Math.max(s, g.from) >= Math.min(2, g.to - g.from));
    if (!hit.length) return;
    const merged: Group = { from: hit[0].from, to: hit[hit.length - 1].to, rules: hit.flatMap((g) => g.rules).concat(ri) };
    const first = groups.indexOf(hit[0]);
    groups.splice(first, groups.indexOf(hit[hit.length - 1]) - first + 1, merged);
  });

  const cut = (r: string[], g: Group) => r.slice(g.from, g.to).join("");
  const single = groups.length === 1;
  const parts: FormulaPart[] = [];
  for (const g of groups) {
    const lineAt = (ri: number) => {
      const seg = rows[ri].slice(g.from, g.to);
      const full = single && g.to === width && rows[ri].length === width && !isBlank(seg[seg.length - 1]);
      return { text: cut(rows[ri], g), full };
    };
    if (g.rules.length > 1) return null; // 겹분수 등은 원문 모양으로
    if (g.rules.length === 1) {
      const ri = g.rules[0];
      const num = joinLines(rows.slice(0, ri).map((_, i) => lineAt(i)).filter((_, i) => !isRule[i]));
      const den = joinLines(rows.slice(ri + 1).map((_, i) => lineAt(ri + 1 + i)));
      if (!num || !den) return null;
      parts.push({ kind: "frac", num, den });
      continue;
    }
    const text = joinLines(rows.map((_, i) => lineAt(i)).filter((_, i) => !isRule[i]));
    if (!text) continue;
    parts.push(OPS.has(text) ? { kind: "op", text } : { kind: "text", text });
  }
  if (!parts.length) return null;
  // 한 문장짜리 식은 첫 = 을 기준으로 좌변·우변을 나눠 보여 준다.
  if (parts.length === 1 && parts[0].kind === "text") {
    const m = parts[0].text.match(/^(.{1,60}?) ?[=＝] ?(.+)$/);
    if (m) return [{ kind: "text", text: m[1] }, { kind: "op", text: "=" }, { kind: "text", text: m[2] }];
  }
  // 띠가 여럿인데 연산자·분수가 하나도 없으면 계산식이 아니라 칸 나눈 글이다 → 원문 모양으로.
  if (parts.length > 1 && !parts.some((p) => p.kind !== "text")) return null;
  return parts;
}

/** 원문 칸 맞춤 그대로 그리기 위한 칸 배열(넓은 글자는 wide=true). */
export function boxCells(line: string): { ch: string; wide: boolean }[] {
  const out: { ch: string; wide: boolean }[] = [];
  for (const ch of line) {
    if (ch === "　") out.push({ ch: " ", wide: true });
    else out.push({ ch, wide: isWide(ch) });
  }
  return out;
}
