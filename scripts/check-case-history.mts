// 판례 "심급" 줄 점검: 대법원 판례 본문 머리의 전심 줄(【원심판결】 등)을 lib/caseHistory 가 읽는지 센다.
// - 대상: src/data/law-precs/*.json 에 실린 대법원 판례(9개 세법 조문별 판례 색인).
// - 세는 것: 전심 줄이 있는 판결 수, 법원·선고일·사건번호까지 읽은 줄 수, 못 읽어 글자만 보일 줄(원문과 함께),
//   머리글에 있는데 모르는 이름표(【…심…】·【…환송…】)가 있는지.
//
// 실행: npm run casehist:check                 전체, law.go.kr 에 닿는 PC에서 (.env.local 의 LAW_GO_KR_OC)
//       npm run casehist:check -- --site 300   운영 사이트 화면에서 300건을 선고일 차례로 고르게 뽑아 (OC 없이)
// 결과: data/case-history-check.json (OC 값은 넣지 않는다)
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parseLowerRefs } from "../src/lib/caseHistory.ts";

const args = process.argv.slice(2);
const siteAt = args.indexOf("--site");
const useSite = siteAt >= 0;
const sample = useSite ? Number(args[siteAt + 1]) || 300 : 0;
const OC = process.env.LAW_GO_KR_OC?.trim();
if (!useSite && !OC) {
  console.error("LAW_GO_KR_OC 가 없습니다 (.env.local). OC 없이 보려면 -- --site 300");
  process.exit(1);
}

const dir = new URL("../src/data/law-precs/", import.meta.url);
const cases = new Map<string, { no: string; date: string }>();
for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
  const d = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { cases?: Record<string, { no: string; date: string }> };
  for (const [id, c] of Object.entries(d.cases ?? {})) cases.set(id, { no: c.no, date: c.date });
}
let ids = [...cases.keys()].sort((a, b) => cases.get(a)!.date.localeCompare(cases.get(b)!.date) || Number(a) - Number(b));
if (sample && sample < ids.length) {
  const step = ids.length / sample;
  ids = Array.from({ length: sample }, (_, i) => ids[Math.floor(i * step)]);
}

const ENT: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function htmlText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e.toLowerCase()] ?? m),
    );
}

async function bodyOf(id: string): Promise<string | null> {
  for (let i = 0; i < 3; i++) {
    try {
      if (useSite) {
        const res = await fetch(`https://www.semuin.co.kr/search/case/${id}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const t = htmlText(await res.text());
        const at = t.indexOf("전문");
        return t.includes("【") ? t.slice(Math.max(0, at)) : null;
      }
      const qs = new URLSearchParams({ OC: OC!, type: "JSON", target: "prec", ID: id });
      const res = await fetch(`https://www.law.go.kr/DRF/lawService.do?${qs}`);
      const d = (JSON.parse(await res.text()) as { PrecService?: Record<string, unknown> }).PrecService;
      return d ? String(d["판례내용"] ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "") : null;
    } catch {
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return null;
}

const report = {
  mode: useSite ? `site sample ${ids.length}` : "api all",
  checked: 0,
  noBody: [] as string[],
  withRefs: 0,
  withoutRefs: [] as { id: string; no: string }[],
  refs: 0,
  refsRead: 0,
  byLabel: {} as Record<string, number>,
  unread: [] as { id: string; no: string; label: string; text: string }[],
  unknownLabels: [] as { id: string; no: string; label: string }[],
};

let next = 0;
async function worker() {
  while (next < ids.length) {
    const id = ids[next++];
    const c = cases.get(id)!;
    const body = await bodyOf(id);
    if (body === null) {
      report.noBody.push(id);
      continue;
    }
    report.checked++;
    const refs = parseLowerRefs(body);
    if (refs.length) report.withRefs++;
    else report.withoutRefs.push({ id, no: c.no });
    for (const r of refs) {
      report.refs++;
      report.byLabel[r.label] = (report.byLabel[r.label] ?? 0) + 1;
      if (r.date && r.court && r.caseNos?.length) report.refsRead++;
      else report.unread.push({ id, no: c.no, label: r.label, text: r.text.slice(0, 200) });
    }
    const end = body.search(/【\s*주\s*문\s*】/);
    const head = end >= 0 ? body.slice(0, end) : body.slice(0, 3000);
    for (const m of head.matchAll(/【([^【】]{1,20})】/g)) {
      const k = m[1].replace(/\s+/g, "");
      // 당사자 줄(원고·피고·피고인 …)이 아닌데 "…심…"·"환송"이 든 이름표를 읽지 못했으면 적는다
      if (/심|환송|원판결/.test(k) && !/원고|피고|청구인|신청인|항고인|상대방|위헌|재심대상판결/.test(k) && !parseLowerRefs(`【${k}】x`).length) {
        report.unknownLabels.push({ id, no: c.no, label: k });
      }
    }
    if (report.checked % 50 === 0) console.log(`… ${report.checked}/${ids.length}`);
  }
}
await Promise.all(Array.from({ length: 3 }, worker));

mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
writeFileSync(new URL("../data/case-history-check.json", import.meta.url), JSON.stringify(report, null, 1));
console.log(
  `점검 ${report.checked}건 (본문 못 받음 ${report.noBody.length}) · 전심 줄 있음 ${report.withRefs} · 없음 ${report.withoutRefs.length}\n` +
    `전심 줄 ${report.refs}개 중 법원·선고일·사건번호까지 읽음 ${report.refsRead} · 글자만 보임 ${report.unread.length} · 모르는 이름표 ${report.unknownLabels.length}\n` +
    `이름별: ${JSON.stringify(report.byLabel)}`,
);
