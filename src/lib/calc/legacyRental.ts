/**
 * 옛 임대주택 유형 판정 — 조세특례제한법 제97조·제97조의2·제98조·제98조의6·제98조의8,
 * 소득세법 시행령 제167조의3①2호 나목·라목. 날짜로 후보를 가리고(legacyOf) 요건을 하나씩 본다(judgeLegacy).
 *
 * 회신·판결로 정한 처리
 * - 제97조: 5호 모두 요건을 갖춘 집이어야 하고 2000년 말에 이미 5호 이상 임대했어야 함(조심 2022부1469, 서면-2017-부동산-0602).
 *   5호 미만으로 임대한 기간은 빼고 셈(영 제97조⑤4호). 상속받은 집은 피상속인의 임대기간을 합치고(같은 항 3호),
 *   피상속인이 요건을 갖췄으면 5호 미만을 상속받아도 됨(기준-2024-법규재산-0062).
 * - 제97조의 건설임대 5년 면제는 임대사업자로 등록한 집만(대법원 2025두32968). 등록하지 않았어도 10년을 임대했으면 면제(국심1999전2476).
 * - 1994.12.31.까지 임대를 시작한 집의 5년 면제는 종전 조세감면규제법 제67조(법률 제5584호 부칙 제14조③)에 따라 임대주택건설촉진법의 임대주택,
 *   곧 사업계획승인을 받아 지은 임대주택만(대법원 2025두32968). 그 밖의 집은 5년 50%, 10년 면제.
 * - 제97조의2: 시·군·구 임대사업자 등록이 있어야 함(부동산거래관리과-1275, 서울고법 2013누22545). 늦게 등록해도 기간은 실제 임대한 날부터(재재산-1291).
 *   분양권을 사서 취득한 집은 국세청(서면-2016-부동산-5643)에 따라 안 되는 것으로 판정하고, 된다고 본 대법원 2009두17483을 함께 보인다.
 * - 제98조: 5년 이상 보유하거나 임대하면 됨(재산46014-346, 서면4팀-1122). 처음 분양받은 집만(재산46014-128).
 * - 비거주자가 양도하면 제97조·제97조의2는 안 됨(서면4팀-1205, 재산세제과-551). 제98조의6은 국내사업장 없는 비거주자도 됨(법 제98조의6①).
 */
import { LEGACY_LIMITS as X, LEGACY_SOLD_FROM, LEGACY_TYPES, type LegacyType } from "../../data/tax-tables/rentalTypeRules.ts";
import { RENTAL_DATES as R } from "../../data/tax-tables/rentalHousingRules.ts";
import { surchargeAs, type RentalInput, type ReqStatus, type YesNo } from "./longTermRental.ts";
import type { RentalTypeInput, TypeReq } from "./rentalType.ts";
import { addMonths, fmtDate, monthText } from "./winWinRental.ts";

/** 옛 유형에만 쓰는 답. 모르면 빈 값 */
export interface LegacyInput {
  /** 실제로 세를 놓은 날. 상속받은 집은 피상속인이 시작한 날 */
  rentFrom: string;
  /** 임대가 끝난 날. 계속 임대 중이면 비움 */
  rentTo: string;
  /** 임대기간 내내 유지한 임대주택 수(이 집 포함, 공동소유는 지분만큼) */
  units: "" | "1" | "2" | "5";
  /** 사용승인일. 직접 지은 집은 취득일을 쓴다 */
  built: string;
  /** 1986.1.1. 현재 아무도 입주한 적 없는 공동주택이었는지 */
  empty86: YesNo;
  /** 1999.8.20. 현재 아무도 입주한 적 없는 공동주택이었는지 */
  empty99: YesNo;
  /** first = 건설사 등과 처음 계약, resale = 분양권이나 아무도 살지 않은 집을 다른 사람에게서 삼, used = 누가 살던 집 */
  how: "" | "first" | "resale" | "used";
  /** 시·군·구의 미분양 확인(확인서 또는 매매계약서 날인) */
  marked: YesNo;
  seoul: YesNo;
  /** 취득 때 기준시가. 제98조의6①1호는 건설사가 처음 임대할 때 */
  stdPrice: number | null;
  /** 실제 산 값(취득세 등 제외) */
  dealPrice: number | null;
  /** 유형별 면적 한도 이하인지 */
  sizeOk: YesNo;
  /** 임대계약을 맺은 날. 임대 시작일이 기한 뒤일 때만 묻는다 */
  leaseSigned: string;
  /** 건설사가 2011년까지 임대계약을 맺어 2년 이상 임대하던 준공 후 미분양을 처음 샀는지 */
  builderRented: boolean;
  /** 1994년까지 임대를 시작한 건설임대가 사업계획승인(당시 20호·20세대 이상)을 받아 지은 임대주택인지 */
  approved: YesNo;
  /** 양도할 때 비거주자 */
  nonResident: boolean;
}

export const NO_LEGACY: LegacyInput = {
  rentFrom: "", rentTo: "", units: "", built: "", empty86: "", empty99: "", how: "", marked: "", seoul: "",
  stdPrice: null, dealPrice: null, sizeOk: "", leaseSigned: "", builderRented: false, approved: "", nonResident: false,
};

export interface LegacyJudgement {
  id: string;
  name: string;
  law: string;
  verdict: ReqStatus | "old";
  from: string | null;
  until: string | null;
  gain: string;
  /** 요건을 갖추면 함께 달라지는 것(중과 배제, 주택 수, 농어촌특별세) */
  also: string[];
  reqs: TypeReq[];
  notes: string[];
  oneOf: boolean;
  /** 이 유형이 다주택 중과에서 빠지는지. until은 그 양도 기한 */
  surcharge: { ok: boolean; ref: string; until: string | null };
  /** 세액 계산에 쓰는 값. 요건을 모두 갖추고 양도일이 있을 때만 */
  calc?: { kind: "exempt"; rate: 50 | 100 } | { kind: "rate"; rate: 20 } | { kind: "first5"; way: "tax" | "deduct"; rate: 50; from: string };
}

const max = (...d: string[]) => d.filter(Boolean).sort().at(-1) ?? "";
const RANK: Record<ReqStatus, number> = { ok: 0, wait: 1, fail: 2 };
const worst = (reqs: TypeReq[]) => reqs.reduce<ReqStatus>((a, r) => (RANK[r.status] > RANK[a] ? r.status : a), "ok");
const eok = (n: number) => `${n / 100_000_000}억원`;

/** 만 개월 수(기념일 기준) */
export function fullMonths(from: string, to: string): number {
  if (!from || !to || to < from) return 0;
  let n = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
  while (n > 0 && addMonths(from, n) > to) n--;
  return n;
}

export interface LegacyHit {
  hit: boolean;
  why: string;
  /** 계약일을 안 넣어 기간 안인지 모름 */
  askContract: boolean;
  until: string | null;
}

/** 날짜로 옛 유형 후보를 가린다. 계약일을 안 넣어 기간 밖으로 보일 수 있으면(보통 3년 안) 계약일을 확인하게 한다 */
export function legacyOf(t: LegacyType, i: RentalTypeInput): LegacyHit {
  const until = t.deadline ? (i.apt && i.capital ? t.deadline.capitalApt : t.deadline.other) : null;
  const no = (why: string): LegacyHit => ({ hit: false, why, askContract: false, until });
  if (t.supply === "buy" && i.supply === "build") return no("산 집만 돼요");
  if (t.nonCapital && i.capital) return no("수도권 밖 집만 돼요");
  if (!i.acquired) return no(t.outside);
  if (t.byChoice) return i.old?.[t.byChoice] && i.acquired >= X.a98_6.builderFrom ? { hit: true, why: "", askContract: false, until } : no(t.outside);
  const within = (d: string) => !!d && t.windows.some((w) => (!w.from || d >= w.from) && d <= w.to);
  // 계약일 기준인 유형은 계약일을 넣었으면 계약일로만, 직접 지은 집은 지은 날로 본다
  const started = t.windows[0].by === "acquired";
  const byAcquired = t.windows[0].by !== "contract" || !i.contracted || i.supply === "build";
  const sure = (i.supply === "buy" && !started && within(i.contracted)) || (byAcquired && within(i.acquired));
  const near = !sure && !started && i.supply === "buy" && !i.contracted && t.windows.some((w) => i.acquired > w.to && i.acquired <= addMonths(w.to, t.nearMonths ?? 36));
  // 시작 전 신축 공동주택으로 미입주였던 건설임대(제97조의2①1호나목)
  const early = t.id === "97-2" && i.supply === "build" && i.acquired < X.a97_2.builtFrom;
  if (!sure && !near && !early) return no(t.outside);
  if (t.registeredTo) {
    if (i.kind === "none") return no("시·군·구와 세무서에 모두 등록한 집만 돼요");
    // 사업자등록은 2004.6.30.까지 했으면 임대사업자 등록일에 한 것으로 본다
    if (i.applied > t.registeredTo || i.bizReg > "2004-06-30") return no(t.outside);
  }
  if (t.id === "97" && i.leaseStart > X.a97.startTo) return no(t.outside);
  if (t.id === "ra" && (!i.sold || i.sold >= R.abolishedSoldFrom)) {
    if (i.applied >= R.abolishedFrom && (i.apt || i.kind === "short4")) return no(`${fmtDate(R.abolishedFrom)} 이후 등록 신청한 집은 빠져요`);
    if (i.converted >= R.abolishedFrom) return no(`${fmtDate(R.abolishedFrom)} 이후 장기로 바꾼 집은 빠져요`);
  }
  if (t.needs85 && !i.area85) return no("전용 85㎡ 이하만 돼요");
  if (until && i.sold > until) return no(`양도 기한 ${fmtDate(until)}을 지났어요`);
  return { hit: true, why: "", askContract: near, until };
}

/** 1994년까지 임대를 시작한 건설임대가 10년을 못 채웠으면 사업계획승인 여부로 면제와 50%가 갈린다 */
function asksApproval(i: RentalTypeInput): boolean {
  const o = i.old ?? NO_LEGACY;
  if (i.supply !== "build" || !o.rentFrom) return false;
  const start = max(o.rentFrom, i.acquired);
  const end = [o.rentTo, i.sold].filter(Boolean).sort()[0] ?? "";
  return start <= X.a97.oldLawTo && !!end && fullMonths(start, end) < X.exemptTerm;
}

/** 후보인 유형을 판정하는 데 필요한 질문. 화면은 이 목록에 있는 칸만 보인다 */
export function legacyAsks(i: RentalTypeInput): Set<keyof LegacyInput> {
  const o = i.old ?? NO_LEGACY;
  const buy = i.supply === "buy";
  const built = buy ? o.built : i.acquired;
  const out = new Set<keyof LegacyInput>();
  const add = (...k: (keyof LegacyInput)[]) => k.forEach((x) => out.add(x));
  for (const t of LEGACY_TYPES) {
    if (!legacyOf(t, i).hit) continue;
    if (t.id !== "98-6-1") add("rentFrom", "rentTo");
    if (t.id === "97" || t.id === "97-2") {
      add("units", "nonResident");
      if (buy) add("built");
      if (buy && (t.id === "97-2" || i.acquired >= X.a97.buyFrom)) add("how");
      if (built && t.id === "97" && built < X.a97.builtFrom) add("empty86");
      if (t.id === "97" && asksApproval(i)) add("approved");
      if (built && t.id === "97-2" && built < X.a97_2.builtFrom) add("empty99");
    } else if (t.id === "98") {
      add("how", "marked", "nonResident");
      if (i.capital) add("seoul");
    } else if (t.id === "na") add("units", "stdPrice");
    else {
      add("marked");
      if (t.id !== "98-6-1") add("how");
      if (t.id === "98-8") add("dealPrice", "nonResident");
      else add("stdPrice");
      // 전용 85㎡ 이하면 연면적 한도 안이다. 라목은 대지 면적도 봐서 아파트가 아니면 묻는다
      if (!i.area85 || (t.id === "ra" && !i.apt)) add("sizeOk");
      if (t.id === "ra") add("units");
      const leaseTo = t.id === "98-6" ? X.a98_6.leaseTo : t.id === "98-8" ? X.a98_8.leaseTo : "";
      if (leaseTo && o.rentFrom > leaseTo) add("leaseSigned");
    }
  }
  return out;
}

const req = (key: string, title: string, ref: string, status: ReqStatus, detail: string): TypeReq => ({ key, title, ref, status, detail });
const yes = (v: YesNo): ReqStatus => (v === "yes" ? "ok" : v === "no" ? "fail" : "wait");

/** 후보인 유형 하나를 판정한다. r은 등록 입력이 있을 때의 중과 배제 입력 */
export function judgeLegacy(t: LegacyType, h: LegacyHit, i: RentalTypeInput, r: RentalInput | null): LegacyJudgement {
  const o = i.old ?? NO_LEGACY;
  const buy = i.supply === "buy";
  const j: LegacyJudgement = { id: t.id, name: t.name, law: t.law, verdict: "wait", from: null, until: h.until, gain: t.gain, also: [], reqs: [], notes: [], oneOf: false, surcharge: { ok: false, ref: "", until: null } };
  if (i.sold && i.sold < LEGACY_SOLD_FROM) return { ...j, verdict: "old" };
  const add = (...x: Parameters<typeof req>) => j.reqs.push(req(...x));
  const dash = t.law.startsWith("조특법") ? t.law.replace("조특법 ", "") : "";
  const law = `법 ${dash}`;
  const mok = `영 §167의3 ①2호 ${t.id === "na" ? "나" : "라"}목`;
  const both = i.kind !== "none" && i.applied && i.bizReg ? max(i.applied, i.bizReg) : "";
  /** 등록·취득 전 임대는 뺀 임대기간의 첫날 */
  const startWith = (...d: string[]) => (o.rentFrom ? max(o.rentFrom, i.acquired, ...d) : "");

  if (h.askContract) add("contract", "계약일", t.id === "ra" ? mok : law, "wait", `계약일을 넣어 주세요. ${t.outside}`);

  const how = (ref: string) => add("how", "처음 분양받은 집", ref, o.how === "first" ? "ok" : o.how ? "fail" : "wait", o.how === "first" ? "건설사 등과 처음 계약했어요" : o.how === "resale" ? "분양권이나 집을 다른 사람에게서 샀으면 받을 수 없어요" : o.how === "used" ? "누가 살던 집은 받을 수 없어요" : "어떻게 샀는지 골라 주세요");
  const marked = (ref: string, doc: string) => add("marked", "시·군·구의 미분양 확인", ref, yes(o.marked), o.marked === "no" ? `${doc}이 있어야 해요` : doc);
  const units = (ref: string, need: 2 | 5, title = `${need}호 이상 임대`) => {
    const n = Number(o.units);
    add("units", title, ref, !n ? "wait" : n >= need ? "ok" : "fail", !n ? "함께 임대한 집 수를 골라 주세요" : n >= need ? "임대기간 내내 유지해야 해요" : `${need}호보다 적으면 받을 수 없어요`);
  };
  const price = (ref: string, title: string, v: number | null, cap: number) => add("price", title, ref, v === null ? "wait" : v <= cap ? "ok" : "fail", `한도 ${eok(cap)}`);
  const registered = (ref: string, need: "시·군·구" | "시·군·구와 세무서") => {
    const done = need === "시·군·구" ? (i.kind === "none" ? "" : i.applied) : both;
    add("reg", need === "시·군·구" ? "임대사업자 등록" : "두 등록", ref, i.kind === "none" ? "fail" : done ? "ok" : "wait", i.kind === "none" ? `${need}에 등록한 집만 돼요. 등록했으면 "2. 임대 등록"에서 골라 주세요` : done ? `${fmtDate(done)} 등록` : "등록일을 넣어 주세요");
  };
  const resident = (ref: string) => {
    if (o.nonResident) add("resident", "거주자", ref, "fail", "양도할 때 비거주자면 받을 수 없어요");
  };
  /** 5년을 채웠는지. 채우는 날을 돌려준다 */
  const term = (ref: string, start: string, end: string, title = "임대기간 5년") => {
    const full = start ? addMonths(start, X.term) : "";
    const m = fullMonths(start, end);
    if (!start) add("term", title, ref, "wait", "임대 시작일을 넣어 주세요");
    else if (end && m < X.term) add("term", title, ref, "fail", `${fmtDate(start)}부터 ${monthText(m)}이라 5년이 안 돼요`);
    else add("term", title, ref, "ok", end ? `${fmtDate(start)}부터 ${monthText(m)}` : `${fmtDate(start)}부터 세어 ${fmtDate(full)}에 채워요`);
    return full;
  };
  /** 임대가 끝난 날. 등록이 필요한 유형은 말소일까지만 */
  const endOf = (needReg: boolean) => {
    const cut = needReg && i.state !== "active" ? i.cancelled : "";
    return [o.rentTo, i.sold, cut].filter(Boolean).sort()[0] ?? "";
  };
  const size = (ref: string, title: string, sure: boolean) => add("size", title, ref, sure ? "ok" : yes(o.sizeOk), sure ? "전용 85㎡ 이하라 한도 안이에요" : o.sizeOk === "no" ? "면적 한도를 넘어요" : "주거전용 지하실도 더하고, 공동주택은 전용면적으로 봐요");
  /** 조특법 감면 임대주택(①3호)의 중과 배제. 단기·장기일반으로 등록한 매입 아파트만 양도 기한이 있다 */
  const no3 = (ok: boolean) => {
    const apt = buy && i.apt && i.kind !== "none" && (!i.sold || i.sold >= R.aptDeadlineFrom);
    const late = apt && i.sold > R.aptDeadline;
    j.surcharge = { ok: ok && !late, ref: "영 §167의3 ①3호", until: apt ? R.aptDeadline : null };
    j.also.push(late ? `다주택 중과 배제는 ${fmtDate(R.aptDeadline)} 양도까지` : ok ? `다주택 중과 배제${apt ? `(${fmtDate(R.aptDeadline)} 양도까지)` : ""}` : "다주택 중과는 5년 이상 임대해야 빠짐");
    if (apt) j.notes.push(LATE_NOTE);
  };
  const no5 = () => {
    if (i.sold && i.sold < X.surchargeFrom) return;
    j.surcharge = { ok: true, ref: "영 §167의3 ①5호", until: null };
    j.also.push("다주택 중과 배제");
  };

  if (t.id === "97" || t.id === "97-2") {
    const two = t.id === "97-2";
    const D = two ? "영 §97의2" : "영 §97";
    const built = buy ? o.built : i.acquired;
    const line = two ? X.a97_2.builtFrom : X.a97.builtFrom;
    const empty = two ? o.empty99 : o.empty86;
    const part = two ? (buy ? "①2호" : "①1호") : built && built < line ? "①2호" : "①1호";
    resident(`${law} ①`);
    if (!built) add("built", "지은 때", `${law} ${part}`, "wait", "사용승인일을 넣어 주세요");
    else if (built >= line) {
      const over = !two && built > X.a97.builtTo;
      add("built", "지은 때", `${law} ${part}`, over ? "fail" : "ok", over ? `${fmtDate(X.a97.builtTo)}까지 지은 집만 돼요` : `${fmtDate(built)} 사용승인`);
    } else add("built", "지은 때", `${law} ${part}`, yes(empty), `${fmtDate(line)} 전에 지었으면 그날 아무도 입주한 적 없는 공동주택만 돼요`);
    if (two && buy) add("how", "아무도 살지 않은 새집", `${law} ①2호`, o.how === "first" ? "ok" : o.how ? "fail" : "wait", o.how === "first" ? "건설사 등과 처음 계약했어요" : o.how === "resale" ? "분양권을 산 집은 국세청이 감면해 주지 않아요(서면-2016-부동산-5643). 대법원은 감면된다고 봤어요(2009두17483)" : o.how === "used" ? "누가 살던 집은 받을 수 없어요" : "어떻게 샀는지 골라 주세요");
    if (two) registered(`${law} ①${buy ? "2" : "1"}호`, "시·군·구");
    units(`${D} ①`, two ? 2 : 5, two ? "새집 1호를 넣어 2호 이상 임대" : undefined);
    const start = startWith();
    if (!two) add("start", "2000년까지 임대 시작", `${law} ①`, !start ? "wait" : start <= X.a97.startTo ? "ok" : "fail", !start ? "임대 시작일을 넣어 주세요" : start <= X.a97.startTo ? `${fmtDate(start)} 임대 시작` : `${fmtDate(X.a97.startTo)}까지 임대를 시작해야 해요`);
    const end = endOf(false);
    j.from = term("영 §97 ⑤", start, end) || null;
    const reg = i.kind !== "none" && !!i.applied;
    const newBuy = buy && i.acquired >= X.a97.buyFrom && (o.how === "first" || o.how === "resale");
    /** 1994년까지 임대를 시작했으면 종전 법에 따라 사업계획승인을 받아 지은 임대주택만 5년 면제 */
    const oldLaw = !two && !!start && start <= X.a97.oldLawTo;
    if (!two && asksApproval(i)) {
      if (o.approved === "") add("approved", "사업계획승인 여부", `${law} ①`, "wait", `${fmtDate(X.a97.oldLawTo)}까지 임대를 시작했으면 이 답으로 면제(100%)와 50% 감면이 갈려요`);
      else add("approved", "사업계획승인 여부", `${law} ①`, "ok", o.approved === "yes" ? "종전 법에 따라 5년 이상 임대로 면제돼요" : "승인을 받지 않은 집은 5년이면 50%, 10년이면 면제예요");
    }
    const five = two || (oldLaw ? !buy && o.approved === "yes" : reg && (!buy || newBuy));
    const ten = !!start && (!end || fullMonths(start, end) >= X.exemptTerm);
    if (start && !five && ten) j.from = addMonths(start, X.exemptTerm);
    const free = five || ten;
    j.gain = free ? "양도세를 면제해요" : start ? "양도세 50%를 감면해요" : t.gain;
    if (!two && !free && start) j.notes.push(oldLaw ? "10년 이상 임대했거나, 사업계획승인을 받아 지은 임대주택이면 면제예요(법률 제5584호 부칙 제14조 제3항, 대법원 2025두32968)." : buy ? "10년 이상 임대했거나, 1995년 이후 새집을 사서 임대사업자로 등록했으면 면제예요." : "10년 이상 임대했거나, 임대사업자로 등록한 건설임대면 면제예요.");
    no3(true);
    j.also.push("다른 집을 팔 때 주택 수에서 제외", `감면세액에 농어촌특별세 ${X.farmTax}%`);
    j.notes.push(two ? "함께 임대하는 집은 새집이 아니어도 돼요. 신축임대주택 감면은 새집만 받아요." : "5호 모두 지은 때와 면적 요건을 갖춰야 하고, 5호보다 적게 임대한 기간은 빼고 세요. 돌아가신 분이 요건을 모두 갖춘 뒤 상속받은 집은 5호보다 적어도 돼요(국세청 기준-2024-법규재산-0062).");
    j.notes.push("세입자가 바뀌는 사이 빈 기간은 3개월까지 임대기간에 넣어요. 상속받은 집은 돌아가신 분의 임대기간을 합쳐요.");
    j.notes.push("세무서에 주택임대신고서를 내고, 팔 때 신고하면서 감면을 신청해야 해요. 신고서를 안 냈으면 임대차계약서 등으로 실제 임대를 입증해야 해요.");
    if (j.reqs.every((q) => q.status === "ok") && i.sold) j.calc = { kind: "exempt", rate: free ? 100 : 50 };
  } else if (t.id === "98") {
    // 계약일이나 취득일이 앞 기간(1997년까지)이면 제1항, 아니면 제3항
    const p = i.acquired < X.a98.secondFrom || (i.contracted && i.contracted <= X.a98.firstTo) ? "①" : "⑤";
    const first = p === "⑤" ? "법 §98 ③" : "법 §98 ①";
    resident(first);
    add("place", "서울 밖", `영 §98 ${p}`, !i.capital ? "ok" : o.seoul === "no" ? "ok" : o.seoul === "yes" ? "fail" : "wait", !i.capital ? "수도권 밖" : o.seoul === "yes" ? "서울에 있는 집은 받을 수 없어요" : o.seoul === "no" ? "수도권이지만 서울은 아니에요" : "서울에 있는지 골라 주세요");
    marked(`영 §98 ${p}1호`, `${p === "⑤" ? "1998.2.28." : "1995.10.31."} 현재 미분양 확인서`);
    how(`영 §98 ${p}2호`);
    j.from = addMonths(i.acquired, X.term);
    add("term", "5년 이상 보유 또는 임대", first, i.sold && i.sold < j.from ? "fail" : "ok", `${fmtDate(i.acquired)}부터 세어 ${fmtDate(j.from)}에 채워요`);
    j.gain = "양도세율 20%와 종합소득세 방식 중 골라요";
    const start = startWith();
    const end = endOf(false);
    no3(!!start && (!end || fullMonths(start, end) >= X.term));
    j.also.push("다른 집을 팔 때 주택 수에서 제외");
    j.notes.push(p === "①" ? "사업계획승인을 받아 지은 집이어야 하고, 민간임대·공공임대로 지은 집은 빠져요." : "사업계획승인을 받아 지은 집이어야 해요.");
    if (worst(j.reqs) === "ok" && i.sold) j.calc = { kind: "rate", rate: 20 };
  } else if (t.id === "na") {
    registered(mok, "시·군·구와 세무서");
    add("start", "2003.10.29.까지 임대 시작", mok, !o.rentFrom ? "wait" : startWith() <= X.na.startTo ? "ok" : "fail", !o.rentFrom ? "임대 시작일을 넣어 주세요" : startWith() <= X.na.startTo ? `${fmtDate(startWith())} 임대 시작` : `${fmtDate(X.na.startTo)}까지 임대한 집만 돼요`);
    units(mok, 2);
    price(mok, "취득 때 기준시가", o.stdPrice, X.na.price);
    j.from = term("영 §167의3 ③", both ? startWith(both) : "", endOf(true)) || null;
    j.until = i.apt && (!i.sold || i.sold >= R.aptDeadlineFrom) ? R.aptDeadline : null;
    if (j.until) j.notes.push(LATE_NOTE);
    if (j.until && i.sold > j.until) add("sale", "파는 날", "영 §167의3 ⑪", "fail", `양도 기한 ${fmtDate(j.until)}을 지났어요`);
    j.gain = "이 집을 팔 때 중과세율을 쓰지 않아요";
    j.surcharge = { ok: true, ref: mok, until: j.until };
    j.notes.push(HOME_NOTE);
    j.notes.push("임대사업자 등록을 2003.10.29.까지 했으면 사업자등록은 2004.6.30.까지 해도 돼요.");
  } else if (t.id === "ra") {
    how(mok);
    marked(mok, "미분양주택 확인서와 매매계약서 사본");
    price(mok, "취득 때 기준시가", o.stdPrice, X.ra.price);
    size(mok, "대지 298㎡·연면적 149㎡ 이하", i.area85 && i.apt);
    units(mok, 5, "같은 시·군에서 5호 이상 임대");
    registered(mok, "시·군·구와 세무서");
    // 기간·말소·양도 기한은 가목과 같은 규정(제1항제2호 단서, 사목, 제11항)을 따른다. 임대를 그만둔 날이 있으면 그날까지 센다
    const start = both ? startWith(both) : "";
    const cut = o.rentTo && start && fullMonths(start, o.rentTo) < X.term;
    if (!start || !r || cut) j.from = term("영 §167의3 ③", start, cut ? o.rentTo : "") || null;
    else {
      const x = surchargeAs({ ...r, leaseStart: start }, "가");
      for (const q of x.reqs) if (["term", "cancel", "sale"].includes(q.key)) j.reqs.push({ ...q, ref: `영 §167의3 ${q.ref}` });
      Object.assign(j, { from: x.from, until: x.until });
      j.notes.push(...x.notes);
    }
    j.gain = "이 집을 팔 때 중과세율을 쓰지 않아요";
    j.surcharge = { ok: true, ref: mok, until: j.until };
    j.notes.push(HOME_NOTE);
    j.notes.push("옛 매입임대(가목)가 5호 이상이거나 2003년 이전 등록 매입임대(나목)가 2호 이상이면 합쳐서 5호를 세요.");
  } else {
    // 제98조의6①1호·2호, 제98조의8
    const eight = t.id === "98-8";
    const sold1 = t.id === "98-6-1";
    const lim = eight ? X.a98_8 : X.a98_6;
    const D = eight ? "영 §98의7" : "영 §98의5";
    const item = eight ? `${law} ①` : `${law} ①${sold1 ? 1 : 2}호`;
    if (eight) resident(item);
    if (sold1) add("lease", "건설사가 2년 이상 임대", item, "ok", "2011.12.31.까지 임대계약을 맺어 2년 이상 임대한 집");
    else how(item);
    marked(eight ? `${D} ⑧1호` : `${D} ⑥1호`, "준공 후 미분양 확인 날인이 있는 매매계약서");
    price(eight ? `${D} ②1호` : `${D} ②`, eight ? "실제 산 값" : sold1 ? "건설사가 처음 임대할 때 기준시가" : "취득 때 기준시가", eight ? o.dealPrice : o.stdPrice, lim.price);
    size(eight ? `${D} ②1호` : `${D} ②`, `연면적(공동주택은 전용) ${lim.area}㎡ 이하`, i.area85);
    if (!sold1) {
      registered(item, "시·군·구와 세무서");
      const T = `${fmtDate(lim.leaseTo)}까지 임대계약`;
      const early = !!o.rentFrom && o.rentFrom <= lim.leaseTo;
      const signed = early ? o.rentFrom : o.rentFrom ? o.leaseSigned : "";
      add("lease", T, item, !o.rentFrom ? "wait" : !signed ? "wait" : signed <= lim.leaseTo ? "ok" : "fail", !o.rentFrom ? "임대 시작일을 넣어 주세요" : !signed ? "임대 시작이 기한 뒤라 임대계약일을 넣어 주세요" : signed <= lim.leaseTo ? `${fmtDate(signed)} ${early ? "임대 시작" : "계약"}` : `${fmtDate(signed)} 계약이라 기한을 넘겼어요`);
      j.from = term(`${D} ⑤`, both ? startWith(both) : "", endOf(true)) || null;
    }
    const five = addMonths(i.acquired, X.term);
    const cut = sold1 && !!i.sold && i.sold <= five;
    j.gain = cut ? "양도세 50%를 감면해요" : "취득 후 5년간 생긴 양도소득의 50%를 빼요";
    if (sold1 && !i.sold) j.notes.push(`${fmtDate(five)}까지 팔면 5년 안이라 양도세 50%를 감면하고, 그 뒤에 팔면 5년간 생긴 양도소득의 50%를 빼요.`);
    no5();
    j.also.push("다른 집을 팔 때 주택 수에서 제외", `감면세액에 농어촌특별세 ${X.farmTax}%`);
    if (!cut) j.notes.push("5년간 생긴 양도소득은 취득 때, 5년 되는 날, 양도 때 기준시가로 나눠 계산해요(조세특례제한법 시행령 제40조 제1항).");
    if (!eight) j.notes.push("장기보유특별공제는 표 1(1세대 1주택 요건을 갖추면 표 2), 세율은 기본세율을 써요(제98조의6 제3항).");
    j.notes.push(eight ? "2014년까지 맺은 계약을 해제한 사람과 그 가족이 2015년에 다시 산 집은 빠져요." : "준공 뒤 누가 입주했던 집, 계약을 해제하고 본인이나 가족이 다시 산 집, 다른 집으로 바꿔 계약한 집은 빠져요.");
    if (worst(j.reqs) === "ok" && i.sold) j.calc = { kind: "first5", way: cut ? "tax" : "deduct", rate: 50, from: i.acquired };
  }
  j.verdict = worst(j.reqs);
  if (j.verdict !== "ok") j.surcharge.ok = false;
  return j;
}

const LATE_NOTE = "아파트라도 도시형 생활주택은 이 중과 배제 양도 기한이 없고, 재건축·재개발 인가를 받았거나 2027년에 새로 조정대상지역이 된 곳이면 기한이 더 늦어질 수 있어요(소득세법 시행령 제167조의3 제3호·제11항).";
const HOME_NOTE = "살던 집 비과세(소득세법 시행령 제155조 제20항)에서도 임대주택으로 봐요. 그 결과는 \"받을 수 있는 혜택\"의 살던 집 비과세 줄에 있어요.";
