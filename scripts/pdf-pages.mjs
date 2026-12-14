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
  let dashed = false; // 점선·파선(setDash)으로 긋는 중인지
  let clipPoly = null; // 띠를 쌓아 만든 잘라내기 윤곽 [[x, y], …]
  const stack = [];
  const rules = [];
  const fills = [];
  const frames = []; // 둥근 모서리 네모·타원 테두리(곡선이나 잔 선분이 든 닫힌 선) → 둘레 네모 [x0, y0, x1, y1]
  const polys = []; // 네모가 아닌 채운 도형 { c: 색, p: [x, y, …], b: 둘레 네모 }
  const marks = []; // 화살촉 같은 작은 채운 도형 → 꼭짓점 [x, y, x, y, …]
  const pt = (x, y) => [ctm[0] * x + ctm[2] * y + ctm[4], H - (ctm[1] * x + ctm[3] * y + ctm[5])];
  const whites = []; // 흰 칸 { b: 둘레 네모, upto: 그 전에 그은 선 수 }
  const loneDots = []; // 따로따로 그린 점(점 하나가 경로 하나) — 끝에서 한 줄로 늘어선 것을 점선으로 묶는다
  const tiny = []; // 3pt 이하 짧은 가로·세로 선분: 잔 선분을 이어 그은 선·점선 → 끝에서 이어 붙인다
  const addRule = (a, b, diag = false) => {
    const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    if ((y1 - y0 < 0.8 && x1 - x0 <= 3 && x1 - x0 > 0.1) || (x1 - x0 < 0.8 && y1 - y0 <= 3 && y1 - y0 > 0.1)) tiny.push([x0, y0, x1, y1]);
    const d = dashed ? [2] : []; // 2: 파선으로 그은 선(표 테두리일 수 있어 점선 1과 구분, 그릴 때는 점선)
    if (y1 - y0 < 0.8 && x1 - x0 > 3) rules.push([r1(x0), r1((y0 + y1) / 2), r1(x1), r1((y0 + y1) / 2), ...d]);
    else if (x1 - x0 < 0.8 && y1 - y0 > 3) rules.push([r1((x0 + x1) / 2), r1(y0), r1((x0 + x1) / 2), r1(y1), ...d]);
    else if (Math.hypot(x1 - x0, y1 - y0) > 4 && diag) {
      // 비스듬한 선(흐름도 화살표 줄): 끝점 그대로, 위쪽 끝이 먼저 오게
      const [p, q] = a[1] <= b[1] ? [a, b] : [b, a];
      rules.push([r1(p[0]), r1(p[1]), r1(q[0]), r1(q[1]), ...(dashed ? [1] : [0])]);
    }
  };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i];
    const args = ol.argsArray[i];
    if (fn === OPS.save) stack.push([ctm, fill, dashed, clipPoly]);
    else if (fn === OPS.restore) [ctm, fill, dashed, clipPoly] = stack.pop() ?? [ctm, fill, dashed, clipPoly];
    else if (fn === OPS.setDash) dashed = Array.isArray(args?.[0]) && args[0].length > 0 && args[0].some((v) => v > 0);
    else if (fn === OPS.transform) ctm = mul(ctm, args);
    else if (fn === OPS.setFillRGBColor) fill = args[0];
    else if (fn === OPS.constructPath) {
      const [op, [data]] = args;
      const stroke = [OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(op);
      const filled = [OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(op);
      if (!stroke && !filled) {
        // 잘라내기(clip) 경로. 얇은 가로 띠 여러 개로 만든 잘라내기(원·타원을 띠로 쌓은 것)는 그 윤곽을 남겨 두었다가
        // 그 안을 칠한 네모를 그 모양(polys)으로 바꾼다
        const strips = [];
        let ok = true;
        for (let k = 0, cur = []; k <= data.length; ) {
          const c = data[k];
          if (k === data.length || c === 0) {
            if (cur.length) {
              const xs = cur.map((q) => q[0]);
              const ys = cur.map((q) => q[1]);
              if (Math.max(...ys) - Math.min(...ys) > 3) ok = false;
              strips.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
            }
            if (k === data.length) break;
            cur = [pt(data[k + 1], data[k + 2])];
            k += 3;
          } else if (c === 1) { cur.push(pt(data[k + 1], data[k + 2])); k += 3; }
          else if (c === 4) k += 1;
          else { ok = false; break; }
        }
        if (ok && strips.length >= 8) {
          strips.sort((a, b) => a[1] - b[1]);
          clipPoly = [...strips.flatMap((b) => [[b[0], b[1]], [b[0], b[3]]]), ...[...strips].reverse().flatMap((b) => [[b[2], b[3]], [b[2], b[1]]])];
        }
        continue;
      }
      // DrawOPS: 0 moveTo x y, 1 lineTo x y, 2 curveTo 6개, 3 quadraticCurveTo 4개, 4 closePath
      const subs = [];
      let cur = null;
      for (let k = 0; k < data.length; ) {
        const c = data[k];
        if (c === 0) { cur = [pt(data[k + 1], data[k + 2])]; subs.push(cur); k += 3; }
        else if (c === 1) { const q = pt(data[k + 1], data[k + 2]); cur?.push(q); cur?.curve?.push(q); k += 3; }
        else if (c === 2) {
          // 곡선: 표시(null) 뒤 끝점. 채운 도형 그릴 때 쓰려고 곡선 위 중간 점도 따로 남긴다(cur.curve)
          if (cur) {
            const p0 = cur.curve?.[cur.curve.length - 1] ?? cur[cur.length - 1];
            const P = [pt(data[k + 1], data[k + 2]), pt(data[k + 3], data[k + 4]), pt(data[k + 5], data[k + 6])];
            cur.curve ??= cur.filter(Boolean).slice();
            for (let t = 1; t <= 6; t++) {
              const u = t / 6, v = 1 - u;
              cur.curve.push([0, 1].map((j) => v * v * v * p0[j] + 3 * v * v * u * P[0][j] + 3 * v * u * u * P[1][j] + u * u * u * P[2][j]));
            }
          }
          cur?.push(null, pt(data[k + 5], data[k + 6]));
          k += 7;
        }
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
        if (dots.length > 0 && dots.length < 4)
          for (const pts of dots) loneDots.push([pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length]);
        if (dots.length >= 4) {
          const xs = dots.flat().map((p) => p[0]);
          const ys = dots.flat().map((p) => p[1]);
          const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
          if (y1 - y0 < 3 && x1 - x0 > 10) rules.push([r1(x0), r1((y0 + y1) / 2), r1(x1), r1((y0 + y1) / 2), 1]);
          else if (x1 - x0 < 3 && y1 - y0 > 10) rules.push([r1((x0 + x1) / 2), r1(y0), r1((x0 + x1) / 2), r1(y1), 1]);
          else {
            // 비스듬히 늘어선 점(흐름도의 비스듬한 점선 화살표): 점 가운데가 한 직선 위에 있으면 첫 점~끝 점 점선
            const cs = dots.map((pts) => [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            const [a, b] = [cs[0], cs[cs.length - 1]];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const off = (c) => Math.abs((b[0] - a[0]) * (a[1] - c[1]) - (a[0] - c[0]) * (b[1] - a[1])) / len;
            if (len > 6 && cs.every((c) => off(c) < 1.2)) {
              const [p, q] = a[1] <= b[1] ? [a, b] : [b, a];
              rules.push([r1(p[0]), r1(p[1]), r1(q[0]), r1(q[1]), 1]);
            }
          }
        }
      }
      // 채운 고리(바깥 네모 안에 거의 같은 크기의 안쪽 네모 — 짝홀 채우기로 테두리만 칠함)는 테두리 선으로 본다
      const ring = new Set();
      if (filled && !isWhite(fill) && subs.length >= 2) {
        const bb = subs.map((sp) => {
          const pts = sp.filter(Boolean);
          return pts.length ? [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))] : null;
        });
        for (let i = 0; i < subs.length; i++)
          for (let j = 0; j < subs.length; j++) {
            if (i === j || ring.has(i) || ring.has(j) || !bb[i] || !bb[j]) continue;
            const [o, n] = [bb[i], bb[j]];
            const ins = [n[0] - o[0], n[1] - o[1], o[2] - n[2], o[3] - n[3]];
            if (ins.every((v) => v >= -0.05 && v < 3) && o[2] - o[0] > 6 && o[3] - o[1] > 6) {
              ring.add(i).add(j);
              const curved = subs[i].includes(null) || subs[i].filter(Boolean).length > 6;
              if (curved) frames.push(o.map(r1));
              else {
                const m = [(o[0] + n[0]) / 2, (o[1] + n[1]) / 2, (o[2] + n[2]) / 2, (o[3] + n[3]) / 2];
                addRule([m[0], m[1]], [m[2], m[1]]);
                addRule([m[0], m[3]], [m[2], m[3]]);
                addRule([m[0], m[1]], [m[0], m[3]]);
                addRule([m[2], m[1]], [m[2], m[3]]);
              }
            }
          }
      }
      // 흰색으로 채운 칸(흐름도 상자): 앞서 그은 이음선이 이 칸 안을 지나가면 원문에선 가려진다 → 끝에서 잘라 낸다
      if (filled && typeof fill === "string" && isWhite(fill))
        for (const sp of subs) {
          const pts = sp.filter(Boolean);
          if (pts.length < 4) continue;
          const b = [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))];
          if (b[2] - b[0] > 8 && b[3] - b[1] > 8 && b[2] - b[0] < 500) whites.push({ b, upto: rules.length });
        }
      for (const sp of subs.filter((_, i) => !ring.has(i))) {
        // 곡선 조각이 든 경로(둥근 네모·원)의 짧은 직선은 빼고, 직선만으로 된 경로의 비스듬한 선은 남긴다
        if (stroke) for (let k = 1; k < sp.length; k++) if (sp[k] && sp[k - 1]) addRule(sp[k - 1], sp[k], !sp.includes(null) && sp.length <= 6);
        if (stroke && (sp.includes(null) || sp.length > 8)) {
          const pts = sp.filter(Boolean);
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          const closed = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 2;
          const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          if (closed && box[2] - box[0] > 6 && box[3] - box[1] > 6 && box[2] - box[0] < 560) frames.push(box.map(r1));
        }
        if (filled && !isWhite(fill)) {
          const pts = sp.filter(Boolean);
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          const big = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
          if (pts.length >= 3 && big >= 2.5 && big <= 9) marks.push(pts.flatMap((p) => [r1(p[0]), r1(p[1])]));
        }
        if (filled && !isWhite(fill)) {
          const pts = sp.filter(Boolean);
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          const big = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
          const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          // 가는 채운 막대 = 선. 살짝 기운 화살표 대(폭 1.5~2.2pt, 길이 20pt 넘음)도 선으로 본다
          const thin = (a, b) => a < 1.5 || (a < 2.2 && b > 20);
          if (thin(box[3] - box[1], box[2] - box[0]) && box[2] - box[0] > 3) addRule([box[0], box[1]], [box[2], box[1]]);
          else if (thin(box[2] - box[0], box[3] - box[1]) && box[3] - box[1] > 3) addRule([box[0], box[1]], [box[0], box[3]]);
          else if (box[2] - box[0] > 3 && box[3] - box[1] > 3 && box[2] - box[0] < 560) {
            // 네모(축에 나란한 꼭짓점 4개)는 칸 [x0, y0, x1, y1, 색], 그 밖의 채운 도형(둥근 칸, 꺾인 화살표 줄)은 꼭짓점 그대로 polys 로
            const rect = !sp.includes(null) && pts.length <= 5 && pts.every((q, j) => j === 0 || Math.abs(q[0] - pts[j - 1][0]) < 0.3 || Math.abs(q[1] - pts[j - 1][1]) < 0.3);
            const cb = clipPoly && [Math.min(...clipPoly.map((q) => q[0])), Math.min(...clipPoly.map((q) => q[1])), Math.max(...clipPoly.map((q) => q[0])), Math.max(...clipPoly.map((q) => q[1]))];
            if (rect && cb && cb[0] >= box[0] - 1 && cb[1] >= box[1] - 1 && cb[2] <= box[2] + 1 && cb[3] <= box[3] + 1 && (cb[2] - cb[0]) * (cb[3] - cb[1]) > (box[2] - box[0]) * (box[3] - box[1]) * 0.3)
              polys.push({ c: fill, p: clipPoly.flatMap((q) => [r1(q[0]), r1(q[1])]), b: cb.map(r1) });
            else if (rect) fills.push([...box.map(r1), fill]);
            else if (big > 9) polys.push({ c: fill, p: (sp.curve ?? pts).flatMap((q) => [r1(q[0]), r1(q[1])]), b: box.map(r1) });
          }
        }
      }
    }
  }
  // 흰 칸에 가려진 선 토막 잘라 내기 (칸보다 먼저 그은 가로·세로선만)
  if (whites.length) {
    const cut = [];
    rules.forEach((r, i) => {
      let pieces = [r];
      for (const { b, upto } of whites) {
        if (i >= upto) continue;
        const next = [];
        for (const q of pieces) {
          const [x0, y0, x1, y1] = q;
          const rest = q.slice(4);
          if (y0 === y1 && y0 > b[1] + 0.8 && y0 < b[3] - 0.8 && x0 < b[2] - 0.5 && x1 > b[0] + 0.5) {
            if (b[0] - x0 > 0.5) next.push([x0, y0, r1(b[0]), y1, ...rest]);
            if (x1 - b[2] > 0.5) next.push([r1(b[2]), y0, x1, y1, ...rest]);
          } else if (x0 === x1 && x0 > b[0] + 0.8 && x0 < b[2] - 0.8 && y0 < b[3] - 0.5 && y1 > b[1] + 0.5) {
            if (b[1] - y0 > 0.5) next.push([x0, y0, x1, r1(b[1]), ...rest]);
            if (y1 - b[3] > 0.5) next.push([x0, r1(b[3]), x1, y1, ...rest]);
          } else next.push(q);
        }
        pieces = next;
      }
      cut.push(...pieces);
    });
    rules.length = 0;
    rules.push(...cut);
  }
  // 따로 그린 점이 가로·세로로 촘촘히(4pt 안) 5개 넘게 늘어서면 점선
  for (const horiz of [true, false]) {
    const [a, b] = horiz ? [1, 0] : [0, 1];
    const ds = [...loneDots].sort((p, q) => p[a] - q[a] || p[b] - q[b]);
    let run = [];
    const flush = () => {
      if (run.length >= 5 && run[run.length - 1][b] - run[0][b] > 10) {
        const m = run.reduce((acc, q) => acc + q[a], 0) / run.length;
        rules.push(horiz ? [r1(run[0][0]), r1(m), r1(run[run.length - 1][0]), r1(m), 1] : [r1(m), r1(run[0][1]), r1(m), r1(run[run.length - 1][1]), 1]);
      }
      run = [];
    };
    for (const d of ds) {
      const last = run[run.length - 1];
      if (last && (Math.abs(d[a] - last[a]) > 0.6 || d[b] - last[b] > 4)) flush();
      run.push(d);
    }
    flush();
  }
  // 잔 선분 잇기: 같은 줄(가로는 y, 세로는 x)에서 3pt 안으로 이어지는 조각을 한 선으로. 빈틈이 길이의 30% 넘으면 점선.
  for (const horiz of [true, false]) {
    const segs = tiny
      .filter((t) => (horiz ? t[3] - t[1] < 0.8 : t[2] - t[0] < 0.8))
      .map((t) => (horiz ? { k: (t[1] + t[3]) / 2, a: t[0], b: t[2] } : { k: (t[0] + t[2]) / 2, a: t[1], b: t[3] }))
      .sort((p, q) => p.k - q.k || p.a - q.a);
    const runs = [];
    for (const sg of segs) {
      const run = runs.find((r) => Math.abs(r.k - sg.k) < 0.6 && sg.a - r.b < 3 && sg.a >= r.a - 0.1);
      if (run) {
        run.cover += Math.max(0, sg.b - Math.max(sg.a, run.b));
        run.b = Math.max(run.b, sg.b);
      } else runs.push({ k: sg.k, a: sg.a, b: sg.b, cover: sg.b - sg.a });
    }
    for (const r of runs) {
      if (r.b - r.a <= 10) continue;
      const dotted = r.cover < (r.b - r.a) * 0.7 ? [1] : [];
      rules.push(horiz ? [r1(r.a), r1(r.k), r1(r.b), r1(r.k), ...dotted] : [r1(r.k), r1(r.a), r1(r.k), r1(r.b), ...dotted]);
    }
  }
  return { rules, fills, frames, marks, polys };
}

/**
 * 사용자 정의 영역(U+E000~F8FF) 글자: 이 책의 한컴 글꼴은 서로 다른 기호(◆, 『, 화살표, 네모 숫자…)를 모두 U+F000 처럼 같은 코드로 적어 둔다.
 * 그래서 글자 모양(글리프 윤곽선)의 해시로 원래 기호를 찾는다. 해시는 pdfjs-dist 가 만드는 윤곽선 숫자로 계산하므로,
 * pdfjs 를 올린 뒤 모르는 해시가 나오면 (화면에 □ 로 보임) 원문 PDF 와 대조해 이 표에 더한다.
 * 수식 글꼴(HyhwpEQ)의 조각은 무엇인지 확실하지 않아 넣지 않았다.
 */
const FRACTION_BAR = "\u0000bar";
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
  // 수식 글꼴(HyhwpEQ) 조각: 국세징수법 114-0-1 "(B+C)/(A+B)". 분수 가로선 글자는 선(rules)으로 바꾼다.
  "28ff4d868b": "A",
  "0d27aeb6f0": "B",
  "4fdc1078b2": "C",
  e70d1c79d4: "+",
  edbb640619: FRACTION_BAR,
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
    const barRules = [];
    const puaCount = tc.items.reduce((n, it) => n + ([...(it.str ?? "")].filter((c) => PUA_RE.test(c)).length), 0);
    if (pua.length && pua.length === puaCount) {
      let k = 0;
      for (const it of tc.items) if (it.str && PUA_RE.test(it.str)) it.str = [...it.str].map((c) => (PUA_RE.test(c) ? (pua[k++] ?? c) : c)).join("");
      // 분수 가로선 글자: 글자 조각 자리(가운데 높이)에 가로선으로 남기고 글자에서는 뺀다
      for (const it of tc.items)
        if (it.str?.includes(FRACTION_BAR)) {
          const fs = Math.hypot(it.transform[2], it.transform[3]);
          const x0 = it.transform[4];
          const y = vp.height - it.transform[5] - fs * 0.3;
          barRules.push([r1(x0), r1(y), r1(x0 + it.width), r1(y)]);
          it.str = it.str.split(FRACTION_BAR).join("");
        }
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
    const { rules, fills, frames, marks, polys } = graphics(ol, vp.height);
    rules.push(...barRules);
    pages.push({ n, w: r1(vp.width), h: r1(vp.height), lines, rules, fills, frames, marks, polys });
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
