// 집행기준 PDF 글자 줄(scripts/pdf-pages.mjs) → 항목별 본문
//
// 국세청 집행기준 책의 쪽 구성 (2026년판 소득세·법인세 등 확인):
// - 항목 머리: "집행기준  1의2-2-1  거주자와 비거주자의 구분" (한 줄, 본문보다 약간 큰 글자)
// - 본문: 11.4pt 안팎. 문단 첫 줄은 왼쪽(x≈62), 이어지는 줄은 들여쓴다.
// - 표·사례·주석: 본문보다 작은 글자(9~10.5pt). 칸 위치가 뜻을 가지므로 줄마다 글자 조각의 x 위치를 남긴다.
// - 장 제목(13pt 이상), 쪽 아래 "2_ 소득세 집행기준" 같은 쪽 번호(y≈795)는 본문이 아니다.

import { buildTable, findTables, joinTables, pullBrackets } from "./execTable.mjs";
import { tableStats } from "./execTable.mjs";
export { tableStats };

const BODY_MIN = 11.1; // 이보다 작으면 표·사례 상자
const HEADING_MIN = 13; // 장 제목
const FOOTER_Y = 785;
const LEFT = 56; // 본문 영역 (pt) — 상자의 x 를 % 로 바꿀 때 기준
const RIGHT = 540;

const HEADER_RE = /^집행기준\s*(\d+(?:의\d+)?(?:~\d+(?:의\d+)?)?-\d+(?:의\d+)?-\d+(?:의\d+)?)\s*(.*)$/;
const PARA_START_RE = /^([①-⑳]|\d{1,2}\.\s|[가-하]\.\s|\(\d+\)|\([가-하]\)|⇨|※|▪|∙|•|＊|\*)/;

/** 같은 줄 글자 조각을 이어 붙인다 (조각 사이가 1.5pt 넘게 떨어지면 띄어 쓴다). */
function joinSegs(segs) {
  let out = "";
  let end = null;
  for (const s of segs) {
    if (end !== null && s.x - end > 1.5 && !out.endsWith(" ") && !s.s.startsWith(" ")) out += " ";
    out += s.s;
    end = s.x + s.w;
  }
  return out.replace(/\s+/g, " ").trim();
}

/** 상자 줄: 가까운 조각끼리 묶고(12pt 이내) 묶음마다 x 위치(본문 폭 대비 %)를 남긴다. */
function boxLine(segs, gap = 12, withWidth = false) {
  const chunks = [];
  let cur = null;
  for (const s of segs) {
    if (cur && s.x - cur.end <= gap && !(/^[▪∙•]/.test(s.s) && s.x - cur.end > 4)) {
      if (s.x - cur.end > 1.5) cur.s += " ";
      cur.s += s.s;
      cur.end = s.x + s.w;
    } else {
      cur = { x0: s.x, s: s.s, end: s.x + s.w };
      chunks.push(cur);
    }
  }
  // withWidth: 원문 조각 폭(본문 폭 %, w)도 남긴다 → 화면 글꼴이 더 넓으면 그 폭에 맞게 줄인다 (선을 그리는 상자에서 글자가 칸 선을 넘지 않게)
  return chunks.map((c) => {
    const o = { x: Math.max(0, Math.min(100, Math.round(((c.x0 - LEFT) / (RIGHT - LEFT)) * 1000) / 10)), s: c.s.replace(/\s+/g, " ").trim() };
    if (withWidth) o.w = Math.round(((c.end - c.x0) / (RIGHT - LEFT)) * 1000) / 10;
    return o;
  });
}

const LABEL_RE = /제\s*\d+\s*(?:편|장|절|관)/;
const LEVELS = { 편: 0, 장: 1, 절: 2, 관: 3 };

/** 큰 글자 줄이 장 제목 묶음의 첫 줄인지: 같은 쪽 가까운 아래위 큰 글자 줄에 "제n장"이 있으면 그렇다. */
function isHeadingStart(page, line) {
  return page.lines.some((l) => l !== line && Math.abs(l.y - line.y) < 60 && lineFs(l) >= HEADING_MIN && LABEL_RE.test(l.segs.map((s) => s.s).join("")));
}

/**
 * 장 제목 묶음 글자 → [{ level, text }]. 책에는 "종합소득에 대한 / 제3장 / 과세표준 계산" 처럼 번호가 가운데 끼어 있어
 * 번호 앞 글자를 제목 앞에 붙인다. 책 이름·표지 글자("✲ 개별소비세", "… 법률 Ⅰ")는 버린다.
 */
export function splitHeadings(raw) {
  const text = raw.replace(/\s+/g, " ").trim();
  const re = /제\s*(\d+)\s*(편|장|절|관)/g;
  const marks = [...text.matchAll(re)];
  if (!marks.length) return [];
  const out = [];
  let prefix = text.slice(0, marks[0].index).trim();
  if (/법률|집행기준|✲|[ⅠⅡⅢⅣⅤ]/.test(prefix)) prefix = "";
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    const rest = text.slice(m.index + m[0].length, end).trim();
    const title = [i === 0 ? prefix : "", rest].filter(Boolean).join(" ").replace(/^(.)\s(.)$/, "$1$2");
    out.push({ level: LEVELS[m[2]], text: `제${m[1]}${m[2]} ${title}`.trim() });
  });
  return out;
}

function lineFs(line) {
  return Math.max(...line.segs.map((s) => s.fs));
}

/**
 * pages: pdf-pages.mjs 의 pages, toc: [{ law, decree, seq, title, page }] (책 목차 순서)
 * 돌려줌: toc 순서대로 { found, paragraphs, headings } — headings 는 이 항목 앞에 나온 장 제목.
 */
export function splitExecItems(pages, toc) {
  if (!toc.length) return [];
  // 목차의 쪽 번호가 PDF 쪽과 어긋난 책(증권거래세)이 있어 PDF 전체를 읽는다.
  const minPage = 1;
  const maxPage = pages.length;
  const key = (t) => t.rawNo ?? `${t.law}-${t.decree}-${t.seq}`;
  const want = new Set(toc.map(key));

  // 1) 쪽을 차례로 읽으며 항목 머리마다 본문 줄을 모은다
  const found = []; // { no, lines: [], headings: [] }
  let cur = null;
  let pendingHeadings = [];
  let headingBuf = [];
  const flushHeading = () => {
    if (headingBuf.length) {
      pendingHeadings.push(...splitHeadings(headingBuf.join(" ")));
      headingBuf = [];
    }
  };
  for (let n = minPage; n <= maxPage; n++) {
    const page = pages[n - 1];
    if (!page) continue;
    for (const line of page.lines) {
      if (line.y > FOOTER_Y) continue;
      const text = joinSegs(line.segs).replace(/[∼〜～]/g, "~");
      if (!text) continue;
      const fs = lineFs(line);
      // 항목 머리는 "집행기준" 이 따로 떨어진 조각이다 (본문 "집행기준 60-56-1에서 …" 는 한 조각)
      const h = line.segs[0].s.trim() === "집행기준" ? text.match(HEADER_RE) : null;
      if (h) {
        flushHeading();
        // 같은 PDF 에 묶인 다른 책의 항목도 모아 두고, 맞출 때 번호·제목으로 고른다.
        cur = { no: h[1], title: h[2], lines: [], headings: pendingHeadings, wanted: want.has(h[1]), page: n };
        found.push(cur);
        pendingHeadings = [];
        continue;
      }
      // 같은 PDF 에 묶인 다음 책의 표지 줄(큰 글자 "증권거래세 집행기준" 등): 앞 항목은 여기서 끝난다
      if (fs >= 15.5 && !/^제\s*\d+\s*[편장절]/.test(text) && !headingBuf.length && /집행기준|^✲$|^[가-힣]+세$/.test(text)) {
        cur = null;
        continue;
      }
      if (fs >= HEADING_MIN && (headingBuf.length || LABEL_RE.test(text) || isHeadingStart(page, line))) {
        // 장 제목: "제1장" + "총칙" 처럼 큰 글자 몇 줄로 나뉘어 있다. 장이 바뀌면 앞 항목은 끝난다.
        headingBuf.push(text);
        cur = null;
        continue;
      }
      flushHeading();
      // 책 끝의 "2026년 세법집행기준 신구조문 대비표 (…)" 는 마지막 항목 본문이 아니다 → 다음 항목 머리까지 버린다
      if (fs >= 11.7 && /신구조문\s*대비표/.test(text)) {
        cur = null;
        continue;
      }
      if (cur) {
        const last = line.segs[line.segs.length - 1];
        cur.lines.push({ text, fs, x: line.segs[0].x, end: last.x + last.w, segs: line.segs, page: n, y: line.y });
      }
    }
  }

  // 2) 목차 순서대로 맞춘다 (같은 번호가 두 번 나오면 차례대로).
  //    목차 번호가 책과 다르게 적힌 경우(법인세 목차 "44-0-32" ↔ 책 "44-0-3의2")는 목차에 없는 번호 중 제목이 같은 항목으로 맞추고 책 번호를 쓴다.
  const used = new Set();
  const norm = (s) => s.replace(/\s+/g, "");
  return toc.map((t) => {
    const no = key(t);
    // 책 앞의 차례에도 "집행기준 1의2-0-1 …" 줄이 있어, 본문 줄이 가장 많은 것(같으면 목차 쪽에 가까운 것)을 고른다.
    const pick = (ok) => {
      let best = -1;
      found.forEach((f, i) => {
        if (used.has(i) || !ok(f)) return;
        const b = found[best];
        if (!b || f.lines.length > b.lines.length || (f.lines.length === b.lines.length && Math.abs(f.page - t.page) < Math.abs(b.page - t.page))) best = i;
      });
      return best;
    };
    // 같은 PDF 에 묶인 두 책에 같은 번호가 있으면(종합부동산세·증권거래세 9-0-1) 제목이 같은 것을 먼저 고른다.
    let idx = pick((f) => f.no === no && norm(f.title) === norm(t.title));
    if (idx < 0) idx = pick((f) => f.no === no);
    let pdfNo;
    if (idx < 0 || !found[idx].lines.length) {
      const alt = pick((f) => !f.wanted && norm(f.title) === norm(t.title) && f.lines.length > 0);
      if (alt >= 0) {
        idx = alt;
        pdfNo = found[alt].no;
      }
    }
    if (idx < 0) return { found: false, paragraphs: [], headings: [] };
    used.add(idx);
    tableStats.current = found[idx].no;
    return { found: true, pdfNo, paragraphs: toParagraphs(found[idx].lines, pages), headings: found[idx].headings, pdfTitle: found[idx].title };
  });
}

/** 쪽마다 표(테두리 선으로 칸이 나뉜 것)를 한 번만 찾는다 */
const tablesCache = new WeakMap();
function pageTables(page) {
  if (!tablesCache.has(page)) tablesCache.set(page, findTables(page));
  return tablesCache.get(page);
}

/**
 * 상자 줄의 위첨자 주석 번호("1)" 처럼 작은 글자만 있는 줄이 바로 아래 줄보다 몇 pt 위에 떠 있는 것)를 아래 줄에 붙인다.
 * 줄마다 { y, page, segs } 를 받아 상자 줄(RuleBoxLine)로 돌려준다.
 */
function fixBoxSup(rows, pages) {
  const out = [];
  const rawSegs = [];
  const rowPages = [];
  const rowYs = [];
  const ys = [];
  const pageBase = new Map(); // 쪽 → { base, top, bottom } (그 쪽 줄의 y 기준과 범위)
  // 줄 세로 위치(pt, 상자 첫 줄 기준): 산식의 큰 괄호·분수처럼 몇 pt 간격으로 겹쳐 놓인 줄을 화면에서도 겹쳐 그리려고 남긴다.
  // 쪽이 바뀌면 앞 쪽 마지막 줄 아래로 이어 붙인다.
  let base = null;
  let prevPage = null;
  let prevY = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const next = rows[i + 1];
    const mainFs = Math.max(...rows.map((r) => Math.max(...r.segs.map((s) => s.fs))));
    const small = row.segs.every((s) => s.fs < mainFs - 1.2 && /^\s*(\d{1,2}\)|\*\d?|주\d*\))\s*$/.test(s.s));
    if (small && next && next.page === row.page && next.y - row.y > 0.5 && next.y - row.y < 6.5) {
      next.segs = [...next.segs, ...row.segs.map((s) => ({ ...s, s: `{^${s.s.trim()}^}`, w: 0 }))].sort((a, b) => a.x - b.x);
      continue;
    }
    out.push(boxLine(row.segs));
    rawSegs.push(row.segs);
    rowPages.push(row.page);
    rowYs.push(row.y);
    if (base === null) base = row.y;
    else if (row.page !== prevPage) base = row.y - (prevY + 20);
    if (row.page !== prevPage) pageBase.set(row.page, { base, top: row.y, bottom: row.y });
    pageBase.get(row.page).bottom = row.y;
    prevPage = row.page;
    prevY = Math.round((row.y - base) * 10) / 10;
    ys.push(prevY);
  }
  // 상자 자기 테두리(글자 바깥에서 상자 높이·폭 대부분을 두르는 선)는 그리지 않는다 — 화면 상자 테두리가 대신한다
  const allSegs = rawSegs.flat().filter((sg) => sg.s.trim());
  const textBox = allSegs.length ? [Math.min(...allSegs.map((sg) => sg.x)), Math.max(...allSegs.map((sg) => sg.x + sg.w))] : null;
  const rules = boxRules(pages, pageBase, textBox);
  const fills = boxFills(pages, pageBase);
  const frames = boxFills(pages, pageBase, "frames");
  const marks = boxFills(pages, pageBase, "marks");
  const polys = boxFills(pages, pageBase, "polys");
  const hasBracket = rawSegs.some((segs) => segs.some((sg) => /^[⎡⎢⎣⎤⎥⎦⎛⎜⎝⎞⎟⎠]$/.test(sg.s.trim())));
  if (!rules.length && !fills.length && !frames.length && !polys.length && !hasBracket) return { box: out, ys };
  // 선을 그리는 상자: 글자를 원문 위치에 놓으므로 조각을 짧게만 잇는다 (세로선 너머 옆 칸 글자와 한 조각이 되지 않게)
  const segsList = rawSegs.map((segs, i) => splitAtRules([...segs], pages?.[rowPages[i] - 1], rowYs[i]));
  const br = pullBrackets(segsList, ys, (x) => Math.max(0, Math.min(100, Math.round(((x - LEFT) / (RIGHT - LEFT)) * 1000) / 10)));
  const drawn = segsList.map((segs) => boxLine(segs, 4, true));
  // 선을 그리는 상자는 글자도 원문 크기 비율로 놓아야 선과 맞는다 → 본문 글자 크기(pt, 글자 수가 가장 많은 크기)를 남긴다
  const count = new Map();
  for (const r of rows) for (const sg of r.segs) if (!sg.s.startsWith("{^")) count.set(Math.round(sg.fs * 2) / 2, (count.get(Math.round(sg.fs * 2) / 2) ?? 0) + sg.s.trim().length);
  const fs = [...count].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 10;
  const out2 = { box: drawn, ys, rules, fs };
  if (fills.length) out2.fills = fills;
  if (frames.length) out2.frames = frames;
  if (marks.length) out2.marks = marks;
  if (polys.length) out2.polys = polys;
  if (br.length) out2.br = br;
  return out2;
}

/**
 * 상자 안의 선(시간 흐름 그림의 가로선, 흐름도 네모·화살표 줄, 산식 테두리 등) → [x0 %, y0 pt, x1 %, y1 pt] (y 는 상자 ys 와 같은 기준).
 * 표(칸으로 나눈 것) 안의 선과 상자 바깥 테두리(본문 폭 거의 전체 가로선·양끝 세로선)는 뺀다.
 */
function boxRules(pages, pageBase, textBox) {
  const out = [];
  const seen = new Set();
  const px = (x) => Math.max(0, Math.min(100, Math.round(((x - LEFT) / (RIGHT - LEFT)) * 1000) / 10));
  for (const [n, { base, top, bottom }] of pageBase) {
    const page = pages?.[n - 1];
    if (!page?.rules) continue;
    const tables = pageTables(page);
    // 그림 안 네모 칸의 세로 변: 본문 폭보다 짧은 가로선이 그 끝에 닿는다 (상자 자기 테두리의 가로선은 본문 폭 가득이라 빠진다)
    const boxEdge = (x, a, b) =>
      page.rules.some((h) => h[1] === h[3] && h[2] - h[0] <= (RIGHT - LEFT) * 0.9 && h[1] >= a - 1 && h[1] <= b + 1 && (Math.abs(h[0] - x) < 1.2 || Math.abs(h[2] - x) < 1.2));
    // 줄마다 두른 넓은 네모가 둘 넘게 쌓인 그림(흐름도 칸): 본문 폭 가득이어도 상자 테두리가 아니다
    const inRange = (r) => r[1] >= top - 20 && r[3] <= bottom + 14;
    const sideV = page.rules.filter((r) => r[0] === r[2] && r[0] < LEFT + 12 && r[3] - r[1] < 60 && inRange(r));
    const rowRects = sideV.filter((v) =>
      page.rules.some((w) => w[0] === w[2] && w[0] > RIGHT - 12 && Math.abs(w[1] - v[1]) < 0.5 && Math.abs(w[3] - v[3]) < 0.5) &&
      [v[1], v[3]].every((y) => page.rules.some((h) => h[1] === h[3] && Math.abs(h[1] - y) < 0.5 && h[2] - h[0] > (RIGHT - LEFT) * 0.9)),
    );
    const uniq = [...new Set(rowRects.map((v) => `${v[1]},${v[3]}`))].map((k) => k.split(",").map(Number));
    const rowRect = (y0, y1) => uniq.length >= 2 && uniq.some(([a, b]) => (y0 === y1 ? Math.abs(y0 - a) < 0.5 || Math.abs(y0 - b) < 0.5 : Math.abs(y0 - a) < 0.5 && Math.abs(y1 - b) < 0.5));
    // 본문 폭 가득한 가로선이 셋 넘으면 맨 위·맨 아래(상자 테두리)만 빼고 안쪽 줄 구분선은 남긴다
    const wideYs = [...new Set(page.rules.filter((r) => r[1] === r[3] && r[2] - r[0] > (RIGHT - LEFT) * 0.9 && inRange(r)).map((r) => r[1]))].sort((a, b) => a - b);
    const innerWide = (y) => wideYs.length >= 3 && y > wideYs[0] + 0.5 && y < wideYs[wideYs.length - 1] - 0.5;
    for (const [x0, y0, x1, y1, dotted] of page.rules) {
      if (y0 < top - 20 || y1 > bottom + 14) continue;
      const framed = rowRect(y0, y1);
      if (!framed && y0 === y1 && x1 - x0 > (RIGHT - LEFT) * 0.9 && !innerWide(y0)) continue; // 상자 위·아래 테두리
      if (!framed && x0 === x1 && (x0 < LEFT + 12 || x0 > RIGHT - 12) && !boxEdge(x0, y0, y1)) continue; // 상자 양옆 테두리
      if (textBox) {
        const span = bottom - top;
        if (!framed && x0 === x1 && (x0 < textBox[0] - 1 || x0 > textBox[1] + 1) && y1 - y0 >= span * 0.8 && !boxEdge(x0, y0, y1)) continue; // 글자 바깥 세로 테두리
        if (!framed && y0 === y1 && (y0 < top - 8 || y0 > bottom + 2) && x0 <= textBox[0] + 2 && x1 >= textBox[1] - 2) continue; // 글자를 두르는 위·아래 테두리
      }
      if (tables.some((t) => x0 >= t.x0 - 1 && x1 <= t.x1 + 1 && y0 >= t.y0 - 1 && y1 <= t.y1 + 1)) continue;
      const r = [px(x0), Math.round((y0 - base) * 10) / 10, px(x1), Math.round((y1 - base) * 10) / 10];
      if (dotted) r.push(1);
      const k = r.join(",");
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

/**
 * 상자 안 그림 조각. kind "fills": 색 채운 네모(흐름도·관계도의 칸), "frames": 둥근 모서리 네모·타원 테두리 → [x0 %, y0 pt, x1 %, y1 pt]
 * (표 안 음영, 상자 전체 바탕·테두리, 8pt 보다 작은 것은 뺀다). "marks": 화살촉 같은 작은 채운 도형 → 꼭짓점 [x %, y pt, …].
 */
/** 상자 글자 범위(top~bottom) 안팎의 도형인지: 위 20pt·아래 14pt 까지, 키 큰 세로 띠(흐름도 양옆 "해당 법인" 막대)는 위아래 40pt 까지 */
const near = (y0, y1, top, bottom) => (y0 >= top - 20 && (y1 <= bottom + 14 || (y0 < bottom - 4 && y1 <= bottom + 22))) || (y1 - y0 > 60 && y0 >= top - 40 && y1 <= bottom + 40);

/** 진한 색으로 넓게 채운 것(투명도를 준 그림자·바탕): 원문에선 옅게 보이지만 투명도를 읽지 않으므로 뺀다 */
function darkWide(c, x0, y0, x1, y1, pts) {
  const m = typeof c === "string" && /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (!m) return false;
  const l = (parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16)) / 3;
  // 꺾인 화살표 줄은 둘레 네모는 커도 채운 넓이는 작다 → 도형 넓이(신발끈 공식)로 본다
  let area = (x1 - x0) * (y1 - y0);
  if (pts) {
    let a2 = 0;
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      a2 += pts[i] * pts[j + 1] - pts[j] * pts[i + 1];
    }
    area = Math.abs(a2) / 2;
  }
  return l < 160 && area > 1500;
}

function boxFills(pages, pageBase, kind = "fills") {
  const out = [];
  const seen = new Set();
  const px = (x) => Math.max(0, Math.min(100, Math.round(((x - LEFT) / (RIGHT - LEFT)) * 1000) / 10));
  const pt = (y, base) => Math.round((y - base) * 10) / 10;
  for (const [n, { base, top, bottom }] of pageBase) {
    const page = pages?.[n - 1];
    if (!page?.[kind]) continue;
    const tables = pageTables(page);
    const inTable = (x0, y0, x1, y1) => tables.some((t) => x0 >= t.x0 - 1 && x1 <= t.x1 + 1 && y0 >= t.y0 - 1 && y1 <= t.y1 + 1);
    for (const shape of page[kind]) {
      let r;
      if (kind === "polys") {
        const [x0, y0, x1, y1] = shape.b;
        if (!near(y0, y1, top, bottom) || inTable(x0, y0, x1, y1) || darkWide(shape.c, x0, y0, x1, y1, shape.p)) continue;
        r = { c: shape.c, p: shape.p.map((v, i) => (i % 2 === 0 ? px(v) : pt(v, base))) };
        const k = JSON.stringify(r);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(r);
        continue;
      }
      if (kind === "marks") {
        const xs = shape.filter((_, i) => i % 2 === 0);
        const ys = shape.filter((_, i) => i % 2 === 1);
        const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        if (y0 < top - 20 || y1 > bottom + 14 || inTable(x0, y0, x1, y1)) continue;
        r = shape.map((v, i) => (i % 2 === 0 ? px(v) : pt(v, base)));
      } else {
        const [x0, y0, x1, y1] = shape;
        if (!near(y0, y1, top, bottom) || darkWide(shape[4], x0, y0, x1, y1)) continue;
        if (x1 - x0 < 8 || y1 - y0 < 8) continue;
        // 본문 폭에 가까운 넓은 것은 상자 바탕이라 빼되, 한두 줄 높이의 음영 띠(소제목 띠)는 둔다
        if (x1 - x0 > (RIGHT - LEFT) * 0.9 && (kind !== "fills" || y1 - y0 > 24)) continue;
        if (inTable(x0, y0, x1, y1)) continue;
        r = [px(x0), pt(y0, base), px(x1), pt(y1, base)];
        if (kind === "fills" && typeof shape[4] === "string") r.push(shape[4]);
      }
      const k = r.join(",");
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

/** 본문 줄 → 문단(문자열) / 표({ grid }) / 상자({ box: 줄[] }) / 소제목({ sub }) */
/** 본문 줄 바로 위(7pt 안)에 떠 있는 작은 주석 표시(*, **, 1))를 그 줄에 위첨자로 붙인다 */
const SUP_MARK_RE = /^\s*(\*{1,3}\d?|＊{1,3}\d?|\d{1,2}\)|주\d*\))\s*$/;
function attachBodySup(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const next = lines[i + 1];
    if (
      l.fs < BODY_MIN &&
      next &&
      next.fs >= BODY_MIN &&
      next.page === l.page &&
      next.y - l.y > 0.5 &&
      next.y - l.y < 7 &&
      l.segs.every((s) => SUP_MARK_RE.test(s.s))
    ) {
      const segs = [...next.segs, ...l.segs.map((s) => ({ ...s, s: `{^${s.s.trim()}^}`, w: 0 }))].sort((a, b) => a.x - b.x);
      lines[i + 1] = { ...next, segs, text: joinSegs(segs).replace(/[∼〜～]/g, "~") };
      continue;
    }
    out.push(l);
  }
  return out;
}

/**
 * 본문 글자 크기로 쓴 분수 산식 줄: 쪽의 짧은 가로선 바로 위(10pt 안)와 아래(14pt 안)에 그 선과 겹치는 본문 줄이 있으면 분수로 보고,
 * 그 사이·바로 곁(8pt 안)의 줄과 큰 괄호 조각이 든 줄까지 묶어 상자처럼 원문 위치대로 그린다. 표 안 선은 뺀다.
 */
function bodyFormulaLines(lines, pages) {
  const set = new Set();
  const body = lines.filter((l) => l.fs >= BODY_MIN);
  const segRange = (l) => [Math.min(...l.segs.map((s) => s.x)), Math.max(...l.segs.map((s) => s.x + s.w))];
  for (const l of body) if (l.segs.some((s) => /^[⎡⎢⎣⎤⎥⎦⎛⎜⎝⎞⎟⎠]$/.test(s.s.trim()))) set.add(l);
  const pagesUsed = new Set(body.map((l) => l.page));
  for (const n of pagesUsed) {
    const page = pages?.[n - 1];
    if (!page?.rules) continue;
    const tables = pageTables(page);
    const onPage = body.filter((l) => l.page === n);
    for (const [x0, y, x1, y1] of page.rules) {
      if (y !== y1 || x1 - x0 > (RIGHT - LEFT) * 0.6 || x1 - x0 < 15) continue;
      if (tables.some((t) => x0 >= t.x0 - 1 && x1 <= t.x1 + 1 && y >= t.y0 - 1 && y <= t.y1 + 1)) continue;
      const over = (l) => {
        const [a, b] = segRange(l);
        return a < x1 && b > x0;
      };
      const above = onPage.filter((l) => l.y < y && l.y > y - 10 && over(l));
      const below = onPage.filter((l) => l.y > y && l.y < y + 14 && over(l));
      if (!above.length || !below.length) continue;
      for (const l of onPage) if (l.y > y - 10 - 8 && l.y < y + 14 + 2) set.add(l);
    }
  }
  return set;
}

/**
 * 한 쪽 전체를 차지하는 그림(흐름도)은 표·상자로 나누면 흩어지므로, 시작 줄부터 그 쪽 끝까지를 원문 위치 그대로 한 그림 상자로 그린다.
 * 집행기준 번호 → 그림 시작 줄(소제목) 정규식.
 */
const FIGURE_START = {
  "22-18-3": /^참고\s*1\.\s*종합부동산세\s*세액계산\s*흐름도$/,
  "47-0-1": /^※\s*물적분할\s*과세체계$/,
};

/**
 * pdf 가 한 조각으로 묶어 준 글자("3억원 이하 0.5")가 세로선을 가로지르면 선 앞뒤로 나눈다.
 * 조각 안 글자 위치는 모르므로 선에 가장 가까운 띄어쓰기에서 자르고, 뒤쪽은 선 바로 오른쪽에서 시작한다.
 */
function splitAtRules(segs, page, y) {
  const vs = (page?.rules ?? []).filter((r) => r[0] === r[2] && r[1] <= y + 2 && r[3] >= y - 8).map((r) => r[0]);
  if (!vs.length) return segs;
  const out = [];
  for (const sg of segs) {
    const cut = vs.find((x) => x > sg.x + 2 && x < sg.x + sg.w - 2);
    const sp = [...sg.s.matchAll(/\s+/g)];
    if (cut === undefined || !sp.length) {
      out.push(sg);
      continue;
    }
    // 선 위치(조각 폭 대비 비율)에 가장 가까운 띄어쓰기
    const ratio = (cut - sg.x) / sg.w;
    const m = sp.reduce((a, b) => (Math.abs(b.index / sg.s.length - ratio) < Math.abs(a.index / sg.s.length - ratio) ? b : a));
    out.push({ ...sg, s: sg.s.slice(0, m.index), w: cut - sg.x - 1.5 });
    out.push({ ...sg, s: sg.s.slice(m.index + m[0].length), x: cut + 1.5, w: sg.x + sg.w - cut - 1.5 });
  }
  return out;
}

/** 원문 쪽의 글자·선·칸을 그대로 옮긴 그림 상자 (글자 크기가 본문 크기와 다른 조각은 f 에 pt 로) */
function figureBox(rows, pages) {
  const px = (x) => Math.max(0, Math.min(100, Math.round(((x - LEFT) / (RIGHT - LEFT)) * 1000) / 10));
  const page = pages[rows[0].page - 1];
  const base = rows[0].y;
  const top = rows[0].y;
  const bottom = rows[rows.length - 1].y;
  const count = new Map();
  for (const r of rows) for (const sg of r.segs) count.set(Math.round(sg.fs * 2) / 2, (count.get(Math.round(sg.fs * 2) / 2) ?? 0) + sg.s.trim().length);
  const fs = [...count].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 10;
  const box = rows.map((r) =>
    splitAtRules([...r.segs], page, r.y)
      .filter((sg) => sg.s.trim())
      .sort((a, b) => a.x - b.x)
      .map((sg) => {
        const o = { x: px(sg.x), s: sg.s.trim(), w: Math.round((sg.w / (RIGHT - LEFT)) * 1000) / 10 };
        if (Math.abs(sg.fs - fs) > 0.4) o.f = Math.round(sg.fs * 10) / 10;
        return o;
      }),
  );
  const ys = rows.map((r) => Math.round((r.y - base) * 10) / 10);
  const inY = (y0, y1) => y0 >= top - 20 && y1 <= bottom + 14;
  const seen = new Set();
  const rules = [];
  for (const [x0, y0, x1, y1, dotted] of page.rules ?? []) {
    if (!inY(y0, y1)) continue;
    const r = [px(x0), Math.round((y0 - base) * 10) / 10, px(x1), Math.round((y1 - base) * 10) / 10];
    if (dotted) r.push(1);
    const k = r.join(",");
    if (seen.has(k)) continue;
    seen.add(k);
    rules.push(r);
  }
  const fills = (page.fills ?? [])
    .filter(([x0, y0, x1, y1]) => inY(y0, y1) && x1 - x0 >= 4 && y1 - y0 >= 4)
    .map(([x0, y0, x1, y1, c]) => [px(x0), Math.round((y0 - base) * 10) / 10, px(x1), Math.round((y1 - base) * 10) / 10, ...(typeof c === "string" ? [c] : [])]);
  const polys = (page.polys ?? []).filter(({ b }) => inY(b[1], b[3])).map(({ c, p }) => ({ c, p: p.map((v, i) => (i % 2 === 0 ? px(v) : Math.round((v - base) * 10) / 10)) }));
  const out = { box, ys, rules, fs };
  if (fills.length) out.fills = fills;
  if (polys.length) out.polys = polys;
  return out;
}

/** 쪽 양옆(본문 왼쪽·오른쪽 끝 가까이)에 y 를 지나는 세로 테두리가 둘 다 있으면 테두리 상자 안이다 */
function inFrame(page, y) {
  const vs = (page?.rules ?? []).filter((r) => r[0] === r[2] && r[1] < y - 4 && r[3] > y + 2);
  return vs.some((r) => r[0] < LEFT + 20) && vs.some((r) => r[0] > RIGHT - 20);
}

function toParagraphs(lines, pages) {
  lines = attachBodySup(lines);
  const figStart = FIGURE_START[tableStats.current];
  const figAt = figStart ? lines.findIndex((l) => figStart.test(l.text.trim())) : -1;
  if (figAt >= 0) {
    const head = lines.slice(0, figAt);
    const startLine = lines[figAt];
    const fig = lines.slice(figAt + 1).filter((l) => l.page === startLine.page);
    const rest = lines.slice(figAt + 1).filter((l) => l.page !== startLine.page);
    return [
      ...toParagraphs(head, pages),
      { sub: startLine.text.trim() },
      figureBox(fig.map((l) => ({ y: l.y, page: l.page, segs: l.segs })), pages),
      ...(rest.length ? toParagraphs(rest, pages) : []),
    ];
  }
  const formula = bodyFormulaLines(lines, pages);
  let fbox = null;
  const endFormula = () => {
    if (fbox?.length) {
      const b = fixBoxSup(fbox, pages);
      out.push({ ...b, plain: 1 });
    }
    fbox = null;
  };
  const out = [];
  let para = null; // { text, x, end }
  let box = null;
  let table = null; // { t, page, lines }
  const endPara = () => {
    if (para) out.push(para.text);
    para = null;
  };
  const endBox = () => {
    if (box && box.length) out.push(fixBoxSup(box, pages));
    box = null;
  };
  const endTable = () => {
    if (!table) return;
    const built = buildTable(table.t, table.lines, pages[table.page - 1].fills, pages[table.page - 1]);
    const src = table;
    table = null;
    if (!built) {
      // 칸을 못 나눈 표는 예전처럼 상자로
      for (const l of src.lines) (box ??= []).push({ y: l.y, page: l.page, segs: l.segs });
      endBox();
      return;
    }
    // 본문 폭보다 많이 좁은 표(원문에서 들여 쓴 작은 표)는 원문 폭·들여쓰기 그대로
    const tw = (src.t.x1 - src.t.x0) / (RIGHT - LEFT);
    if (tw < 0.7 || (tw < 0.9 && src.t.x0 - LEFT > 15)) {
      built.w = Math.round(tw * 1000) / 10;
      built.x = Math.max(0, Math.round(((src.t.x0 - LEFT) / (RIGHT - LEFT)) * 1000) / 10);
    }
    const prev = out[out.length - 1];
    const joined = prev && prev.grid ? joinTables(prev.grid, built) : null;
    if (joined) prev.grid = joined;
    else out.push({ grid: built });
  };
  for (const l of lines) {
    const page = pages?.[l.page - 1];
    const t = page && pageTables(page).find((tb) => l.y > tb.y0 + 0.5 && l.y < tb.y1 + 1 && l.x >= tb.x0 - 4 && l.end <= tb.x1 + 4);
    if (t) {
      endPara();
      endBox();
      endFormula();
      if (!table || table.t !== t) {
        endTable();
        table = { t, page: l.page, lines: [] };
      }
      table.lines.push(l);
      continue;
    }
    endTable();
    if (formula.has(l)) {
      endPara();
      endBox();
      (fbox ??= []).push({ y: l.y, page: l.page, segs: l.segs });
      continue;
    }
    endFormula();
    if (l.fs < BODY_MIN) {
      endPara();
      (box ??= []).push({ y: l.y, page: l.page, segs: l.segs });
      continue;
    }
    // 테두리 상자 안(양옆 세로 테두리가 이 줄 높이를 지나는 곳)에서 상자 줄 사이에 낀 큰 글자 줄(흐름도의 "＋" 등)은 소제목이 아니라 상자 줄이다
    if (box && l.fs >= 11.7 && l.text.length <= 40 && inFrame(page, l.y)) {
      box.push({ y: l.y, page: l.page, segs: l.segs });
      continue;
    }
    endBox();
    // 11.9pt 안팎의 짧은 줄은 "사례" 같은 소제목
    if (l.fs >= 11.7 && l.text.length <= 40) {
      endPara();
      out.push({ sub: l.text });
      continue;
    }
    // 앞 줄이 오른쪽 끝(≈530pt)까지 찼으면 쪽 폭에서 접힌 줄이라 이어지고, 짧게 끝났으면 문단이 끝난 것
    const startsNew = !para || PARA_START_RE.test(l.text) || para.end < 480;
    if (startsNew) {
      endPara();
      para = { text: l.text, x: l.x, end: l.end };
    } else {
      para.end = l.end;
      // 줄바꿈된 말을 잇는다: 한글끼리는 띄어 쓰는 게 원문(쪽 폭에서 자른 줄)과 같다
      para.text += (/[\s(「｢]$/.test(para.text) ? "" : " ") + l.text;
    }
  }
  endTable();
  endPara();
  endBox();
  endFormula();
  // 표 바로 위 한 줄짜리 본문 폭 음영 띠(표 제목 줄 "주택분 종합부동산세")는 표 테두리 밖에 그려져 따로 떨어진다 → 표 맨 윗줄(모든 칸 합침)로 넣는다
  for (let i = out.length - 2; i >= 0; i--) {
    const b = out[i];
    const g = out[i + 1]?.grid;
    if (!g || !b?.box || b.box.length !== 1 || b.box[0].length !== 1 || b.fills?.length !== 1 || b.rules?.length) continue;
    const [x0, , x1] = b.fills[0];
    if (x1 - x0 < 90) continue;
    g.rows.unshift([{ p: [b.box[0][0].s], cs: g.cols.length, h: 1 }]);
    out.splice(i, 1);
    tableStats.headBands = (tableStats.headBands ?? 0) + 1;
    (tableStats.headBandNos ??= []).push(tableStats.current);
  }
  for (const p of out) {
    if (!p.grid) continue;
    tableStats.tables++;
    if (p.grid.stray) tableStats.stray.push({ no: tableStats.current, n: p.grid.stray });
    delete p.grid.stray;
  }
  return out;
}
