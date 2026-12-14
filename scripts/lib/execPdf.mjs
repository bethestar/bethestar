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
function boxLine(segs, gap = 12) {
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
  return chunks.map((c) => ({ x: Math.max(0, Math.min(100, Math.round(((c.x0 - LEFT) / (RIGHT - LEFT)) * 1000) / 10)), s: c.s.replace(/\s+/g, " ").trim() }));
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
    let idx = pick((f) => f.no === no);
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
    if (base === null) base = row.y;
    else if (row.page !== prevPage) base = row.y - (prevY + 20);
    if (row.page !== prevPage) pageBase.set(row.page, { base, top: row.y, bottom: row.y });
    pageBase.get(row.page).bottom = row.y;
    prevPage = row.page;
    prevY = Math.round((row.y - base) * 10) / 10;
    ys.push(prevY);
  }
  const rules = boxRules(pages, pageBase);
  const fills = boxFills(pages, pageBase);
  const hasBracket = rawSegs.some((segs) => segs.some((sg) => /^[⎡⎢⎣⎤⎥⎦⎛⎜⎝⎞⎟⎠]$/.test(sg.s.trim())));
  if (!rules.length && !fills.length && !hasBracket) return { box: out, ys };
  // 선을 그리는 상자: 글자를 원문 위치에 놓으므로 조각을 짧게만 잇는다 (세로선 너머 옆 칸 글자와 한 조각이 되지 않게)
  const segsList = rawSegs.map((segs) => [...segs]);
  const br = pullBrackets(segsList, ys, (x) => Math.max(0, Math.min(100, Math.round(((x - LEFT) / (RIGHT - LEFT)) * 1000) / 10)));
  const drawn = segsList.map((segs) => boxLine(segs, 4));
  // 선을 그리는 상자는 글자도 원문 크기 비율로 놓아야 선과 맞는다 → 본문 글자 크기(pt, 글자 수가 가장 많은 크기)를 남긴다
  const count = new Map();
  for (const r of rows) for (const sg of r.segs) if (!sg.s.startsWith("{^")) count.set(Math.round(sg.fs * 2) / 2, (count.get(Math.round(sg.fs * 2) / 2) ?? 0) + sg.s.trim().length);
  const fs = [...count].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 10;
  const out2 = { box: drawn, ys, rules, fs };
  if (fills.length) out2.fills = fills;
  if (br.length) out2.br = br;
  return out2;
}

/**
 * 상자 안의 선(시간 흐름 그림의 가로선, 흐름도 네모·화살표 줄, 산식 테두리 등) → [x0 %, y0 pt, x1 %, y1 pt] (y 는 상자 ys 와 같은 기준).
 * 표(칸으로 나눈 것) 안의 선과 상자 바깥 테두리(본문 폭 거의 전체 가로선·양끝 세로선)는 뺀다.
 */
function boxRules(pages, pageBase) {
  const out = [];
  const seen = new Set();
  const px = (x) => Math.max(0, Math.min(100, Math.round(((x - LEFT) / (RIGHT - LEFT)) * 1000) / 10));
  for (const [n, { base, top, bottom }] of pageBase) {
    const page = pages?.[n - 1];
    if (!page?.rules) continue;
    const tables = pageTables(page);
    for (const [x0, y0, x1, y1, dotted] of page.rules) {
      if (y0 < top - 16 || y1 > bottom + 8) continue;
      if (y0 === y1 && x1 - x0 > (RIGHT - LEFT) * 0.9) continue; // 상자 위·아래 테두리
      if (x0 === x1 && (x0 < LEFT + 12 || x0 > RIGHT - 12)) continue; // 상자 양옆 테두리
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
 * 상자 안 그림의 색 채운 네모(흐름도·관계도의 칸) → [x0 %, y0 pt, x1 %, y1 pt]. 표 안 음영, 상자 전체 바탕, 8pt 보다 작은 조각(화살촉 등)은 뺀다.
 */
function boxFills(pages, pageBase) {
  const out = [];
  const seen = new Set();
  const px = (x) => Math.max(0, Math.min(100, Math.round(((x - LEFT) / (RIGHT - LEFT)) * 1000) / 10));
  for (const [n, { base, top, bottom }] of pageBase) {
    const page = pages?.[n - 1];
    if (!page?.fills) continue;
    const tables = pageTables(page);
    for (const [x0, y0, x1, y1] of page.fills) {
      if (y0 < top - 20 || y1 > bottom + 12) continue;
      if (x1 - x0 < 8 || y1 - y0 < 8 || x1 - x0 > (RIGHT - LEFT) * 0.9) continue;
      if (tables.some((t) => x0 >= t.x0 - 1 && x1 <= t.x1 + 1 && y0 >= t.y0 - 1 && y1 <= t.y1 + 1)) continue;
      const r = [px(x0), Math.round((y0 - base) * 10) / 10, px(x1), Math.round((y1 - base) * 10) / 10];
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
const SUP_MARK_RE = /^\s*(\*{1,3}|＊{1,3}|\d{1,2}\)|주\d*\))\s*$/;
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

function toParagraphs(lines, pages) {
  lines = attachBodySup(lines);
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
    const built = buildTable(table.t, table.lines, pages[table.page - 1].fills);
    const src = table;
    table = null;
    if (!built) {
      // 칸을 못 나눈 표는 예전처럼 상자로
      for (const l of src.lines) (box ??= []).push({ y: l.y, page: l.page, segs: l.segs });
      endBox();
      return;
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
  for (const p of out) {
    if (!p.grid) continue;
    tableStats.tables++;
    if (p.grid.stray) tableStats.stray.push({ no: tableStats.current, n: p.grid.stray });
    delete p.grid.stray;
  }
  return out;
}
