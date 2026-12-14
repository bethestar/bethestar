#!/usr/bin/env node
// 통칙·집행기준·운영예규 원자료(data/nts, scripts/fetch-nts-rules.mjs) → 사이트 데이터
//   src/data/tax-rules/<메뉴 id>.json      기본통칙 (지방세 4법은 「지방세관계법 운영 예규」)
//   src/data/exec-standards/<메뉴 id>.json 세법집행기준
//
// 실행: node scripts/build-nts-rules.mjs          (네트워크 불필요)
//       node scripts/build-nts-rules.mjs --report (조문 연결 점검표도 data/nts/report.txt 로)
//
// 번호와 조문 연결
// - 기본통칙 "12-17의2…1": 법 제12조, 시행령 제17조의2, 일련번호 1 (가운데 0 이면 시행령 없음). 국세청 화면의 조문 연결값
//   (ntstTextUqno1 = 법 조문 "0012005" → 제12조)과 같은지 함께 확인한다.
// - 집행기준 "1의2-2-1": 법 제1조의2, 시행령 제2조, 일련번호 1 (국세청 집행기준 책 일러두기의 번호 체계).
// - 운영예규 "법2…시행령2-1": 지방세기본법 제2조, 같은 법 시행령 제2조, 일련번호 1.

import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { splitExecItems, tableStats } from "./lib/execPdf.mjs";
import { parseLocalRules } from "./lib/localRules.mjs";
import { markStaleLinks } from "./lib/staleLinks.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "data", "nts");
const OUT_RULES = join(ROOT, "src", "data", "tax-rules");
const OUT_EXEC = join(ROOT, "src", "data", "exec-standards");

/** 국세청 기본통칙 ntstBscId → 사이트 메뉴 id (menuData taxLaws·otherLawCategories). 지방세 3법(2018)은 행정안전부 운영예규로 대신한다. */
const BSC_SITE = {
  "100000000000001570": "individual-consumption-tax",
  "100000000000001586": "national-tax-basic",
  "100000000000001585": "national-tax-collection",
  "100000000000000603": "international-tax",
  "100000000000001563": "corporate-tax",
  "100000000000001571": "vat",
  "100000000000001561": "inheritance-gift-tax",
  "100000000000001565": "income-tax",
  "100000000000001568": "stamp-tax",
  "100000000000001584": "tax-incentive",
  "100000000000001566": "liquor-tax",
};

/** 사이트 메뉴 id → 화면에 쓰는 법령명 */
const LAW_NAMES = {
  "individual-consumption-tax": "개별소비세법",
  "national-tax-basic": "국세기본법",
  "national-tax-collection": "국세징수법",
  "international-tax": "국제조세조정에 관한 법률",
  "corporate-tax": "법인세법",
  vat: "부가가치세법",
  "inheritance-gift-tax": "상속세 및 증여세법",
  "income-tax": "소득세법",
  "stamp-tax": "인지세법",
  "tax-incentive": "조세특례제한법",
  "liquor-tax": "주세법",
  "comprehensive-real-estate-tax": "종합부동산세법",
  "securities-transaction-tax": "증권거래세법",
  "local-tax": "지방세법",
  "local-tax-basic": "지방세기본법",
  "local-tax-collection": "지방세징수법",
  "local-tax-incentive": "지방세특례제한법",
};

// ── 공통 ────────────────────────────────────────────────────────────

const HTML_TAG = /<\/?(?:p|br|span|div|table|tbody|thead|tfoot|tr|td|th|caption|colgroup|col|b|strong|u|i|em|sup|sub|font|img|a|ul|ol|li|h[1-6]|o:p|hr)\b[^<>]*>/gi;

export function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&middot;/g, "·")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

/** 국세청 본문 HTML → 문단 배열. "<개정 2024.03.15.>" 같은 이력은 태그가 아니므로 남긴다. 표는 칸을 " │ " 로 잇는다. */
export function htmlToParagraphs(html) {
  if (!html) return [];
  let s = html.replace(/\r/g, "");
  s = s.replace(/<\/t[dh]>\s*<t[dh]\b[^<>]*>/gi, " │ ");
  s = s.replace(/<\/?(?:p|div|tr|li|h[1-6]|table|br)\b[^<>]*>/gi, "\n");
  s = s.replace(HTML_TAG, "");
  s = decodeEntities(s);
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t 　]+/g, " ").trim())
    .filter((l) => l && l !== "│");
}

/** 내용이 "<삭제 …>" 같은 이력과 항 번호뿐이면 삭제된 항목 */
export function isDeleted(paragraphs) {
  const rest = paragraphs
    .join(" ")
    .replace(/<[^<>]*\d{4}[^<>]*>/g, "")
    // "<조문번호이동으로 삭제 2024.03.15.>" 만 남은 항목은 본문에 번호·제목만 다시 적혀 있다: "1-0…3 【 제목 】"
    .replace(/^\s*[\d의\s\-…]*【[^】]*】/, "")
    .replace(/\(\s*\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?\s*(?:삭제|개정|신설)\s*\)/g, "")
    // "삭제(2009. 2. 2)" 처럼 날짜를 뒤 괄호에 쓴 것
    .replace(/(삭제)\s*\(\s*\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?\s*\)/g, "$1")
    .replace(/[①-⑳\s.]/g, "");
  return rest === "" || /^삭제$/.test(rest);
}

/** "12의2" → "a12-2" (LawText 조문 앵커) */
export function articleAnchor(article) {
  const [n, b] = article.split("의");
  return `a${Number(n)}${b ? `-${Number(b)}` : ""}`;
}

function normArticle(a) {
  const [n, b] = a.split("의");
  return `${Number(n)}${b ? `의${Number(b)}` : ""}`;
}

function uniqueAnchor(base, used) {
  let a = base;
  for (let i = 2; used.has(a); i++) a = `${base}-d${i}`;
  used.add(a);
  return a;
}

const HEADING_RE = /^제\s*(\d+(?:의\d+)?)\s*(편|장|절|관)/;
const LEVEL = { 편: 0, 장: 1, 절: 2, 관: 3 };

function headingText(raw) {
  return raw.replace(/【\s*/g, "").replace(/\s*】/g, "").replace(/\s+/g, " ").trim();
}

function ymd(iso) {
  return iso ? iso.slice(0, 10) : undefined;
}

// ── 기본통칙 ────────────────────────────────────────────────────────

/** "12-17의2…1 【 제목 】" (가운데 "…" 는 "..." 로도 쓰인다) */
// 몇 건은 "117의 2-159의 2…1", "15-28-7【…】(2014. 12. 30. 제목개정)", "기본통칙 127-0…1【…】" 처럼 적혀 있다.
const BSC_NO_RE = /^\s*(?:기본통칙\s*)?(\d+(?:\s*의\s*\d+)?)\s*-\s*(\d+(?:\s*의\s*\d+)?)\s*(?:…|\.\.\.|‥|-)\s*(\d+(?:의\d+)?)\s*【\s*([\s\S]*?)\s*(?:】[\s\S]*)?$/;

/** 국세청 조문 연결값 "0012005" → "12", "0017025"? (조 4자리 + 의 2자리 + 종류 1자리) */
function uqnoArticle(uq) {
  if (!uq || uq.length !== 7 || uq === "0000000") return null;
  const n = Number(uq.slice(0, 4));
  const b = Number(uq.slice(4, 6));
  if (!n) return null;
  return `${n}${b ? `의${b}` : ""}`;
}

function buildBsc(report) {
  const dir = join(RAW, "bsc");
  const outs = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const raw = JSON.parse(readFileSync(join(dir, f), "utf8"));
    const site = BSC_SITE[raw.ntstBscId];
    if (!site) {
      report.push(`[통칙] ${raw.ntstNm} ${raw.rgtYr}: 사이트에 쓰지 않음`);
      continue;
    }
    const used = new Set();
    const items = [];
    const problems = [];
    for (const row of [...raw.items].sort((a, b) => a.srtOrdr - b.srtOrdr)) {
      const name = decodeEntities((row.ntstTextNm ?? "").replace(HTML_TAG, "")).trim();
      const h = name.match(HEADING_RE);
      if (row.lawClCd !== "5" && h) {
        items.push({ kind: "heading", level: LEVEL[h[2]], text: headingText(name) });
        continue;
      }
      const m = name.match(BSC_NO_RE);
      if (!m) {
        if (h) items.push({ kind: "heading", level: LEVEL[h[2]], text: headingText(name) });
        else problems.push(`번호를 못 읽음: ${name}`);
        continue;
      }
      const [, lawRaw, decreeRaw, seq, title] = m;
      const law = lawRaw.replace(/\s+/g, "");
      const decree = decreeRaw.replace(/\s+/g, "");
      const no = `${law}-${decree}…${seq}`;
      const lawArticle = normArticle(law);
      const uq = uqnoArticle(row.ntstTextUqno1);
      if (uq && uq !== lawArticle) problems.push(`${no}: 번호의 법 조문(${lawArticle})과 국세청 연결값(${uq})이 다름`);
      const paragraphs = htmlToParagraphs(row.ntstTextCntn);
      const rule = {
        kind: "rule",
        no,
        anchor: uniqueAnchor(`r${no.replace(/…/g, "-").replace(/의/g, "_")}`, used),
        lawArticle,
        lawAnchor: articleAnchor(lawArticle),
        title: title.replace(/\s+/g, " ").trim(),
        paragraphs,
        deleted: isDeleted(paragraphs),
      };
      if (decree !== "0") {
        rule.decreeArticle = normArticle(decree);
        rule.decreeAnchor = articleAnchor(rule.decreeArticle);
      }
      items.push(rule);
    }
    const rules = items.filter((i) => i.kind === "rule");
    const doc = {
      id: site,
      kind: "bsc",
      lawName: LAW_NAMES[site],
      title: `${LAW_NAMES[site]} 기본통칙 (${raw.rgtYr}년)`,
      year: raw.rgtYr,
      source: "국세청 국세법령정보시스템 기본통칙",
      sourceUrl: raw.source,
      fetchedAt: ymd(raw.fetchedAt),
      ruleCount: rules.length,
      items,
    };
    outs.push({ dir: OUT_RULES, site, doc });
    report.push(`[통칙] ${raw.ntstNm} ${raw.rgtYr} → ${site}: ${rules.length}개 (삭제 ${rules.filter((r) => r.deleted).length}), 문제 ${problems.length}`);
    for (const p of problems) report.push(`    ${p}`);
  }
  return outs;
}

// ── 집행기준 ────────────────────────────────────────────────────────

// "75~75의9-0-1 법인세법상 가산세 종류" 처럼 여러 조에 걸친 번호는 첫 조에 붙인다.
const EXE_NO_RE = /^\s*(\d+(?:의\d+)?)(?:~\d+(?:의\d+)?)?\s*-\s*(\d+(?:의\d+)?)\s*-\s*(\d+(?:의\d+)?)\s+([\s\S]+?)\s*$/;

/** 책 ntstBscId → 목차에서 뺄 다른 책 (그 책 목차와 같은 줄) */
const EXCLUDE_TOC_OF = { "100000000000009873": ["100000000000000621"] };
// 국세청 목차(API)에 빠진 항목. 책 PDF 앞 차례·본문에는 있다
// (종합부동산세 집행기준: API 목차의 9-0-1 자리에 증권거래세 9-0-1이 들어가 있고, 책 차례 8쪽·본문 16쪽에 "9-0-1 주택분 종합부동산세 세율"이 있다).
const ADD_TOC_OF = {
  "100000000000009873": [{ before: "9-0-2", law: "9", decree: "0", seq: "1", title: "주택분 종합부동산세 세율", page: 16, rawNo: "9-0-1" }],
};

function buildExe(report) {
  const dir = join(RAW, "exe");
  const books = readdirSync(dir)
    .filter((x) => x.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")))
    .filter((b) => b.site);
  const bySite = new Map();
  for (const b of books) (bySite.get(b.site) ?? bySite.set(b.site, []).get(b.site)).push(b);

  const pagesCache = new Map();
  const pagesOf = (pdf) => {
    if (!pagesCache.has(pdf)) {
      const gz = join(dir, pdf.replace(/\.pdf$/, ".pages.json.gz"));
      pagesCache.set(pdf, existsSync(gz) ? JSON.parse(gunzipSync(readFileSync(gz)).toString("utf8")).pages : null);
    }
    return pagesCache.get(pdf);
  };

  const outs = [];
  for (const [site, list] of bySite) {
    // 소득세법은 종합소득세·양도소득세 두 권
    list.sort((a, b) => a.ntstBscId.localeCompare(b.ntstBscId));
    const used = new Set();
    const items = [];
    let total = 0;
    for (const book of list) {
      const pages = pagesOf(book.pdf);
      if (!pages) {
        report.push(`[집행기준] ${book.name}: PDF 글자 파일 없음 (${book.pdf})`);
        continue;
      }
      const toc = [];
      const problems = [];
      // 종합부동산세 책 목차에는 같은 PDF 에 묶인 증권거래세 항목까지 들어 있다 → 증권거래세 쪽으로만 보낸다.
      const excluded = new Set(
        (EXCLUDE_TOC_OF[book.ntstBscId] ?? []).flatMap((id) => books.find((b) => b.ntstBscId === id)?.toc.map((r) => (r.ntstTextNm ?? "").replace(/\t/g, " ").trim()) ?? []),
      );
      for (const row of book.toc) {
        const name = (row.ntstTextNm ?? "").replace(/\t/g, " ").replace(/[∼〜～]/g, "~").trim();
        if (row.lawClCd !== "5") {
          const h = name.match(HEADING_RE);
          toc.push({ heading: true, level: h ? LEVEL[h[2]] : 1, text: headingText(name), page: row.srtOrdr });
          continue;
        }
        const m = name.match(EXE_NO_RE);
        if (!m) {
          problems.push(`번호를 못 읽음: ${name}`);
          continue;
        }
        if (excluded.has(name)) continue;
        for (const add of ADD_TOC_OF[book.ntstBscId] ?? []) {
          if (name.match(/^\s*(\S+)/)[1] === add.before) {
            const row = { ...add };
            delete row.before;
            toc.push(row);
          }
        }
        toc.push({ law: m[1], decree: m[2], seq: m[3], title: m[4].replace(/\s+/g, " "), page: row.srtOrdr, rawNo: name.match(/^\s*(\S+)/)[1] });
      }
      const split = splitExecItems(pages, toc.filter((t) => !t.heading));
      if (list.length > 1) items.push({ kind: "heading", level: 0, text: book.name });
      let ti = 0;
      for (const t of toc) {
        if (!t.heading) for (const h of split[ti].headings) items.push({ kind: "heading", level: h.level, text: h.text });
        if (t.heading) {
          items.push({ kind: "heading", level: t.level, text: t.text });
          continue;
        }
        const body = split[ti++];
        let no = t.rawNo.includes("~") ? t.rawNo : `${t.law}-${t.decree}-${t.seq}`;
        if (body.pdfNo) {
          problems.push(`목차 번호 ${no} → 책 본문 번호 ${body.pdfNo}로 씀 (${t.title})`);
          no = body.pdfNo;
          const pm = no.match(/^(\d+(?:의\d+)?)-(\d+(?:의\d+)?)-/);
          t.law = pm[1];
          t.decree = pm[2];
        }
        // 두 줄 제목: 책 본문 머리 줄에는 첫 줄만 있고 둘째 줄이 소제목처럼 본문 첫 문단으로 들어온다 → 제목에 붙인다.
        // 한 줄 제목은 책 본문 띄어쓰기를 따른다("한울타리내" → 책 "한울타리 내").
        {
          const first = body.paragraphs[0];
          const nz = (x) => x.replace(/\s+/g, "");
          if (typeof first === "object" && typeof first?.sub === "string" && body.pdfTitle && nz(body.pdfTitle) + nz(first.sub) === nz(t.title)) {
            // 줄바꿈 자리가 띄어쓰기인지("경우 납입한") 말 중간인지("양도 하는") 알 수 없어 제목은 국세청 목차 그대로 둔다
            body.paragraphs.shift();
          } else if (body.pdfTitle && nz(body.pdfTitle) === nz(t.title) && body.pdfTitle.trim() !== t.title) {
            t.title = body.pdfTitle.trim();
          }
        }
        if (!body.found) problems.push(`${no} ${t.title}: ${t.page}쪽에서 제목을 못 찾음`);
        const lawArticle = normArticle(t.law);
        const rule = {
          kind: "rule",
          no,
          anchor: uniqueAnchor(`e${no.replace(/의/g, "_").replace(/~/g, "_to_")}`, used),
          lawArticle,
          lawAnchor: articleAnchor(lawArticle),
          title: t.title,
          paragraphs: body.paragraphs,
          deleted: false,
        };
        if (t.decree !== "0") {
          rule.decreeArticle = normArticle(t.decree);
          rule.decreeAnchor = articleAnchor(rule.decreeArticle);
        }
        items.push(rule);
        total++;
      }
      const strayHere = tableStats.stray.splice(0);
      for (const st of strayHere) problems.push(`${st.no}: 표 칸 밖으로 나간 글자 조각 ${st.n}개`);
      report.push(`[집행기준] ${book.name} ${book.rgtYr} → ${site}: ${toc.filter((t) => !t.heading).length}개, 문제 ${problems.length}`);
      for (const p of problems) report.push(`    ${p}`);
    }
    if (!total) continue;
    const first = list[0];
    const doc = {
      id: site,
      kind: "exe",
      lawName: LAW_NAMES[site],
      title: `${list.map((b) => b.name).join(" · ")} (${first.rgtYr}년)`,
      year: first.rgtYr,
      source: "국세청 국세법령정보시스템 세법집행기준",
      sourceUrl: first.source,
      fetchedAt: ymd(first.fetchedAt),
      ruleCount: total,
      items,
    };
    outs.push({ dir: OUT_EXEC, site, doc });
  }
  return outs;
}

// ── 지방세 운영예규 ─────────────────────────────────────────────────

function buildLocal(report) {
  const file = join(RAW, "local", "admrul.json");
  if (!existsSync(file)) return [];
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const { docs, problems, meta } = parseLocalRules(raw);
  const outs = [];
  for (const d of docs) {
    const rules = d.items.filter((i) => i.kind === "rule");
    outs.push({
      dir: OUT_RULES,
      site: d.site,
      doc: {
        id: d.site,
        kind: "local",
        lawName: LAW_NAMES[d.site],
        title: `지방세관계법 운영 예규 — ${LAW_NAMES[d.site]} (${meta.issuedAt})`,
        year: Number(meta.issuedAt.slice(0, 4)),
        source: `국가법령정보센터 행정규칙 「지방세관계법 운영 예규」(행정안전부예규 제${meta.no}호)`,
        sourceUrl: raw.source,
        fetchedAt: ymd(raw.fetchedAt),
        ruleCount: rules.length,
        items: d.items,
      },
    });
    report.push(`[운영예규] ${LAW_NAMES[d.site]}: ${rules.length}개`);
  }
  for (const p of problems) report.push(`    ${p}`);
  return outs;
}

// ── 실행 ────────────────────────────────────────────────────────────

const report = [];
const outs = [...buildBsc(report), ...buildExe(report), ...buildLocal(report)];
report.push("", "[통칙 번호 점검] 개정 전 조문 번호일 수 있는 항목 (scripts/lib/staleLinks.mjs)");
for (const o of outs.filter((x) => x.doc.kind === "bsc")) {
  const exec = outs.find((x) => x.doc.kind === "exe" && x.site === o.site);
  markStaleLinks(o.doc, exec?.doc, ROOT, report);
}
mkdirSync(OUT_RULES, { recursive: true });
mkdirSync(OUT_EXEC, { recursive: true });
for (const { dir, site, doc } of outs) writeFileSync(join(dir, `${site}.json`), JSON.stringify(doc) + "\n");

// 만든 파일 목록 (src/lib/taxRules.ts 의 RULE_LOADERS·EXEC_LOADERS 와 맞춰 본다)
const index = outs.map(({ dir, site, doc }) => ({ id: site, kind: doc.kind, file: `${dir === OUT_EXEC ? "exec-standards" : "tax-rules"}/${site}.json`, ruleCount: doc.ruleCount, year: doc.year }));
writeFileSync(join(RAW, "built-index.json"), JSON.stringify(index, null, 1) + "\n");

console.log(report.filter((l) => !l.startsWith("    ")).join("\n"));
if (process.argv.includes("--report")) writeFileSync(join(RAW, "report.txt"), report.join("\n") + "\n");
const problemCount = report.filter((l) => l.startsWith("    ")).length;
console.log(`문제 ${problemCount}건${process.argv.includes("--report") ? " (data/nts/report.txt)" : " (--report 로 목록)"}`);
