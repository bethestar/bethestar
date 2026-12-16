// 법령 본문 산식 이미지 전수 점검.
// 법제처 원문의 산식은 이미지(flSeq)이고 API 는 이미지 속 글자를 줄마다 준다(lib/lawGoKr lawTextFigs).
// 화면 규칙(lib/lawBox splitBoxTables)으로 이미지 자리마다 무엇으로 보이는지 센다:
//   상자 = 선 문자 상자라 표·계산식 카드, 카드 = 한 문장 항목·연산자 식이라 카드, 이미지 = 법제처 원본 이미지.
// 이미지 자리 밖에 연산자 한 글자뿐인 줄이 남아 있으면(세로로 흩어져 보임) 따로 보여 준다.
//
// 실행: npm run formulas:check   (law.go.kr 에 닿는 PC에서, .env.local 의 LAW_GO_KR_OC 필요)
// 결과: data/law-plain-formulas.json  [{ name, jo, kind, seq?, lines }]  (OC 값은 넣지 않는다)
// 받은 법령 원문은 data/.law-cache/ 를 links:check 와 같이 쓴다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseLawDocument, TAX_LAW_IDS, withBodyFallback, type LawArticle, type LawDocument } from "../src/lib/lawGoKr.ts";
import { OTHER_LAW_DOCS } from "../src/lib/otherLawIds.ts";
import { splitBoxTables } from "../src/lib/lawBox.ts";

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
const out: { name: string; jo: string; kind: string; seq?: string; lines: string[] }[] = [];
const count: Record<string, number> = {};
for (const [id, name] of ids) {
  const doc = await getDoc(id);
  if (!doc) {
    console.log(`실패 ${name}(${id})`);
    continue;
  }
  for (const a of doc.items.filter((i): i is LawArticle => i.kind === "article")) {
    for (const l of a.lines) {
      const all = l.text.split("\n");
      const segs = splitBoxTables(l.text, l.figs);
      const figs = l.figs ?? [];
      for (const f of figs) {
        const end = all.length - f.tail;
        const inner = all.slice(end - f.size, end);
        const seg = segs.find((s) => (s.kind === "image" && s.seq === f.seq) || (s.kind === "formula" && s.lines.join("\n") === inner.join("\n")));
        const kind = seg?.kind === "image" ? (inner.length ? "이미지" : "이미지(글자 없음)") : seg?.kind === "formula" ? "카드" : "상자";
        count[kind] = (count[kind] ?? 0) + 1;
        if (kind !== "상자") out.push({ name, jo: a.label, kind, seq: f.seq, lines: inner });
      }
      for (const s of segs) {
        if (s.kind === "text" && s.text.split("\n").some((x) => OP_ONLY.test(x.trim()))) {
          count["이미지 밖 연산자 줄"] = (count["이미지 밖 연산자 줄"] ?? 0) + 1;
          out.push({ name, jo: a.label, kind: "이미지 밖 연산자 줄", lines: s.text.split("\n") });
        }
      }
    }
  }
}
mkdirSync("data", { recursive: true });
writeFileSync("data/law-plain-formulas.json", JSON.stringify(out, null, 1));
console.log("산식 이미지 자리", count);
for (const o of out) console.log(`${o.kind}  ${o.name} ${o.jo}${o.seq ? ` (flSeq ${o.seq})` : ""}`);
