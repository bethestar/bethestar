// 회계 메뉴(/accounting) 원문 7개 전수 점검.
// - 고시 3개(행정규칙): lib/admRuleDoc 로 읽어 조문마다 "나눈 줄을 다시 합치면 원문과 글자가 같은지"(빠짐·중복 0),
//   항·호·목 번호가 차례대로인지, 너무 짧은 줄(잘못 나눈 흔적)이 있는지 센다.
// - 부령 4개(법령): lib/lawGoKr parseLawDocument 로 읽어 조문·별표 수, 본문 선 문자 상자(┌│└)가
//   lib/lawBox splitBoxTables 로 표·계산식이 되는지 센다.
// - 둘 다: 부칙 수, 별표·서식 파일 링크가 비었는지.
// - 링크: 화면(/accounting/[docId])과 같은 규칙(lawRefs + lawRefResolve, 상위 법령은 accountingDocs.parent)으로 조문 인용 링크를 찾고,
//   가리키는 법령에 그 조문이 실제로 있는지(누르면 열리는지) 센다. 부령은 "장관이 정하는" 위임 행정규칙(lsDelegated) 연결 수도 센다.
//
// 실행: npm run accounting:check   (law.go.kr 에 닿는 PC에서, .env.local 의 LAW_GO_KR_OC 필요)
// 결과: data/accounting-check.json (OC 값은 넣지 않는다)
import { writeFileSync } from "node:fs";
import { parseAdmRuleDocument } from "../src/lib/admRuleDoc.ts";
import { parseLawDocument, type LawArticle, type LawDocument } from "../src/lib/lawGoKr.ts";
import { splitBoxTables } from "../src/lib/lawBox.ts";
import { ACCOUNTING_DOCS, type AccountingDoc } from "../src/lib/accountingDocs.ts";
import { findArticleRefs, type RefLevel } from "../src/lib/lawRefs.ts";
import { resolveRef, type RefDocInfo } from "../src/lib/lawRefResolve.ts";
import { displayLineText } from "../src/lib/lawDelegation.ts";
import { LAW_REF_SKIP } from "../src/data/lawRefSkip.ts";

const OC = process.env.LAW_GO_KR_OC?.trim();
if (!OC) {
  console.error("LAW_GO_KR_OC 가 없습니다 (.env.local).");
  process.exit(1);
}

async function drf(params: Record<string, string>, path = "lawService.do"): Promise<unknown> {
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

const squash = (t: string) => t.replace(/\s+/g, "");
const BOX = /[┌┐└┘├┤┬┴┼─│]/;

type Report = Record<string, unknown>;
const reports: Report[] = [];
let problems = 0;
const parsed: { d: AccountingDoc; doc: LawDocument }[] = [];

for (const d of ACCOUNTING_DOCS) {
  if (d.kind === "admrul") {
    const json = (await drf({ target: "admrul", LID: d.id })) as { AdmRulService?: { 조문내용?: unknown } };
    const raw: string[] = ([] as unknown[]).concat(json?.AdmRulService?.조문내용 ?? []).map(String);
    const doc = parseAdmRuleDocument(json, (s) => `https://www.law.go.kr/admRulInfoP.do?admRulSeq=${s}`);
    parsed.push({ d, doc });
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
    parsed.push({ d, doc });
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

// ── 링크 점검 ──
const NORM = (t: string) => t.replace(/\s+/g, "");
const SKIP = { names: new Set(LAW_REF_SKIP.names), missing: new Set(LAW_REF_SKIP.missing) };
const lawCache = new Map<string, Promise<LawDocument | null>>();
const lawDoc = (id: string) => {
  if (!lawCache.has(id)) lawCache.set(id, drf({ target: "law", ID: id }).then((j) => parseLawDocument(j, id)).catch(() => null));
  return lawCache.get(id)!;
};
const idCache = new Map<string, Promise<string | null>>();
// /api/law-article 과 같이: 현행 법령 검색에서 이름이 정확히 같은 것
const idByName = (name: string) => {
  const n = NORM(name);
  if (!idCache.has(n))
    idCache.set(
      n,
      (async () => {
        const json = (await drf({ target: "law", query: name, display: "100" }, "lawSearch.do")) as { LawSearch?: { law?: unknown } };
        const raw = json?.LawSearch?.law;
        const list = (Array.isArray(raw) ? raw : raw ? [raw] : []) as Record<string, unknown>[];
        const hit = list.find((l) => NORM(String(l["법령명한글"] ?? "")) === n && String(l["현행연혁코드"] ?? "현행") === "현행");
        return hit ? String(hit["법령ID"] ?? "") || null : null;
      })(),
    );
  return idCache.get(n)!;
};
for (const { d, doc } of parsed) {
  const arts = doc.items.filter((i): i is LawArticle => i.kind === "article");
  const family: Partial<Record<RefLevel, RefDocInfo>> = d.parent ? { law: d.parent.law, ...(d.parent.decree ? { decree: d.parent.decree } : {}) } : {};
  const ctx = { level: (d.parent ? "rule" : "law") as RefLevel, self: { id: doc.id, name: doc.name }, anchors: new Set(arts.map((a) => a.anchor)), family };
  // 링크 정확도: 링크 글자가 가리키는 법령(바로 앞 「법령명」, "법"·"영"은 문서 정의 조문의 상위 법령, 수식어가 없으면 이 문서)과
  // 조·항·호 번호를 링크 글자에서 따로 읽어, 실제로 열리는 대상(법령 이름·조문 번호, 항·호가 그 조문에 있는지)과 대조한다.
  const n = { 같은문서: 0, 상위법: 0, 다른법령: 0, 일치: 0, 불일치: 0, 안열림: 0 };
  const broken: string[] = [];
  const mismatch: string[] = [];
  for (const a of arts) {
    for (const [i, l] of a.lines.entries()) {
      const t = displayLineText(l, i);
      let lastExpect = "";
      let lastEnd = -1;
      for (const r of findArticleRefs(t, ctx.level)) {
        const res = resolveRef(r, ctx, SKIP);
        const linkText = t.slice(r.start, r.end);
        const pre = t.slice(0, r.start);
        // 기대 법령 (링크 규칙과 따로 글자만 보고 정한다)
        let expect = "";
        const named = pre.match(/「([^「」]+)」\s*(?:\([^()]*\))?\s*$/);
        if (named) expect = named[1];
        else if (/같은\s?법\s*시행령\s*$/.test(pre)) expect = lastExpect ? `${lastExpect.replace(/\s*시행(령|규칙)$/, "")} 시행령` : "";
        else if (/같은\s?(법|영)\s*$/.test(pre)) expect = lastExpect;
        else if (/(?:^|[^가-힣])법\s*$/.test(pre)) expect = d.parent?.law.name ?? "?";
        else if (/(?:^|[^가-힣])영\s*$/.test(pre)) expect = d.parent?.decree?.name ?? "?";
        else if (lastEnd >= 0 && /^(?:\s|,|ㆍ|·|및|또는|부터|까지|와|과|이나|제\d+항|제\d+호(?:의\d+)?|[가-하]목|본문|단서|전단|후단)*$/.test(t.slice(lastEnd, r.start))) expect = lastExpect;
        else expect = doc.name;
        lastExpect = expect;
        lastEnd = r.end;
        if (!res) continue;
        const at = `${a.label} "${linkText}"`;
        const self = res.docId === doc.id;
        if (self) n.같은문서++;
        else if (res.docId) n.상위법++;
        else n.다른법령++;
        const id = self ? doc.id : (res.docId ?? (res.name ? await idByName(res.name) : null));
        const target = self ? doc : id ? await lawDoc(id) : null;
        const art = target?.items.find((x): x is LawArticle => x.kind === "article" && x.anchor === res.anchor);
        if (!target || !art) {
          n.안열림++;
          broken.push(`${at} → ${target?.name ?? res.name ?? res.docId} ${res.anchor} 없음`);
          continue;
        }
        // 링크 글자의 번호
        const jm = linkText.match(/^제(\d+)조(?:의\s?(\d+))?/);
        const wantJo = jm ? `제${jm[1]}조${jm[2] ? `의${jm[2]}` : ""}` : "";
        const wantHangs = [...linkText.matchAll(/제(\d+)항/g)].map((m) => Number(m[1]));
        const rangeH = linkText.match(/제(\d+)항\s*부터\s*제(\d+)항/);
        if (rangeH) for (let k = Number(rangeH[1]) + 1; k < Number(rangeH[2]); k++) wantHangs.push(k);
        const wantHos = [...linkText.matchAll(/제(\d+)호(?:의(\d+))?/g)].map((m) => (m[2] ? `${m[1]}-${m[2]}` : m[1]));
        const problems2: string[] = [];
        if (expect && expect !== "?" && NORM(expect) !== NORM(target.name)) problems2.push(`법령 ${expect}≠${target.name}`);
        if (expect === "?") problems2.push("상위 법령 모름");
        if (wantJo && art.label.replace(/\s+/g, "") !== wantJo) problems2.push(`조문 ${wantJo}≠${art.label}`);
        const gotHangs = res.hangs ?? (res.hang !== undefined ? [res.hang] : []);
        const hasHang = (h: number) => art.lines.some((x) => x.loc?.hang === h);
        // 화면이 보여 주는 항: 링크가 항을 짚었으면 그 항들이 조문에 있어야 한다 (항 없는 조문은 조 전체를 보여 줌)
        for (const h of gotHangs) if (art.lines.some((x) => x.loc?.hang !== undefined) && !hasHang(h)) problems2.push(`제${h}항 없음`);
        // 글자에 있는 항이 링크에서 빠졌는지 (예: "제2항 및 제3항"인데 제2항만)
        const missH = wantHangs.filter((h) => !gotHangs.includes(h));
        if (missH.length && gotHangs.length) problems2.push(`글자 제${missH.join("·")}항이 링크에 없음`);
        const gotHos = res.hos ?? (res.ho ? [res.ho] : []);
        for (const h of gotHos) if (!art.lines.some((x) => x.loc?.ho === h)) problems2.push(`제${h}호 없음`);
        const missHo = wantHos.filter((h) => !gotHos.includes(h));
        if (missHo.length && gotHos.length) problems2.push(`글자 제${missHo.join("·")}호가 링크에 없음`);
        if (problems2.length) {
          n.불일치++;
          mismatch.push(`${at} → ${target.name} ${art.label}: ${problems2.join(", ")}`);
        } else n.일치++;
      }
    }
  }
  // 산식 이미지·선 문자 상자: formulas:check·boxes:check 와 같은 화면 규칙(lawBox splitBoxTables)으로 회계 8개도 센다
  const fig: Record<string, number> = { 상자: 0, 카드: 0, 이미지: 0, "이미지(글자 없음)": 0, "이미지 밖 연산자 줄": 0, "남은 선 문자 줄": 0 };
  for (const a of arts) {
    for (const l of a.lines) {
      const all = l.text.split("\n");
      const segs = splitBoxTables(l.text, l.figs);
      for (const fg of l.figs ?? []) {
        const end = all.length - fg.tail;
        const inner = all.slice(end - fg.size, end);
        const seg = segs.find((x) => (x.kind === "image" && x.seq === fg.seq) || (x.kind === "formula" && x.lines.join("\n") === inner.join("\n")));
        fig[seg?.kind === "image" ? (inner.length ? "이미지" : "이미지(글자 없음)") : seg?.kind === "formula" ? "카드" : "상자"]++;
      }
      for (const x of segs) {
        if (x.kind !== "text") continue;
        if (x.text.split("\n").some((y) => /^[×xX÷+＋\-−－=＝]$/.test(y.trim()))) fig["이미지 밖 연산자 줄"]++;
        if (BOX.test(x.text)) fig["남은 선 문자 줄"]++;
      }
    }
  }
  problems += fig["남은 선 문자 줄"];
  let adm = 0;
  let admMiss = 0;
  if (d.kind === "law") {
    const { parseDelegatedAdmRules } = await import("../src/lib/lawGoKr.ts");
    const rows = parseDelegatedAdmRules(await drf({ target: "lsDelegated", ID: d.id }));
    const keys = new Set(rows.map((r) => `${r.jo}|${r.linkText}`));
    for (const k of keys) {
      const [, text] = k.split("|");
      if (arts.some((a) => a.lines.some((l) => l.text.includes(text)))) adm++;
      else admMiss++;
    }
  }
  problems += broken.length + mismatch.length + admMiss;
  const rep = reports.find((r) => r.slug === d.slug);
  if (rep) Object.assign(rep, { 링크: { ...n, 안열림목록: broken, 불일치목록: mismatch, 위임행정규칙: adm, 위임문구못찾음: admMiss }, 산식이미지: fig });
  console.log(`${doc.name} 링크: 같은 문서 ${n.같은문서}·상위법(법·영) ${n.상위법}·다른 법령 ${n.다른법령} → 일치 ${n.일치}·불일치 ${n.불일치}·안 열림 ${n.안열림}${d.kind === "law" ? `·위임 행정규칙 ${adm}(문구 못 찾음 ${admMiss})` : ""}`);
  console.log(`   산식 이미지 ${Object.entries(fig).map(([k, v]) => `${k} ${v}`).join("·")}`);
  for (const b of [...broken, ...mismatch]) console.log("   ", b);
}

writeFileSync("data/accounting-check.json", JSON.stringify(reports, null, 2) + "\n");
console.log(`\n문제 ${problems}건 → data/accounting-check.json`);
process.exit(problems ? 1 : 0);
