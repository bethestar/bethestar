#!/usr/bin/env node
// 국세청 사무처리규정(훈령) 원자료 받기 → data/nts/office/
//
// 출처: 국세청 국세법령정보시스템(taxlaw.nts.go.kr) 훈령 화면(/st/USESTG001M.do)과
//       훈령 본문 팝업(/st/USESTA011P.do)이 쓰는 조회 요청(POST /action.do)을 그대로 쓴다.
//   · 훈령 목록 ASISTF001MR01 { ntarClCd: "03"(훈령), ntstSjtClCd: "All" }
//   · 연혁(판) 목록 ASISTA011PR03 { ntarBscId, ntarClCd: "03" } → 화면과 같이 ntarEnfrCl "N" 중 공포일이 가장 늦은 판을 현행으로 본다
//   · 본문 ASISTA011PR02 { ntarBscId, ntarBrkdId } → 장·절·조 단위 행(ntarTextNm, ntarTextCntn)
//
// 실행 (국세청 사이트에 닿는 PC 에서): node scripts/fetch-nts-office-rules.mjs
// 결과: data/nts/office/list.json (훈령 전체 목록), data/nts/office/<ntarBscId>.json (규정별 본문)
// 변환: node scripts/build-nts-office-rules.mjs

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OFFICE_RULES, OFFICE_RULES_PENDING } from "./lib/officeRules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data", "nts", "office");
const NTS = "https://taxlaw.nts.go.kr";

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

/** 응답의 감사 필드(등록자·일시 등)와 빈 값은 버린다. */
function slim(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === "" || /Dtm$|Maag|^mateStatClCd$|^search|^page|Index$|^recordCount/.test(k)) continue;
    out[k] = v;
  }
  return out;
}

await mkdir(OUT, { recursive: true });

const listRes = await action("ASISTF001MR01", { ntarClCd: "03", ntstSjtClCd: "All", searchKeyword: "", pageIndex: 1, recordCountPerPage: 500 });
const list = (listRes.notcFeldDVOList ?? []).map(slim);
if (list.length !== listRes.recordCount) throw new Error(`훈령 목록 ${list.length}/${listRes.recordCount}건만 받음`);
await writeFile(join(OUT, "list.json"), JSON.stringify({ source: `${NTS}/st/USESTG001M.do`, fetchedAt: new Date().toISOString(), count: list.length, items: list }, null, 1));
console.log(`[훈령 목록] ${list.length}건`);

const log = [];
for (const rule of [...OFFICE_RULES, ...OFFICE_RULES_PENDING]) {
  const inList = list.find((r) => r.ntarBscId === rule.ntarBscId);
  if (!inList) throw new Error(`${rule.name}(${rule.ntarBscId}): 훈령 목록에 없음`);
  const hist = (await action("ASISTA011PR03", { ntarBscId: rule.ntarBscId, ntarClCd: "03" })).ntarHsryInqrCtlDVOList ?? [];
  if (!hist.length) throw new Error(`${rule.name}: 연혁 없음`);
  const now = hist.filter((h) => h.ntarEnfrCl === "N").sort((a, b) => Number(b.ntarPmgDt) - Number(a.ntarPmgDt))[0] ?? hist[0];
  const body = await action("ASISTA011PR02", { ntarBscId: rule.ntarBscId, ntarBrkdId: now.ntarBrkdId });
  const rows = (body.mndtAmstRuleDetailDVOList ?? []).map(slim);
  if (!rows.length) throw new Error(`${rule.name}: 본문 없음`);
  const doc = {
    source: `${NTS}/st/USESTG001M.do`,
    fetchedAt: new Date().toISOString(),
    ntarBscId: rule.ntarBscId,
    ntarNm: inList.ntarNm,
    category: inList.ntstSjtClNm,
    dept: inList.ntstJrsdDnoNm,
    current: slim(now),
    history: hist.map(slim),
    rows,
  };
  await writeFile(join(OUT, `${rule.ntarBscId}.json`), JSON.stringify(doc, null, 1));
  const line = `${inList.ntarNm} 제${now.ntarPmgNo ?? "?"}호 ${now.ntarPmgDt} 행 ${rows.length}`;
  log.push(line);
  console.log(`[사무처리규정] ${line}`);
}
await writeFile(join(OUT, "fetch-log.txt"), log.join("\n") + "\n");
console.log("완료");
