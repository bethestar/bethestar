/**
 * 같은 해에 판 부동산 여러 건의 양도소득세 합산 (화면은 LtcgSaved.tsx)
 *
 * 건별 양도소득금액은 ltcg.ts 가 구하고, 여기서는 손실 통산부터 세액까지만 다시 계산한다.
 * 토지·건물·주택끼리만 합산한다(제102조①1호). 주식·파생상품·신탁수익권은 따로 계산하는 소득이라 넣지 않는다.
 *
 * 근거(2026-12-23 국가법령정보센터 조문, 법률 제22151호 시행예정본 확인)
 * - 손실 통산: 소득세법 제102조②, 시행령 제167조의2①(같은 세율 자산 먼저, 남으면 다른 세율 소득에 비례),
 *   ②(감면소득도 같은 비율로 줄어듦). 비과세 주택의 손실은 넣지 않는다(재산세과-1640, 부동산거래관리과-0735).
 *   고가주택의 손실은 과세되는 비율만큼만 넣는다(해석, 시행령 제160조①).
 * - 기본공제: 제103조①②. 감면소득이 아닌 소득에서 먼저, 그 안에서 먼저 판 자산부터. 같은 날 팔아 순서가 없으면
 *   납세자에게 유리하게(재일46014-1685, 서일46014-11741). 미등기 소득에서는 빼지 않는다.
 *   2027년부터 장기거주주택이 있으면 2,500만원, 250만원을 넘는 몫은 그 집의 소득에서만(법률 제22151호 제103조①단서).
 * - 세액: 제104조⑤. ① 과세표준 합계에 기본세율 ② 자산별 세액의 합계 가운데 큰 것(감면이 있으면 감면을 뺀 뒤 큰 쪽).
 *   "자산별"은 제104조 각 호별로 합산한 자산(기준-2018-법령해석재산-0098, 기획재정부 재산세제과-536).
 *   같은 호인데 세율이 둘이면(1년 미만 토지 50%·주택 70%) 세율별로 따로 계산하고, 합쳐서 높은 세율로 본 세액을 sameHo 로 함께 준다.
 * - 감면세액: 제90조①. 산출·감면세액을 각 호별로 계산(서면-2021-부동산-7697).
 * - 2028년부터 주택 공제 한도는 납세자별 한 해 합계(법률 제22151호 제95조⑤1호). 먼저 판 집부터 쓴다(해석, 시행령 개정 전).
 * - 지방소득세: 지방세법 제103조의3⑥으로 따로 비교한다.
 * - 이미 낸 세금: 제111조③. 신축·증축 가산세는 산출세액이 없어도 붙어 마지막에 더한다(제114조의2②).
 */
import { BASIC_DEDUCTION, calcLtcg, groupKey, mulDiv, permutations, plusBrackets, progressive100, won, type LtcgInput, type LtcgResult, type RateGroup } from "./ltcg.ts";

/** 한 번에 합산하는 건수 */
export const COMBINE_MAX = 20;

export interface CombineItem {
  id: string;
  input: LtcgInput;
  /** 예정신고 때 신고한 양도소득세(지방소득세 제외) */
  paid: number;
}
export interface CombineRow {
  id: string;
  r: LtcgResult;
  /** 양도소득금액(과세되는 부분) */
  income: number;
  /** 다른 자산의 손실을 뺀 금액. 손실이 난 자산은 0 */
  after: number;
  basic: number;
  taxBase: number;
}
export interface CombineGroup {
  label: string;
  /** 이 세율로 합산한 자산 */
  ids: string[];
  taxBase: number;
  tax: number;
}
export interface CombineResult {
  rows: CombineRow[];
  /** 양도소득금액 합계(손실을 뺀 뒤) */
  income: number;
  /** 다른 자산의 소득에서 뺀 손실 */
  offset: number;
  /** 뺄 소득이 없어 사라지는 손실 */
  lost: number;
  basic: number;
  taxBase: number;
  /** 비교한 두 세액(감면 전)과 고른 쪽 */
  whole: number;
  byRate: number;
  picked: "whole" | "byRate";
  wholeLabel: string;
  groups: CombineGroup[];
  tax: number;
  reduced: number;
  ruralTax: number;
  penalty: number;
  localTax: number;
  localReduced: number;
  localPenalty: number;
  /** 양도소득세(감면·가산세 반영, 지방소득세·농어촌특별세 제외) */
  national: number;
  /** 지방소득세(감면·가산세 반영) */
  local: number;
  total: number;
  paid: number;
  /** 더 낼 양도소득세. 음수면 돌려받을 금액 */
  due: number;
  /** 같은 호의 다른 세율을 합쳐 높은 세율로 본 합계. 해당하지 않거나 같으면 null */
  sameHo: number | null;
  /** 이월과세를 합산 세액으로 비교하면 합계가 더 커지는 자산 */
  carry: { id: string; total: number; applied: boolean }[];
  steps: string[];
  cautions: string[];
}

const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((n, x) => n + f(x), 0);
const ZERO = BigInt(0);
const div = (a: bigint, b: number) => Number(a / BigInt(b));

/** 묶을 수 없는 까닭. 비어 있으면 합산할 수 있다 */
export function validateCombine(items: CombineItem[]): string[] {
  if (items.length < 2) return ["둘 이상 고르면 합산해요."];
  if (items.length > COMBINE_MAX) return [`한 번에 ${COMBINE_MAX}건까지 합산해요.`];
  if (new Set(items.map((x) => x.input.saleDate.slice(0, 4))).size > 1) return ["같은 해에 판 것끼리만 합산해요."];
  return [];
}

/** 자산을 세율이 다른 부분까지 나눈 한 조각 */
interface Unit {
  id: string;
  date: string;
  key: string;
  g: RateGroup & { longLive: boolean };
  /** 손실을 뺀 뒤의 소득과 그 가운데 감면소득 */
  left: number;
  exempt: number;
  noBasic: boolean;
}
/** 세액을 매기는 한 묶음. value 는 국세 × 100 또는 지방소득세 × 1000 */
interface Piece {
  ho: string;
  kind: string;
  label: string;
  rate: number | null;
  ids: string[];
  base: number;
  exempt: number;
  value: bigint;
}
const cutOf = (p: { value: bigint; base: number; exempt: number }) => (p.base > 0 ? (p.value * BigInt(p.exempt)) / BigInt(p.base) : ZERO);
const net = (ps: Piece[]) => ps.reduce((n, p) => n + p.value - cutOf(p), ZERO);

/** 세율 묶음마다 큰 세율을 고르고, 고른 세율의 호가 같은 묶음끼리 합쳐 다시 계산한다 */
function pieces(date: string, units: Unit[], local: boolean, base: Map<Unit, { base: number; exempt: number }>): Piece[] {
  const plusOf = (g: RateGroup) => (local ? g.localPlus : g.plus);
  const byKey = new Map<string, Unit[]>();
  for (const u of units) if (base.get(u)!.base > 0) byKey.set(u.key, [...(byKey.get(u.key) ?? []), u]);
  const picked = new Map<string, Piece & { g: RateGroup }>();
  for (const us of byKey.values()) {
    const g = us[0].g;
    const b = sum(us, (u) => base.get(u)!.base);
    const ex = sum(us, (u) => base.get(u)!.exempt);
    const ids = [...new Set(us.map((u) => u.id))];
    const prog = progressive100(plusBrackets(date, plusOf(g)), b);
    let top: Piece = { ho: g.ho, kind: `p${plusOf(g)}`, label: "", rate: null, ids, base: b, exempt: ex, value: prog.value };
    for (const f of g.flats) {
      const value = BigInt(b) * BigInt(f.rate);
      if (value >= top.value) top = { ho: f.ho, kind: `f${f.rate}`, label: f.label, rate: f.rate, ids, base: b, exempt: ex, value };
    }
    const k = `${top.ho}|${top.kind}`;
    const same = picked.get(k);
    if (!same) picked.set(k, { ...top, g });
    else {
      same.base += b;
      same.exempt += ex;
      same.ids = [...new Set([...same.ids, ...ids])];
      same.value = same.rate === null ? progressive100(plusBrackets(date, plusOf(g)), same.base).value : BigInt(same.base) * BigInt(same.rate);
    }
  }
  return [...picked.values()].map(({ g, ...p }) => {
    if (p.rate !== null) return p;
    const rate = progressive100(plusBrackets(date, plusOf(g)), p.base).rate;
    return { ...p, label: g.ho !== "1" && g.plus ? `${g.plusName} ${rate}% 구간` : `기본세율 ${rate}% 구간` };
  });
}
/** 같은 호에 단일세율이 둘 이상이면 합쳐서 높은 세율로 */
function mergeHo(ps: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const p of ps) {
    const same = p.rate === null ? undefined : out.find((x) => x.ho === p.ho && x.rate !== null);
    if (!same) out.push({ ...p });
    else {
      same.rate = Math.max(same.rate!, p.rate!);
      same.base += p.base;
      same.exempt += p.exempt;
      same.value = BigInt(same.base) * BigInt(same.rate);
    }
  }
  return out;
}

/** 손실을 소득에 비례해 뺀다. 마지막 자산이 원 단위 나머지를 맡는다 */
function spread(units: Unit[], cut: number) {
  const all = sum(units, (u) => u.left);
  let rest = cut;
  units.forEach((u, k) => {
    const part = k === units.length - 1 ? rest : mulDiv(cut, u.left, all);
    if (u.exempt) u.exempt = mulDiv(u.exempt, u.left - part, u.left);
    u.left -= part;
    rest -= part;
  });
}

export function calcCombined(list: CombineItem[]): CombineResult {
  const errors = validateCombine(list);
  if (errors.length) throw new Error(errors.join(" "));
  const out = run(list);
  // 이월과세 유불리(제97조의2②3호)를 합산 세액으로 비교하면 뒤집히는지
  for (const row of out.rows) {
    if (!row.r.carry) continue;
    const other = run(list.map((x) => (x.id === row.id ? { ...x, input: { ...x.input, carryPick: row.r.carry!.applied ? ("without" as const) : ("with" as const) } } : x)));
    if (other.total > out.total) out.carry.push({ id: row.id, total: other.total, applied: !row.r.carry.applied });
  }
  return out;
}

function run(list: CombineItem[]): CombineResult {
  const steps: string[] = [];
  const cautions: string[] = [];
  // 먼저 판 순서. 2028년부터 주택 공제 한도를 이 순서로 쓴다
  const sorted = [...list].sort((a, b) => a.input.saleDate.localeCompare(b.input.saleDate));
  const date = sorted[0].input.saleDate;
  let houseLtd = 0;
  const items = sorted.map((x) => {
    const r = calcLtcg({ ...x.input, basicUsed: 0, ltdUsed: houseLtd });
    houseLtd += r.combine.houseLtd;
    return { ...x, r };
  });
  if (items.some((x) => x.input.saleDate >= "2028-01-01" && x.r.combine.houseLtd > 0) && items.filter((x) => x.input.asset === "house" && !x.r.exempt).length > 1)
    cautions.push("주택 공제 한도는 한 사람이 한 해에 받는 합계예요. 먼저 판 집부터 한도를 쓴 것으로 계산했고, 개정 시행령이 공포되면 바뀔 수 있어요.");

  const units: Unit[] = items.flatMap((x) =>
    x.r.combine.groups.map((g) => ({
      id: x.id, date: x.input.saleDate, key: groupKey(g), g, left: g.income,
      exempt: x.r.rental?.kind === "975" ? Math.min(x.r.rental.special, Math.max(0, g.income)) : 0, noBasic: x.input.unregistered,
    })),
  );
  const names = new Map(items.map((x, k) => [x.id, `${k + 1}번`]));
  for (const x of items) steps.push(`${names.get(x.id)} ${x.input.saleDate.replaceAll("-", ".")}. 양도: ${x.r.exempt ? "전부 비과세라 합산하지 않음" : `양도소득금액 ${won(sum(x.r.combine.groups, (g) => g.income))}`}`);

  // 손실 통산: 같은 세율 자산 먼저, 남은 손실은 다른 세율 소득에 비례
  const loss = -sum(units, (u) => Math.min(u.left, 0));
  let remain = 0;
  for (const key of new Set(units.map((u) => u.key))) {
    const mine = units.filter((u) => u.key === key);
    const minus = -sum(mine, (u) => Math.min(u.left, 0));
    const plus = mine.filter((u) => u.left > 0);
    const cut = Math.min(minus, sum(plus, (u) => u.left));
    if (cut > 0) spread(plus, cut);
    remain += minus - cut;
  }
  if (loss > remain) steps.push(`손실 ${won(loss - remain)}을 같은 세율 자산의 소득에서 먼저 뺌 (소득세법 제102조 제2항, 시행령 제167조의2 제1항 제1호)`);
  const gains = units.filter((u) => u.left > 0);
  const cross = Math.min(remain, sum(gains, (u) => u.left));
  if (cross > 0) {
    spread(gains, cross);
    steps.push(`남은 손실 ${won(cross)}을 다른 세율 자산의 소득에서 소득 비율대로 뺌 (소득세법 시행령 제167조의2 제1항 제2호)`);
  }
  const lost = remain - cross;
  if (lost > 0) cautions.push(`뺄 소득이 없는 손실 ${won(lost)}은 다음 해로 넘기거나 지난해 소득에서 뺄 수 없어요(조심 2010서0151).`);
  const offset = loss - lost;
  const left = gains.filter((u) => u.left > 0);
  const income = sum(left, (u) => u.left);

  // 기본공제: 감면소득이 아닌 소득 먼저, 먼저 판 자산부터. 같은 날 판 자산은 모든 순서를 비교한다
  const long = Math.max(0, ...items.map((x) => x.r.combine.basicLimit)) - BASIC_DEDUCTION;
  const dates = [...new Set(left.map((u) => u.date))].sort();
  let orders: Unit[][] = [[]];
  for (const d of dates) {
    const day = left.filter((u) => u.date === d && !u.noBasic);
    const keys = [...new Set(day.map((u) => u.key))];
    const ways = (keys.length <= 5 ? permutations(keys) : [keys]).map((ks) => ks.flatMap((k) => day.filter((u) => u.key === k)));
    orders = orders.flatMap((o) => ways.map((w) => [...o, ...w])).slice(0, 720);
  }
  const allot = (order: Unit[]) => {
    const got = new Map(left.map((u) => [u, { plain: 0, exempt: 0 }]));
    const take = (us: Unit[], room: number) => {
      for (const part of ["plain", "exempt"] as const)
        for (const u of us) {
          const g = got.get(u)!;
          const n = Math.min(room, (part === "exempt" ? u.exempt : u.left - u.exempt) - g[part]);
          g[part] += n;
          room -= n;
        }
    };
    take(order, BASIC_DEDUCTION);
    if (long > 0) take(order.filter((u) => u.g.longLive), long);
    return new Map(left.map((u) => [u, { base: u.left - got.get(u)!.plain - got.get(u)!.exempt, exempt: u.exempt - got.get(u)!.exempt }]));
  };
  const flat = (base: Map<Unit, { base: number; exempt: number }>): Piece => {
    const b = sum(left, (u) => base.get(u)!.base);
    const p = progressive100(plusBrackets(date, 0), b);
    return { ho: "1", kind: "p0", label: `기본세율 ${p.rate}% 구간`, rate: null, ids: items.map((x) => x.id), base: b, exempt: sum(left, (u) => base.get(u)!.exempt), value: p.value };
  };
  const evaluate = (order: Unit[], merge = false) => {
    const base = allot(order);
    const side = (local: boolean) => {
      const whole = flat(base);
      const raw = pieces(date, left, local, base);
      const by = merge ? mergeHo(raw) : raw;
      const pickBy = net(by) >= net([whole]);
      return { whole, by, pickBy, chosen: pickBy ? by : [whole] };
    };
    const n = side(false);
    const l = side(true);
    return { base, n, l, key: net(n.chosen), by: net(n.by) };
  };
  const cheapest = (merge = false) => orders.map((o) => evaluate(o, merge)).reduce((a, b) => (b.key < a.key || (b.key === a.key && b.by < a.by) ? b : a));
  const best = cheapest();

  const finish = (e: ReturnType<typeof evaluate>) => {
    const value = (ps: Piece[]) => ps.reduce((n, p) => n + p.value, ZERO);
    /** 감면세액은 원 미만을 버린 산출세액에서(한 건 계산과 같게) */
    const cut = (ps: Piece[], scale: number) => sum(ps, (p) => (p.base > 0 ? mulDiv(div(p.value, scale), p.exempt, p.base) : 0));
    const tax = div(value(e.n.chosen), 100);
    const reduced = cut(e.n.chosen, 100);
    const localTax = div(value(e.l.chosen), 1000);
    const localReduced = cut(e.l.chosen, 1000);
    const ruralTax = mulDiv(reduced, 20, 100);
    const penalty = sum(items, (x) => x.r.penalty);
    const localPenalty = sum(items, (x) => x.r.localPenalty);
    const national = tax - reduced + penalty;
    const local = localTax - localReduced + localPenalty;
    return { tax, reduced, ruralTax, penalty, localTax, localReduced, localPenalty, national, local, total: national + ruralTax + local };
  };
  const f = finish(best);
  const taxBase = best.n.whole.base;
  const basic = income - taxBase;
  steps.push(`양도소득금액 합계 = ${won(income)}`);
  steps.push(`기본공제 ${won(basic)}: ${left.some((u) => u.exempt) ? "감면소득이 아닌 소득에서 먼저, " : ""}먼저 판 자산부터 뺌 (소득세법 제103조 제${long > 0 ? "1항 단서·제2" : "2"}항)`);
  steps.push(`과세표준 합계 = ${won(taxBase)}`);
  const whole = div(best.n.whole.value, 100);
  const byRate = div(best.n.by.reduce((n, p) => n + p.value, ZERO), 100);
  if (left.length) {
    steps.push(`① 모두 더해 기본세율: ${won(taxBase)}에 ${best.n.whole.label} = ${won(whole)}`);
    for (const p of best.n.by) steps.push(`② ${p.ids.map((id) => names.get(id)).join("·")}: ${won(p.base)}에 ${p.label} = ${won(div(p.value, 100))}`);
    if (best.n.by.length > 1) steps.push(`② 합계 = ${won(byRate)}`);
    steps.push(`산출세액 = ${best.n.pickBy ? "②" : "①"} ${won(f.tax)}, 둘 중 큰 세액${f.reduced || best.n.whole.exempt ? "(감면을 뺀 뒤 비교)" : ""} (소득세법 제104조 제5항)`);
  }
  if (f.reduced) steps.push(`감면세액 = ${won(f.reduced)} (소득세법 제90조 제1항, 조세특례제한법 제97조의5), 농어촌특별세 20% = ${won(f.ruralTax)}`);
  if (f.penalty) steps.push(`신축·증축 건물 가산세 합계 = ${won(f.penalty)} (소득세법 제114조의2), 지방소득세분 ${won(f.localPenalty)}`);
  steps.push(`지방소득세 = ${won(f.localTax)}, 지방세법 세율로 두 세액을 따로 비교 (지방세법 제103조의3 제6항)`);

  // 같은 호에 세율이 둘인 때의 다른 해석. 공제 순서도 그 해석에서 다시 고른다
  const twoRates = (ps: Piece[]) => ps.some((p) => p.rate !== null && ps.some((q) => q !== p && q.rate !== null && q.ho === p.ho));
  let sameHo: number | null = null;
  if (twoRates(best.n.by) || twoRates(best.l.by)) {
    const alt = finish(cheapest(true));
    if (alt.total !== f.total) sameHo = alt.total;
  }

  const paid = sum(items, (x) => x.paid);
  const done = new Map(left.map((u) => [u, best.base.get(u)!]));
  return {
    rows: items.map((x) => {
      const mine = units.filter((u) => u.id === x.id);
      const after = sum(mine.filter((u) => u.left > 0), (u) => u.left);
      const base = sum(mine, (u) => done.get(u)?.base ?? 0);
      return { id: x.id, r: x.r, income: sum(mine, (u) => u.g.income), after, basic: after - base, taxBase: base };
    }),
    income, offset, lost, basic, taxBase, whole, byRate, picked: best.n.pickBy ? "byRate" : "whole", wholeLabel: best.n.whole.label,
    groups: best.n.by.map((p) => ({ label: p.label, ids: p.ids, taxBase: p.base, tax: div(p.value, 100) })),
    ...f, paid, due: f.national - paid, sameHo, carry: [], steps, cautions,
  };
}
