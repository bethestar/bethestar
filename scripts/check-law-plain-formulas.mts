// 상자(┌─┐) 없이 줄바꿈만으로 적힌 계산식 전수 점검.
// 사이트에 나오는 모든 법령의 모든 줄에서 "×" "+" "=" 같은 연산자 한 글자뿐인 줄을 찾아,
// 화면 규칙(lib/lawBox findPlainFormulas)으로 계산식 카드가 되는지 본다. 안 되는 곳은 화면에 세로로 흩어져 보인다.
// 선 문자 없이 "────" 만 있는 줄(분수 선)도 따로 센다.
//
// 실행: npm run formulas:check   (law.go.kr 에 닿는 PC에서, .env.local 의 LAW_GO_KR_OC 필요)
// 결과: data/law-plain-formulas.json  [{ name, jo, converted, parts?, lines }]  (OC 값은 넣지 않는다)
// 받은 법령 원문은 data/.law-cache/ 를 links:check 와 같이 쓴다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseLawDocument, TAX_LAW_IDS, withBodyFallback, type LawArticle, type LawDocument } from "../src/lib/lawGoKr.ts";
import { OTHER_LAW_DOCS } from "../src/lib/otherLawIds.ts";
import { findPlainFormulas } from "../src/lib/lawBox.ts";

const OC = process.env.LAW_GO_KR_OC?.trim();
if (!OC) {
  console.error("LAW_GO_KR_OC 가 없습니다 (.env.local).");
  process.exit(1);
}
const CACHE = "data/.law-cache";
mkdirSync(CACHE, { recursive: true });

async function drf(path: string, params: Record<string, string>): Promise<unknown> {
  const qs = new URLSearchParams({ OC: OC!, type: "JSON", ...params });
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`https://www.law.go.kr/DRF/${path}?${qs}`);
      return JSON.parse(await res.text());
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw new Error(`law.go.kr 호출 실패: ${last instanceof Error ? last.message : last}`);
}

async function getDoc(id: string): Promise<LawDocument | null> {
  const f = `${CACHE}/${id}.json`;
  let json: unknown;
  if (existsSync(f)) json = JSON.parse(readFileSync(f, "utf8"));
  else {
    json = await drf("lawService.do", { target: "law", ID: id });
    writeFileSync(f, JSON.stringify(json));
    await new Promise((r) => setTimeout(r, 300));
  }
  try {
    return await withBodyFallback(parseLawDocument(json, id), async (path, params) => {
      const key = `${CACHE}/${id}.fb.${path}.${Object.values(params).join("_").replace(/[^\w가-힣]/g, "")}.json`;
      if (existsSync(key)) return JSON.parse(readFileSync(key, "utf8"));
      const j = await drf(path, params);
      writeFileSync(key, JSON.stringify(j));
      return j;
    });
  } catch {
    return null;
  }
}

const ids = new Map<string, string>();
for (const fam of Object.values(TAX_LAW_IDS)) for (const d of Object.values(fam)) ids.set(d.id, d.name);
for (const list of Object.values(OTHER_LAW_DOCS)) for (const d of list) if (!ids.has(d.id)) ids.set(d.id, d.name);
console.log(`법령 ${ids.size}개`);

const OP_ONLY = /^[×xX÷+＋\-−－=＝]$/;
const RULE_ONLY = /^[─━_]{3,}$/;
const BOX = /^\s*[┌├└│┃┏┣┗]/;
const out: { name: string; jo: string; converted: boolean; parts?: unknown; lines: string[] }[] = [];
let rules = 0;
for (const [id, name] of ids) {
  const doc = await getDoc(id);
  if (!doc) {
    console.log(`실패 ${name}(${id})`);
    continue;
  }
  for (const a of doc.items.filter((i): i is LawArticle => i.kind === "article")) {
    for (const l of a.lines) {
      const lines = l.text.split("\n").filter((x) => !BOX.test(x));
      if (lines.some((x) => RULE_ONLY.test(x.trim()))) {
        rules++;
        out.push({ name, jo: a.label, converted: false, lines: l.text.split("\n") });
        continue;
      }
      if (!lines.some((x) => OP_ONLY.test(x.trim()))) continue;
      const found = findPlainFormulas(l.text.split("\n"));
      out.push({ name, jo: a.label, converted: found.length > 0, parts: found.map((f) => f.parts), lines: l.text.split("\n") });
    }
  }
}
mkdirSync("data", { recursive: true });
writeFileSync("data/law-plain-formulas.json", JSON.stringify(out, null, 1));
const ok = out.filter((o) => o.converted);
console.log(`연산자만 있는 줄이 든 조문 줄 ${out.length - rules}개 중 카드로 바뀜 ${ok.length}, 분수 선(─)만 있는 줄 ${rules}개`);
for (const o of out) console.log(`${o.converted ? "카드" : "그대로"}  ${o.name} ${o.jo}`);
