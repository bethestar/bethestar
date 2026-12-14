// 집행기준 PDF 의 표 → 칸으로 나눈 표
//
// pdf-pages.mjs 가 쪽마다 남긴 테두리 선(rules)과 색 채운 네모(fills)로 칸을 나누고, 글자 조각을 칸에 넣는다.
// 국세청 책의 표는 바깥 왼쪽·오른쪽 세로선이 없는 경우가 많아(가로선 + 안쪽 세로선) 가로선 양끝을 표 가장자리로 본다.
// 위첨자 주석 번호(금액¹⁾)는 본문보다 몇 pt 위에 따로 놓여 있어, 바로 아래 줄에 위첨자로 붙인다.
//
// 결과 표: { cols: [폭 %], rows: [[ { p: [문단], cs?, rs?, h? } ]] }
//   p 는 문단 글 또는 칸 안의 작은 표 { grid }. 문단 글에서 위첨자는 "{^1)^}", 들여쓰기 단계는 맨 앞 "{>1}" 로 적고, 칸 폭에서 접힌 원문 줄바꿈은 "\n" 으로 남긴다. h 는 머리 칸(회색 바탕). 합친 칸은 왼쪽 위 칸에만 적는다.

const TOL = 1.6; // 같은 선으로 보는 거리 (pt)

const SUP_OPEN = "{^";
const SUP_CLOSE = "^}";

/** 문단 시작 표시: ① 1) 1. 가. (1) (가) • - ※ 등 */
const CELL_PARA_RE = /^([①-⑳㉠-㉻㈀-㈎]|\d{1,2}\)|\d{1,2}\.(?!\d)|[가-하]\.|\(\d{1,2}\)|\([가-하]\)|[•▪∙·◦○●□■◎▶►※＊*]|-\s|【|\[)/;

function cluster(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const out = [];
  for (const v of sorted) {
    if (out.length && v - out[out.length - 1].max <= TOL) {
      const c = out[out.length - 1];
      c.sum += v;
      c.n++;
      c.max = v;
    } else out.push({ sum: v, n: 1, max: v });
  }
  return out.map((c) => c.sum / c.n);
}

/** 쪽의 선을 이어진 묶음(표)으로 나눈다. 칸이 2개 이상인 것만 표로 본다. */
export function findTables(page) {
  const solid = (page.rules ?? []).filter((r) => r[4] !== 1); // 점선(그림의 화살표 줄)은 표 테두리로 보지 않는다
  const H = solid.filter((r) => r[1] === r[3]).map(([x0, y, x1]) => ({ x0, x1, y }));
  const V = solid.filter((r) => r[0] === r[2]).map(([x, y0, , y1]) => ({ x, y0, y1 }));
  if (!H.length || !V.length) return [];
  const all = [...H.map((h) => ({ h })), ...V.map((v) => ({ v }))];
  const parent = all.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (a, b) => (parent[find(a)] = find(b));
  H.forEach((h, i) =>
    V.forEach((v, j) => {
      if (v.x >= h.x0 - TOL && v.x <= h.x1 + TOL && h.y >= v.y0 - TOL && h.y <= v.y1 + TOL) join(i, H.length + j);
    }),
  );
  const groups = new Map();
  all.forEach((r, i) => {
    const g = find(i);
    (groups.get(g) ?? groups.set(g, { H: [], V: [] }).get(g))[r.h ? "H" : "V"].push(r.h ?? r.v);
  });
  // 세로선과 닿지 않은 가로선 (다른 표에 속하지 않은 것)
  const orphanH = [...groups.values()].filter((g) => !g.V.length).flatMap((g) => g.H);
  const tables = [];
  for (const g of groups.values()) {
    if (!g.V.length || g.H.length < 2) continue;
    // 세로선과 닿지 않은 가로선도 표 안에 있으면 넣는다 (칸 일부만 긋는 줄)
    const x0 = Math.min(...g.H.map((h) => h.x0), ...g.V.map((v) => v.x));
    const x1 = Math.max(...g.H.map((h) => h.x1), ...g.V.map((v) => v.x));
    const y0 = Math.min(...g.H.map((h) => h.y), ...g.V.map((v) => v.y0));
    const y1 = Math.max(...g.H.map((h) => h.y), ...g.V.map((v) => v.y1));
    for (const h of orphanH) if (h.y > y0 + TOL && h.y < y1 - TOL && h.x0 >= x0 - TOL && h.x1 <= x1 + TOL) g.H.push(h);
    const xs = cluster([x0, x1, ...g.V.map((v) => v.x)]).filter((x, i, a) => i === 0 || x - a[i - 1] > 3);
    const ys = cluster([y0, y1, ...g.H.map((h) => h.y)]).filter((y, i, a) => i === 0 || y - a[i - 1] > 3);
    if (xs.length < 3 || ys.length < 2) continue; // 칸 하나짜리 네모(사례 상자 등)는 표로 보지 않는다
    // 표는 맨 위·맨 아래 가로선이 표 폭 전체에 걸친다. 아니면 네모 여럿을 화살표로 이은 그림(흐름도)이라 표로 보지 않는다.
    const w = xs[xs.length - 1] - xs[0];
    const spans = (y) => g.H.some((h) => Math.abs(h.y - y) <= TOL && h.x0 <= xs[0] + w * 0.04 && h.x1 >= xs[xs.length - 1] - w * 0.04);
    if (!spans(ys[0]) || !spans(ys[ys.length - 1])) continue;
    tables.push({ x0: xs[0], x1: xs[xs.length - 1], y0: ys[0], y1: ys[ys.length - 1], xs, ys, H: g.H, V: g.V });
  }
  // 칸 안에 든 작은 표는 바깥 표의 children 으로 (바깥 표만 돌려준다)
  const inside = (a, b) => a !== b && a.x0 >= b.x0 - 1 && a.x1 <= b.x1 + 1 && a.y0 >= b.y0 - 1 && a.y1 <= b.y1 + 1;
  const area = (t) => (t.x1 - t.x0) * (t.y1 - t.y0);
  const top = [];
  for (const t of tables) {
    const parents = tables.filter((o) => inside(t, o) && area(o) > area(t));
    if (!parents.length) top.push(t);
    else parents.reduce((p, o) => (area(o) < area(p) ? o : p)).children = [...(parents.reduce((p, o) => (area(o) < area(p) ? o : p)).children ?? []), t];
  }
  return top.sort((a, b) => a.y0 - b.y0);
}

/** 선이 없는 칸 경계는 합친다 → 칸 묶음. 직사각형이 아니게 묶이면 null (표로 쓰지 않음) */
function mergeCells(t) {
  const R = t.ys.length - 1;
  const C = t.xs.length - 1;
  const idx = (r, c) => r * C + c;
  const parent = Array.from({ length: R * C }, (_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const vLine = (x, ya, yb) => t.V.some((v) => Math.abs(v.x - x) <= TOL && v.y0 <= ya + TOL && v.y1 >= yb - TOL);
  const hLine = (y, xa, xb) => t.H.some((h) => Math.abs(h.y - y) <= TOL && h.x0 <= xa + TOL && h.x1 >= xb - TOL);
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      if (c + 1 < C && !vLine(t.xs[c + 1], t.ys[r], t.ys[r + 1])) parent[find(idx(r, c + 1))] = find(idx(r, c));
      if (r + 1 < R && !hLine(t.ys[r + 1], t.xs[c], t.xs[c + 1])) parent[find(idx(r + 1, c))] = find(idx(r, c));
    }
  const cells = new Map();
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      const g = find(idx(r, c));
      const cell = cells.get(g) ?? cells.set(g, { r0: r, c0: c, r1: r, c1: c, n: 0 }).get(g);
      cell.r0 = Math.min(cell.r0, r);
      cell.c0 = Math.min(cell.c0, c);
      cell.r1 = Math.max(cell.r1, r);
      cell.c1 = Math.max(cell.c1, c);
      cell.n++;
    }
  for (const cell of cells.values()) if (cell.n !== (cell.r1 - cell.r0 + 1) * (cell.c1 - cell.c0 + 1)) return null;
  const at = (r, c) => cells.get(find(idx(r, c)));
  return { R, C, cells: [...cells.values()], at };
}

const findIdx = (arr, v) => {
  for (let i = 0; i < arr.length - 1; i++) if (v < arr[i + 1]) return i;
  return arr.length - 2;
};

/** 칸 안 글자 줄 → 문단. 위첨자 줄은 아래 줄에 붙이고, 칸 폭에서 접힌 줄은 잇는다. */
function cellParagraphs(rows, right, mainFs) {
  rows.sort((a, b) => a.y - b.y);
  const left = Math.min(...rows.flatMap((r) => (r.segs ?? []).map((s) => s.x)));
  // 위첨자: 작은 글자만 있는 줄이 바로 아래(6pt 이내) 줄 위에 떠 있는 경우
  const merged = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const next = rows[i + 1];
    const small = row.segs && row.segs.every((s) => s.fs < mainFs - 1.2);
    if (small && next?.segs && next.y - row.y > 0.5 && next.y - row.y < 6.5) {
      next.segs.push(...row.segs.map((s) => ({ ...s, sup: true })));
      continue;
    }
    merged.push(row);
  }
  const paras = [];
  let cur = null;
  for (const row of merged) {
    if (row.grid) {
      if (cur) paras.push(cur.text);
      cur = null;
      paras.push({ grid: row.grid });
      continue;
    }
    row.segs.sort((a, b) => a.x - b.x);
    let text = "";
    let end = null;
    for (const s of row.segs) {
      const str = s.sup ? `${SUP_OPEN}${s.s.trim()}${SUP_CLOSE}` : s.s;
      if (end !== null && !s.sup && s.x - end > 1.5 && !text.endsWith(" ") && !s.s.startsWith(" ")) text += " ";
      text += str;
      end = s.x + s.w;
    }
    text = text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const startsNew = !cur || CELL_PARA_RE.test(text) || cur.end < right - Math.max(28, (right - row.x0) * 0.18);
    if (startsNew) {
      if (cur) paras.push(cur.text);
      // 표시(㉠ - 가. 등)로 시작하는 문단이 칸 왼쪽보다 들어가 있으면 들여쓰기 단계를 "{>n}" 으로 남긴다
      const x = Math.min(...row.segs.filter((s) => !s.sup).map((s) => s.x));
      const n = Math.min(4, Math.round((x - left) / mainFs));
      if (CELL_PARA_RE.test(text) && n > 0) text = `{>${n}}${text}`;
      cur = { text, end };
    } else {
      // 칸 폭에서 접힌 줄은 원문 줄바꿈("\n")을 그대로 둔다: 책이 낱말 가운데서도 줄을 바꿔("차액/으로") 띄어 쓸지 알 수 없다
      cur.text += "\n" + text;
      cur.end = end;
    }
  }
  if (cur) paras.push(cur.text);
  return paras;
}


const BRACKET = { "⎡": ["[", 0], "⎢": ["[", 1], "⎣": ["[", 2], "⎤": ["]", 0], "⎥": ["]", 1], "⎦": ["]", 2], "⎛": ["(", 0], "⎜": ["(", 1], "⎝": ["(", 2], "⎞": [")", 0], "⎟": [")", 1], "⎠": [")", 2] };

/**
 * 큰 괄호 조각(⎡⎢⎣ ⎛⎜⎝ …): 원문은 글자 조각을 위아래로 쌓아 괄호 하나를 만든다. 화면 글꼴로 쌓으면 틈이 벌어지므로
 * 조각을 글자에서 빼고 괄호 하나로 묶어 돌려준다 → [모양 "[" "]" "(" ")", x0 %, x1 %, 위 y pt, 아래 y pt].
 * rowSegs: 줄마다 글자 조각 배열 (빼낸 조각은 지운다), ys: 줄 세로 위치(pt), pct: x(pt) → %.
 */
export function pullBrackets(rowSegs, ys, pct) {
  const pieces = [];
  rowSegs.forEach((segs, i) => {
    for (let k = segs.length - 1; k >= 0; k--) {
      const t = segs[k].s.trim();
      if (t.length === 1 && BRACKET[t]) {
        pieces.push({ kind: BRACKET[t][0], part: BRACKET[t][1], x: segs[k].x, w: segs[k].w || segs[k].fs, fs: segs[k].fs, y: ys[i] });
        segs.splice(k, 1);
      }
    }
  });
  // 가운데 조각(⎢ ⎥ ⎜ ⎟)은 세로 막대라 원문이 오른쪽 괄호에 ⎢ 를 쓰기도 한다 → 같은 x 에 쌓인 조각은 모양과 관계없이 한 괄호로 묶고,
  // 모양은 위·아래 조각(⎡⎣ ⎤⎦ ⎛⎝ ⎞⎠)을 따른다.
  pieces.sort((a, b) => a.x - b.x || a.y - b.y);
  const groups = [];
  for (const p of pieces) {
    const g = groups.find((g) => !g.closed && Math.abs(g.x - p.x) < 1.5 && p.y - g.y1 < p.fs * 1.8);
    if (g && p.part !== 0) {
      g.y1 = p.y;
      if (p.part === 2) {
        g.closed = true;
        g.kind = p.kind;
        g.fixed = true;
      }
    } else groups.push({ kind: p.kind, fixed: p.part !== 1, x: p.x, w: p.w, fs: p.fs, y0: p.y, y1: p.y, closed: p.part === 2 });
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  return groups.map((g) => [g.kind, pct(g.x), pct(g.x + g.w), r1(g.y0 - g.fs * 0.78), r1(g.y1 + g.fs * 0.22)]);
}

/**
 * 분수가 든 칸 → { box, ys, rules, fs, w } (상자와 같은 모양, x 는 칸 폭 %, y 는 첫 줄 기준 pt, w 는 칸 폭 pt).
 * 글자 조각은 4pt 이내로 붙은 것만 잇는다 (분수 앞뒤 기호가 분자·분모에 붙지 않게).
 */
function drawnCell(rows, bars, x0, x1, shapes = {}) {
  rows = rows.filter((r) => r.segs?.length).sort((a, b) => a.y - b.y);
  if (!rows.length) return null;
  // 위첨자(*, 1))만 있는 줄은 바로 아래 줄(6.5pt 안)에 위첨자 표시로 붙인다 — 따로 그리면 앞 글자와 떨어져 보인다
  {
    const SUP = /^\s*(\*{1,3}\d?|＊{1,3}\d?|\d{1,2}\)|주\d*\))\s*$/;
    const merged = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const next = rows[i + 1];
      if (next && next.y - r.y > 0.5 && next.y - r.y < 6.5 && r.segs.every((sg) => SUP.test(sg.s))) {
        rows[i + 1] = { ...next, segs: [...next.segs, ...r.segs.map((sg) => ({ ...sg, s: `{^${sg.s.trim()}^}`, w: 0 }))].sort((a, b) => a.x - b.x) };
        continue;
      }
      merged.push(r);
    }
    rows = merged;
  }
  const pad = 4;
  const w = x1 - x0 - pad * 2;
  const px = (x) => Math.max(0, Math.min(100, Math.round(((x - x0 - pad) / w) * 1000) / 10));
  const base = rows[0].y;
  const ys = rows.map((r) => Math.round((r.y - base) * 10) / 10);
  const segsList = rows.map((r) => [...r.segs]);
  const br = pullBrackets(segsList, ys, px);
  const box = segsList.map((segs) => {
    const chunks = [];
    let cur = null;
    for (const sg of [...segs].sort((a, b) => a.x - b.x)) {
      if (cur && sg.x - cur.end <= 4) {
        if (sg.x - cur.end > 1.5) cur.s += " ";
        cur.s += sg.s;
        cur.end = sg.x + sg.w;
      } else chunks.push((cur = { x: sg.x, s: sg.s, end: sg.x + sg.w }));
    }
    return chunks.map((c) => ({ x: px(c.x), s: c.s.replace(/\s+/g, " ").trim(), w: Math.round(((c.end - c.x) / w) * 1000) / 10 })).filter((c) => c.s);
  });
  const yy = (y) => Math.round((y - base) * 10) / 10;
  const rules = bars.map((h) => [px(h.x0), yy(h.y), px(h.x1), yy(h.y)]);
  for (const r of shapes.lines ?? []) rules.push(r[4] ? [px(r[0]), yy(r[1]), px(r[2]), yy(r[3]), 1] : [px(r[0]), yy(r[1]), px(r[2]), yy(r[3])]);
  const box4 = (f) => [px(f[0]), yy(f[1]), px(f[2]), yy(f[3])];
  const fills = (shapes.fills ?? []).map((f) => (typeof f[4] === "string" ? [...box4(f), f[4]] : box4(f)));
  const polys = (shapes.polys ?? []).map(({ c, p }) => ({ c, p: p.map((v, i) => (i % 2 === 0 ? px(v) : yy(v))) }));
  const frames = (shapes.frames ?? []).map(box4);
  const marks = (shapes.marks ?? []).map((m) => m.map((v, i) => (i % 2 === 0 ? px(v) : yy(v))));
  const count = new Map();
  for (const r of rows) for (const sg of r.segs) count.set(Math.round(sg.fs * 2) / 2, (count.get(Math.round(sg.fs * 2) / 2) ?? 0) + sg.s.trim().length);
  const fs = [...count].sort((a, b) => b[1] - a[1])[0][0];
  const out = { box, ys, rules, fs, w: Math.round(w) };
  if (br.length) out.br = br;
  if (fills.length) out.fills = fills;
  if (frames.length) out.frames = frames;
  if (marks.length) out.marks = marks;
  if (polys.length) out.polys = polys;
  return out;
}

/**
 * 표 하나를 만든다. lines: 표 안에 든 글자 줄 [{ y, segs }], fills: 쪽의 색 채운 네모.
 * 돌려줌: { cols, rows, stray } — stray 는 칸 밖으로 나간 글자 조각 수(점검용)
 */
export function buildTable(t, lines, fills, page) {
  const m = mergeCells(t);
  if (!m) return null;
  const width = t.x1 - t.x0;
  const cols = t.xs.slice(1).map((x, i) => Math.round(((x - t.xs[i]) / width) * 1000) / 10);
  const content = new Map(m.cells.map((c) => [c, []]));
  let mainFs = 0;
  for (const l of lines) for (const s of l.segs) mainFs = Math.max(mainFs, s.fs);
  let stray = 0;
  const kids = (t.children ?? []).map((c) => ({ t: c, lines: new Map() }));
  for (const l of lines) {
    for (const s of l.segs) {
      const cx = s.x + Math.min(s.w / 2, 4);
      const cy = l.y - s.fs * 0.35;
      const kid = kids.find((k) => cx >= k.t.x0 - 1 && cx <= k.t.x1 + 1 && cy >= k.t.y0 - 1 && cy <= k.t.y1 + 1);
      if (kid) {
        const kl = kid.lines.get(l.y) ?? kid.lines.set(l.y, { ...l, segs: [] }).get(l.y);
        kl.segs.push(s);
        continue;
      }
      // 표 밖으로 살짝 나간 조각도 버리지 않고 가장 가까운 칸에 넣는다 (점검 수에는 센다)
      if (cx < t.x0 - 2 || cx > t.x1 + 2 || cy < t.y0 - 2 || cy > t.y1 + 2) stray++;
      const cell = m.at(findIdx(t.ys, Math.min(Math.max(cy, t.y0), t.y1)), findIdx(t.xs, Math.min(Math.max(cx, t.x0), t.x1)));
      if (s.x + s.w > t.xs[cell.c1 + 1] + 6) stray++; // 칸 경계를 넘는 조각
      const rows = content.get(cell);
      let row = rows.find((r) => Math.abs(r.y - l.y) < 0.5);
      if (!row) rows.push((row = { y: l.y, segs: [], x0: t.xs[cell.c0] }));
      row.segs.push(s);
    }
  }
  // 칸 안의 작은 표: 그 칸 글 사이(세로 위치 순)에 표로 넣는다
  for (const k of kids) {
    const built = buildTable(k.t, [...k.lines.values()], fills, page);
    const cell = m.at(findIdx(t.ys, (k.t.y0 + k.t.y1) / 2), findIdx(t.xs, (k.t.x0 + k.t.x1) / 2));
    if (built) {
      stray += built.stray;
      delete built.stray;
      content.get(cell).push({ y: k.t.y0, y1: k.t.y1, grid: built });
    } else for (const l of k.lines.values()) content.get(cell).push({ y: l.y, segs: l.segs, x0: t.xs[cell.c0] });
  }
  // 칸 안 작은 표의 테두리는 칸 안 그림(선)으로 치지 않는다
  const kidTables = [];
  const collect = (tt) => (tt.children ?? []).forEach((c) => (kidTables.push(c), collect(c)));
  collect(t);
  const onTable = (kt, r) =>
    (r[1] === r[3] && r[1] >= kt.y0 - 0.5 && r[1] <= kt.y1 + 0.5 && r[0] >= kt.x0 - 1 && r[2] <= kt.x1 + 1) ||
    (r[0] === r[2] && r[0] >= kt.x0 - 0.5 && r[0] <= kt.x1 + 0.5 && r[1] >= kt.y0 - 1 && r[3] <= kt.y1 + 1);
  const rows = Array.from({ length: m.R }, () => []);
  for (const cell of [...m.cells].sort((a, b) => a.r0 - b.r0 || a.c0 - b.c0)) {
    const x0 = t.xs[cell.c0];
    const x1 = t.xs[cell.c1 + 1];
    const y0 = t.ys[cell.r0];
    const y1 = t.ys[cell.r1 + 1];
    // 칸 안의 분수 가로선(칸 테두리에 닿지 않는 짧은 가로선)이 있으면 글자를 원문 위치대로 놓고 선을 그린다
    const bars = t.H.filter((h) => h.y > y0 + TOL && h.y < y1 - TOL && h.x0 > x0 + 2 && h.x1 < x1 - 2);
    // 칸 안 그림: 표 선이 아닌 선(세로선·점선), 색 칸, 둥근 테두리, 화살촉
    const inCell = (a0, b0, a1, b1) => a0 >= x0 + 1 && a1 <= x1 - 1 && b0 >= y0 + 1 && b1 <= y1 - 1;
    const isTableLine = (r) => kidTables.some((kt) => onTable(kt, r)) || t.H.some((h) => r[1] === r[3] && Math.abs(h.y - r[1]) < 0.3 && Math.abs(h.x0 - r[0]) < 0.3) || t.V.some((v) => r[0] === r[2] && Math.abs(v.x - r[0]) < 0.3 && Math.abs(v.y0 - r[1]) < 0.3);
    const lines2 = (page?.rules ?? []).filter((r) => inCell(r[0], r[1], r[2], r[3]) && !isTableLine(r) && !(r[1] === r[3] && bars.some((h) => Math.abs(h.y - r[1]) < 0.3)));
    const area = (x1 - x0) * (y1 - y0);
    const fills2 = (page?.fills ?? []).filter((f) => inCell(...f) && f[2] - f[0] >= 8 && f[3] - f[1] >= 8 && (f[2] - f[0]) * (f[3] - f[1]) < area * 0.5);
    const frames2 = (page?.frames ?? []).filter((f) => inCell(...f));
    const marks2 = (page?.marks ?? []).filter((m) => {
      const xs = m.filter((_, i) => i % 2 === 0);
      const ys = m.filter((_, i) => i % 2 === 1);
      return inCell(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    });
    const polys2 = (page?.polys ?? []).filter(({ b }) => inCell(...b));
    const shapes = { lines: lines2, fills: fills2, frames: frames2, marks: marks2, polys: polys2 };
    const hasShapes = lines2.length || fills2.length || frames2.length || polys2.length;
    // 여러 줄에 걸친 큰 괄호(⎡⎢⎣ 조각)가 든 칸도 같은 방식으로 그린다
    const hasBracket = content.get(cell).some((r) => r.segs?.some((sg) => /^[⎡⎢⎣⎤⎥⎦⎛⎜⎝⎞⎟⎠]$/.test(sg.s.trim())));
    const items = content.get(cell);
    const hasGrid = items.some((r) => r.grid);
    const drawn = (bars.length || hasBracket || hasShapes) && !hasGrid ? drawnCell(items, bars, x0, x1, shapes) : null;
    let paras = drawn ? [drawn] : null;
    // 칸 안에 작은 표와 그림(산식 상자 등)이 함께 있으면: 작은 표 앞뒤 글을 나눠, 그림이 든 쪽만 원문 위치대로 그린다
    if (!paras && hasGrid && (bars.length || hasBracket || hasShapes)) {
      paras = [];
      let seg = [];
      let top = y0;
      const flush = (bot) => {
        if (!seg.length) return;
        const inR = (a, b) => a >= top - 1 && b <= bot + 1;
        const sb = bars.filter((h) => inR(h.y, h.y));
        const sh = {
          lines: lines2.filter((r) => inR(Math.min(r[1], r[3]), Math.max(r[1], r[3]))),
          fills: fills2.filter((f) => inR(f[1], f[3])),
          frames: frames2.filter((f) => inR(f[1], f[3])),
          marks: marks2.filter((m) => inR(Math.min(...m.filter((_, i) => i % 2)), Math.max(...m.filter((_, i) => i % 2)))),
          polys: polys2.filter(({ b }) => inR(b[1], b[3])),
        };
        const br = seg.some((r) => r.segs?.some((sg) => /^[⎡⎢⎣⎤⎥⎦⎛⎜⎝⎞⎟⎠]$/.test(sg.s.trim())));
        if (sb.length || br || sh.lines.length || sh.fills.length || sh.frames.length || sh.polys.length) paras.push(drawnCell(seg, sb, x0, x1, sh));
        else paras.push(...cellParagraphs(seg, x1, mainFs));
        seg = [];
      };
      for (const r of [...items].sort((a, b) => a.y - b.y)) {
        if (r.grid) {
          flush(r.y);
          paras.push({ grid: r.grid });
          top = r.y1 ?? r.y;
        } else seg.push(r);
      }
      flush(y1);
    }
    const out = { p: paras ?? cellParagraphs(items, x1, mainFs) };
    if (cell.c1 > cell.c0) out.cs = cell.c1 - cell.c0 + 1;
    if (cell.r1 > cell.r0) out.rs = cell.r1 - cell.r0 + 1;
    const shaded = (fills ?? []).some((f) => {
      const ox = Math.min(x1, f[2]) - Math.max(x0, f[0]);
      const oy = Math.min(y1, f[3]) - Math.max(y0, f[1]);
      return ox > 0 && oy > 0 && ox * oy > area * 0.5;
    });
    if (shaded) out.h = 1;
    rows[cell.r0].push(out);
  }
  // 글자가 하나도 없는 줄(두 겹 선 사이 등)은 뺀다 — 합친 칸이 걸쳐 있지 않을 때만
  const keep = rows.map((r, i) => r.some((c) => c.p.length) || rows.some((rr, j) => j < i && rr.some((c) => c.rs && j + c.rs > i)) || r.some((c) => c.rs));
  const anyText = rows.some((r) => r.some((c) => c.p.length));
  if (!anyText) return null;
  const finalRows = rows.filter((r, i) => keep[i]);
  return { cols, rows: finalRows, stray };
}

/** 점검용: 칸 밖으로 나간 글자 조각 수 (항목 번호별) */
export const tableStats = { tables: 0, stray: [], current: "" };

/** 쪽이 바뀌며 이어지는 표(같은 칸 폭)를 하나로 합친다. 다음 쪽에서 되풀이한 머리 줄은 뺀다. */
export function joinTables(a, b) {
  if (a.cols.length !== b.cols.length || a.cols.some((w, i) => Math.abs(w - b.cols[i]) > 2.5)) return null;
  const key = (row) => JSON.stringify(row.map((c) => c.p));
  let rows = b.rows;
  if (rows.length && rows[0].every((c) => c.h) && a.rows.length && key(rows[0]) === key(a.rows[0])) rows = rows.slice(1);
  return { ...(a.w ? { w: a.w, x: a.x } : {}), cols: a.cols, rows: [...a.rows, ...rows], stray: a.stray + b.stray };
}
