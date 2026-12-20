// 법령 본문 조문 인용 링크 전수 점검.
// 사이트에 나오는 모든 법령(세법 9개 × 법·령·규칙 + 기타법 + 회계 메뉴 고시·부령)의 모든 줄에서 화면과 같은 규칙(lawRefs + lawRefResolve)으로
// 링크를 찾고, 누르면 실제로 조문이 펼쳐지는지(/api/law-article 과 같은 조건) 확인한다.
//
// 실행: npm run links:check   (law.go.kr 에 닿는 PC에서, .env.local 의 LAW_GO_KR_OC 필요)
// 결과: data/law-links-report.json (문제 링크 목록, OC 값은 넣지 않는다), 화면에 요약
// 받은 법령 원문은 data/.law-cache/ 에 두고 다시 쓴다 (지우면 새로 받음, 깃에는 안 올림).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseLawDocument, TAX_LAW_IDS, withBodyFallback, type LawArticle, type LawDocument } from "../src/lib/lawGoKr.ts";
import { OTHER_LAW_DOCS } from "../src/lib/otherLawIds.ts";
import { findArticleRefs, type RefLevel } from "../src/lib/lawRefs.ts";
import { resolveRef, type RefDocInfo } from "../src/lib/lawRefResolve.ts";
import { displayLineText, pickArticleParts } from "../src/lib/lawDelegation.ts";
import { otherLawCategories } from "../src/lib/menuData.ts";
import { ACCOUNTING_DOCS } from "../src/lib/accountingDocs.ts";
import { parseAdmRuleDocument } from "../src/lib/admRuleDoc.ts";

const OC = process.env.LAW_GO_KR_OC?.trim();
if (!OC) {
  console.error("LAW_GO_KR_OC 가 없습니다 (.env.local).");
  process.exit(1);
}
const CACHE = "data/.law-cache";
mkdirSync(CACHE, { recursive: true });
const NORM = (s: string) => s.replace(/\s+/g, "");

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

const docCache = new Map<string, Promise<LawDocument | null>>();
function getDoc(id: string): Promise<LawDocument | null> {
  if (!docCache.has(id)) {
    docCache.set(
      id,
      (async () => {
        const f = `${CACHE}/${id.replace(":", "-")}.json`;
        let json: unknown;
        // 회계 메뉴 고시는 "admrul:<행정규칙ID>" 로 받는다 (admrul API)
        const adm = id.startsWith("admrul:") ? id.slice(7) : "";
        if (existsSync(f)) json = JSON.parse(readFileSync(f, "utf8"));
        else {
          json = adm ? await drf("lawService.do", { target: "admrul", LID: adm }) : await drf("lawService.do", { target: "law", ID: id });
          writeFileSync(f, JSON.stringify(json));
        }
        if (adm) return parseAdmRuleDocument(json, (s) => s);
        try {
          const doc = parseLawDocument(json, id);
          // lawGoKr.loadLawDocument 와 같이: 현행본에 조문이 없으면 본문이 있는 마지막 판으로.
          return await withBodyFallback(doc, async (path, params) => {
            const key = `${CACHE}/${id}.fb.${path}.${Object.values(params).join("_").replace(/[^\w가-힣]/g, "")}.json`;
            if (existsSync(key)) return JSON.parse(readFileSync(key, "utf8"));
            const j = await drf(path, params);
            writeFileSync(key, JSON.stringify(j));
            return j;
          });
        } catch {
          return null;
        }
      })(),
    );
  }
  return docCache.get(id)!;
}

// /api/law-article 과 같은 순서: 메뉴에 있는 법령 이름 → 현행 법령 검색에서 이름이 정확히 같은 것
const KNOWN = new Map<string, string>();
const docs: { id: string; name: string; level: RefLevel; family: Partial<Record<RefLevel, RefDocInfo>>; path: string }[] = [];
const TAB = { law: "law", decree: "enforcement-decree", rule: "enforcement-rules" } as const;
for (const [key, fam] of Object.entries(TAX_LAW_IDS)) {
  const family = Object.fromEntries(Object.entries(fam).map(([lv, d]) => [lv, { ...d, href: `/tax/${key}/${TAB[lv as RefLevel]}` }]));
  for (const [lv, d] of Object.entries(fam)) {
    KNOWN.set(NORM(d.name), d.id);
    docs.push({ id: d.id, name: d.name, level: lv as RefLevel, family, path: `/tax/${key}/${TAB[lv as RefLevel]}` });
  }
}
for (const cat of otherLawCategories) {
  for (const law of cat.laws) {
    const list = OTHER_LAW_DOCS[law.id] ?? [];
    const base = `/other-laws/${cat.id}/${law.id}`;
    const family = Object.fromEntries(list.map((d) => [d.key, { id: d.id, name: d.name, href: `${base}?tab=${d.key}` }]));
    for (const d of list) {
      if (!KNOWN.has(NORM(d.name))) KNOWN.set(NORM(d.name), d.id);
      if (!docs.some((x) => x.id === d.id)) docs.push({ id: d.id, name: d.name, level: d.key, family, path: `${base}?tab=${d.key}` });
    }
  }
}

// 회계 메뉴(/accounting/[docId]): 화면과 같이 상위 법령을 아는 문서는 단계 "rule" + 상위 법령 family
for (const a of ACCOUNTING_DOCS) {
  const family = a.parent ? { law: a.parent.law, ...(a.parent.decree ? { decree: a.parent.decree } : {}) } : {};
  docs.push({ id: a.kind === "admrul" ? `admrul:${a.id}` : a.id, name: a.name, level: a.parent ? "rule" : "law", family, path: `/accounting/${a.slug}` });
}

const nameCache = new Map<string, Promise<string | null>>();
function idByName(name: string): Promise<string | null> {
  const n = NORM(name);
  if (KNOWN.has(n)) return Promise.resolve(KNOWN.get(n)!);
  if (!nameCache.has(n)) {
    nameCache.set(
      n,
      (async () => {
        const json = (await drf("lawSearch.do", { target: "law", query: name.replace(/\s+/g, " ").trim(), display: "100" })) as Record<string, unknown>;
        const raw = (json?.LawSearch as Record<string, unknown> | undefined)?.law;
        const list = (Array.isArray(raw) ? raw : raw ? [raw] : []) as Record<string, unknown>[];
        const hit = list.find((l) => NORM(String(l["법령명한글"] ?? "")) === n && String(l["현행연혁코드"] ?? "현행") === "현행");
        return hit ? String(hit["법령ID"] ?? "") || null : null;
      })(),
    );
  }
  return nameCache.get(n)!;
}

type Problem = { reason: string; page: string; article: string; text: string; target: string };
const problems: Problem[] = [];
const counts: Record<string, number> = {};
const add = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);

console.log(`사이트 법령 ${docs.length}개`);
for (const [i, d] of docs.entries()) {
  const doc = await getDoc(d.id);
  if (!doc) {
    problems.push({ reason: "본문을 못 읽음", page: d.path, article: "", text: "", target: d.name });
    continue;
  }
  const arts = doc.items.filter((x): x is LawArticle => x.kind === "article");
  const ctx = { level: d.level, self: { id: doc.id, name: doc.name }, anchors: new Set(arts.map((a) => a.anchor)), family: d.family };
  for (const art of arts) {
    if (art.deleted) continue;
    for (const [li, line] of art.lines.entries()) {
      const text = displayLineText(line, li);
      for (const r of findArticleRefs(text, d.level)) {
        const ref = resolveRef(r, ctx);
        const quote = text.slice(Math.max(0, r.start - 15), r.end + 5);
        if (!ref) {
          add("링크 안 함 (같은 문서에 없는 조문 등)");
          continue;
        }
        add("링크");
        const p = (reason: string, target: string) => problems.push({ reason, page: d.path, article: art.label, text: quote, target });
        let id = ref.docId ?? "";
        if (!id && ref.name) {
          id = (await idByName(ref.name)) ?? "";
          if (!id) {
            p("법령명을 현행 법령에서 못 찾음", ref.name);
            continue;
          }
        }
        // 같은 문서 인용은 이미 읽은 본문으로 본다 (회계 고시는 admrul 이라 법령ID 로 다시 받을 수 없다)
        const target = id === doc.id ? doc : await getDoc(id);
        const ta = target?.items.find((x): x is LawArticle => x.kind === "article" && x.anchor === ref.anchor);
        const label = `${target?.name ?? ref.name ?? id} ${ref.anchor}`;
        if (!target) p("대상 법령 본문을 못 읽음", label);
        else if (!ta) p("대상 조문 없음", label);
        else if (ta.deleted) p("삭제된 조문 (상자에 '삭제된 조문' 표시)", label);
        else {
          // /api/law-article 과 같은 순서: 항이 있으면 그 항, 없으면 조 전체에서 호를 찾는다.
          const inHang = ref.hang !== undefined ? ta.lines.filter((l) => l.loc?.hang === ref.hang) : [];
          if (ref.hang !== undefined && !inHang.length && ta.lines.some((l) => l.loc?.hang !== undefined)) p("항 없음 (조 전체를 보여 줌)", `${label} 제${ref.hang}항`);
          const pool = inHang.length ? inHang : ta.lines;
          if (ref.ho && !pool.some((l) => l.loc?.ho === ref.ho)) p("호 없음 (항·조를 보여 줌)", `${label} 제${ref.ho}호`);
          // "제2항 및 제3항"처럼 묶은 항·호: 하나라도 조문에 없으면 표시 (/api/law-article 은 있는 것만 보여 준다)
          const hasHangs = ta.lines.some((l) => l.loc?.hang !== undefined);
          for (const h of ref.hangs ?? []) if (hasHangs && !ta.lines.some((l) => l.loc?.hang === h)) p("묶은 항 중 없는 항", `${label} 제${h}항`);
          for (const h of ref.hos ?? []) if (!pool.some((l) => l.loc?.ho === h)) p("묶은 호 중 없는 호", `${label} 제${h}호`);
          // 상자 아래 "인용한 … 부분은 현행 조문에 없어요" 안내: 화면(/api/law-article)과 같은 함수로 계산하고,
          // 원문 글자(줄 머리 ①·"3." 등)에 그 항·호가 있으면 오안내로 센다.
          const hangs = ref.hangs ?? (ref.hang !== undefined ? [ref.hang] : []);
          const hos = ref.hos ?? (ref.ho ? [ref.ho] : []);
          const { missing } = pickArticleParts(ta, { hangs, hos, mok: ref.mok });
          // 같은 문서 인용은 화면에서 안내하지 않는다 (상위법을 자기 문서로 읽는 경우가 있어서)
          if (missing && !ref.self) {
            p("안내: 인용한 항·호가 현행 조문에 없음", `${label} ${missing}`);
            const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
            const texts = ta.lines.map((l, k) => displayLineText(l, k));
            const hangText = (h: number) => texts.some((t) => t.trimStart().startsWith(CIRCLED[h - 1] ?? "\u0000"));
            const scope = (() => {
              const hs = hangs.filter(hangText);
              if (!hs.length) return texts;
              // 인용한 항 안의 줄만 (다음 동그라미 숫자 전까지)
              const out: string[] = [];
              let on = false;
              for (const t of texts) {
                const c = CIRCLED.indexOf(t.trimStart()[0]);
                if (c >= 0) on = hs.includes(c + 1);
                if (on) out.push(t);
              }
              return out;
            })();
            const hoText = (n: string) => {
              const [a, b] = n.split("-");
              return scope.some((t) => new RegExp(`^\\s*${a}${b ? `의${b}` : ""}\\.`).test(t));
            };
            const wrong = [...hangs.filter((h) => !ta.lines.some((l) => l.loc?.hang === h) && hangText(h)).map((h) => `제${h}항`),
              ...hos.filter((n) => missing.includes("호") && !ta.lines.some((l) => l.loc?.ho === n && (!hangs.length || hangs.includes(l.loc?.hang ?? -1))) && hoText(n)).map((n) => `제${n}호`)];
            if (wrong.length) p("오안내 의심 (원문 글자에 있는 항·호)", `${label} ${wrong.join("·")} (안내: ${missing})`);
          }
        }
      }
    }
  }
  console.log(`[${i + 1}/${docs.length}] ${d.name} (문제 누계 ${problems.length})`);
}

const byReason: Record<string, number> = {};
for (const p of problems) byReason[p.reason] = (byReason[p.reason] ?? 0) + 1;
// 열리지 않는 인용은 화면에서 링크하지 않게 목록을 만든다 (src/data/lawRefSkip.ts).
const skipNames = [...new Set(problems.filter((p) => p.reason === "법령명을 현행 법령에서 못 찾음").map((p) => NORM(p.target)))].sort();
const skipMissing = [
  ...new Set(
    problems
      .filter((p) => p.reason === "대상 조문 없음")
      .map((p) => {
        const i = p.target.lastIndexOf(" ");
        return `${NORM(p.target.slice(0, i))}|${p.target.slice(i + 1)}`;
      }),
  ),
].sort();
const list = (a: string[]) => (a.length ? `[\n${a.map((x) => `    ${JSON.stringify(x)},`).join("\n")}\n  ]` : "[]");
writeFileSync(
  "src/data/lawRefSkip.ts",
  `// 링크 점검(npm run links:check)에서 눌러도 열리지 않는 것으로 나온 인용. 이 목록에 있으면 링크를 걸지 않는다.
// - names: 현행 법령 검색에서 이름이 정확히 같은 법령이 없는 법령명 (폐지·이름 변경된 법 등), 공백 제거
// - missing: "법령명(공백 제거)|앵커" — 그 법령에 지금 없는 조문 (옛 조문 번호 인용, 인용 대상 법령을 잘못 짚은 경우 등)
// 이 파일은 scripts/check-law-links.mts 가 data/law-links-report.json 과 함께 다시 만든다. 손으로 고치지 않는다.
export const LAW_REF_SKIP = {
  names: ${list(skipNames)},
  missing: ${list(skipMissing)},
};
`,
);
writeFileSync("data/law-links-report.json", JSON.stringify({ checkedAt: new Date().toISOString(), counts, byReason, problems }, null, 1));
console.log("\n요약", counts, byReason);
for (const [reason] of Object.entries(byReason)) {
  console.log(`\n■ ${reason}`);
  for (const p of problems.filter((x) => x.reason === reason).slice(0, 15)) console.log(`  ${p.page} ${p.article}: …${p.text}… → ${p.target}`);
}
