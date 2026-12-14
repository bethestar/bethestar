#!/usr/bin/env node
// 집행기준 PDF → 쪽별 글자 줄 (data/nts/exe/*.pdf → 같은 이름 .pages.json.gz)
//
// 집행기준은 국세청이 PDF 책으로만 제공한다. PDF 는 커밋하지 않으므로, PDF 를 받은 PC 에서 이 스크립트로
// 글자와 위치만 뽑아 두고 scripts/build-nts-rules.mjs 가 그것으로 항목을 나눈다.
//
// 실행: node scripts/pdf-pages.mjs            (data/nts/exe 의 PDF 전부)
//       node scripts/pdf-pages.mjs a.pdf b.pdf (파일 지정)
//
// 결과 모양: { file, pages: [ { n, w, h, lines: [ { y, segs: [ { x, w, s, fs } ] } ] } ] }
//   y 는 위에서부터(작을수록 위), x·w 는 pt, fs 는 글자 크기(pt). 같은 줄(y 차이 2pt 이내)의 글자 조각을 x 순으로 모은다.
//   rules: 표 테두리 선 [x0, y0, x1, y1] (가로선은 y0 = y1, 세로선은 x0 = x1). 칸을 나누는 데 쓴다.
//   fills: 색 채운 네모 [x0, y0, x1, y1] (흰색 빼고, 표 머리 칸 바탕 등).

import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "data", "nts", "exe");

const r1 = (n) => Math.round(n * 10) / 10;

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const isWhite = (c) => typeof c !== "string" || /^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(c);

/**
 * 쪽의 선과 채운 네모를 모은다. 국세청 집행기준 책의 표는 가는 선(0.36pt, 칸 나눔)과 굵은 회색 선(1.08pt, 표 위·아래·머리 칸)으로
 * 그려져 있다. 선은 가로·세로만 남기고(사선·곡선 버림), 1.5pt 보다 얇은 채운 네모도 선으로 본다.
 */
function graphics(ol, H) {
  let ctm = [1, 0, 0, 1, 0, 0];
  let fill = "#000000";
  const stack = [];
  const rules = [];
  const fills = [];
  const pt = (x, y) => [ctm[0] * x + ctm[2] * y + ctm[4], H - (ctm[1] * x + ctm[3] * y + ctm[5])];
  const addRule = (a, b) => {
    const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    if (y1 - y0 < 0.8 && x1 - x0 > 3) rules.push([r1(x0), r1((y0 + y1) / 2), r1(x1), r1((y0 + y1) / 2)]);
    else if (x1 - x0 < 0.8 && y1 - y0 > 3) rules.push([r1((x0 + x1) / 2), r1(y0), r1((x0 + x1) / 2), r1(y1)]);
  };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i];
    const args = ol.argsArray[i];
    if (fn === OPS.save) stack.push([ctm, fill]);
    else if (fn === OPS.restore) [ctm, fill] = stack.pop() ?? [ctm, fill];
    else if (fn === OPS.transform) ctm = mul(ctm, args);
    else if (fn === OPS.setFillRGBColor) fill = args[0];
    else if (fn === OPS.constructPath) {
      const [op, [data]] = args;
      const stroke = [OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(op);
      const filled = [OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(op);
      if (!stroke && !filled) continue; // 잘라내기(clip) 경로
      // DrawOPS: 0 moveTo x y, 1 lineTo x y, 2 curveTo 6개, 3 quadraticCurveTo 4개, 4 closePath
      const subs = [];
      let cur = null;
      for (let k = 0; k < data.length; ) {
        const c = data[k];
        if (c === 0) { cur = [pt(data[k + 1], data[k + 2])]; subs.push(cur); k += 3; }
        else if (c === 1) { cur?.push(pt(data[k + 1], data[k + 2])); k += 3; }
        else if (c === 2) { cur?.push(null, pt(data[k + 5], data[k + 6])); k += 7; }
        else if (c === 3) { cur?.push(null, pt(data[k + 3], data[k + 4])); k += 5; }
        else { if (cur?.length) cur.push(cur[0]); k += 1; }
      }
      // 점선: 아주 작은 채운 조각(점)이 한 줄로 4개 넘게 늘어선 것 → 점선 표시(5번째 값 1)를 단 선
      if (filled && !isWhite(fill)) {
        const dots = subs.map((sp) => sp.filter(Boolean)).filter((pts) => {
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          return pts.length && Math.max(...xs) - Math.min(...xs) < 3 && Math.max(...ys) - Math.min(...ys) < 3;
        });
        if (dots.length >= 4) {
          const xs = dots.flat().map((p) => p[0]);
          const ys = dots.flat().map((p) => p[1]);
          const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
          if (y1 - y0 < 3 && x1 - x0 > 10) rules.push([r1(x0), r1((y0 + y1) / 2), r1(x1), r1((y0 + y1) / 2), 1]);
          else if (x1 - x0 < 3 && y1 - y0 > 10) rules.push([r1((x0 + x1) / 2), r1(y0), r1((x0 + x1) / 2), r1(y1), 1]);
        }
      }
      for (const sp of subs) {
        if (stroke) for (let k = 1; k < sp.length; k++) if (sp[k] && sp[k - 1]) addRule(sp[k - 1], sp[k]);
        if (filled && !isWhite(fill)) {
          const pts = sp.filter(Boolean);
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          if (box[3] - box[1] < 1.5 && box[2] - box[0] > 3) addRule([box[0], box[1]], [box[2], box[3]].map((v, j) => (j ? box[1] : v)));
          else if (box[2] - box[0] < 1.5 && box[3] - box[1] > 3) addRule([box[0], box[1]], [box[0], box[3]]);
          else if (box[2] - box[0] > 3 && box[3] - box[1] > 3 && box[2] - box[0] < 560) fills.push(box.map(r1));
        }
      }
    }
  }
  return { rules, fills };
}

/**
 * 사용자 정의 영역(U+E000~F8FF) 글자: 이 책의 한컴 글꼴은 서로 다른 기호(◆, 『, 화살표, 네모 숫자…)를 모두 U+F000 처럼 같은 코드로 적어 둔다.
 * 그래서 글자 모양(글리프 윤곽선)의 해시로 원래 기호를 찾는다. 해시는 pdfjs-dist 가 만드는 윤곽선 숫자로 계산하므로,
 * pdfjs 를 올린 뒤 모르는 해시가 나오면 (화면에 □ 로 보임) 원문 PDF 와 대조해 이 표에 더한다.
 * 수식 글꼴(HyhwpEQ)의 조각은 무엇인지 확실하지 않아 넣지 않았다.
 */
const PUA_GLYPHS = {
  b8eb189e5b: "『",
  "16b4cf8bfd": "』",
  "460a6ae4e7": "[1]",
  "97c2a6ae37": "[2]",
  a3efec3729: "[3]",
  c4756b8cbc: "◆",
  "192336135f": "◆",
  "0f0b0b8aba": "↓",
  "8b1986a40f": "↑",
};
const PUA_RE = /[\ue000-\uf8ff]/;

/** 쪽의 사용자 정의 영역 글자를 그리는 순서대로 → 원래 기호(모르면 null) */
function puaGlyphs(page, ol) {
  const out = [];
  let font = null;
  for (let i = 0; i < ol.fnArray.length; i++) {
    if (ol.fnArray[i] === OPS.setFont) font = page.commonObjs.get(ol.argsArray[i][0]);
    else if (ol.fnArray[i] === OPS.showText)
      for (const g of ol.argsArray[i][0]) {
        if (!g?.unicode || !PUA_RE.test(g.unicode)) continue;
        let path = null;
        try {
          path = page.commonObjs.get(`${font.loadedName}_path_${g.fontChar}`)?.path;
        } catch {}
        const h = path ? createHash("md5").update(Buffer.from(new Float32Array(path).buffer)).digest("hex").slice(0, 10) : "";
        out.push(PUA_GLYPHS[h] ?? null);
      }
  }
  return out;
}

async function convert(file) {
  const data = new Uint8Array(await readFile(file));
  const task = getDocument({ data, useSystemFonts: false, isEvalSupported: false, verbosity: 0, fontExtraProperties: true, disableFontFace: true });
  const pdf = await task.promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const ol = await page.getOperatorList();
    // 사용자 정의 영역 글자는 글자 조각에도 같은 순서로 나온다 → 개수가 맞을 때만 바꾼다
    const pua = puaGlyphs(page, ol);
    const puaCount = tc.items.reduce((n, it) => n + ([...(it.str ?? "")].filter((c) => PUA_RE.test(c)).length), 0);
    if (pua.length && pua.length === puaCount) {
      let k = 0;
      for (const it of tc.items) if (it.str && PUA_RE.test(it.str)) it.str = [...it.str].map((c) => (PUA_RE.test(c) ? (pua[k++] ?? c) : c)).join("");
    }
    const segs = [];
    for (const it of tc.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const [a, b, , d, e, f] = it.transform;
      const fs = Math.hypot(a, b) || Math.abs(d);
      segs.push({ x: r1(e), y: r1(vp.height - f), w: r1(it.width), s: it.str, fs: r1(fs) });
    }
    segs.sort((p, q) => p.y - q.y || p.x - q.x);
    const lines = [];
    for (const s of segs) {
      const line = lines.find((l) => Math.abs(l.y - s.y) <= 2);
      if (line) line.segs.push(s);
      else lines.push({ y: s.y, segs: [s] });
    }
    for (const l of lines) {
      l.segs.sort((p, q) => p.x - q.x);
      for (const s of l.segs) delete s.y;
    }
    lines.sort((p, q) => p.y - q.y);
    const { rules, fills } = graphics(ol, vp.height);
    pages.push({ n, w: r1(vp.width), h: r1(vp.height), lines, rules, fills });
    page.cleanup();
  }
  await task.destroy(); // pdfjs-dist 6: 문서 객체의 destroy()가 없어져 로딩 작업 쪽에서 정리한다
  return { file: basename(file), pages };
}

const args = process.argv.slice(2);
const files = args.length ? args : (await readdir(DIR)).filter((f) => f.endsWith(".pdf")).map((f) => join(DIR, f));
for (const f of files) {
  const out = await convert(f);
  const dest = f.replace(/\.pdf$/i, ".pages.json.gz");
  await writeFile(dest, gzipSync(JSON.stringify(out), { level: 9 }));
  const chars = out.pages.reduce((n, p) => n + p.lines.reduce((m, l) => m + l.segs.reduce((k, s) => k + s.s.length, 0), 0), 0);
  console.log(`${basename(f)}: ${out.pages.length}쪽, 글자 ${chars.toLocaleString()}개 → ${basename(dest)}`);
}
