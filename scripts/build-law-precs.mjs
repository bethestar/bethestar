#!/usr/bin/env node
// 조문별 판례 색인 만들기: 국가법령정보센터 판례 → src/data/law-precs/<세목>.json
//
// 국가법령정보센터 Open API 에는 "이 조문을 인용한 판례" 조회가 없다 (2026-12 API 목록·판례 목록 가이드 확인).
// 그래서 판례 목록(target=prec, JO=참조법령명, org=대법원)을 받고, 판례마다 본문의 "참조조문" 을 읽어
// 조문(앵커 a94, a94-2)별로 묶는다. 이미 받은 판례는 다시 부르지 않으므로 두 번째부터는 새 판례만 받는다.
//
// 실행 (OC 는 .env.local 의 LAW_GO_KR_OC 에서만 읽는다):
//   npm run precs -- income-tax            소득세법 묶음(법·시행령·시행규칙)
//   npm run precs -- income-tax --max 50   시험 삼아 판례 50건만 상세 조회
//   npm run precs -- all                   9개 세목 전부
//   npm run precs -- income-tax --reindex  API 를 부르지 않고 저장된 참조조문으로 색인만 다시 만들기 (파서를 고친 뒤)
//   (Windows PowerShell 은 npm.cmd)

import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePrecRefs, mergeRefs } from "./lib/precRefs.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "src", "data", "law-precs");
const BASE = "https://www.law.go.kr/DRF";

// src/lib/lawGoKr.ts 의 TAX_LAW_IDS 와 같은 이름 (메뉴 세목 id → 법령명)
const FAMILIES = {
  "corporate-tax": ["법인세법", "법인세법 시행령", "법인세법 시행규칙"],
  "income-tax": ["소득세법", "소득세법 시행령", "소득세법 시행규칙"],
  vat: ["부가가치세법", "부가가치세법 시행령", "부가가치세법 시행규칙"],
  "tax-incentive": ["조세특례제한법", "조세특례제한법 시행령", "조세특례제한법 시행규칙"],
  "inheritance-gift-tax": ["상속세 및 증여세법", "상속세 및 증여세법 시행령", "상속세 및 증여세법 시행규칙"],
  "comprehensive-real-estate-tax": ["종합부동산세법", "종합부동산세법 시행령", "종합부동산세법 시행규칙"],
  "local-tax": ["지방세법", "지방세법 시행령", "지방세법 시행규칙"],
  "national-tax-basic": ["국세기본법", "국세기본법 시행령", "국세기본법 시행규칙"],
  "international-tax": ["국제조세조정에 관한 법률", "국제조세조정에 관한 법률 시행령", "국제조세조정에 관한 법률 시행규칙"],
};

/**
 * 지금 조문 번호 체계가 시작된 날 (전문·전부개정). 이보다 앞선 판본을 인용한 판례는 번호가 같아도 다른 조문이라 색인에서 뺀다.
 * 세목을 새로 색인하기 전에 korean-law(국가법령정보센터 연혁법령)로 확인해 채운다. 없으면 이 세목은 실행하지 않는다.
 * 날짜는 공포일로 둔다. 판례 참조조문은 "(1998. 12. 28. 법률 제5581호로 전부 개정된 것)"처럼 공포일과 법령번호로 판본을 적기 때문이다.
 * (시행일로 두면 공포일~시행일 사이 날짜로 적힌 새 판본 인용이 옛 판본으로 잘못 빠진다.)
 * 근거: korean-law get_law_text(efYd)·get_law_history(regDt)로 국가법령정보센터 연혁법령을 조회한 결과.
 * - 소득세법: 1994. 12. 22. 법률 제4803호 전문개정(시행 1995. 1. 1.). 1994. 3. 24. 시행본 제45조=양도소득 필요경비, 1995. 1. 1. 시행본 제45조=결손금 공제.
 * - 소득세법 시행령: 1994. 12. 31. 대통령령 제14467호 전문개정 (판례 참조조문 "…전문 개정되기 전의 것" 표기).
 * - 소득세법 시행규칙: 1994. 5. 13. 시행본과 1996. 1. 1. 시행본의 제71조가 다름. 정확한 전문개정일은 확인하지 못해 1996. 1. 1.로 보수적으로 둠.
 * - 법인세법: 1998. 12. 28. 법률 제5581호 전부개정(시행 1999. 1. 1.). 시행령: 1998. 12. 31. 대통령령 제15970호 전부개정.
 *   시행규칙: 1999. 5. 24. 제86호 전부개정.
 * - 부가가치세법: 2013. 6. 7. 법률 제11873호 전부개정(시행 2013. 7. 1.). 시행령: 2013. 6. 28. 대통령령 제24638호 전부개정.
 *   시행규칙: 2013. 6. 28. 제355호 전부개정.
 * - 조세특례제한법: 1998. 12. 28. 법률 제5584호 전부개정(구 조세감면규제법, 시행 1999. 1. 1.). 시행령: 1998. 12. 31. 대통령령 제15976호 전부개정.
 *   시행규칙: 1999. 4. 26. 제76호 전부개정(1998. 11. 24. 시행본은 조세감면규제법시행규칙).
 * - 상속세 및 증여세법: 1996. 12. 30. 법률 제5193호 전부개정(구 상속세법, 시행 1997. 1. 1.). 시행령: 1996. 12. 31. 대통령령 제15193호 전부개정.
 *   시행규칙: 1997. 4. 19. 제629호 전부개정(1996. 3. 26. 시행본은 상속세법시행규칙).
 * - 종합부동산세법: 2005. 1. 5. 법률 제7328호 제정. 시행령: 2005. 5. 31. 대통령령 제18848호 제정. 시행규칙: 2005. 5. 31. 제441호 제정.
 * - 지방세법: 2010. 3. 31. 법률 제10221호 전부개정(시행 2011. 1. 1., 지방세기본법·지방세특례제한법으로 나뉨).
 *   시행령: 2010. 9. 20. 대통령령 제22395호 전부개정. 시행규칙: 2010. 12. 23. 행정안전부령 제177호 전부개정.
 * - 국제조세조정에 관한 법률: 2020. 12. 22. 법률 제17651호 전부개정(시행 2021. 1. 1.). 시행령: 2021. 2. 17. 대통령령 제31448호 전부개정.
 *   시행규칙: 2021. 3. 16. 제840호 전부개정.
 * - 국세기본법: 1974. 12. 21. 법률 제2679호 제정. 시행령: 1974. 12. 31. 대통령령 제7459호 제정. 시행규칙: 1975. 3. 6. 제1087호 제정.
 *   전부개정 이력은 찾지 못해 제정일로 둠(확실하지 않음: 연혁 전체 목록은 최근 100개만 조회됨). 개별 조문 이동은 조문참고자료로 처리.
 */
/** 현행 법령ID (src/lib/lawGoKr.ts TAX_LAW_IDS 와 같음): 법·시행령·시행규칙. 조문별 본조신설일을 읽는 데 쓴다. */
const LAW_IDS = {
  "corporate-tax": ["001563", "003608", "007229"],
  "income-tax": ["001565", "003956", "007507"],
  vat: ["001571", "003666", "007289"],
  "tax-incentive": ["001584", "004920", "008218"],
  "inheritance-gift-tax": ["001561", "003814", "007388"],
  "comprehensive-real-estate-tax": ["009873", "009968", "009967"],
  "local-tax": ["001649", "005077", "008334"],
  "national-tax-basic": ["001586", "002884", "006741"],
  "international-tax": ["000603", "002942", "006780"],
};

const CUTOFFS = {
  "corporate-tax": { law: "1998-12-28", decree: "1998-12-31", rule: "1999-05-24" },
  "income-tax": { law: "1994-12-22", decree: "1994-12-31", rule: "1996-01-01" },
  vat: { law: "2013-06-07", decree: "2013-06-28", rule: "2013-06-28" },
  "tax-incentive": { law: "1998-12-28", decree: "1998-12-31", rule: "1999-04-26" },
  "inheritance-gift-tax": { law: "1996-12-30", decree: "1996-12-31", rule: "1997-04-19" },
  "comprehensive-real-estate-tax": { law: "2005-01-05", decree: "2005-05-31", rule: "2005-05-31" },
  "local-tax": { law: "2010-03-31", decree: "2010-09-20", rule: "2010-12-23" },
  "national-tax-basic": { law: "1974-12-21", decree: "1974-12-31", rule: "1975-03-06" },
  "international-tax": { law: "2020-12-22", decree: "2021-02-17", rule: "2021-03-16" },
};

const SUPREME_COURT = "400201"; // 판례 목록 org: 대법원
const PER_PAGE = 100;
const CONCURRENCY = 3;

// ───────── 인자 ─────────
const args = process.argv.slice(2);
const maxIdx = args.indexOf("--max");
const MAX_DETAILS = maxIdx >= 0 ? Number(args[maxIdx + 1]) || 0 : Infinity;
const REINDEX = args.includes("--reindex");
const targets = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--max");
const menuIds = targets.includes("all") ? Object.keys(FAMILIES) : targets;
const noCutoff = menuIds.filter((id) => FAMILIES[id] && !CUTOFFS[id]);
if (noCutoff.length) {
  console.error(`조문 번호 체계 시작일(CUTOFFS)이 없는 세목: ${noCutoff.join(", ")}. 연혁법령으로 확인해 넣은 뒤 실행하세요.`);
  process.exit(1);
}
if (menuIds.length === 0 || menuIds.some((id) => !FAMILIES[id])) {
  console.error(`사용법: npm run precs -- <세목 id…|all> [--max N]\n세목 id: ${Object.keys(FAMILIES).join(", ")}`);
  process.exit(1);
}
const OC = process.env.LAW_GO_KR_OC?.trim();
if (!OC && !REINDEX) {
  console.error("LAW_GO_KR_OC 환경변수가 없습니다. .env.local 에 넣고 npm run precs 로 실행하세요.");
  process.exit(1);
}

// ───────── HTTP ─────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function drf(path, params) {
  const qs = new URLSearchParams({ OC, type: "JSON" });
  for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`${BASE}/${path}?${qs}`, { redirect: "manual", signal: AbortSignal.timeout(60_000) });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      try {
        return JSON.parse(text);
      } catch {
        // 인증 실패 등은 HTML 로 온다. 원문에 OC 가 섞일 수 있어 출력하지 않는다.
        throw new Error("응답이 JSON 이 아닙니다 (OC·API 신청 상태 확인)");
      }
    } catch (err) {
      last = err;
      await sleep(1000 * (attempt + 1));
    }
  }
  throw last;
}

const asArray = (v) => (v == null || v === "" ? [] : Array.isArray(v) ? v : [v]);

/** 태그·엔티티를 걷어 낸 글자 (src/lib/lawGoKr.ts lawText 와 같은 규칙의 간단판) */
function plain(v) {
  if (Array.isArray(v)) return v.map(plain).join("\n");
  return String(v ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

const ymd = (v) => {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : String(v ?? "");
};

/** 판례 목록 전체 (JO=참조법령명). 첫 쪽의 totalCnt 로 쪽 수를 정한다. */
async function listIds(jo) {
  const first = await drf("lawSearch.do", { target: "prec", JO: jo, org: SUPREME_COURT, display: PER_PAGE, page: 1, sort: "ddes" });
  const root = first.PrecSearch ?? {};
  const total = Number(root.totalCnt ?? 0) || 0;
  const ids = asArray(root.prec).map((p) => String(p["판례일련번호"]));
  const pages = Math.ceil(total / PER_PAGE);
  for (let page = 2; page <= pages; page++) {
    const json = await drf("lawSearch.do", { target: "prec", JO: jo, org: SUPREME_COURT, display: PER_PAGE, page, sort: "ddes" });
    ids.push(...asArray(json.PrecSearch?.prec).map((p) => String(p["판례일련번호"])));
    process.stdout.write(`\r  목록 ${jo}: ${ids.length}/${total}`);
  }
  process.stdout.write("\n");
  return { total, ids };
}

/** JO 가 걸러지지 않으면(대법원 판례 전체와 건수가 같으면) 색인이 의미 없으므로 멈춘다. */
async function supremeTotal() {
  const json = await drf("lawSearch.do", { target: "prec", org: SUPREME_COURT, display: 1, page: 1 });
  return Number(json.PrecSearch?.totalCnt ?? 0) || 0;
}

async function loadExisting(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

/** 판례 → 조문 색인 (원문 참조조문에서 매번 다시 만든다: 파서를 고치면 다시 부르지 않고 반영된다) */
/**
 * 현행 법령 본문에서 조문이 그 번호로 생긴 날과 옮겨진 내역을 읽는다.
 * - "[본조신설 2009. 12. 31.]" → since[a1] = 2009-12-31 (여럿이면 가장 늦은 날)
 * - "[제1조에서 이동 <2009. 12. 31.>]" (제2조에 붙은 표시) → since[a2] = 2009-12-31, moved[a1] = { to: a2, date }
 * 그날 전 판본을 인용한 판례는 옮겨 간 조문으로 붙이거나(moved), 같은 번호의 다른 조문이라 뺀다(since).
 */
async function fetchArticleHistory(lawId) {
  const json = await drf("lawService.do", { target: "law", ID: lawId });
  const units = asArray(json?.["법령"]?.["조문"]?.["조문단위"]);
  if (units.length === 0) throw new Error(`법령 ${lawId} 본문을 받지 못했습니다.`);
  const since = {};
  const moved = {};
  const samples = [];
  let moveWords = 0; // 날짜가 있는 대괄호 표시 중 "이동" 이 들어간 수
  const date = (y, m, d) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const later = (a, b) => (!a || b > a ? b : a);
  const addMove = (from, to, d) => {
    if (from === to) return;
    since[to] = later(since[to], d);
    if (!moved[from] || d > moved[from].date) moved[from] = { to, date: d };
    if (samples.length < 5) samples.push(`${from}→${to} ${d}`);
  };
  for (const u of units) {
    if (u["조문여부"] !== "조문") continue;
    const no = String(u["조문번호"] ?? "");
    const branch = String(u["조문가지번호"] ?? "").replace(/^0+/, "");
    const anchor = `a${no}${branch ? `-${branch}` : ""}`;
    // 태그 제거(plain)를 하면 "&lt;2009.12.31&gt;" 날짜가 태그로 보고 지워지므로 원문 그대로 엔티티만 푼다
    const text = JSON.stringify(u).replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const a = (n, b) => `a${n}${b ? `-${b}` : ""}`;
    const DATE = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/;
    // 대괄호 하나씩: "[본조신설 2009.12.31]", "[종전 제1조는 제2조로 이동 <2009.12.31>]",
    // "[제1조에서 이동, 종전 제2조는 제2조의2로 이동 <2009.12.31>]" (날짜가 끝에 하나만 있을 수 있음)
    for (const [seg] of text.matchAll(/\[[^\[\]]*\]/g)) {
      const dm = DATE.exec(seg);
      if (!dm) continue;
      const d = date(dm[1], dm[2], dm[3]);
      if (/본조신설/.test(seg)) since[anchor] = later(since[anchor], d);
      if (!/이동/.test(seg)) continue;
      moveWords++;
      for (const m of seg.matchAll(/(?<!종전\s*)제(\d+)조(?:의(\d+))?에서\s*이동/g)) addMove(a(m[1], m[2]), anchor, d);
      for (const m of seg.matchAll(/종전\s*제(\d+)조(?:의(\d+))?는\s*제(\d+)조(?:의(\d+))?로\s*이동/g)) addMove(a(m[1], m[2]), a(m[3], m[4]), d);
    }
  }
  // 이동 표시를 제대로 읽었는지 확인용
  console.log(`  ${lawId}: 이동 표시 ${moveWords}개, 읽은 이동 ${Object.keys(moved).length}건 ${samples.join(" | ")}`);
  return { since, moved };
}

function buildIndex(cases, names, cutoffs, history = {}) {
  const index = { law: {}, decree: {}, rule: {} };
  const levels = { law: names[0], decree: names[1], rule: names[2] };
  for (const [id, c] of Object.entries(cases)) {
    for (const r of mergeRefs(parsePrecRefs(c.refs, levels, { date: c.date, cutoffs, since: history.since, moved: history.moved }))) {
      (index[r.level][r.anchor] ??= []).push([id, r.details.join(" · "), r.current ? 0 : 1]);
    }
  }
  for (const lv of Object.values(index)) {
    for (const list of Object.values(lv)) list.sort((a, b) => (cases[b[0]].date > cases[a[0]].date ? 1 : -1));
  }
  return index;
}

async function save(file, data) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(data) + "\n", "utf8");
  await rename(tmp, file);
}

async function buildFamily(menuId) {
  const names = FAMILIES[menuId];
  const file = join(OUT_DIR, `${menuId}.json`);
  const prev = await loadExisting(file);
  const cases = prev?.cases ?? {}; // 이 법령 묶음을 인용한 판례
  const others = prev?.others ?? {}; // 받아 봤지만 이 묶음 인용이 없던 판례 (id → 참조조문)
  console.log(`\n[${menuId}] ${names[0]} — 기존 판례 ${Object.keys(cases).length}건`);
  const levels = { law: names[0], decree: names[1], rule: names[2] };

  if (REINDEX) {
    if (!prev) throw new Error(`${file} 이 없습니다.`);
    const data = { ...prev, cutoffs: CUTOFFS[menuId], index: buildIndex(cases, names, CUTOFFS[menuId], prev.history) };
    await save(file, data);
    const again = Object.entries(others).filter(([, r]) => parsePrecRefs(r, levels).length > 0).length;
    console.log(`  색인만 다시 만듦. 이제 연결되는 미수록 판례 ${again}건은 다음 실행(--reindex 없이)에서 받습니다.`);
    return;
  }

  const [lawId, decreeId, ruleId] = LAW_IDS[menuId];
  const hist = { law: await fetchArticleHistory(lawId), decree: await fetchArticleHistory(decreeId), rule: await fetchArticleHistory(ruleId) };
  const history = {
    since: { law: hist.law.since, decree: hist.decree.since, rule: hist.rule.since },
    moved: { law: hist.law.moved, decree: hist.decree.moved, rule: hist.rule.moved },
  };
  const n = (o) => Object.keys(o).length;
  console.log(
    `  조문 연혁: 신설·이동일 법 ${n(history.since.law)}조 · 시행령 ${n(history.since.decree)}조 · 시행규칙 ${n(history.since.rule)}조 / 옮겨진 조 법 ${n(history.moved.law)} · 시행령 ${n(history.moved.decree)} · 시행규칙 ${n(history.moved.rule)}`,
  );

  const allSupreme = await supremeTotal();
  const ids = new Set();
  const totals = {};
  for (const jo of names) {
    const { total, ids: got } = await listIds(jo);
    if (allSupreme && total >= allSupreme * 0.9) {
      throw new Error(`JO=${jo} 결과(${total}건)가 대법원 판례 전체(${allSupreme}건)와 비슷합니다. JO 가 걸러지지 않아 멈춥니다.`);
    }
    totals[jo] = total;
    got.forEach((id) => ids.add(id));
  }
  // 처음 보는 판례 + 예전엔 연결이 없었지만 파서를 고친 뒤 연결되는 판례
  const todo = [...ids]
    .filter((id) => !cases[id] && (!(id in others) || parsePrecRefs(others[id], levels).length > 0))
    .slice(0, MAX_DETAILS);
  console.log(`  목록 합계 ${ids.size}건, 새로 받을 판례 ${todo.length}건`);

  let done = 0;
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const id = todo[next++];
      try {
        const json = await drf("lawService.do", { target: "prec", ID: id });
        const d = json.PrecService;
        const refs = d ? plain(d["참조조문"]) : "";
        if (d && parsePrecRefs(refs, levels).length > 0) {
          delete others[id];
          cases[id] = {
            no: String(d["사건번호"] ?? ""),
            name: plain(d["사건명"]),
            date: ymd(d["선고일자"]),
            court: String(d["법원명"] ?? ""),
            holdings: plain(d["판시사항"]),
            refs,
          };
        } else {
          others[id] = refs;
        }
      } catch (err) {
        failed++;
        console.warn(`\n  판례 ${id} 실패: ${err instanceof Error ? err.message : err}`);
      }
      done++;
      process.stdout.write(`\r  상세 ${done}/${todo.length} (색인 ${Object.keys(cases).length}건)`);
      if (done % 100 === 0) await save(file, assemble());
    }
  };
  const assemble = () => ({
    version: 1,
    menuId,
    names: levels,
    builtAt: new Date().toISOString(),
    source: { api: "국가법령정보센터 Open API lawSearch target=prec, JO=참조법령명, org=400201(대법원)", listTotals: totals },
    cutoffs: CUTOFFS[menuId],
    history,
    index: buildIndex(cases, names, CUTOFFS[menuId], history),
    cases,
    others,
  });
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  process.stdout.write("\n");
  const data = assemble();
  await save(file, data);
  const count = (lv) => Object.values(data.index[lv]).reduce((n, l) => n + l.length, 0);
  console.log(
    `  저장: ${file}\n  판례 ${Object.keys(cases).length}건 · 조문 연결 법 ${Object.keys(data.index.law).length}조(${count("law")}) · 시행령 ${Object.keys(data.index.decree).length}조(${count("decree")}) · 시행규칙 ${Object.keys(data.index.rule).length}조(${count("rule")})${failed ? ` · 실패 ${failed}건(다시 실행하면 이어서 받음)` : ""}`,
  );
}

for (const id of menuIds) {
  await buildFamily(id);
}
