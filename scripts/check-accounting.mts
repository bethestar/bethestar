// 회계 메뉴(/accounting) 원문 7개 전수 점검.
// - 고시 3개(행정규칙): lib/admRuleDoc 로 읽어 조문마다 "나눈 줄을 다시 합치면 원문과 글자가 같은지"(빠짐·중복 0),
//   항·호·목 번호가 차례대로인지, 너무 짧은 줄(잘못 나눈 흔적)이 있는지 센다.
// - 부령 4개(법령): lib/lawGoKr parseLawDocument 로 읽어 조문·별표 수, 본문 선 문자 상자(┌│└)가
//   lib/lawBox splitBoxTables 로 표·계산식이 되는지 센다.
// - 둘 다: 부칙 수, 별표·서식 파일 링크가 비었는지.
//
// 실행: npm run accounting:check   (law.go.kr 에 닿는 PC에서, .env.local 의 LAW_GO_KR_OC 필요)
// 결과: data/accounting-check.json (OC 값은 넣지 않는다)
import { writeFileSync } from "node:fs";
import { parseAdmRuleDocument } from "../src/lib/admRuleDoc.ts";
import { parseLawDocument, type LawArticle, type LawDocument } from "../src/lib/lawGoKr.ts";
import { splitBoxTables } from "../src/lib/lawBox.ts";
import { ACCOUNTING_DOCS } from "../src/lib/accountingDocs.ts";

const OC = process.env.LAW_GO_KR_OC?.trim();
if (!OC) {
  console.error("LAW_GO_KR_OC 가 없습니다 (.env.local).");
  process.exit(1);
}

async function drf(params: Record<string, string>): Promise<unknown> {
  const qs = new URLSearchParams({ OC: OC!, type: "JSON", ...params });
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`https://www.law.go.kr/DRF/lawService.do?${qs}`);
      return JSON.parse(await res.text());
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw new Error(`law.go.kr 호출 실패: ${last instanceof Error ? last.message : last}`);
}

const squash = (t: string) => t.replace(/\s+/g, "");
const BOX = /[┌┐└┘├┤┬┴┼─│]/;

type Report = Record<string, unknown>;
const reports: Report[] = [];
let problems = 0;

for (const d of ACCOUNTING_DOCS) {
  if (d.kind === "admrul") {
    const json = (await drf({ target: "admrul", LID: d.id })) as { AdmRulService?: { 조문내용?: unknown } };
    const raw: string[] = ([] as unknown[]).concat(json?.AdmRulService?.조문내용 ?? []).map(String);
    const doc = parseAdmRuleDocument(json, (s) => `https://www.law.go.kr/admRulInfoP.do?admRulSeq=${s}`);
    const arts = doc.items.filter((i): i is LawArticle => i.kind === "article");
    const heads = doc.items.length - arts.length;
    // 원문 글자 보존: 장 제목·조문 항목을 모두 합친 글자 = 화면 줄을 모두 합친 글자
    const rawAll = squash(raw.join(""));
    const shownAll = squash(
      doc.items.map((i) => (i.kind === "heading" ? i.text : i.lines.map((l) => l.text).join(""))).join(""),
    );
    const lost = rawAll === shownAll ? 0 : 1;
    const depth = [0, 0, 0, 0];
    const shortLines: string[] = [];
    const orderErr: string[] = [];
    const mokLeft: string[] = [];
    const hangLeft: string[] = [];
    const subLeft: string[] = [];
    const parenCut: string[] = [];
    const branchLeft: string[] = [];
    for (const a of arts) {
      let hang = 0;
      for (const [k, l] of a.lines.entries()) {
        depth[l.depth] = (depth[l.depth] ?? 0) + 1;
        if (k > 0 && squash(l.text).length < 4) shortLines.push(`${a.label} "${l.text}"`);
        // 목 기호 차례("가. … 나. ")가 목 줄로 안 나뉘고 한 줄 안에 남은 곳 (2026-12-20 공동주택 "지출결의서가. …나. " 사례)
        if (l.depth < 2 && /가\.\s.*나\.\s/.test(l.text)) mokLeft.push(`${a.label} "${l.text.slice(0, 30)}…"`);
        // 목 아래 "1) … 2)"가 나뉘지 않고 한 줄에 남은 곳 (2026-12-20 외부감사규정 제3조④2호나목 사례). "(1)"은 제외
        if (l.depth < 3 && /(^|[^\d(（])1\).*[^\d(（]2\)/.test(l.text)) subLeft.push(`${a.label} "${l.text.slice(0, 30)}…"`);
        // 괄호 안에서 잘린 줄: 여는 괄호가 닫는 괄호보다 많은 채 끝난 줄 (2026-12-20 외부감사규정 제23조① "…말한" / "다. 이하 같다)" 사례)
        const opens = (l.text.match(/[(（]/g) ?? []).length;
        const closes = (l.text.replace(/^\d+\)/, "").match(/[)）]/g) ?? []).length;
        if (opens > closes) parenCut.push(`${a.label} "${l.text.slice(-30)}"`);
        // 호 가지번호("2의2.")가 줄 가운데 남은 곳
        if (/.[^\d제]\d+의\d+\.\s/.test(l.text)) branchLeft.push(`${a.label} "${l.text.slice(0, 30)}…"`);
        // 항 기호가 줄 가운데 남은 곳
        if (/.[①-⑳]/.test(l.text.replace(/^[①-⑳]/, ""))) hangLeft.push(`${a.label} "${l.text.slice(0, 30)}…"`);
        if (l.loc?.hang && l.loc.hang !== hang && l.loc.hang !== hang + 1) orderErr.push(`${a.label} 항 ${hang}→${l.loc.hang}`);
        if (l.loc?.hang) hang = l.loc.hang;
      }
    }
    const boxLines = arts.flatMap((a) => a.lines.filter((l) => BOX.test(l.text)).map(() => a.label));
    const emptyLinks = doc.appendices.filter((x) => !x.pdfUrl && !x.fileUrl).map((x) => x.label);
    const addLines = (doc.addenda ?? []).reduce((n, x) => n + x.lines.length, 0);
    const p = lost + shortLines.length + orderErr.length + emptyLinks.length + mokLeft.length + hangLeft.length + subLeft.length + parenCut.length + branchLeft.length;
    problems += p;
    reports.push({
      slug: d.slug,
      name: doc.name,
      kind: "고시",
      항목: raw.length,
      장: heads,
      조문: arts.length,
      줄: { 항_또는_머리: depth[0], 호: depth[1], 목: depth[2], 목아래: depth[3] },
      원문글자일치: lost === 0,
      짧은줄: shortLines,
      항차례오류: orderErr,
      목남은줄: mokLeft,
      항기호남은줄: hangLeft,
      숫자괄호남은줄: subLeft,
      괄호안잘림: parenCut,
      호가지번호남은줄: branchLeft,
      본문선문자줄: boxLines.length,
      부칙: doc.addenda?.length ?? 0,
      부칙줄: addLines,
      별표서식: doc.appendices.length,
      링크없는별표: emptyLinks,
      첨부파일: doc.attachments.length,
    });
    console.log(
      `${doc.name}: 장 ${heads}·조문 ${arts.length}·줄(항 ${depth[0]}/호 ${depth[1]}/목 ${depth[2]}/목 아래 ${depth[3]})·원문 글자 ${lost ? "불일치" : "일치"}·짧은 줄 ${shortLines.length}·항 차례 오류 ${orderErr.length}·목 남은 줄 ${mokLeft.length}·항 기호 남은 줄 ${hangLeft.length}·1)·2) 남은 줄 ${subLeft.length}·괄호 안 잘림 ${parenCut.length}·호 가지번호 남은 줄 ${branchLeft.length}·부칙 ${doc.addenda?.length ?? 0}·별표 ${doc.appendices.length}(링크 없음 ${emptyLinks.length})·첨부 ${doc.attachments.length}`,
    );
  } else {
    const doc: LawDocument = parseLawDocument(await drf({ target: "law", ID: d.id }), d.id);
    const arts = doc.items.filter((i): i is LawArticle => i.kind === "article");
    let boxes = 0;
    let boxFail = 0;
    const failAt: string[] = [];
    for (const a of arts) {
      const text = a.lines.map((l) => l.text).join("\n");
      if (!BOX.test(text)) continue;
      for (const l of a.lines) {
        if (!BOX.test(l.text)) continue;
        const parts = splitBoxTables(l.text, l.figs);
        const tables = parts.filter((x) => typeof x !== "string");
        boxes += tables.length;
        // 표·계산식으로 바뀌지 않고 남은 선 문자
        const leftover = parts.filter((x) => typeof x === "string" && BOX.test(x)).length;
        if (leftover) {
          boxFail += leftover;
          failAt.push(a.label);
        }
      }
    }
    const emptyLinks = doc.appendices.filter((x) => !x.pdfUrl && !x.fileUrl).map((x) => x.label);
    problems += boxFail + emptyLinks.length;
    reports.push({
      slug: d.slug,
      name: doc.name,
      kind: "부령",
      조문: arts.length,
      본문상자: boxes,
      선문자남은곳: failAt,
      부칙: doc.addenda?.length ?? 0,
      별표서식: doc.appendices.length,
      링크없는별표: emptyLinks,
    });
    console.log(
      `${doc.name}: 조문 ${arts.length}·본문 상자 ${boxes}(선 문자 남음 ${boxFail})·부칙 ${doc.addenda?.length ?? 0}·별표·서식 ${doc.appendices.length}(링크 없음 ${emptyLinks.length})`,
    );
  }
}

writeFileSync("data/accounting-check.json", JSON.stringify(reports, null, 2) + "\n");
console.log(`\n문제 ${problems}건 → data/accounting-check.json`);
process.exit(problems ? 1 : 0);
