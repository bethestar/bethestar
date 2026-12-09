// 기본통칙 번호가 개정 전 조문 번호일 수 있는 항목 골라내기
//
// 기본통칙 번호 "법조-시행령조…일련번호"는 통칙을 만들 때의 조문 번호다. 법이 조문을 옮기거나 전부개정해도
// 국세청이 통칙 번호를 바꾸지 않은 항목이 있다. 확인한 예:
// - 소득세법 통칙 1-0…3(외교관 등 신분에 의한 비거주자): 2009. 12. 31. 소득세법 제1조가 제2조로 옮겨져 현행 제1조는 "목적".
// - 법인세법 통칙 2-0…1(설립무효 등의 판결을 받은 법인의 납세의무, 2024. 3. 15. 개정): 2018. 12. 24. 법인세법 제2조(납세의무)가
//   제3조로 옮겨졌는데 통칙 번호는 2 그대로다. 같은 국세청 집행기준은 "3-0-1 법인세의 납세의무자"로 현행 번호를 쓴다.
// 그래서 날짜만으로는 판단할 수 없고, 다음 규칙으로 "번호가 현행 조문과 다를 수 있음"을 표시한다(연결을 빼는 쪽으로만 쓴다).
//
// 1) 조문 이동: 현행 법령의 조문참고자료에 "[종전 제n조는 제m조로 이동]"·"[제n조에서 이동]"이 있는 조
//    (src/data/law-precs/<세목>.json history.moved, scripts/build-law-precs.mjs 가 법제처 API로 읽은 것)에 붙은 통칙.
//    법 번호가 걸리면 법 연결을, 시행령 번호가 걸리면 시행령 연결을 표시한다.
// 2) 전부개정: 통칙을 만든 뒤 법이 전부개정된 경우(아래 FULL_REVISION). 전부개정 뒤 날짜의 "<개정·신설·번호개정 날짜>"가
//    있는 항목은 국세청이 전부개정 뒤에 고친 것으로 보고 현행 번호로 본다(국징 통칙 253개 중 223개에 "번호개정 2024.03.15").
//    전부개정 전 날짜뿐인 항목은 조 번호·제목이 전후로 같은 것(SAME_BEFORE_AFTER)만 그대로 둔다. 부가가치세법(2013 전부개정)·주세법(2020 전부개정) 통칙은 날짜 표시가 하나도 없지만 번호가 현행 조문과
//    맞아서(부가 3-0…1 납세의무자=현행 제3조 납세의무자, 주세 20-24…1 면세의 범위=현행 제20조 면세) 넣지 않았다.
// 3) 국세청이 "<조문번호이동 날짜>"·"<번호개정 날짜>"를 단 항목은 그날 번호를 현행 조문에 맞춘 것으로 보고, 그 뒤의 이동만 따진다.
//    ("<조문번호이동으로 삭제 날짜>"만 남은 항목은 다른 번호로 옮겨진 빈 항목이라 삭제로 본다: build-nts-rules.mjs isDeleted)
// 4) 예외: 같은 제목(공백·기호 무시하고 같음)의 국세청 집행기준이 통칙과 같은 법·시행령 번호를 쓰면 현행 번호로 본다.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/** 통칙을 만든 뒤 전부개정된 법: 법 공포일 (국가법령정보센터 연혁으로 확인) */
const FULL_REVISION = {
  // 국세징수법 2020. 12. 29. 법률 제17758호 전부개정 (2020. 1. 1. 시행본 목차와 현행 목차가 다름)
  "national-tax-collection": "2020-12-29",
  // 국제조세조정에 관한 법률 2020. 12. 22. 법률 제17651호 전부개정
  "international-tax": "2020-12-22",
};

const normTitle = (s) => s.replace(/[\s·ㆍ・.,()（）「」『』｢｣"'“”‘’\-–~]/g, "");

/** 항목에 적힌 "<개정·신설·제정·번호개정 날짜>" 들 (yyyy-mm-dd) */
function revisionDates(rule) {
  const text = rule.paragraphs.map((p) => (typeof p === "string" ? p : p.sub ?? "")).join(" ");
  return [...text.matchAll(/(?:개정|신설|제정|이동)\s*(\d{2,4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/g)].map((m) => {
    let y = Number(m[1]);
    if (y < 100) y += y > 50 ? 1900 : 2000;
    return `${y}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  });
}

/**
 * 개정 전후 목차를 비교해 현행 조문 번호가 맞는다고 확인한 항목 (국가법령정보센터 목차로 확인).
 * 전부개정 전 날짜뿐이지만 조 번호와 제목이 전후로 같은 것, 이동 전 법에는 없던 번호라 현행 번호일 수밖에 없는 것.
 * 국세징수법: 2020. 1. 1. 시행본(MST 213003)과 현행본 목차 비교.
 */
const SAME_BEFORE_AFTER = {
  // 조문 이동 전 법령에는 없던 번호 조합이라 현행 번호로 매긴 것 (국가법령정보센터 목차로 확인)
  "corporate-tax": {
    // 2018. 4. 1. 시행 시행령(MST 202174): 제2조 수익사업의 범위, 제3조 사업연도의 개시일 / 현행: 제3조 수익사업의 범위
    // 법도 이동 전 제3조 과세소득의 범위 → 현행 제4조. "4-3"(법4·영3)은 현행 번호로만 맞는다.
    "4-3…2": "현행 법 제4조 과세소득의 범위·시행령 제3조 수익사업의 범위",
    "4-3…6": "현행 법 제4조 과세소득의 범위·시행령 제3조 수익사업의 범위",
  },
  "income-tax": {
    // 2009. 5. 21. 시행본(MST 93521) 목차에 제2조의2가 없다 (제2조 납세의무의 범위, 제3조 과세소득의 범위).
    "2의2-0…1": "이동 전 법에 제2조의2가 없음 → 현행 제2조의2 납세의무의 범위",
    "2의2-0…2": "이동 전 법에 제2조의2가 없음 → 현행 제2조의2 납세의무의 범위",
  },
  "national-tax-collection": {
    "1-0…1": "제1조 목적 (전후 같음)",
    "1-0…2": "제1조 목적 (전후 같음)",
    "45-0…2": "제45조 부동산 등의 압류 절차 (전후 같음)",
    "45-0…3": "제45조 부동산 등의 압류 절차 (전후 같음)",
    "45-0…4": "제45조 부동산 등의 압류 절차 (전후 같음)",
  },
};

/** 조문 이동 기록 → 앵커별 가장 늦은 이동일 (옮겨 간 조와 옮겨 온 조 모두) */
function moveDates(moved) {
  const m = new Map();
  const put = (a, d) => {
    if (!m.has(a) || m.get(a) < d) m.set(a, d);
  };
  for (const [from, v] of Object.entries(moved ?? {})) {
    put(from, v.date);
    put(v.to, v.date);
  }
  return m;
}

/** "<조문번호이동 날짜>" (국세청이 통칙 번호를 현행 조문에 맞춘 날) */
function renumberDates(rule) {
  const text = rule.paragraphs.map((p) => (typeof p === "string" ? p : p.sub ?? "")).join(" ");
  return [...text.matchAll(/(?:조문\s*번호\s*이동|번호\s*개정)\s*(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/g)].map(
    (m) => `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`,
  );
}

/**
 * bsc 문서의 rule 에 lawStale / decreeStale (이유 문자열)을 단다.
 * @param {object} doc 기본통칙 문서 (kind "bsc")
 * @param {object|undefined} execDoc 같은 세목 집행기준 문서
 * @param {string} root 레포 루트
 */
export function markStaleLinks(doc, execDoc, root, report) {
  const precsFile = join(root, "src", "data", "law-precs", `${doc.id}.json`);
  const history = existsSync(precsFile) ? JSON.parse(readFileSync(precsFile, "utf8")).history : null;
  const lawMoveDate = moveDates(history?.moved?.law);
  const decMoveDate = moveDates(history?.moved?.decree);
  const full = FULL_REVISION[doc.id];
  const execByTitle = new Map();
  for (const e of execDoc?.items ?? []) if (e.kind === "rule") execByTitle.set(normTitle(e.title), e);

  let lawN = 0;
  let decN = 0;
  for (const r of doc.items) {
    if (r.kind !== "rule" || r.deleted) continue;
    const ex = execByTitle.get(normTitle(r.title));
    const sameAsExec = ex && ex.lawArticle === r.lawArticle && (ex.decreeArticle ?? "0") === (r.decreeArticle ?? "0");
    if (sameAsExec) continue;
    let lawWhy = null;
    let decWhy = null;
    if (full && !revisionDates(r).some((d) => d >= full) && !SAME_BEFORE_AFTER[doc.id]?.[r.no]) {
      lawWhy = `법이 ${full.replaceAll("-", ". ")}. 전부개정되기 전에 만든 번호`;
      if (r.decreeAnchor) decWhy = lawWhy;
    }
    // 국세청이 "<조문번호이동 날짜>"를 단 항목은 그날 번호를 현행 조문에 맞춘 것이다
    const renumbered = renumberDates(r);
    const after = (d) => renumbered.some((x) => x >= d);
    const lawMove = lawMoveDate.get(r.lawAnchor);
    const decMove = r.decreeAnchor ? decMoveDate.get(r.decreeAnchor) : undefined;
    const confirmed = SAME_BEFORE_AFTER[doc.id]?.[r.no];
    if (!lawWhy && !confirmed && lawMove && !after(lawMove)) lawWhy = `법 제${r.lawArticle}조가 ${lawMove.replaceAll("-", ". ")}. 옮겨지거나 다른 조가 옮겨 옴`;
    if (!decWhy && !confirmed && decMove && !after(decMove)) decWhy = `시행령 제${r.decreeArticle}조가 ${decMove.replaceAll("-", ". ")}. 옮겨지거나 다른 조가 옮겨 옴`;
    if (lawWhy) {
      r.lawStale = lawWhy;
      lawN++;
    }
    if (decWhy) {
      r.decreeStale = decWhy;
      decN++;
    }
    if (lawWhy || decWhy) report.push(`    [번호 확인 필요] ${r.no} ${r.title}: ${[lawWhy, decWhy].filter(Boolean).join(" / ")}`);
  }
  report.push(`  ${doc.lawName} 통칙: 법 번호 확인 필요 ${lawN}개, 시행령 번호 확인 필요 ${decN}개`);
}
