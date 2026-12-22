// 판례 본문 머리의 전심 줄(【원심판결】·【제1심판결】·【환송판결】 …)을 읽는다.
// 법제처 판례 API 에는 전심용 칸이 따로 없고 판례내용 첫머리 글에만 있다
// (2026-12-20 실자료: "【원심판결】 대구고법 2025. 1. 10. 선고 2023누12751 판결").
// 사건번호는 법원마다 따로 매기므로 사건번호만으로는 같은 판결인지 알 수 없다.
// 그래서 다른 판결과 이을 때는 사건번호 + 선고일(+ 법원명)이 모두 맞는지 본다 (sameJudgment).

export type LowerKind = "first" | "original" | "remand" | "preRemand" | "retrial";

export interface LowerRef {
  kind: LowerKind;
  /** 화면에 보일 이름: 제1심 · 원심 · 환송판결 · 환송 전 원심 · 재심대상판결 */
  label: string;
  /** 원문 글자 그대로 ("대구고법 2025. 1. 10. 선고 2023누12751 판결") */
  text: string;
  /** 아래 셋은 글에서 한 판결로 또렷이 읽힌 때만 채운다. 못 읽으면 글자만 보인다. */
  court?: string;
  date?: string; // YYYY-MM-DD
  caseNos?: string[];
}

const LABELS: [RegExp, LowerKind, string][] = [
  [/^환송전원심(판결|결정)$/, "preRemand", "환송 전 원심"],
  [/^(제?\d차)?환송(판결|결정)$/, "remand", "환송판결"],
  [/^재심대상(판결|결정)$/, "retrial", "재심대상판결"],
  [/^제?1심(판결|결정)$/, "first", "제1심"],
  [/^(원심|원)(판결|결정|심판|판례|명령)$/, "original", "원심"],
  [/^원심$/, "original", "원심"],
];

const CASE_NO = "(?:19|20)?\\d{2}[가-힣]{1,4} ?\\d{1,7}";
const NO_TAIL = "(?: ?\\((?:본소|반소|병합|분리|참가)\\))?";
// 2026-12-20 운영 화면 300건 점검에서 나온 꼴을 모두 받는다:
// "서울고등법원 1987.6.22 선고, 86구1472 판결" · "… 89구696 판결." · "서울고법 2004. 6. 10. 선고 2003누9369, 9376 판결"(뒤 번호 줄여 씀)
// · "… 90나28943(본소),28950(반소) 판결" · "부산고법 2014. 5. 15. 선고 (창원)2013누10048 판결"
// 노트북 전체 점검(6,396건)에서 더 나온 꼴: "… 선고 2003누 1951 판결"(번호 안 빈칸) · "… 선고; 67구213 판결"
// · "서울고법 1964. 4. 8. 선고 63구271"(끝에 판결 없음) · "광주고법 전주부 2007. 9. 14. 선고 2007누134 판결"
const ONE = new RegExp(
  "^(?<court>[가-힣]+(?:\\([가-힣]+\\))?(?: ?[가-힣]+(?:지원|부))?) ?" +
    "(?<y>(?:19|20)\\d{2}) ?\\. ?(?<m>\\d{1,2}) ?\\. ?(?<d>\\d{1,2}) ?\\.? ?(?:선고|자|고지) ?[,;]? ?" +
    "(?:\\([가-힣]+\\) ?)?" +
    `(?<nos>${CASE_NO}${NO_TAIL}(?: ?, ?(?:${CASE_NO}|\\d{1,7})${NO_TAIL})*)` +
    " ?(?:전원합의체 ?)?(?:판결|결정|명령)? ?\\.?$",
);

/** "2003누9369, 9376" → ["2003누9369", "2003누9376"] (뒤 번호는 앞 번호의 연도·부호를 잇는다) */
function expandNos(nos: string): string[] {
  const parts = nos.split(",").map((x) => x.replace(/\([^)]*\)/g, "").replace(/\s+/g, ""));
  const prefix = parts[0].match(/^\d{2,4}[가-힣]{1,4}/)?.[0] ?? "";
  return parts.map((x) => (/^\d+$/.test(x) ? prefix + x : x));
}

/** 판례내용에서 전심 줄을 차례대로. 같은 줄이 두 번 나오면 한 번만. */
export function parseLowerRefs(body: string): LowerRef[] {
  const out: LowerRef[] = [];
  // 머리글은 본문 앞쪽에만 있다. 이유 안의 인용문(【 】)을 줍지 않게 【주 문】 앞까지만 본다.
  const end = body.search(/【\s*주\s*문\s*】/);
  const head = end >= 0 ? body.slice(0, end) : body.slice(0, 3000);
  const re = /【([^【】]{1,20})】([^【]*)/g;
  for (let m = re.exec(head); m; m = re.exec(head)) {
    const key = m[1].replace(/\s+/g, "");
    const hit = LABELS.find(([r]) => r.test(key));
    if (!hit) continue;
    const text = m[2].replace(/\s+/g, " ").trim();
    if (!text) continue;
    const ref: LowerRef = { kind: hit[1], label: hit[2], text };
    const one = ONE.exec(text);
    if (one?.groups) {
      ref.court = one.groups.court.replace(/\s+/g, "");
      ref.date = `${one.groups.y}-${one.groups.m.padStart(2, "0")}-${one.groups.d.padStart(2, "0")}`;
      ref.caseNos = expandNos(one.groups.nos);
    }
    if (!out.some((o) => o.kind === ref.kind && o.text === ref.text)) out.push(ref);
  }
  return out;
}

/** "대구고등법원-2023-누-12751" · "2023누12751, 2023누12752(병합)" → ["2023누12751", …] */
export function caseNoKeys(caseNo: string): string[] {
  const flat = caseNo.replace(/[-\s]/g, "");
  return flat.match(new RegExp(CASE_NO, "g")) ?? [];
}

const COURT_LONG: [RegExp, string][] = [
  [/고법/, "고등법원"],
  [/지법/, "지방법원"],
  [/행법/, "행정법원"],
  [/가법/, "가정법원"],
  [/회법/, "회생법원"],
];

/** 법원 이름을 견줄 수 있게: 줄임말을 풀고 괄호·지원을 뗀다. "대구고법" → "대구고등법원", "부산고등법원(울산)" → "부산고등법원" */
export function courtKey(court: string): string {
  let s = court.replace(/\s+/g, "").replace(/\([^)]*\)/g, "");
  for (const [r, long] of COURT_LONG) s = s.replace(r, long);
  // "수원지방법원성남지원" → 본원 이름까지만 (국세청 출처는 "성남지원"처럼 지원 이름만 적기도 해서 지원은 견주지 않는다)
  const m = s.match(/^(.*?법원)/);
  return m ? m[1] : s;
}

export interface JudgmentKey {
  court: string;
  date: string; // YYYY-MM-DD
  caseNo: string;
}

/**
 * 전심 줄이 가리키는 판결이 이 판결인지. 사건번호와 선고일이 모두 같아야 하고,
 * 양쪽 법원 이름이 "…법원" 꼴로 읽히면 그것도 같아야 한다.
 */
export function sameJudgment(ref: LowerRef, j: JudgmentKey): boolean {
  if (!ref.date || !ref.caseNos?.length || !ref.court) return false;
  if (ref.date !== j.date) return false;
  const keys = caseNoKeys(j.caseNo);
  if (!ref.caseNos.some((n) => keys.includes(n))) return false;
  const a = courtKey(ref.court);
  const b = courtKey(j.court);
  if (a.endsWith("법원") && b.endsWith("법원") && a !== b) return false;
  return true;
}

/**
 * 판결문 【주 문】 의 첫 줄을 그대로 ("상고를 모두 기각한다. 상고비용 중 …" → 첫 문장이 든 줄).
 * 심급 줄 아래 한 줄 요지로 쓴다. 줄이지도 고치지도 않고, 못 찾으면 빈 글자.
 */
export function firstOrderLine(body: string): string {
  const m = body.match(/【\s*주\s*문\s*】([^【]*)/);
  if (!m) return "";
  return m[1].split("\n").map((l) => l.trim()).find(Boolean) ?? "";
}
