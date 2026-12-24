// 조문 연혁의 공포본 바로잡기 (순수 함수, 서버 전용 코드 없음: 점검 스크립트도 부른다).
//
// 법제처 "조문 개정 이력"(lsJoHstInf)은 시행이 미뤄진 조문에 옛 공포본만 주고 최근 공포본을 빠뜨린다
// (2026-12-24 확인: 조세특례제한법 제97조 2027.1.1. 시행분이 제19199호(2022.12.31.)로 오지만
//  본문에는 <개정 …, 2026.12.22>가 있고 그날 시행되는 공포본은 제22152호다).
// 그래서 본문 끝 개정 표시의 날짜를 직전 판과 견줘 새로 붙은 날짜를 찾고, 그 시행일의 공포본 목록에서 같은 날 공포된 것을 고른다.
import type { Amendment, HistoryEntry } from "./lawHistory";

/** 그 시행일에 시행되는 공포본 하나 (법령 검색 eflaw 결과) */
export interface Promulgation {
  mst: string;
  efYd: string;
  promulgatedAt: string; // YYYYMMDD
  no: string; // 앞 0 없이
  type: string; // 제개정구분명
}

type Lines = { lines: { text: string }[]; note?: string; deleted?: boolean; title?: string };

/** "<개정 2015. 8. 28., 2026.12.22>", "[본조신설 2026.12.22]" 안의 날짜. "[시행일: …]"은 빼고 읽는다 */
export function amendDates(a: Lines | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!a) return out;
  for (const t of [...a.lines.map((l) => l.text), a.note ?? ""]) {
    // "14. 삭제 <2026.12.22>"처럼 낱말이 괄호 밖에 있으면 날짜만 든 괄호로 온다
    for (const [mark] of t.matchAll(/<[^<>]*\d{4}\.[^<>]*>|\[[^[\]]*(?:개정|신설|삭제|이동)[^[\]]*\]/g)) {
      if (/시행일/.test(mark)) continue;
      for (const m of mark.matchAll(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/g)) out.add(m[1] + m[2].padStart(2, "0") + m[3].padStart(2, "0"));
    }
  }
  return out;
}

/** 견줄 글: 개정 표시와 띄어쓰기·표 선을 뺀 본문(판마다 표 테두리 폭과 줄바꿈이 다르다) */
export const plainText = (a: Lines | null | undefined) =>
  a
    ? `${a.title ?? ""}${a.lines.map((l) => l.text.replace(/<[^<>]*\d{4}\.[^<>]*>|\[[^[\]]*(?:개정|신설|삭제|이동|시행일)[^[\]]*\]/g, "")).join("")}`.replace(/[\s\u2500-\u257F]/g, "")
    : "";

/** 앵커(a97-3) → "제97조의3" */
export const joName = (anchor: string) => {
  const [no, br] = anchor.slice(1).split("-");
  return `제${no}조${br ? `의${br}` : ""}`;
};

/** 글에 나온 조 번호인지. "제6조부터 제8조까지"는 사이의 조도 본다 */
export function mentionsJo(text: string, anchor: string): boolean {
  const key = (no: string, br?: string) => Number(no) * 100 + Number(br ?? 0);
  const [no, br] = anchor.slice(1).split("-");
  const me = key(no, br);
  // 다른 법령의 조문("「소득세법」 제12조")은 이 법의 조가 아니다
  const own = text.replace(/「[^」]*」\s*제\d+조(?:의\d+)?/g, "");
  const part = "(?:제\\d+[항호](?:의\\d+)?|[가-힣]목|\\s)*";
  for (const m of own.matchAll(new RegExp(`제(\\d+)조(?:의(\\d+))?${part}부터\\s*제(\\d+)조(?:의(\\d+))?${part}까지`, "g"))) {
    if (key(m[1], m[2]) <= me && me <= key(m[3], m[4])) return true;
  }
  for (const m of own.matchAll(/제(\d+)조(?:의(\d+))?/g)) if (key(m[1], m[2]) === me) return true;
  return false;
}

/** 시행일 문구의 날짜: "2027년 1월 1일", "공포한 날", "공포 후 6개월이 경과한 날"(그다음 날부터) */
function effectDate(text: string, promulgatedAt: string): string | null {
  const m = text.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
  if (m) return m[1] + m[2].padStart(2, "0") + m[3].padStart(2, "0");
  if (/공포한 날/.test(text)) return promulgatedAt;
  const p = text.match(/공포 후 (\d+)(개월|년)이 경과한 날/);
  if (!p) return null;
  const [y, mo, d] = [promulgatedAt.slice(0, 4), promulgatedAt.slice(4, 6), promulgatedAt.slice(6)].map(Number);
  return new Date(Date.UTC(y, mo - 1 + Number(p[1]) * (p[2] === "년" ? 12 : 1), d + 1)).toISOString().slice(0, 10).replace(/-/g, "");
}

/**
 * 부칙 시행일 조항에서 이 조의 개정이 date 에 시행되는지.
 * listed 는 그 날짜로 따로 적힌 조, whole 은 공포본 전체가 그 날짜에 시행되고 이 조가 예외로 적히지 않은 경우,
 * part 는 이 조의 일부 항·호만 다른 날로 빠지고 나머지는 공포본 전체와 함께 그 날짜에 시행되는 경우
 * (소득세법 제89조: 제18578호 부칙 제1조제3호가 제1항제3호만 공포한 날로 정하고 제4호 가목·나목은 2022.1.1. 시행).
 */
export function effectOn(addendum: string[], promulgatedAt: string, anchor: string, date: string): "listed" | "whole" | "part" | null {
  const end = addendum.findIndex((l) => /^제2조/.test(l));
  const head = end > 0 ? addendum.slice(0, end) : addendum;
  if (!head.length) return null;
  const [main, ...rest] = head[0].split(/다만,?/);
  const clauses = [
    // "A의 개정규정은 …부터 시행하고, B의 개정규정은 …부터 시행한다"
    ...rest.join("").split(/시행하[고며],?/),
    // "1. 제57조의2 … 개정규정: 2026년 7월 1일"
    ...head.slice(1),
  ].filter((c) => c.trim());
  // "1. 다음 각 목의 개정규정: 2025년 1월 1일" 아래 "가. 제117조의2의 개정규정"은 호의 날짜를 따른다
  let ho = "";
  const dated = clauses.map((c) => {
    if (/^\d+(?:의\d+)?\./.test(c)) ho = /다음 각 목/.test(c) ? c : "";
    return ho && /^[가-힣]\./.test(c) && effectDate(c, promulgatedAt) === null ? `${c} ${ho}` : c;
  });
  const hits = dated.filter((c) => mentionsJo(c, anchor));
  // "법률 제9346호 …폐지법률의 시행일부터"처럼 날짜 없이 적힌 조는 이 시행일의 공포본 목록에 있으므로 그 날짜로 본다
  if (hits.some((c) => (effectDate(c, promulgatedAt) ?? (/시행일(?:부터|\s*$)/.test(c) ? date : null)) === date)) return "listed";
  if (effectDate(main, promulgatedAt) !== date) return null;
  if (!hits.length) return "whole";
  const some = new RegExp(`${joName(anchor)}(?:제\\d+항|제\\d+호|\\([^)]*(?:한정|부분))`);
  return hits.every((c) => some.test(c.replace(/\s/g, ""))) ? "part" : null;
}

/** 다른 법을 고치며 이 법을 함께 고친 부칙에서 이 법에 관한 줄들("○○법 일부를 다음과 같이 개정한다" 아래) */
export function otherLawPart(addendum: string[], lawNames: string[]): string[] {
  const same = (a: string) => lawNames.some((n) => n.replace(/\s/g, "") === a.replace(/\s/g, ""));
  const start = addendum.findIndex((l) => {
    // "제6조(다른 법률의 개정) ① 조세특례제한법 일부를 …"처럼 조 제목과 한 줄로 오기도 하고, "다음과 같이 한다"로 적힌 것도 있다
    const m = l.match(/^(?:제\d+조(?:의\d+)?\([^)]*\)\s*)?(?:<\d+>|[①-⑳㉑-㉟㊱-㊿]|\d+\.)?\s*(?:법률 제\d+호\s*)?(.+?)\s*일부를 다음과 같이 (?:개정)?한다/);
    return m !== null && same(m[1]);
  });
  if (start < 0) return [];
  const out: string[] = [];
  for (const l of addendum.slice(start + 1)) {
    if (/^(?:<\d+>|[①-⑳㉑-㉟㊱-㊿])/.test(l) || /^제\d+조(?:의\d+)?\(/.test(l)) break;
    out.push(l);
  }
  return out;
}

/** 부칙의 '"A"를 "B"로'를 직전 본문에 넣은 결과가 새 본문과 같은지(다른 개정이 섞이지 않았는지) */
export function onlySwaps(part: string[], before: string, after: string): boolean {
  let t = before;
  for (const m of part.join("\n").matchAll(/["“]([^"”]+)["”]\s*[을를]\s*(?:각각\s*)?["“]([^"”]+)["”]\s*(?:으로|로)/g)) {
    t = t.split(m[1].replace(/\s/g, "")).join(m[2].replace(/\s/g, ""));
  }
  return t !== before && t === after;
}

export interface FixInput {
  anchor: string;
  /** 법령 이름(지금과 옛 이름): 타법개정 부칙에서 이 법 부분을 찾는다 */
  lawNames: string[];
  date: string;
  /** 법제처 이력이 준 개정들. 이력에 없는 판이면 빈 배열 */
  given: Amendment[];
  /** 그 시행일의 공포본 전부 */
  proms: Promulgation[];
  /** 공포일-공포번호 → 부칙 줄 */
  addenda: Record<string, string[] | undefined>;
  now: Lines | null;
  before: Lines | null;
  /**
   * 이미 시행된 판. 개정 표시로도 부칙으로도 뒷받침되지 않으면 추리지 않고 법제처 값을 두고,
   * 부칙을 못 구해 판단할 수 없는 공포본은 남긴다.
   */
  past?: boolean;
}

/** 이 판을 만든 공포본들. 고를 근거가 없으면 null(법제처가 준 값을 그대로 쓴다) */
export function pickPromulgations(i: FixInput): Promulgation[] | null {
  const D = amendDates(i.now), B = amendDates(i.before);
  const [after, before] = [plainText(i.now), plainText(i.before)];
  const lines = (p: Promulgation) => i.addenda[`${p.promulgatedAt}-${p.no}`] ?? [];
  const isOther = (p: Promulgation) => /타법/.test(p.type);
  const fresh = i.proms.filter((p) => D.has(p.promulgatedAt) && !B.has(p.promulgatedAt));
  // 글이 그대로면 새로 붙은 표시만 근거가 된다
  if (after === before && !fresh.length) return null;
  // 앞 판에도 있던 날짜는 같은 공포본의 다른 부분일 수 있어, 부칙이 이 날짜로 정한 것만 넣는다.
  // 부칙에 이 조가 이 날짜로 적혀 있으면 뒤의 개정에 덮여 표시가 없어도 넣는다
  const older = i.proms.filter((p) => {
    if (fresh.includes(p)) return false;
    const e = effectOn(lines(p), p.promulgatedAt, i.anchor, i.date);
    return e === "listed" || ((e === "whole" || (i.past && e === "part")) && D.has(p.promulgatedAt));
  });
  let picked = [...fresh, ...older];
  if (i.past) {
    if (!picked.length) return null;
    const unknown = (p: Promulgation) => !lines(p).length || (isOther(p) && !otherLawPart(lines(p), i.lawNames).length && effectOn(lines(p), p.promulgatedAt, i.anchor, i.date) === "whole");
    picked.push(...i.proms.filter((p) => !picked.includes(p) && !picked.some((q) => q.promulgatedAt === p.promulgatedAt) && unknown(p)));
  } else if (!picked.length) {
    const marked = i.proms.filter((p) => D.has(p.promulgatedAt));
    picked = new Set(marked.map((p) => p.promulgatedAt)).size === 1 ? marked : i.proms.length === 1 ? i.proms : [];
  }
  if (!picked.length) return null;
  // 같은 날 공포된 것이 여럿이면 타법개정은 부칙에서 이 조를 고친 것만 남긴다
  const out: Promulgation[] = [];
  for (const day of new Set(picked.map((p) => p.promulgatedAt))) {
    const same = picked.filter((p) => p.promulgatedAt === day);
    if (same.length === 1) {
      out.push(...same);
      continue;
    }
    const parts = same.filter(isOther).map((p) => ({ p, part: otherLawPart(lines(p), i.lawNames) }));
    const others = parts.filter(({ part }) => mentionsJo(part.join("\n"), i.anchor));
    const own = same.filter((p) => !isOther(p));
    if (!others.length) out.push(...(own.length ? own : same));
    else out.push(...others.map((o) => o.p), ...(onlySwaps(others.flatMap((o) => o.part), before, after) ? [] : own));
  }
  return out.sort((a, b) => a.promulgatedAt.localeCompare(b.promulgatedAt) || Number(a.no) - Number(b.no));
}

/** 이 날 뒤에 시행되는 판은 모두 본문·부칙으로 공포본을 다시 고른다. 시행일이 지나도 결과가 그대로이게 날짜를 고정한다 */
export const FIX_AFTER = "20261224";
/** 지난 판은 이 날부터 견준다(판마다 본문을 받아야 해서 최근 것만) */
export const CHECK_FROM = "20180101";

/** 법제처에서 받아 오는 것들. 점검 스크립트는 저장해 둔 자료로 바꿔 넣는다 */
export interface FixSource {
  anchor: string;
  /** 지금 이름과 옛 이름 */
  lawNames: string[];
  /** FIX_AFTER 뒤에 시행되는 이 법령의 공포본 전부 */
  later: Promulgation[];
  /** 그 시행일의 공포본 전부(그 전 날짜용) */
  promsOn: (date: string) => Promise<Promulgation[]>;
  /** 공포본들의 부칙 줄 (키는 공포일-공포번호) */
  addenda: (proms: Promulgation[]) => Promise<Record<string, string[] | undefined>>;
  bodyAt: (a: Pick<Amendment, "mst" | "efYd" | "joEfYd">) => Promise<Lines | null>;
}

function rebuild(date: string, picked: Promulgation[], given: Amendment[], now: Lines, before: Lines | null, whole: boolean): HistoryEntry {
  const reason = now.deleted ? "삭제" : !before || before.deleted ? "신설" : "조문변경";
  const amends = picked.map(
    (p): Amendment =>
      given.find((a) => a.mst === p.mst) ?? { mst: p.mst, efYd: p.efYd, joEfYd: date, promulgatedAt: p.promulgatedAt, promulgationNo: p.no, amendType: p.type, reason },
  );
  return { ...amends[amends.length - 1], amends, whole };
}

/**
 * 개정 이력의 공포본을 본문·부칙과 맞춘다.
 * - FIX_AFTER 뒤 시행분: 모두 다시 고르고, 이력에 빠진 판(다른 법을 고치며 함께 바뀐 조문)도 넣는다.
 * - CHECK_FROM 부터 FIX_AFTER 까지 시행분: 본문에 새로 붙은 개정 날짜의 공포본이 이력에 없으면 넣고,
 *   여러 공포본이 함께 온 판은 이 조를 고치지 않은 것을 뺀다. 법제처는 그날 일부라도 시행되는 공포본을 모두 주기 때문이다
 *   (2026-12-24 대조: 공포본이 하나이고 글이 바뀐 759판은, 다른 공포본의 개정이거나 표 모양만 다른 5판을 빼고 모두 본문에 그 공포일이 붙어 있었다).
 */
export async function fixEntries(entries: HistoryEntry[], s: FixSource): Promise<HistoryEntry[]> {
  const has = new Set(entries.map((e) => e.joEfYd));
  const others = s.later.filter((p) => /타법/.test(p.type) && p.efYd > FIX_AFTER && !has.has(p.efYd));
  const texts = others.length ? await s.addenda(others) : {};
  const extra = others.filter((p) => mentionsJo(otherLawPart(texts[`${p.promulgatedAt}-${p.no}`] ?? [], s.lawNames).join("\n"), s.anchor)).map((p) => p.efYd);

  type Slot = { date: string; entry: HistoryEntry | null; at: Pick<Amendment, "mst" | "efYd" | "joEfYd"> };
  const slots: Slot[] = [
    ...entries.map((e) => ({ date: e.joEfYd, entry: e, at: e })),
    ...[...new Set(extra)].map((date) => ({ date, entry: null, at: { mst: s.later.filter((p) => p.efYd === date).at(-1)!.mst, efYd: date, joEfYd: date } })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const fixed = await Promise.all(
    slots.map(async ({ date, entry, at }, i): Promise<HistoryEntry | null> => {
      const late = date > FIX_AFTER;
      const given = entry?.amends ?? [];
      if (!late && (date < CHECK_FROM || entry?.whole || i === 0)) return entry;
      const [now, before] = await Promise.all([s.bodyAt(at), i ? s.bodyAt(slots[i - 1].at) : null]);
      // 본문을 못 받았으면 견주지 않는다 (앞 판이 없는 것과 못 받은 것은 다르다)
      if (!now || (i > 0 && !before)) return entry;
      const old = amendDates(before);
      const missing = !late && [...amendDates(now)].some((d) => !old.has(d) && !given.some((a) => a.promulgatedAt === d));
      if (!late && !missing && given.length < 2) return entry;
      const own = given.map((a): Promulgation => ({ mst: a.mst, efYd: a.efYd, promulgatedAt: a.promulgatedAt, no: a.promulgationNo, type: a.amendType }));
      const extraProms = missing ? (await s.promsOn(date)).filter((p) => !own.some((o) => o.promulgatedAt === p.promulgatedAt && o.no === p.no)) : [];
      const proms = late ? s.later.filter((p) => p.efYd === date) : [...own, ...extraProms];
      if (!proms.length) return entry;
      const picked = pickPromulgations({ anchor: s.anchor, lawNames: s.lawNames, date, given, proms, addenda: await s.addenda(proms), now, before, past: !late });
      return picked ? rebuild(date, picked, given, now, before, entry?.whole ?? false) : entry;
    }),
  );
  return fixed.filter((e) => e !== null);
}
