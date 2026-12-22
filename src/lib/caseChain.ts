import "server-only";
import { courtTier, findCasesByNo, getCase, type CaseDetail, type CaseSummary } from "./lawGoKr";
import { caseNoKeys, firstOrderLine, parseLowerRefs, sameJudgment, type JudgmentKey, type LowerRef } from "./caseHistory";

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
  /**
   * 한 줄 요지 (AI 요약이 아니라 원자료 글자 그대로):
   * 본문이 있는 판결은 판결문 주문의 첫 줄, 본문이 없는 국세법령정보시스템 출처는 목록의 제목(요지 문장).
   */
  note?: { kind: "주문" | "제목"; text: string };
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

/** 이어진 판결의 한 줄 요지. 본문을 못 받으면 없이 둔다. */
async function noteOf(c: CaseSummary | undefined): Promise<ChainRow["note"]> {
  if (!c) return undefined;
  if (!c.hasDetail) return c.name ? { kind: "제목", text: c.name } : undefined;
  try {
    const text = firstOrderLine((await getCase(c.id))?.body ?? "");
    return text ? { kind: "주문", text } : undefined;
  } catch {
    return undefined;
  }
}

function orderNote(body: string): ChainRow["note"] {
  const text = firstOrderLine(body);
  return text ? { kind: "주문", text } : undefined;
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
  // 후보 판결문은 한꺼번에 받는다 (속도)
  const details = await Promise.all(later.map((c) => getCase(c.id)));
  const out: { row: ChainRow; detail: CaseDetail }[] = [];
  later.forEach((c, i) => {
    const d = details[i];
    if (!d) return;
    const ref = parseLowerRefs(d.body).find((r) => sameJudgment(r, keyOf(me)));
    if (!ref) return;
    out.push({
      row: { label: upperLabel(ref.kind, c), text: `${d.court || c.court} ${dotted(d.date)} 선고 ${d.caseNo}`, target: c, date: d.date, note: orderNote(d.body) },
      detail: d,
    });
  });
  return out;
}

/** 전심: 내 판결문에 적힌 것 + (원심 판결문이 사이트에 있으면) 거기 적힌 제1심. */
async function findLowers(me: CaseDetail): Promise<ChainRow[]> {
  const seen = new Set<string>();
  const mark = (r: LowerRef) => {
    const k = r.date && r.caseNos?.length ? `${r.date}:${r.caseNos[0]}` : `${r.kind}:${r.text}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  };
  const rowsOf = async (refs: LowerRef[]) => {
    const targets = await Promise.all(refs.map(resolveLower));
    const notes = await Promise.all(targets.map(noteOf));
    return { targets, rows: refs.map((r, i): ChainRow => ({ label: r.label, text: r.text, target: targets[i], date: r.date, note: notes[i] })) };
  };

  const own = parseLowerRefs(me.body).filter(mark);
  const first = await rowsOf(own);
  const lowers = [...first.rows];

  // 대법원 판결문에는 보통 원심만 적혀 있다. 원심 판결문이 사이트에 있으면 거기 적힌 제1심까지 잇는다.
  const deeperRefs: LowerRef[] = [];
  await Promise.all(
    own.map(async (r, i) => {
      const t = first.targets[i];
      if (r.kind !== "original" || !t?.hasDetail) return;
      try {
        const d = await getCase(t.id);
        if (d) deeperRefs.push(...parseLowerRefs(d.body).filter((x) => x.kind === "first"));
      } catch {
        // 원심 본문을 못 받으면 내 판결문에 적힌 것까지만
      }
    }),
  );
  lowers.push(...(await rowsOf(deeperRefs.filter(mark))).rows);
  // 선고일을 모두 읽었으면 오래된 것부터. 하나라도 못 읽었으면 판결문에 적힌 차례 그대로.
  if (lowers.every((r) => r.date)) lowers.sort((a, b) => a.date!.localeCompare(b.date!));
  return lowers;
}

/** 상급심: 두 단계까지 (제1심 → 항소심 → 상고심). 조회가 실패하면 failed. */
async function findUpperRows(me: CaseDetail): Promise<{ rows: ChainRow[]; failed: boolean }> {
  const rows: ChainRow[] = [];
  try {
    const first = await findUppers(me);
    for (const u of first) rows.push(u.row);
    for (const more of await Promise.all(first.map((u) => findUppers(u.detail)))) {
      for (const next of more) if (!rows.some((r) => r.target?.id === next.row.target?.id)) rows.push(next.row);
    }
  } catch {
    return { rows, failed: true };
  }
  rows.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return { rows, failed: false };
}

function currentRow(me: CaseDetail): ChainRow {
  return { label: "이 판결", text: `${me.court} ${dotted(me.date)} 선고 ${me.caseNo}`.trim(), current: true, date: me.date, note: orderNote(me.body) };
}

/**
 * 조회 없이 바로 아는 줄: 내 판결문에 적힌 전심 글자 + 이 판결.
 * 링크·요지·상급심을 찾는 동안(처음 열 때 1초쯤) 같은 자리에 먼저 보여 본문이 밀리지 않게 한다.
 */
export function quickCaseChain(me: CaseDetail): ChainRow[] {
  const lowers = parseLowerRefs(me.body).map((r): ChainRow => ({ label: r.label, text: r.text, date: r.date }));
  if (lowers.every((r) => r.date)) lowers.sort((a, b) => a.date!.localeCompare(b.date!));
  return [...lowers, currentRow(me)];
}

/** 판례 한 건의 심급 줄: 전심(판결문 머리) → 이 판결 → 상급심(사이트에 수록된 것). 전심·상급심 조회는 동시에 한다. */
export async function buildCaseChain(me: CaseDetail): Promise<CaseChain> {
  const [lowers, uppers] = await Promise.all([findLowers(me), findUpperRows(me)]);
  const current = currentRow(me);
  return { rows: [...lowers, current, ...uppers.rows], upperFailed: uppers.failed };
}
