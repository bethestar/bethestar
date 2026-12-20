// 판례 "심급" 줄을 실제 API 로 만들어 본다 (화면과 같은 lib/caseChain).
// 최근 대법원 판례 N건(기본 60) + 지정한 판례에 대해: 전심 줄 수, 사이트 안 판례로 이어진 수, 찾은 상급심 수를 세고
// 이어진 판결마다 사건번호·선고일이 전심 줄 글자와 같은지 다시 견준다(불일치 0 이어야 한다).
// 실행: npm run casechain:check -- 60 619287     (law.go.kr 에 닿는 PC, .env.local 의 LAW_GO_KR_OC)
// 결과: data/case-chain-check.json
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { getCase, findCasesByNo } from "../src/lib/lawGoKr.ts";
import { buildCaseChain } from "../src/lib/caseChain.ts";
import { caseNoKeys } from "../src/lib/caseHistory.ts";

const [nArg, ...extra] = process.argv.slice(2);
const n = Number(nArg) || 60;
const dir = new URL("../src/data/law-precs/", import.meta.url);
const all = new Map<string, string>();
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const d = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { cases?: Record<string, { date: string }> };
  for (const [id, c] of Object.entries(d.cases ?? {})) all.set(id, c.date);
}
const ids = [...extra, ...[...all.keys()].sort((a, b) => all.get(b)!.localeCompare(all.get(a)!)).slice(0, n)];

const report = { cases: 0, failed: [] as string[], lowerRows: 0, lowerLinked: 0, lowerLinkedInSite: 0, upperRows: 0, upperFailed: 0, mismatch: [] as unknown[], chains: [] as unknown[] };
for (const id of ids) {
  try {
    const d = await getCase(id);
    if (!d) {
      report.failed.push(id);
      continue;
    }
    const chain = await buildCaseChain(d);
    report.cases++;
    if (chain.upperFailed) report.upperFailed++;
    const at = chain.rows.findIndex((r) => r.current);
    for (const [i, r] of chain.rows.entries()) {
      if (r.current) continue;
      if (i < at) {
        report.lowerRows++;
        if (r.target) {
          report.lowerLinked++;
          if (r.target.hasDetail) report.lowerLinkedInSite++;
          // 이어진 판례를 목록에서 다시 찾아 글자와 견준다
          const no = (r.text.match(/\d{2,4}[가-힣]{1,4}\d+/) ?? [""])[0];
          const hit = [...(await findCasesByNo(no, "body")), ...(await findCasesByNo(no, "no"))].find((c) => c.id === r.target!.id);
          const [y, m, dd] = (r.text.match(/((?:19|20)\d{2}) ?\. ?(\d{1,2}) ?\. ?(\d{1,2})/) ?? []).slice(1);
          const date = y ? `${y}-${m.padStart(2, "0")}-${dd.padStart(2, "0")}` : "";
          if (!hit || hit.date !== date || !caseNoKeys(hit.caseNo).includes(no)) report.mismatch.push({ id, row: r.text, target: r.target.id });
        }
      } else report.upperRows++;
    }
    report.chains.push({ id, no: d.caseNo, rows: chain.rows.map((r) => `${r.label}: ${r.text}${r.target ? ` → ${r.target.id}${r.target.hasDetail ? "" : "(바깥)"}` : ""}`) });
  } catch (e) {
    report.failed.push(`${id}: ${e instanceof Error ? e.message : e}`);
  }
}
writeFileSync(new URL("../data/case-chain-check.json", import.meta.url), JSON.stringify(report, null, 1));
console.log(
  `판례 ${report.cases}건 (실패 ${report.failed.length}) · 전심 줄 ${report.lowerRows} 중 판례로 이어짐 ${report.lowerLinked}(사이트 본문 ${report.lowerLinkedInSite}) · 상급심 줄 ${report.upperRows} · 상급심 조회 실패 ${report.upperFailed} · 불일치 ${report.mismatch.length}`,
);
