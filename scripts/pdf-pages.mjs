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

import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "data", "nts", "exe");

const r1 = (n) => Math.round(n * 10) / 10;

async function convert(file) {
  const data = new Uint8Array(await readFile(file));
  const task = getDocument({ data, useSystemFonts: false, isEvalSupported: false, verbosity: 0 });
  const pdf = await task.promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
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
    pages.push({ n, w: r1(vp.width), h: r1(vp.height), lines });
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
