import "server-only";
import { courtTier, findCasesByNo, getCase, type CaseDetail, type CaseSummary } from "./lawGoKr";
import { caseNoKeys, parseLowerRefs, sameJudgment, type JudgmentKey, type LowerRef } from "./caseHistory";

/** 심급 줄의 한 줄. */
export interface ChainRow {
  label: string;
  /** 전심은 판결문에 적힌 글자 그대로, 상급심은 "법원 선고일 선고 사건번호". */
  text: string;
  /** 사이트에 수록된 판결이면 그 판례 (본문이 없는 출처는 hasDetail=false → 바깥 링크). */
  target?: Pick<CaseSummary, "id" | "hasDetail" | "publicUrl">;
  current?: boolean;
  /** 차례를 매기는 선고일 (YYYY-MM-DD). 못 읽은 전심 줄은 없다. */
  date?: string;
}

export interface CaseChain {
  rows: ChainRow[];
  /** 상급심 찾기가 실패했는지 (없는 것과 구별해 보인다). */
  upperFailed: boolean;
}

const MAX_UPPER_CANDIDATES = 5;

function keyOf(d: Pick<CaseDetail, "court" | "date" | "caseNo">): JudgmentKey {
  return { court: d.court, date: d.date, caseNo: d.caseNo };
}

/** 전심 줄이 가리키는 판결을 사이트 안 판례에서 찾는다. 사건번호·선고일·법원이 모두 맞는 것만. */
async function resolveLower(ref: LowerRef): Promise<CaseSummary | undefined> {
  if (!ref.date || !ref.court || !ref.caseNos?.length) return undefined;
  for (const by of ["body", "no"] as const) {
    let found: CaseSummary[];
    try {
      found = await findCasesByNo(ref.caseNos[0], by);
    } catch {
      return undefined; // 못 찾으면 글자만 보인다
    }
    const same = found.filter((c) => sameJudgment(ref, { court: c.court, date: c.date, caseNo: c.caseNo }));
    // 같은 판결이 두 출처로 실려 있으면 본문이 나오는 쪽으로
    const pick = same.find((c) => c.hasDetail) ?? same[0];
    if (pick) return pick;
  }
  return undefined;
}

function upperLabel(kind: LowerRef["kind"], c: Pick<CaseSummary, "court" | "caseNo">): string {
  if (kind === "remand") return "환송 후 판결";
  if (kind === "retrial") return "재심 판결";
  if (kind === "first") return courtTier(c) === "supreme" ? "상고심" : "항소심";
  if (kind === "original") return courtTier(c) === "supreme" ? "상고심" : "상급심";
  return "상급심";
}

function dotted(date: string): string {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : date;
}

/**
 * 이 판결 뒤의 판결: 본문검색에 내 사건번호를 넣어 나온 판결 가운데,
 * 그 판결문 머리의 전심 줄이 나(사건번호·선고일·법원)를 가리키는 것만 잇는다.
 */
async function findUppers(me: CaseDetail): Promise<{ row: ChainRow; detail: CaseDetail }[]> {
  const myNo = caseNoKeys(me.caseNo)[0];
  if (!myNo || !me.date) return [];
  const found = await findCasesByNo(myNo, "body");
  const later = found.filter((c) => c.id !== me.id && c.hasDetail && c.date > me.date).slice(0, MAX_UPPER_CANDIDATES);
  const out: { row: ChainRow; detail: CaseDetail }[] = [];
  for (const c of later) {
    const d = await getCase(c.id);
    if (!d) continue;
    const ref = parseLowerRefs(d.body).find((r) => sameJudgment(r, keyOf(me)));
    if (!ref) continue;
    out.push({
      row: { label: upperLabel(ref.kind, c), text: `${d.court || c.court} ${dotted(d.date)} 선고 ${d.caseNo}`, target: c, date: d.date },
      detail: d,
    });
  }
  return out;
}

/** 판례 한 건의 심급 줄: 전심(판결문 머리) → 이 판결 → 상급심(사이트에 수록된 것). */
export async function buildCaseChain(me: CaseDetail): Promise<CaseChain> {
  const seen = new Set<string>();
  const mark = (r: LowerRef) => {
    const k = r.date && r.caseNos?.length ? `${r.date}:${r.caseNos[0]}` : `${r.kind}:${r.text}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  };

  // 전심: 내 판결문에 적힌 것
  const lowers: ChainRow[] = [];
  const own = parseLowerRefs(me.body).filter(mark);
  const ownTargets = await Promise.all(own.map(resolveLower));
  own.forEach((r, i) => lowers.push({ label: r.label, text: r.text, target: ownTargets[i], date: r.date }));

  // 원심 판결문이 사이트에 있으면 거기 적힌 제1심까지 (대법원 판결문에는 보통 원심만 적혀 있다)
  for (let i = 0; i < own.length; i++) {
    const t = ownTargets[i];
    if (own[i].kind !== "original" || !t?.hasDetail) continue;
    try {
      const d = await getCase(t.id);
      const deeper = d ? parseLowerRefs(d.body).filter((r) => r.kind === "first" && mark(r)) : [];
      const targets = await Promise.all(deeper.map(resolveLower));
      deeper.forEach((r, j) => lowers.push({ label: r.label, text: r.text, target: targets[j], date: r.date }));
    } catch {
      // 원심 본문을 못 받으면 내 판결문에 적힌 것까지만
    }
  }
  // 선고일을 모두 읽었으면 오래된 것부터. 하나라도 못 읽었으면 판결문에 적힌 차례 그대로.
  if (lowers.every((r) => r.date)) lowers.sort((a, b) => a.date!.localeCompare(b.date!));

  // 상급심: 두 단계까지 (제1심 → 항소심 → 상고심)
  const uppers: ChainRow[] = [];
  let upperFailed = false;
  try {
    const first = await findUppers(me);
    for (const u of first) uppers.push(u.row);
    for (const u of first) {
      for (const next of await findUppers(u.detail)) {
        if (!uppers.some((r) => r.target?.id === next.row.target?.id)) uppers.push(next.row);
      }
    }
  } catch {
    upperFailed = true;
  }
  uppers.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

  const current: ChainRow = {
    label: "이 판결",
    text: `${me.court} ${dotted(me.date)} 선고 ${me.caseNo}`.trim(),
    current: true,
    date: me.date,
  };
  return { rows: [...lowers, current, ...uppers], upperFailed };
}
