// 판례 "심급" 줄을 켜 둔 사이트 화면에서 받아 점검한다 (화면과 같은 경로: lib/caseChain → 법제처 API).
// lib/lawGoKr 의 unstable_cache 는 Next 밖에서 못 돌아(incrementalCache 없음) 스크립트가 직접 부르지 않고 화면을 받는다.
// 대상: 최근 대법원 판례 N건(기본 60, src/data/law-precs) + 지정한 판례.
// 세는 것: 심급 영역이 나온 화면 수, 줄 수, 사이트 안 링크 수와 그 링크가 글자가 가리키는 판결로 가는지
//   (링크한 화면의 "이 판결" 줄 사건번호·선고일 = 누른 줄의 사건번호·선고일), 바깥(법제처) 링크 수.
// 실행: 다른 창에서 `npx next dev -p 3100` 을 켠 뒤  npm run casechain:check -- 60 619287 608443
//       다른 주소는 CASE_CHAIN_BASE=https://… 로 준다.
// 결과: data/case-chain-check.json
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const BASE = (process.env.CASE_CHAIN_BASE ?? "http://localhost:3100").replace(/\/$/, "");
const [nArg, ...extra] = process.argv.slice(2);
const n = Number(nArg) || 60;
const dir = new URL("../src/data/law-precs/", import.meta.url);
const all = new Map<string, string>();
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const d = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { cases?: Record<string, { date: string }> };
  for (const [id, c] of Object.entries(d.cases ?? {})) all.set(id, c.date);
}
const ids = [...new Set([...extra, ...[...all.keys()].sort((a, b) => all.get(b)!.localeCompare(all.get(a)!)).slice(0, n)])];

interface Row {
  label: string;
  text: string;
  href?: string;
  note?: string;
}
const strip = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const pages = new Map<string, Promise<Row[] | null>>();
function rowsOf(id: string): Promise<Row[] | null> {
  let p = pages.get(id);
  if (!p) {
    p = (async () => {
      const res = await fetch(`${BASE}/search/case/${id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text(); // 스트리밍 끝까지
      // PC 용(펼친) 목록 하나만 읽는다. 폰용 접힌 목록은 같은 내용이다.
      // 조회를 기다리는 동안 먼저 나가는 상자(aria-busy)는 빼고, 다 채워진 상자를 읽는다.
      const secs = [...html.matchAll(/<section([^>]*aria-label="심급"[^>]*)>[\s\S]*?<ol[^>]*>([\s\S]*?)<\/ol>/g)].filter((m) => !/aria-busy/.test(m[1]));
      const sec = secs.length ? [secs[secs.length - 1][0], secs[secs.length - 1][2]] : null;
      if (!sec) return null;
      return [...sec[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
        const note = m[1].match(/<p[^>]*data-note="([^"]+)"[^>]*>([\s\S]*?)<\/p>/);
        const li = m[1].replace(/<p[^>]*data-note[\s\S]*?<\/p>/, "");
        const spans = li.match(/^<span[^>]*>([\s\S]*?)<\/span>([\s\S]*)$/);
        const href = li.match(/<a[^>]*href="([^"]+)"/)?.[1].replace(/&amp;/g, "&");
        return { label: strip(spans?.[1] ?? ""), text: strip(spans?.[2] ?? li).replace(/ ?↗$/, ""), href, note: note ? strip(note[2]) : undefined };
      });
    })();
    pages.set(id, p);
  }
  return p;
}

/** 줄 글자에서 선고일·사건번호 ("대구고법 2025. 1. 10. 선고 2023누12751 판결" → 2025-01-10, 2023누12751) */
function keyOf(text: string): { date: string; no: string } {
  const [y, m, d] = (text.match(/((?:19|20)\d{2}) ?\. ?(\d{1,2}) ?\. ?(\d{1,2})/) ?? []).slice(1);
  const no = (text.match(/선고[,;]? ?(?:\([가-힣]+\) ?)?(\d{2,4}[가-힣]{1,4} ?\d+)/)?.[1] ?? "").replace(/\s/g, "");
  return { date: y ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : "", no };
}

const report = { base: BASE, pages: 0, failed: [] as string[], withSection: 0, rows: 0, upperRows: 0, noLink: 0, inSite: 0, inSiteMatch: 0, outside: 0, notes: 0, mismatch: [] as unknown[], chains: [] as unknown[] };
for (const id of ids) {
  try {
    const rows = await rowsOf(id);
    report.pages++;
    if (!rows) continue;
    report.withSection++;
    const at = rows.findIndex((r) => r.label === "이 판결");
    for (const [i, r] of rows.entries()) {
      report.rows++;
      if (r.note) report.notes++;
      if (i === at) continue;
      if (i > at) report.upperRows++;
      if (!r.href) report.noLink++;
      else if (/^https?:/.test(r.href)) report.outside++;
      else {
        report.inSite++;
        const target = r.href.split("/").pop()!;
        const cur = (await rowsOf(target))?.find((x) => x.label === "이 판결");
        const a = keyOf(r.text);
        const b = keyOf(cur?.text ?? "");
        if (cur && a.date && a.date === b.date && a.no === b.no) report.inSiteMatch++;
        else report.mismatch.push({ id, row: r.text, href: r.href, target: cur?.text ?? "(심급 영역 없음)" });
      }
    }
    report.chains.push({ id, rows: rows.map((r) => `${r.label}: ${r.text}${r.href ? ` → ${r.href}` : ""}${r.note ? ` | ${r.note}` : ""}`) });
  } catch (e) {
    report.failed.push(`${id}: ${e instanceof Error ? e.message : e}`);
  }
}
writeFileSync(new URL("../data/case-chain-check.json", import.meta.url), JSON.stringify(report, null, 1));
console.log(
  `화면 ${report.pages}개 (실패 ${report.failed.length}) · 심급 영역 ${report.withSection} · 줄 ${report.rows} (상급심 ${report.upperRows})\n` +
    `사이트 안 링크 ${report.inSite} 중 대상 일치 ${report.inSiteMatch} · 불일치 ${report.mismatch.length} · 바깥 링크 ${report.outside} · 링크 없는 줄 ${report.noLink} · 한 줄 요지 ${report.notes}`,
);
