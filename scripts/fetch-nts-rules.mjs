#!/usr/bin/env node
// 기본통칙·세법집행기준·지방세 운영예규 원자료 받기 → data/nts/
//
// 출처
// - 국세청 국세법령정보시스템(taxlaw.nts.go.kr)이 화면에 쓰는 조회 요청(POST /action.do)을 그대로 쓴다.
//   · 기본통칙 목록 ASISTD001MR01, 연도 ASISTD001MR03, 본문 ASISTD001MR02 (화면: /st/USESTD002M.do)
//   · 집행기준 목록은 화면(/st/USESTE002M.do)에 박혀 있어 아래 EXE_BOOKS 에 옮겨 적었다.
//     연도·PDF ASISTE001MR03, 목차(쪽 번호) ASISTE001MR02, PDF 는 /downloadFile.do (집행기준은 PDF 책으로만 제공)
// - 지방세 운영예규: 국가법령정보센터 행정규칙 API (target=admrul, 「지방세관계법 운영 예규」 행정안전부예규)
//
// 실행 (국세청·법령정보센터에 닿는 PC 에서. OC 는 .env.local 의 LAW_GO_KR_OC 에서만 읽는다):
//   npm run nts:fetch                통칙·집행기준·운영예규 전부
//   npm run nts:fetch -- --only bsc  통칙만 (bsc | exe | local)
//   (Windows PowerShell 은 npm.cmd)
//
// 결과: data/nts/bsc/<id>.json, data/nts/exe/<id>.json + <fleId>-<fleSn>.pdf, data/nts/local/admrul.json
// PDF 는 크기 때문에 커밋하지 않는다(.gitignore). 변환은 scripts/build-nts-rules.mjs.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data", "nts");
const NTS = "https://taxlaw.nts.go.kr";

/**
 * 세법집행기준 화면의 책 목록 (ntstBscId, 책 id bk → 사이트 메뉴 id). 2026-12-09 화면에서 옮김.
 * 개별소비세·인지세·주세·주류면허법은 한 권(같은 PDF)에 들어 있고, 목차의 쪽 번호로 나뉜다.
 */
const EXE_BOOKS = [
  { ntstBscId: "100000000000001586", bk: "511100000000000001", name: "국세기본법 집행기준", site: "national-tax-basic" },
  { ntstBscId: "100000000000001585", bk: "511100000000000002", name: "국세징수법 집행기준", site: "national-tax-collection" },
  { ntstBscId: "100000000000001563", bk: "511100000000000003", name: "법인세 집행기준", site: "corporate-tax" },
  { ntstBscId: "100000000000000603", bk: "511100000000000004", name: "국제조세 집행기준", site: "international-tax" },
  { ntstBscId: "100000000000001565", bk: "511100000000000005", name: "종합소득세 집행기준", site: "income-tax" },
  { ntstBscId: "200000000000001565", bk: "511100000000000006", name: "양도소득세 집행기준", site: "income-tax" },
  { ntstBscId: "100000000000009873", bk: "511100000000000007", name: "종합부동산세 집행기준", site: "comprehensive-real-estate-tax" },
  { ntstBscId: "100000000000001561", bk: "511100000000000008", name: "상속증여세 집행기준", site: "inheritance-gift-tax" },
  { ntstBscId: "100000000000001570", bk: "511100000000000009", name: "개별소비세 집행기준", site: "individual-consumption-tax" },
  { ntstBscId: "100000000000001568", bk: "511100000000000009", name: "인지세 집행기준", site: "stamp-tax" },
  { ntstBscId: "100000000000001566", bk: "511100000000000009", name: "주세 집행기준", site: "liquor-tax" },
  { ntstBscId: "100000000000013931", bk: "511100000000000009", name: "주류면허법 집행기준", site: null },
  { ntstBscId: "100000000000000621", bk: "511100000000000010", name: "증권거래세 집행기준", site: "securities-transaction-tax" },
  { ntstBscId: "100000000000001571", bk: "510000000000000448", name: "부가가치세 집행기준", site: "vat" },
  { ntstBscId: "100000000000001584", bk: "510000000000000823", name: "조세특례제한법 집행기준", site: "tax-incentive" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function action(actionId, paramData) {
  const body = new URLSearchParams({ actionId, paramData: JSON.stringify(paramData) });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${NTS}/action.do`, {
        method: "POST",
        body,
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.status !== "SUCCESS") throw new Error(`status ${json.status} ${json.message ?? ""}`);
      await sleep(300);
      return json.data[actionId];
    } catch (err) {
      if (attempt >= 3) throw new Error(`${actionId} ${JSON.stringify(paramData)}: ${err.message}`);
      await sleep(2000 * attempt);
    }
  }
}

/** 응답의 감사 필드(등록자·일시 등)는 버린다. */
function slim(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (/Dtm$|Maag|^mateStatClCd$|^search|^page|Index$|^recordCount/.test(k)) continue;
    out[k] = v;
  }
  return out;
}

async function fetchBsc() {
  await mkdir(join(OUT, "bsc"), { recursive: true });
  const list = (await action("ASISTD001MR01", {})).bscExrDVOList;
  const summary = [];
  for (const law of list) {
    const years = (await action("ASISTD001MR03", { ntstBscId: law.ntstBscId })).bscExrDVOList.map((y) => y.rgtYr);
    const rgtYr = years.map(Number).sort((a, b) => b - a)[0];
    const d = await action("ASISTD001MR02", { ntstBscId: law.ntstBscId, rgtYr: String(rgtYr) });
    const doc = {
      source: `${NTS}/st/USESTD002M.do?ntstBscId=${law.ntstBscId}`,
      fetchedAt: new Date().toISOString(),
      ntstBscId: law.ntstBscId,
      ntstNm: law.ntstNm,
      rgtYr,
      years,
      items: d.bscExrDVOList.map(slim),
      addenda: (d.bscExrDVOArList ?? []).map(slim),
    };
    await writeFile(join(OUT, "bsc", `${law.ntstBscId}.json`), JSON.stringify(doc, null, 1));
    summary.push(`${law.ntstNm} ${rgtYr} 항목 ${doc.items.length}`);
    console.log(`[통칙] ${law.ntstNm} ${rgtYr}년 ${doc.items.length}건`);
  }
  return summary;
}

async function fetchExe() {
  await mkdir(join(OUT, "exe"), { recursive: true });
  const summary = [];
  const pdfCache = new Map();
  for (const book of EXE_BOOKS) {
    // 연도·파일 조회에는 책 id(ntstPlcnBkId)가 있어야 한다 (없으면 빈 목록).
    const years = (await action("ASISTE001MR03", { ntstBscId: book.ntstBscId, ntstPlcnBkId: book.bk })).exeBaseDVOList;
    if (!years.length) throw new Error(`${book.name}: 연도 없음`);
    const latest = [...years].sort((a, b) => Number(b.rgtYr) - Number(a.rgtYr))[0];
    const toc = (await action("ASISTE001MR02", { ntstBscId: book.ntstBscId, rgtYr: latest.rgtYr })).exeBaseDVOList;
    const pdfName = `${latest.fleId}-${latest.fleSn}.pdf`;
    let buf = pdfCache.get(pdfName);
    let fileName = "";
    if (!buf) {
      const res = await fetch(`${NTS}/downloadFile.do?fleId=${latest.fleId}&fleSn=${latest.fleSn}`);
      if (!res.ok) throw new Error(`${book.name} PDF HTTP ${res.status}`);
      buf = Buffer.from(await res.arrayBuffer());
      if (buf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`${book.name}: PDF 가 아님`);
      fileName = decodeURIComponent((res.headers.get("content-disposition") ?? "").match(/fileName="?([^";]+)/i)?.[1] ?? "");
      pdfCache.set(pdfName, buf);
      await writeFile(join(OUT, "exe", pdfName), buf);
    }
    const doc = {
      source: `${NTS}/st/USESTE001M.do?ntstBscId=${book.ntstBscId}`,
      fetchedAt: new Date().toISOString(),
      ...book,
      rgtYr: Number(latest.rgtYr),
      years: years.map((y) => y.rgtYr),
      fleId: latest.fleId,
      fleSn: latest.fleSn,
      pdf: pdfName,
      fileName,
      pdfBytes: buf.length,
      toc: toc.map(slim),
    };
    await writeFile(join(OUT, "exe", `${book.ntstBscId}.json`), JSON.stringify(doc, null, 1));
    summary.push(`${book.name} ${doc.rgtYr} 목차 ${toc.length} PDF ${(buf.length / 1e6).toFixed(1)}MB`);
    console.log(`[집행기준] ${book.name} ${doc.rgtYr}년 목차 ${toc.length}건, PDF ${(buf.length / 1e6).toFixed(1)}MB`);
    await sleep(1000);
  }
  return summary;
}

/** 법령정보센터 응답의 상세 링크에 OC 가 그대로 들어 있어 저장 전에 지운다. */
function scrubOc(obj, oc) {
  return JSON.parse(JSON.stringify(obj).split(oc).join("").replace(/OC=[^&"\\]*/g, "OC="));
}

async function fetchLocal() {
  const oc = process.env.LAW_GO_KR_OC;
  if (!oc) throw new Error(".env.local 에 LAW_GO_KR_OC 가 없습니다");
  await mkdir(join(OUT, "local"), { recursive: true });
  const name = "지방세관계법 운영 예규";
  const q = new URLSearchParams({ OC: oc, target: "admrul", type: "JSON", query: name, display: "20" });
  const search = await (await fetch(`https://www.law.go.kr/DRF/lawSearch.do?${q}`)).json();
  await writeFile(join(OUT, "local", "admrul-search.json"), JSON.stringify(scrubOc(search, oc), null, 1));
  let rows = search?.AdmRulSearch?.admrul ?? [];
  if (!Array.isArray(rows)) rows = [rows];
  const hit = rows.find((r) => r["행정규칙명"] === name && (r["현행연혁구분"] ?? "현행") === "현행") ?? rows.find((r) => r["행정규칙명"] === name);
  // 검색 응답 모양이 다르면 2026-12-09 korean-law 로 확인한 현행 일련번호(2023.7.1. 제249호)를 쓴다.
  const id = hit?.["행정규칙일련번호"] ?? "2100000225764";
  const p = new URLSearchParams({ OC: oc, target: "admrul", type: "JSON", ID: id });
  const body = scrubOc(await (await fetch(`https://www.law.go.kr/DRF/lawService.do?${p}`)).json(), oc);
  const doc = {
    source: `https://www.law.go.kr/admRulInfoP.do?admRulSeq=${id}`,
    fetchedAt: new Date().toISOString(),
    search: hit ? scrubOc(hit, oc) : null,
    body,
  };
  await writeFile(join(OUT, "local", "admrul.json"), JSON.stringify(doc, null, 1));
  console.log(`[운영예규] ${name} 일련번호 ${id} 발령 ${hit?.["발령일자"] ?? "(검색 실패, 기본값)"}`);
  return [`${name} ${id} ${hit?.["발령일자"] ?? "?"}`];
}

const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
const summary = [];
if (!only || only === "bsc") summary.push(...(await fetchBsc()));
if (!only || only === "exe") summary.push(...(await fetchExe()));
if (!only || only === "local") summary.push(...(await fetchLocal()));
await writeFile(join(OUT, `fetch-log-${only ?? "all"}.txt`), summary.join("\n") + "\n");
console.log("완료");
