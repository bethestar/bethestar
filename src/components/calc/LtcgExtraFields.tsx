"use client";

/**
 * 양도소득세 계산기(LtcgCalc)의 펼침 칸: 다른 집(다주택 중과), 임대등록, 비사업용 토지, 토지·건물 나누기.
 * 칸마다 상태·입력 변환·화면을 함께 둔다. 변환은 남은 칸 이름을 missing 에 더하고 계산 입력을 돌려준다.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { LtcgInput, LtcgResult, SplitInput } from "@/lib/calc/ltcg";
import type { HomeTag, Holding } from "@/lib/calc/multiHomeSurcharge";
import { houseSiteTimes, type LandExemption, type SiteZone } from "@/lib/calc/nonBusinessLand";
import { EXCLUSION_GRACE, isGraceListed, isLocalZone, MULTI_HOME, periodOn } from "@/data/tax-tables/multiHomeRules";
import { adjustmentArea } from "@/lib/realty/regions";
import { speculationArea } from "@/lib/realty/speculation";
import type { StdPlace } from "@/lib/realty/stdAt";
import { Chip, DateInput, Field, MoneyInput, NumberInput, Segmented, Select } from "./CalcKit";
import { RENTAL_TYPE_INITIAL, RENTAL_TYPE_KEY, rentalInput } from "./rentalTypeState";
import { NO_STD, StdPriceField, stdValue } from "./StdPriceField";

const two = "grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3";
const hintCls = "text-xs leading-relaxed text-gray-400";
const linkCls = "font-medium text-brand-700 hover:underline";
type Need = <T>(v: T | null | "", name: string, empty: T) => T;
type YesNo = "unknown" | "no" | "yes";
const yn = (v: YesNo) => (v === "unknown" ? undefined : v === "yes");

/** 화살표가 보이는 고르기 칸 */
export function Pick<T extends string>(p: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <span className="relative block">
      <Select ariaLabel={p.label} value={p.value} onChange={p.onChange} options={p.options} />
      <span aria-hidden className="pointer-events-none absolute right-3 top-2 text-gray-400">⌄</span>
    </span>
  );
}
function Ask({ q, children }: { q: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[13px] font-medium text-gray-600">{q}</p>
      {children}
    </div>
  );
}
const YES_NO: { value: YesNo; label: string }[] = [
  { value: "unknown", label: "몰라요" },
  { value: "no", label: "아니요" },
  { value: "yes", label: "맞아요" },
];

/* ── 다른 집도 있음 (다주택 중과) ─────────────────────────── */

type TagKey = "none" | HomeTag["type"] | "minor" | "newHome";
interface TagState {
  tag: TagKey;
  /** 상속개시일·취득일·사유 해소일·확정판결일·그만둔 날 */
  tagOn: string;
  /** 2021.2.16.까지 양도: 감면주택 조문 */
  art: "" | "77" | "99" | "other";
}
interface Other extends TagState {
  kind: Holding["kind"];
  /** 서울·광역시·경기·세종의 동 지역 밖(제1호) */
  local: boolean;
  price: number | null;
  acquired: string;
  spouse: boolean;
  elder: boolean;
}
const NO_TAG: TagState = { tag: "none", tagOn: "", art: "" };
const NEW_OTHER: Other = { ...NO_TAG, kind: "house", local: false, price: null, acquired: "", spouse: false, elder: false };
export const MULTI_INITIAL = {
  others: [NEW_OTHER] as Other[],
  ...NO_TAG,
  /** 주소가 없을 때 직접 고르는 값 */
  adjusted: "unknown" as YesNo,
  local: false,
  price: null as number | null,
  redev: "unknown" as YesNo,
  contracted: "",
  depositOn: "",
  permitArea: "unknown" as YesNo,
  permitApplied: "",
  permitted: false,
  before: false,
  filed: "",
  married: false,
  marriedOn: "",
  elders: false,
  eldersOn: "",
  /** 계정에 저장할 때 주소 대신 남긴 값: 2026.5.9. 뒤 양도 기한이 긴 지역인지 */
  listed: false,
};
export type MultiState = typeof MULTI_INITIAL;

const TAGS: { value: TagKey; label: string; date?: string; hint?: string; own?: boolean; other?: boolean }[] = [
  { value: "none", label: "해당 없음" },
  { value: "rental", label: "장기임대주택", hint: "의무임대기간·기준시가·5% 이내 인상 등 요건을 갖춘 집" },
  { value: "inherited", label: "상속받은 집", date: "상속개시일", hint: "상속개시일부터 5년 안, 공동상속은 지분이 가장 큰 상속인" },
  { value: "minor", label: "공동상속 소수지분", hint: "상속 때 지분이 가장 크지 않은 상속인" },
  { value: "reduced", label: "조특법 감면주택", hint: "제77조·제98조의2~3·5~8·제99조~제99조의3 감면을 받는 집" },
  { value: "legacyRental", label: "옛 감면 임대주택", hint: "조특법 제97조·제97조의2·제98조, 5년 이상 임대한 국민주택" },
  { value: "newHome", label: "주택 수에서 빼는 새 주택", hint: "2024년 이후 소형 신축, 지방 미분양, 인구감소지역 주택 등 요건을 갖춘 집" },
  { value: "study", label: "취학·근무·요양으로 산 집", date: "사유가 끝난 날", hint: "3억원 이하, 1년 이상 거주한 집. 사유가 계속되면 날짜를 비우세요" },
  { value: "outsideCapital", label: "취학·근무로 산 수도권 밖 집", hint: "소득세법 시행령 제155조 제8항의 집", own: false },
  { value: "foreclosure", label: "저당권 실행·대물변제로 얻은 집", date: "그 집 취득일", hint: "취득일부터 3년 안" },
  { value: "lawsuit", label: "소유권 소송 중이거나 소송으로 얻은 집", date: "확정판결일", hint: "소송 중이면 날짜를 비우세요" },
  { value: "daycare", label: "어린이집", date: "그만둔 날", hint: "5년 이상 운영. 운영 중이면 날짜를 비우세요" },
  { value: "employee", label: "사원용 주택", hint: "종업원에게 10년 이상 무상 제공" },
  { value: "heritage", label: "국가유산주택" },
];
const dateNeeded = (t: TagKey) => t === "inherited" || t === "foreclosure";
function tagOf(t: TagState, need: Need, name: string): HomeTag | undefined {
  const on = dateNeeded(t.tag) ? need(t.tagOn, `${name}의 ${TAGS.find((x) => x.value === t.tag)!.date}`, "") : t.tagOn || undefined;
  switch (t.tag) {
    case "none":
    case "minor":
    case "newHome":
      return undefined;
    case "inherited":
    case "foreclosure":
      return { type: t.tag, on: on! };
    case "rental":
    case "legacyRental":
    case "employee":
      return { type: t.tag, met: true };
    case "reduced":
      return { type: t.tag, ...(t.art && { art: t.art }) };
    case "study":
      return { type: t.tag, met: true, resolved: on };
    case "lawsuit":
      return { type: t.tag, judged: on };
    case "daycare":
      return { type: t.tag, met: true, ended: on };
    default:
      return { type: t.tag };
  }
}

interface MultiCtx {
  /** 팔 집의 주소 */
  place: StdPlace | null;
  sale: string;
  /** 주소로 아는 양도 때 기준시가 */
  std: number | null;
}
const zoneOf = (c: MultiCtx) => (c.place ? isLocalZone(c.place.ldName, c.sale) : null);
/** 양도일 현재 조정대상지역(2018.3.31.까지는 투기지역). 주소로 못 가리면 null */
function areaAt(c: MultiCtx): boolean | null {
  if (!c.place || !c.sale) return null;
  const v = (periodOn("adjusted", c.sale) ? adjustmentArea : speculationArea)(c.place.ldName, c.sale).verdict;
  return v === "yes" ? true : v === "no" || v === "na" ? false : null;
}
/** 2026.5.10. 뒤 양도의 계약 시기 특례(제12호의2 나목·다목)를 볼 때인지 */
const graceEra = (sale: string) => sale > EXCLUSION_GRACE.by && sale <= EXCLUSION_GRACE.lateContractUntilListed;
const filedEra = (sale: string) => sale >= "2026-05-10" && sale <= "2026-12-31";

export function readMulti(s: MultiState, c: MultiCtx, need: Need): NonNullable<LtcgInput["multi"]> {
  const area = areaAt(c) ?? yn(s.adjusted);
  const era = periodOn("adjusted", c.sale || "2026-12-22");
  const price = c.std ?? s.price ?? undefined;
  return {
    ...(era ? { adjusted: area } : { designated: area }),
    // 공고 전 계약은 날짜 없이 고르므로, 공고일까지 계약한 것으로 같은 날을 넣는다
    ...(s.before && { noticeOn: c.sale, contracted: c.sale, depositOn: c.sale }),
    ...(!s.before && graceEra(c.sale) && s.contracted && {
      contracted: s.contracted, depositOn: s.depositOn || s.contracted, permitArea: yn(s.permitArea),
      ...(s.permitArea === "yes" && { permitApplied: s.permitApplied || undefined, permitted: s.permitted }),
      graceListed: c.place ? isGraceListed(c.place.ldName) : s.listed,
    }),
    ...(filedEra(c.sale) && s.filed && { filed: s.filed }),
    ...(s.married && s.marriedOn && { marriedOn: s.marriedOn }),
    ...(s.elders && s.eldersOn && { eldersMergedOn: s.eldersOn }),
    home: {
      local: zoneOf(c) ?? s.local, price,
      ...(price !== undefined && price <= MULTI_HOME.smallPriceMax && { redevZone: yn(s.redev) }),
      ...(s.tag === "minor" && { minorShare: true }), ...(s.tag === "newHome" && { newHome: true }),
      tag: tagOf(s, need, "팔 집"),
    },
    others: s.others.map((o, k) => ({
      kind: o.kind, local: o.local, price: o.local ? (o.price ?? undefined) : undefined, acquired: o.acquired || undefined,
      ...(s.married && { spouse: o.spouse }), ...(s.elders && { elder: o.elder }),
      ...(o.tag === "minor" && { minorShare: true }), ...(o.tag === "newHome" && { newHome: true }),
      tag: o.kind === "house" ? tagOf(o, need, `다른 집 ${k + 1}`) : undefined,
    })),
  };
}

/** 계정에 저장할 값: 주소로 아는 지역·기준시가를 고른 답으로 남긴다 */
export function keepMulti(s: MultiState, c: MultiCtx): MultiState {
  const area = areaAt(c);
  return { ...s, ...(area !== null && { adjusted: area ? ("yes" as const) : ("no" as const) }), local: zoneOf(c) ?? s.local, price: c.std ?? s.price, listed: c.place ? isGraceListed(c.place.ldName) : s.listed };
}

function TagFields({ value: t, set, name, sale }: { value: TagState; set: (p: Partial<TagState>) => void; name: string; sale: string }) {
  const row = TAGS.find((x) => x.value === t.tag)!;
  return (
    <>
      <Field label="해당하면 고르세요" hint={row.hint}>
        <Pick label={`${name}: 중과에서 빠지는 사유`} value={t.tag} onChange={(tag) => set({ tag, tagOn: "" })} options={TAGS} />
      </Field>
      {row.date && (
        <Field label={row.date}>
          <DateInput ariaLabel={`${name}: ${row.date}`} value={t.tagOn} onChange={(tagOn) => set({ tagOn })} />
        </Field>
      )}
      {t.tag === "reduced" && sale !== "" && !periodOn("reduced77", sale) && (
        <Field label="감면 조문" hint="2021.2.16.까지 판 집은 조문에 따라 달라요">
          <Pick label={`${name}: 감면 조문`} value={t.art} onChange={(art) => set({ art })} options={[{ value: "", label: "고르세요" }, { value: "99", label: "제99조·제99조의3" }, { value: "77", label: "제77조" }, { value: "other", label: "그 밖" }]} />
        </Field>
      )}
    </>
  );
}

export function MultiFields({ s, set, ctx: c, result: r }: { s: MultiState; set: (p: Partial<MultiState>) => void; ctx: MultiCtx; result: LtcgResult["multi"] }) {
  const patch = (k: number, p: Partial<Other>) => set({ others: s.others.map((o, n) => (n === k ? { ...o, ...p } : o)) });
  const area = areaAt(c);
  const zone = zoneOf(c);
  const era = periodOn("adjusted", c.sale || "2026-12-22");
  const areaName = era ? "조정대상지역" : "투기지역";
  const price = c.std ?? s.price;
  const line = r && multiLine(r);
  return (
    <div className="space-y-3">
      <p className={hintCls}>양도일에 세대가 가진 다른 주택·입주권·분양권을 모두 넣으세요. 같은 날 여러 채를 팔면 먼저 판 것으로 정한 집은 빼요.</p>
      {s.others.map((o, k) => {
        const name = `다른 집 ${k + 1}`;
        return (
          <div key={k} data-other={k} className="space-y-3 rounded-xl border border-gray-200 p-3">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-gray-800">{name}</p>
              <button type="button" aria-label={`${name} 빼기`} onClick={() => set({ others: s.others.filter((_, n) => n !== k) })} className="py-1 text-xs text-gray-500 hover:text-gray-900 hover:underline print:hidden">빼기</button>
            </div>
            <Segmented ariaLabel={`${name} 종류`} value={o.kind} onChange={(kind) => patch(k, { kind })} options={[{ value: "house", label: "주택" }, { value: "right", label: "입주권" }, { value: "presale", label: "분양권" }]} />
            <div className="flex flex-wrap gap-2">
              <Chip on={o.local} onClick={() => patch(k, { local: !o.local })}>지방·읍면 지역</Chip>
              {s.married && <Chip on={o.spouse} onClick={() => patch(k, { spouse: !o.spouse })}>배우자 쪽 집</Chip>}
              {s.elders && <Chip on={o.elder} onClick={() => patch(k, { elder: !o.elder })}>합친 부모 쪽 집</Chip>}
            </div>
            <div className={two}>
              <Field label={o.kind === "presale" ? "분양계약일" : "취득일"}>
                <DateInput ariaLabel={`${name} 취득일`} value={o.acquired} onChange={(acquired) => patch(k, { acquired })} />
              </Field>
              {o.local && (
                <Field label={o.kind === "house" ? "양도일의 기준시가" : o.kind === "right" ? "종전 집 가격" : "공급가격"} hint="3억원 이하면 수에서 빠짐">
                  <MoneyInput ariaLabel={`${name} 가격`} value={o.price} onChange={(v) => patch(k, { price: v })} />
                </Field>
              )}
            </div>
            {o.kind === "house" && <TagFields value={o} set={(p) => patch(k, p)} name={name} sale={c.sale} />}
          </div>
        );
      })}
      <button type="button" onClick={() => set({ others: [...s.others, NEW_OTHER] })} className="min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm font-medium text-gray-600 hover:border-gray-400 print:hidden">
        + 다른 집 추가
      </button>
      <p className="pt-1 text-[13px] font-semibold text-gray-800">팔 집</p>
      {area === null ? (
        <Ask q={`양도일에 ${areaName}인가요`}>
          <Segmented ariaLabel={`양도일 ${areaName}`} value={s.adjusted} onChange={(adjusted) => set({ adjusted })} options={YES_NO} />
          {!c.place && <p className={`mt-1 ${hintCls}`}>위에서 주소를 찾으면 자동으로 확인해요.</p>}
        </Ask>
      ) : (
        <p data-area={area ? "yes" : "no"} className="text-[13px] text-gray-600">양도일 기준 <b className="font-medium text-gray-900">{areaName}{area ? "" : " 아님"}</b></p>
      )}
      {area !== false && (
        <>
          {zone === null && <Chip on={s.local} onClick={() => set({ local: !s.local })}>지방·읍면 지역</Chip>}
          {c.std === null && (
            <Field label="양도 때 기준시가" hint="지방 3억원 이하, 1억원 이하면 중과에서 빠질 수 있음">
              <MoneyInput ariaLabel="팔 집의 양도 때 기준시가" value={s.price} onChange={(v) => set({ price: v })} />
            </Field>
          )}
          {price !== null && price <= MULTI_HOME.smallPriceMax && (
            <Ask q="정비구역·소규모정비 사업시행구역 안인가요">
              <Segmented ariaLabel="정비구역 안" value={s.redev} onChange={(redev) => set({ redev })} options={YES_NO} />
            </Ask>
          )}
          <TagFields value={s} set={set} name="팔 집" sale={c.sale} />
          <div className="flex flex-wrap gap-2">
            {periodOn("notice", c.sale || "2026-12-22") && <Chip on={s.before} onClick={() => set({ before: !s.before })}>지역 공고 전에 계약금 받음</Chip>}
            <Chip on={s.married} onClick={() => set({ married: !s.married })}>혼인 5년 안</Chip>
            {c.sale !== "" && c.sale <= "2023-02-27" && <Chip on={s.elders} onClick={() => set({ elders: !s.elders })}>부모와 합가 10년 안</Chip>}
          </div>
          {(s.married || s.elders) && (
            <div className={two}>
              {s.married && <Field label="혼인한 날"><DateInput ariaLabel="혼인한 날" value={s.marriedOn} onChange={(marriedOn) => set({ marriedOn })} /></Field>}
              {s.elders && <Field label="세대를 합친 날"><DateInput ariaLabel="세대를 합친 날" value={s.eldersOn} onChange={(eldersOn) => set({ eldersOn })} /></Field>}
            </div>
          )}
          {graceEra(c.sale) && !s.before && (
            <div className="space-y-3">
              <div className={two}>
                <Field label="매매계약일" hint="2026.5.9.까지 계약했으면 중과에서 빠질 수 있음"><DateInput ariaLabel="매매계약일" value={s.contracted} onChange={(contracted) => set({ contracted })} /></Field>
                <Field label="계약금을 다 받은 날"><DateInput ariaLabel="계약금을 다 받은 날" value={s.depositOn} onChange={(depositOn) => set({ depositOn })} emptyDate={s.contracted || undefined} /></Field>
              </div>
              {s.contracted && (
                <Ask q="토지거래허가 대상인가요">
                  <Segmented ariaLabel="토지거래허가 대상" value={s.permitArea} onChange={(permitArea) => set({ permitArea })} options={YES_NO} />
                </Ask>
              )}
              {s.contracted && s.permitArea === "yes" && (
                <>
                  <Field label="허가 신청일"><DateInput ariaLabel="허가 신청일" value={s.permitApplied} onChange={(permitApplied) => set({ permitApplied })} /></Field>
                  <Chip on={s.permitted} onClick={() => set({ permitted: !s.permitted })}>허가받음</Chip>
                </>
              )}
            </div>
          )}
          {filedEra(c.sale) && (
            <Field label="신고(예정)일" hint="2027.1.1. 이후 신고하면 중과가 5·10%p로 낮아질 수 있음"><DateInput ariaLabel="신고일" value={s.filed} onChange={(filed) => set({ filed })} /></Field>
          )}
        </>
      )}
      {line && <p data-multi={r.verdict} className={`rounded-xl px-3 py-2 text-[13px] leading-relaxed ${r.verdict === "none" ? "bg-gray-50 text-gray-700" : "bg-amber-50 text-amber-900"}`}>{line}</p>}
    </div>
  );
}
/** 판정 한 줄. 결과 표와 같은 말을 쓴다 */
export function multiLine(r: NonNullable<LtcgResult["multi"]>): string {
  if (r.verdict === "none") return `중과 아님: ${r.reason}`;
  if (r.verdict === "old") return "2017년 전 양도라 판정하지 않음";
  const rate = r.plus ? `기본세율 + ${r.plus}%p` : "기본세율(2009.3.16.~2012.12.31. 취득)";
  return `${r.verdict === "check" ? "확인할 것이 남아 중과로 계산" : "중과 대상"}: ${rate}${r.ltdExcluded ? ", 장기보유특별공제 없음" : ""}`;
}

/* ── 임대등록한 집 ─────────────────────────────────────── */

export const RENTAL_INITIAL = {
  kind: "973" as "973" | "974" | "975",
  rate973: "70" as "50" | "70",
  add974: "2" as "2" | "4" | "6" | "8" | "10",
  start: "",
  end: "",
  stdAcq: NO_STD,
  stdStart: NO_STD,
  stdEnd: NO_STD,
  stdSale: NO_STD,
};
export type RentalState = typeof RENTAL_INITIAL;
interface RentalCtx {
  place: StdPlace | null;
  acq: string;
  sale: string;
}
export function readRental(s: RentalState, c: RentalCtx, need: Need): NonNullable<LtcgInput["rental"]> {
  const std = (e: typeof NO_STD, date: string, name: string) => need(stdValue(e, c.place, date) || null, `${name} 기준시가`, 0);
  if (s.kind === "974") return { kind: "974", rate: Number(s.add974), std: { acquired: 0, rentStart: 0, rentEnd: 0, sale: 0 } };
  if (s.kind === "973") need(s.start, "임대 시작일", "");
  return {
    kind: s.kind,
    rate: s.kind === "973" ? Number(s.rate973) : 100,
    std: {
      acquired: std(s.stdAcq, c.acq, "취득 때"),
      rentStart: s.kind === "973" ? std(s.stdStart, s.start, "임대 시작 때") : 0,
      rentEnd: std(s.stdEnd, s.end || c.sale, "임대 끝 때"),
      sale: std(s.stdSale, c.sale, "양도 때"),
    },
  };
}
const LAW_OF = { "973": "97-3", "974": "97-4", "975": "97-5" } as const;
export function RentalFields({ s, set, ctx: c }: { s: RentalState; set: (p: Partial<RentalState>) => void; ctx: RentalCtx }) {
  const [msg, setMsg] = useState("");
  // 유형 찾기 규칙은 누를 때만 받는다
  const load = async () => {
    try {
      const raw = localStorage.getItem(RENTAL_TYPE_KEY);
      if (!raw) return setMsg("유형 찾기에 넣은 내용이 없어요. 먼저 유형을 찾아 주세요.");
      const { findRentalType } = await import("@/lib/calc/rentalType");
      const saved = rentalInput({ ...RENTAL_TYPE_INITIAL, ...JSON.parse(raw) });
      if (saved.acquired && c.acq && saved.acquired !== c.acq) return setMsg("유형 찾기의 취득일이 이 집과 달라요. 같은 집인지 확인해 주세요.");
      const hits = findRentalType({ ...saved, acquired: c.acq || saved.acquired, sold: c.sale || saved.sold }).benefits.filter((b) => b.calc && b.id.startsWith("97-"));
      if (!hits.length) return setMsg("이 양도일에 받을 수 있는 공제·감면이 없거나, 유형 찾기에 빈칸이 있어요.");
      const b = hits[0];
      const kind = b.id.replace("-", "") as RentalState["kind"];
      const rate = String(b.calc!.rate);
      set({
        kind, start: b.calc!.start, end: b.calc!.end === c.sale ? "" : b.calc!.end,
        ...(kind === "973" && { rate973: rate as RentalState["rate973"] }), ...(kind === "974" && { add974: rate as RentalState["add974"] }),
      });
      setMsg(`${b.name}로 채웠어요.${b.verdict === "check" ? " 유형 찾기에 확인할 요건이 남아 있어요." : ""}${hits.length > 1 ? ` ${hits.slice(1).map((x) => x.name).join(", ")}도 되니 바꿔서 비교해 보세요.` : ""}`);
    } catch {
      setMsg("불러오지 못했어요. 아래에 직접 골라 주세요.");
    }
  };
  const std = (k: "stdAcq" | "stdStart" | "stdEnd" | "stdSale", label: string, date: string) => (
    <StdPriceField label={label} value={s[k]} onChange={(v) => set({ [k]: v })} place={c.place} date={date} />
  );
  return (
    <div className="space-y-3">
      <button type="button" onClick={load} className="min-h-11 w-full rounded-xl border border-dashed border-gray-300 px-3 text-sm text-gray-600 hover:border-gray-400 hover:text-gray-900 print:hidden">
        유형 찾기 결과 불러오기
      </button>
      {msg && <p role="status" className="text-xs leading-relaxed text-gray-600">{msg}</p>}
      <p className={hintCls}>
        요건은 <Link href="/calculator/rental-type" className={linkCls}>임대주택 유형 찾기</Link>에서 확인하고, 여기서는 받을 수 있는 혜택만 고르세요.
      </p>
      <Field label="받을 혜택">
        <Pick
          label="임대주택 혜택"
          value={s.kind}
          onChange={(kind) => set({ kind })}
          options={[
            { value: "973", label: "임대기간 공제 50·70% (제97조의3)" },
            { value: "974", label: "공제율 추가 2~10%p (제97조의4)" },
            { value: "975", label: "임대기간 100% 감면 (제97조의5)" },
          ]}
        />
      </Field>
      {s.kind === "973" && <Segmented ariaLabel="공제율" value={s.rate973} onChange={(rate973) => set({ rate973 })} options={[{ value: "50", label: "50% (8년 이상)" }, { value: "70", label: "70% (10년 이상)" }]} />}
      {s.kind === "974" && <Segmented ariaLabel="추가 공제율" value={s.add974} onChange={(add974) => set({ add974 })} options={(["2", "4", "6", "8", "10"] as const).map((value) => ({ value, label: `${value}%p` }))} />}
      {s.kind === "974" && <p className={hintCls}>임대 6년 이상 2%p, 1년마다 2%p씩, 10년 이상 10%p</p>}
      {s.kind !== "974" && (
        <>
          <div className={two}>
            {s.kind === "973" && <Field label="임대 시작일" hint="등록·사업자등록·임대 중 늦은 날"><DateInput ariaLabel="임대 시작일" value={s.start} onChange={(start) => set({ start })} /></Field>}
            <Field label="임대 끝난 날"><DateInput ariaLabel="임대 끝난 날" value={s.end} onChange={(end) => set({ end })} emptyDate={c.sale || undefined} /></Field>
          </div>
          <div className={two}>
            {std("stdAcq", "취득 때 기준시가", c.acq)}
            {s.kind === "973" && std("stdStart", "임대 시작 때 기준시가", s.start)}
            {std("stdEnd", "임대 끝 때 기준시가", s.end || c.sale)}
            {std("stdSale", "양도 때 기준시가", c.sale)}
          </div>
        </>
      )}
      <Link href={`/tax/tax-incentive/law#a${LAW_OF[s.kind]}`} className={`inline-block text-xs ${linkCls} print:hidden`}>조세특례제한법 제97조의{s.kind.slice(2)} 보기</Link>
    </div>
  );
}

/* ── 비사업용 토지 ─────────────────────────────────────── */

export const NONBIZ_INITIAL = {
  mode: "all" as "all" | "spans",
  spans: [{ from: "", to: "" }],
  exempt: "none" as "none" | LandExemption["type"],
  noticeOn: "",
  city: false,
  auction: false,
  judgedOn: "",
  part: false,
  total: null as number | null,
  non: null as number | null,
};
export type NonBizState = typeof NONBIZ_INITIAL;
const EXEMPTS: { value: NonBizState["exempt"]; label: string; hint?: string }[] = [
  { value: "none", label: "해당 없음" },
  { value: "taken", label: "협의매수·수용", hint: "취득일이 사업인정고시일 5년 전(2021.5.3.까지 고시는 2년 전)이면 사업용. 상속은 돌아가신 분의 취득일로 봄" },
  { value: "parents8", label: "부모·배우자가 8년 자경한 땅을 상속·증여받음", hint: "농지·임야·목장, 땅 소재지에 살며 직접 경작한 8년" },
  { value: "farmInherit", label: "상속받은 농지(5년 안 양도)", hint: "상속개시일부터 5년 안에 파는 농지" },
  { value: "clan", label: "종중 농지", hint: "2005년까지 취득한 것" },
  { value: "rule", label: "시행규칙의 그 밖의 사유", hint: "소득세법 시행규칙 제83조의5 제4항" },
];
export function readNonBiz(s: NonBizState, sale: string, need: Need): NonNullable<LtcgInput["nonBiz"]> {
  const exempt: LandExemption | undefined =
    s.exempt === "none" ? undefined : s.exempt === "taken" ? { type: "taken", noticeOn: need(s.noticeOn, "사업인정고시일", "") } : s.exempt === "parents8" ? { type: "parents8", city: s.city } : { type: s.exempt };
  return {
    mode: s.mode,
    ...(s.mode === "spans" && { spans: s.spans.filter((x) => x.from).map((x) => ({ from: x.from, to: x.to || null })) }),
    ...(s.auction && { judgedOn: need(s.judgedOn, "최초 경매기일·공매일", "") || sale }),
    ...(exempt && { exempt }),
    ...(s.part && { area: { total: need(s.total, "전체 면적", 0), non: need(s.non, "비사업용 면적", 0) } }),
  };
}
export function NonBizFields({ s, set, sale, result: r }: { s: NonBizState; set: (p: Partial<NonBizState>) => void; sale: string; result: LtcgResult["nonBiz"] }) {
  const patch = (k: number, p: Partial<{ from: string; to: string }>) => set({ spans: s.spans.map((x, n) => (n === k ? { ...x, ...p } : x)) });
  const row = EXEMPTS.find((x) => x.value === s.exempt)!;
  return (
    <div className="space-y-3">
      <Segmented ariaLabel="비사업용 기간" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: "all", label: "내내 비사업용" }, { value: "spans", label: "기간으로 판정" }]} />
      {s.mode === "spans" && (
        <>
          <p className={hintCls}>
            사업에 쓴 기간을 넣으면 <Link href="/tax/income-tax/enforcement-decree#a168-6" className={linkCls}>기간기준</Link>으로 판정해요. 농지는 근처에 살며 직접 경작한 기간, 그 밖의 땅은 재산세 별도합산·분리과세였던 기간 등이에요. 사용 금지·제한, 건축 중처럼 부득이한 기간도 넣으세요.
          </p>
          {s.spans.map((x, k) => (
            <div key={k}>
              <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2">
                <Field label="사업에 쓴 시작일"><DateInput ariaLabel={`${k + 1}번째 사업에 쓴 시작일`} value={x.from} onChange={(from) => patch(k, { from })} /></Field>
                <Field label="끝난 날"><DateInput ariaLabel={`${k + 1}번째 사업에 쓴 끝난 날`} value={x.to} onChange={(to) => patch(k, { to })} emptyDate={sale || undefined} /></Field>
              </div>
              {s.spans.length > 1 && (
                <div className="flex justify-end text-xs print:hidden">
                  <button type="button" aria-label={`${k + 1}번째 기간 빼기`} onClick={() => set({ spans: s.spans.filter((_, n) => n !== k) })} className="py-1.5 text-gray-500 hover:text-gray-900 hover:underline">빼기</button>
                </div>
              )}
            </div>
          ))}
          <button type="button" onClick={() => set({ spans: [...s.spans, { from: "", to: "" }] })} className="min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm font-medium text-gray-600 hover:border-gray-400 print:hidden">+ 기간 추가</button>
        </>
      )}
      <Field label="사업용으로 봐주는 사유" hint={row.hint}>
        <Pick label="비사업용으로 보지 않는 사유" value={s.exempt} onChange={(exempt) => set({ exempt })} options={EXEMPTS} />
      </Field>
      {s.exempt === "taken" && <Field label="사업인정고시일"><DateInput ariaLabel="사업인정고시일" value={s.noticeOn} onChange={(noticeOn) => set({ noticeOn })} /></Field>}
      <div className="flex flex-wrap gap-2">
        {s.exempt === "parents8" && <Chip on={s.city} onClick={() => set({ city: !s.city })}>양도 때 도시지역(녹지·개발제한 제외)</Chip>}
        {s.mode === "spans" && <Chip on={s.auction} onClick={() => set({ auction: !s.auction })}>경매·공매로 팔림</Chip>}
        <Chip on={s.part} onClick={() => set({ part: !s.part })}>일부 면적만</Chip>
      </div>
      {s.mode === "spans" && s.auction && <Field label="최초 경매기일·공매일" hint="이 날을 양도일로 보고 판정"><DateInput ariaLabel="최초 경매기일·공매일" value={s.judgedOn} onChange={(judgedOn) => set({ judgedOn })} /></Field>}
      {s.part && (
        <div className={two}>
          <Area label="전체 면적" value={s.total} onChange={(total) => set({ total })} />
          <Area label="비사업용 면적" value={s.non} onChange={(non) => set({ non })} />
        </div>
      )}
      {r && <p data-nonbiz={r.nonBiz ? "yes" : "no"} className={`rounded-xl px-3 py-2 text-[13px] leading-relaxed ${r.nonBiz ? "bg-amber-50 text-amber-900" : "bg-gray-50 text-gray-700"}`}>{r.nonBiz ? "비사업용 토지" : "비사업용 아님"}: {r.why}</p>}
    </div>
  );
}
function Area({ label, value, onChange, hint }: { label: string; value: number | null; onChange: (v: number | null) => void; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <NumberInput ariaLabel={label} unit="㎡" min={0} max={10_000_000} step={0.01} value={value} onChange={onChange} />
    </Field>
  );
}

/* ── 토지·건물 나눠 계산 ───────────────────────────────── */

/** 주택이 아닌 건물의 배율(지방세법 시행령 제101조②) */
const BUILDING_ZONES = [
  { value: "3", label: "준주거·상업지역 3배" },
  { value: "4", label: "일반주거·공업·미계획 4배" },
  { value: "5", label: "전용주거지역 5배" },
  { value: "7", label: "녹지·도시지역 밖 7배" },
] as const;
export const SPLIT_INITIAL = {
  how: "separate" as "separate" | "together",
  landAcq: "",
  landKnown: true,
  landCost: null as number | null,
  landStdAcq: null as number | null,
  landCapex: null as number | null,
  /** 계약서에 토지 가액이 나눠 적혀 있는지 */
  priced: false,
  landPrice: null as number | null,
  saleLand: null as number | null,
  saleBld: null as number | null,
  acqLand: null as number | null,
  acqBld: null as number | null,
  given: "land" as "land" | "building",
  rebuilt: false,
  priorFrom: "",
  priorTo: "",
  wide: false,
  total: null as number | null,
  footprint: null as number | null,
  zone: "capital" as SiteZone,
  times: "4" as (typeof BUILDING_ZONES)[number]["value"],
};
export type SplitState = typeof SPLIT_INITIAL;
interface SplitCtx {
  house: boolean;
  sale: string;
  /** 상속·증여 칩이 켜져 있는지 */
  free: boolean;
  /** 건물(또는 전체) 취득가액을 환산하는지 */
  converted: boolean;
}
/** 토지를 환산하거나 가액을 기준시가로 나누면 양도 때 기준시가가 있어야 한다 */
const needSaleStd = (s: SplitState, c: SplitCtx) => !s.priced || (s.how === "separate" && ((!s.landKnown && !(c.free && s.given === "land")) || c.converted));
export function readSplit(s: SplitState, c: SplitCtx, need: Need): SplitInput {
  const std = needSaleStd(s, c);
  const saleStd = std
    ? { land: need(s.saleLand, "양도 때 토지 기준시가", 0), building: need(s.saleBld, "양도 때 건물 기준시가", 0) }
    : s.saleLand && s.saleBld ? { land: s.saleLand, building: s.saleBld } : undefined;
  const known = s.landKnown || (c.free && s.given === "land");
  return {
    ...(s.priced && { landPrice: need(s.landPrice, "토지 가액", 0) }),
    ...(saleStd && { saleStd }),
    ...(s.how === "separate"
      ? {
          given: c.free ? s.given : undefined,
          land: {
            acqDate: need(s.landAcq, "토지 취득일", ""),
            cost: known
              ? { kind: "actual" as const, amount: need(s.landCost, "토지 취득가액", 0) }
              : { kind: "converted" as const, stdAcq: need(s.landStdAcq, "토지 취득 때 기준시가", 0), stdSale: saleStd?.land ?? 0 },
            capex: s.landCapex ?? 0,
          },
        }
      : { acqStd: { land: need(s.acqLand, "취득 때 토지 기준시가", 0), building: need(s.acqBld, "취득 때 건물 기준시가", 0) } }),
    ...(c.house && s.how === "separate" && s.rebuilt && { prior: { from: need(s.priorFrom, "헌 집 취득일", ""), to: need(s.priorTo, "헌 집 철거일", "") } }),
    ...(s.wide && { excess: { total: need(s.total, "토지 면적", 0), footprint: need(s.footprint, "건물 바닥면적", 0), times: c.house ? houseSiteTimes(s.zone, c.sale) : Number(s.times) } }),
  };
}
export function SplitFields({ s, set, ctx: c }: { s: SplitState; set: (p: Partial<SplitState>) => void; ctx: SplitCtx }) {
  const bld = c.house ? "집" : "건물";
  const money = (k: "landCost" | "landStdAcq" | "landCapex" | "landPrice" | "saleLand" | "saleBld" | "acqLand" | "acqBld", label: string, hint?: string) => (
    <Field label={label} hint={hint}><MoneyInput ariaLabel={label} value={s[k]} onChange={(v) => set({ [k]: v })} /></Field>
  );
  const over = s.wide && s.total && s.footprint ? s.total - s.footprint * (c.house ? houseSiteTimes(s.zone, c.sale) : Number(s.times)) : null;
  const landGiven = c.free && s.given === "land";
  return (
    <div className="space-y-3">
      <Segmented ariaLabel="토지와 건물 취득" value={s.how} onChange={(how) => set({ how, ...(how === "together" && { wide: true }) })} options={[{ value: "separate", label: "따로 취득" }, { value: "together", label: "함께 취득, 땅이 넓음" }]} />
      {s.how === "separate" ? (
        <>
          <p className={hintCls}>위에 넣은 취득일·취득가액·수리비는 {bld} 것이고, 토지 것은 여기에 넣어요.{c.house ? " 새로 지은 집은 사용승인일이 집 취득일이에요." : ""}</p>
          {c.free && (
            <Ask q="상속·증여받은 것">
              <Segmented ariaLabel="상속·증여받은 것" value={s.given} onChange={(given) => set({ given })} options={[{ value: "land", label: "토지" }, { value: "building", label: bld }]} />
            </Ask>
          )}
          {!landGiven && <Segmented ariaLabel="토지 산 금액" value={s.landKnown ? "known" : "unknown"} onChange={(v) => set({ landKnown: v === "known" })} options={[{ value: "known", label: "땅값을 알아요" }, { value: "unknown", label: "몰라요(환산)" }]} />}
          <div className={two}>
            <Field label={landGiven ? "토지 상속개시일·증여일" : "토지 취득일"}><DateInput ariaLabel="토지 취득일" value={s.landAcq} onChange={(landAcq) => set({ landAcq })} /></Field>
            {landGiven ? money("landCost", "토지 평가액", "상속·증여 때 가액") : s.landKnown ? money("landCost", "토지 취득가액") : money("landStdAcq", "토지 취득 때 기준시가", "공시지가 × 면적")}
            {money("landCapex", "토지 공사비", "형질변경 등, 없으면 비워 두세요")}
          </div>
        </>
      ) : (
        <>
          <p className={hintCls}>배율을 넘는 땅은 비사업용 토지로 따로 계산해요. 취득가액은 취득 때 기준시가로 나눠요.</p>
          <div className={two}>
            {money("acqLand", "취득 때 토지 기준시가", "공시지가 × 면적")}
            {money("acqBld", "취득 때 건물 기준시가")}
          </div>
        </>
      )}
      <Chip on={s.priced} onClick={() => set({ priced: !s.priced })}>계약서에 땅값이 따로 있음</Chip>
      <div className={two}>
        {s.priced && money("landPrice", "토지 가액", "계약서의 토지 가액")}
        {money("saleLand", "양도 때 토지 기준시가", "공시지가 × 면적")}
        {money("saleBld", "양도 때 건물 기준시가", needSaleStd(s, c) ? undefined : "넣으면 30% 차이를 확인")}
      </div>
      <p className={hintCls}>건물 몫은 <Link href="/realty/std" className={linkCls}>건물 기준시가</Link>로 계산한 금액을 넣으세요.</p>
      <div className="flex flex-wrap gap-2">
        {c.house && s.how === "separate" && <Chip on={s.rebuilt} onClick={() => set({ rebuilt: !s.rebuilt })}>헌 집을 헐고 새로 지음</Chip>}
        {s.how === "separate" && <Chip on={s.wide} onClick={() => set({ wide: !s.wide })}>딸린 땅이 넓음</Chip>}
      </div>
      {c.house && s.how === "separate" && s.rebuilt && (
        <div className={two}>
          <Field label="헌 집 취득일"><DateInput ariaLabel="헌 집 취득일" value={s.priorFrom} onChange={(priorFrom) => set({ priorFrom })} /></Field>
          <Field label="헌 집 철거일" hint="토지 단기세율에서 이 기간을 더함"><DateInput ariaLabel="헌 집 철거일" value={s.priorTo} onChange={(priorTo) => set({ priorTo })} /></Field>
        </div>
      )}
      {s.wide && (
        <>
          <div className={two}>
            <Area label="토지 면적" value={s.total} onChange={(total) => set({ total })} />
            <Area label="건물 바닥면적" value={s.footprint} onChange={(footprint) => set({ footprint })} hint="1층 등 땅에 닿은 면적" />
          </div>
          <Field label="지역">
            {c.house ? (
              <Pick label="딸린 토지 지역" value={s.zone} onChange={(zone) => set({ zone })} options={[
                { value: "capital", label: `수도권 주거·상업·공업지역 ${houseSiteTimes("capital", c.sale || "2026-12-22")}배` },
                { value: "city", label: "수도권 녹지, 수도권 밖 도시지역 5배" },
                { value: "out", label: "도시지역 밖 10배" },
              ]} />
            ) : (
              <Pick label="딸린 토지 지역" value={s.times} onChange={(times) => set({ times })} options={[...BUILDING_ZONES]} />
            )}
          </Field>
          {over !== null && <p data-over={over > 0 ? "yes" : "no"} className="text-[13px] text-gray-600">{over > 0 ? `배율을 넘는 땅 ${over.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}㎡` : "배율 안이라 넘는 땅 없음"}</p>}
        </>
      )}
    </div>
  );
}
