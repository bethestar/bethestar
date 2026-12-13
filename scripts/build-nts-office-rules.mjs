#!/usr/bin/env node
// 국세청 사무처리규정 원자료(data/nts/office/<ntarBscId>.json, scripts/fetch-nts-office-rules.mjs 결과)
// → 사이트 데이터 src/data/office-rules/<번호>.json (TaxRuleDoc, kind "office") + src/data/office-rules/index.json
//
// 원자료 한 행 = 장·절·관·조 하나 (lawClCd 2 장, 3 절, 4 관, 5 조). 본문(ntarTextCntn)은 <br> 줄바꿈과 <table> 이 섞인 HTML.
// 부칙은 마지막 조 본문 뒤에 "부칙" 줄로 이어 붙어 있어 거기서 나눈다.
//
// 실행: node scripts/build-nts-office-rules.mjs [--report]

import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OFFICE_RULES } from "./lib/officeRules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "data", "nts", "office");
const OUT = join(ROOT, "src", "data", "office-rules");
const REPORT = process.argv.includes("--report");

/** ntarBscId 100000000000021037 → "21037" (주소에 쓰는 짧은 번호) */
export const slugOf = (id) => String(BigInt(id) - 100000000000000000n);

const ENT = { nbsp: " ", lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", middot: "·", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };
function decode(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}

/** 태그를 지운 한 줄 글 (공백 정리) */
function text(html) {
  return decode(html.replace(/<[^>]+>/g, "")).replace(/[ \t ]+/g, " ").trim();
}

/** <table> → 칸 글 2차원 배열. 칸 안 <br> 은 줄바꿈으로 둔다. */
function parseTable(html) {
  const rows = [];
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = (tr.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) ?? []).map((td) =>
      td
        // 칸 안 글은 원문(한글 문서)의 줄이 <span> 조각으로 들어 있고, 줄 사이에 빈칸이 있다 → 줄바꿈으로
        .replace(/<br\s*\/?>|<\/span>(?:\s|&nbsp;)+<span[^>]*>/gi, "\n")
        .split("\n")
        .map(text)
        .filter(Boolean)
        .join("\n"),
    );
    if (cells.some(Boolean)) rows.push(cells);
  }
  return rows;
}

/** 본문 HTML → 문단 목록 (글 줄, 표) */
function paragraphs(html) {
  const out = [];
  const parts = html.split(/(<table[\s\S]*?<\/table>)/i);
  for (const part of parts) {
    if (/^<table/i.test(part)) {
      const table = parseTable(part);
      // 원문은 표 바로 앞에 표 글을 한 줄로 이어 붙인 사본을 하나 더 두는 경우가 있어 지운다 (부가가치세 사무처리규정 제18조 등)
      const flat = (v) => v.replace(/[^가-힣0-9A-Za-z]/g, "");
      if (typeof out.at(-1) === "string" && flat(out.at(-1)) === flat(table.flat().join(""))) out.pop();
      if (table.length) out.push({ table });
      continue;
    }
    for (const line of part.split(/<br\s*\/?>|\n/i)) {
      const t = text(line);
      if (t) out.push(t);
    }
  }
  return out;
}

/** "제3조(내부업무 처리자 및 업무별 처리자(반) 지정) ① …" → 제목과 나머지. 괄호가 겹쳐 있어도 짝을 맞춰 자른다. */
function splitTitle(first) {
  // "제78조의2" 를 원문이 "제78조2" 로 적은 곳도 있다 (국세심사사무처리규정 등)
  const m = first.match(/^제\s*(\d+)\s*조(?:\s*의\s*(\d+)|(\d+))?\s*/);
  if (!m) return null;
  let rest = first.slice(m[0].length);
  let title = "";
  if (rest.startsWith("(")) {
    let depth = 0;
    let i = 0;
    for (; i < rest.length; i++) {
      if (rest[i] === "(") depth++;
      else if (rest[i] === ")" && --depth === 0) break;
    }
    title = rest.slice(1, i);
    rest = rest.slice(i + 1).trim();
  }
  const branch = m[2] ?? m[3];
  return { article: branch ? `${m[1]}의${branch}` : m[1], title, rest };
}

const HEADING_LEVEL = { 1: 0, 2: 1, 3: 2, 4: 3 };

function build(raw, rule) {
  const items = [];
  const warnings = [];
  const rows = [...raw.rows].sort((a, b) => (a.ntarTextSn ?? 0) - (b.ntarTextSn ?? 0));
  const addenda = []; // 부칙 HTML 조각 (마지막 조 뒤에 붙은 것, lawClCd 0 행)
  for (const row of rows) {
    const cls = Number(row.lawClCd);
    let html = row.ntarTextCntn ?? "";
    if (cls === 0) {
      // 부칙 행 (원문에서 장·조 분류 없이 "부칙 …" 으로 들어옴)
      if (text(html)) addenda.push(html);
      continue;
    }
    if (cls in HEADING_LEVEL) {
      // 절 행에 아래 관 제목이 줄바꿈으로 함께 들어 있기도 하다 ("제1절 사업자등록관리<br>제1관 일반사항") → 줄마다 제목 하나
      const lines = html.split(/<br\s*\/?>/i).map(text).filter(Boolean);
      if (!lines.length) lines.push(row.ntarTextNm);
      for (const t of lines) {
        const unit = t.match(/^제\s*\d+\s*(편|장|절|관)/)?.[1];
        items.push({ kind: "heading", level: unit ? { 편: 0, 장: 1, 절: 2, 관: 3 }[unit] : HEADING_LEVEL[cls], text: t });
      }
      continue;
    }
    // 부칙: 본문 안의 "부칙" 줄부터 끝까지
    const ad = html.search(/(?:^|<br\s*\/?>)\s*부\s*칙\s*(?:[(<]|$)/i);
    if (ad >= 0) {
      addenda.push(html.slice(ad).replace(/^<br\s*\/?>/i, ""));
      html = html.slice(0, ad);
    }
    const paras = paragraphs(html);
    const first = typeof paras[0] === "string" ? splitTitle(paras[0]) : null;
    if (cls !== 5 || !first) {
      warnings.push(`조문 모양이 아닌 행 lawClCd=${row.lawClCd} ${row.ntarTextNm}`);
      if (paras.length) items.push({ kind: "rule", no: row.ntarTextUqnm ?? "", anchor: `o-row${row.ntarTextSn}`, lawArticle: "", lawAnchor: "", title: row.ntarTextNm ?? "", paragraphs: paras, deleted: false });
      continue;
    }
    if (first.rest) paras[0] = first.rest;
    else paras.shift();
    // 조 본문 끝에 다음 장·절 제목이 붙어 온 경우 (주세사무처리규정 제66조 뒤 "제2절 …") 제목으로 떼어 낸다
    const trailing = [];
    while (paras.length && typeof paras.at(-1) === "string" && /^제\s*\d+\s*(장|절|관)\s/.test(paras.at(-1))) {
      const t = paras.pop();
      trailing.unshift({ kind: "heading", level: { 장: 1, 절: 2, 관: 3 }[t.match(/(장|절|관)/)[1]], text: t });
    }
    const deleted = /^삭\s*제/.test(first.title || (typeof paras[0] === "string" ? paras[0] : "")) && paras.length <= 1;
    const anchor = `o${first.article.replace("의", "-")}`;
    if (items.some((i) => i.anchor === anchor)) warnings.push(`조문 번호 겹침 ${anchor}`);
    items.push({
      kind: "rule",
      no: `제${first.article.replace("의", "조의")}${first.article.includes("의") ? "" : "조"}`,
      anchor,
      lawArticle: "",
      lawAnchor: "",
      title: first.title,
      paragraphs: paras,
      deleted,
    });
    items.push(...trailing);
  }
  if (addenda.length) {
    const paras = addenda.flatMap(paragraphs);
    items.push({ kind: "heading", level: 1, text: "부칙" });
    // 부칙은 "부칙(…)" 줄마다 한 묶음
    let cur = null;
    let n = 0;
    for (const p of paras) {
      if (typeof p === "string" && /^부\s*칙/.test(p)) {
        cur = { kind: "rule", no: "부칙", anchor: `o-ad${++n}`, lawArticle: "", lawAnchor: "", title: p.replace(/^부\s*칙\s*/, "").replace(/^\((.*)\)$/, "$1"), paragraphs: [], deleted: false };
        items.push(cur);
      } else if (cur) cur.paragraphs.push(p);
    }
  }
  const cur = raw.current ?? {};
  const date = String(cur.ntarPmgDt ?? "");
  const dateLabel = date.length === 8 ? `${date.slice(0, 4)}. ${Number(date.slice(4, 6))}. ${Number(date.slice(6))}.` : date;
  const doc = {
    id: slugOf(rule.ntarBscId),
    kind: "office",
    lawName: raw.ntarNm,
    title: `${raw.ntarNm}${cur.ntarPmgNo ? ` (국세청훈령 제${cur.ntarPmgNo}호, ${dateLabel})` : ""}`,
    year: Number(date.slice(0, 4)) || 0,
    source: "국세청 국세법령정보시스템 훈령",
    sourceUrl: "https://taxlaw.nts.go.kr/st/USESTG001M.do",
    // 받은 날은 한국 시간 기준 (원자료 fetchedAt 은 UTC)
    fetchedAt: raw.fetchedAt ? new Date(raw.fetchedAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) : undefined,
    ruleCount: items.filter((i) => i.kind === "rule" && !i.deleted && i.no !== "부칙").length,
    items,
  };
  return { doc, warnings };
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const index = { sites: {}, rules: {} };
const report = [];
for (const rule of OFFICE_RULES) {
  const file = join(SRC, `${rule.ntarBscId}.json`);
  if (!existsSync(file)) throw new Error(`${rule.name}: 원자료 없음 (${file}). 먼저 node scripts/fetch-nts-office-rules.mjs`);
  const raw = JSON.parse(await readFile(file, "utf8"));
  const { doc, warnings } = build(raw, rule);
  await writeFile(join(OUT, `${doc.id}.json`), JSON.stringify(doc));
  index.rules[doc.id] = { name: raw.ntarNm, no: raw.current?.ntarPmgNo ?? null, date: raw.current?.ntarPmgDt ?? null, category: raw.category ?? null, articles: doc.ruleCount };
  for (const s of rule.sites) (index.sites[s] ??= []).push(doc.id);
  report.push(`${raw.ntarNm}: 조 ${doc.ruleCount}, 장·절 ${doc.items.filter((i) => i.kind === "heading").length}, 표 ${doc.items.reduce((n, i) => n + (i.paragraphs?.filter((p) => p.table).length ?? 0), 0)}${warnings.length ? `, 경고 ${warnings.length}` : ""}`);
  if (REPORT) for (const w of warnings) report.push(`  - ${w}`);
}
await writeFile(join(OUT, "index.json"), JSON.stringify(index, null, 1));
console.log(report.join("\n"));
