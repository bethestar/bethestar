// 사이트에 나오는 모든 법령(세법 9개 × 법·령·규칙 + 기타법)의 조문에서 선 문자 상자(┌─┐ │ └─┘)를 모두 뽑는다.
// 화면 변환(LawLineText: 표 → HTML 표, 계산식 → 카드)이 못 읽는 상자를 찾아 규칙을 보강하는 데 쓴다.
//
// 실행: npm run boxes   (law.go.kr 에 닿는 PC에서, .env.local 의 LAW_GO_KR_OC 필요)
// 결과: data/law-boxes.json  [{ lawId, name, jo, lines: string[] }]  (OC 값은 결과에 넣지 않는다)

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const OC = process.env.LAW_GO_KR_OC?.trim();
if (!OC) {
  console.error("LAW_GO_KR_OC 가 없습니다 (.env.local).");
  process.exit(1);
}

// 법령ID 목록: lawGoKr.ts(TAX_LAW_IDS) + otherLawIds.ts(OTHER_LAW_DOCS) 에서 { id: "...", name: "..." } 를 읽는다.
const laws = new Map();
for (const f of ["src/lib/lawGoKr.ts", "src/lib/otherLawIds.ts"]) {
  for (const m of readFileSync(f, "utf8").matchAll(/id: "(\d{6})", name: "([^"]+)"/g)) laws.set(m[1], m[2]);
}
console.log(`법령 ${laws.size}개`);

// lawGoKr.lawText 와 같은 정리. 선 문자 줄은 칸 맞춤 공백을 남긴다.
const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const BOX = /^\s*[┌├└│┃┏┣┗]/;
function clean(s) {
  return String(s)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[A-Za-z][^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") {
        const c = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(c) && c > 0 ? String.fromCodePoint(c) : m;
      }
      return ENT[e.toLowerCase()] ?? m;
    })
    .split("\n")
    .map((l) => (BOX.test(l) ? l.replace(/\t/g, " ").trim() : l.replace(/[ \t　]+/g, " ").trim()))
    .filter(Boolean);
}

function* strings(v) {
  if (typeof v === "string") yield v;
  else if (Array.isArray(v)) for (const x of v) yield* strings(x);
  else if (v && typeof v === "object") for (const x of Object.values(v)) yield* strings(x);
}

const out = [];
for (const [id, name] of laws) {
  const qs = new URLSearchParams({ OC, type: "JSON", target: "law", ID: id });
  let json;
  try {
    const res = await fetch(`https://www.law.go.kr/DRF/lawService.do?${qs}`);
    json = await res.json();
  } catch (e) {
    console.log(`실패 ${name}(${id}): ${e.message}`);
    continue;
  }
  const units = [json?.법령?.조문?.조문단위 ?? []].flat();
  let n = 0;
  for (const u of units) {
    const jo = `제${u.조문번호}조${u.조문가지번호 ? `의${u.조문가지번호}` : ""}`;
    // 한 조문 안 모든 글(항·호·목)을 순서대로 이어 상자 줄 덩어리를 찾는다.
    let block = null;
    for (const s of strings(u)) {
      for (const line of clean(s)) {
        if (BOX.test(line)) (block ??= []).push(line);
        else if (block) {
          out.push({ lawId: id, name, jo, lines: block });
          n++;
          block = null;
        }
      }
    }
    if (block) {
      out.push({ lawId: id, name, jo, lines: block });
      n++;
    }
  }
  console.log(`${name}: 조문 ${units.length}, 상자 ${n}`);
  await new Promise((r) => setTimeout(r, 300));
}

mkdirSync("data", { recursive: true });
writeFileSync("data/law-boxes.json", JSON.stringify(out, null, 1));
console.log(`상자 ${out.length}개 → data/law-boxes.json`);
