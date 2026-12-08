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

const SUPREME_COURT = "400201"; // 판례 목록 org: 대법원
const PER_PAGE = 100;
const CONCURRENCY = 3;

// ───────── 인자 ─────────
const args = process.argv.slice(2);
const maxIdx = args.indexOf("--max");
const MAX_DETAILS = maxIdx >= 0 ? Number(args[maxIdx + 1]) || 0 : Infinity;
const targets = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--max");
const menuIds = targets.includes("all") ? Object.keys(FAMILIES) : targets;
if (menuIds.length === 0 || menuIds.some((id) => !FAMILIES[id])) {
  console.error(`사용법: npm run precs -- <세목 id…|all> [--max N]\n세목 id: ${Object.keys(FAMILIES).join(", ")}`);
  process.exit(1);
}
const OC = process.env.LAW_GO_KR_OC?.trim();
if (!OC) {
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
function buildIndex(cases, names) {
  const index = { law: {}, decree: {}, rule: {} };
  const levels = { law: names[0], decree: names[1], rule: names[2] };
  for (const [id, c] of Object.entries(cases)) {
    for (const r of mergeRefs(parsePrecRefs(c.refs, levels))) {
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
  const todo = [...ids].filter((id) => !cases[id] && !(id in others)).slice(0, MAX_DETAILS);
  console.log(`  목록 합계 ${ids.size}건, 새로 받을 판례 ${todo.length}건`);

  const levels = { law: names[0], decree: names[1], rule: names[2] };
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
    index: buildIndex(cases, names),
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
