"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { SOLD_FROM, SURCHARGE_SOLD_FROM, autoCancelOf, isAbolished, isOldBuild, type YesNo } from "@/lib/calc/longTermRental";
import { LEGACY_LIMITS, LEGACY_SOLD_FROM } from "@/data/tax-tables/rentalTypeRules";
import { legacyAsks, type LegacyInput } from "@/lib/calc/legacyRental";
import { judgeCrt, type CrtResult } from "@/lib/calc/crtExclusion";
import { findRentalType, toRental, type RentalTypeResult, type TypeBenefit, type TypeReq } from "@/lib/calc/rentalType";
import { fmtDate } from "@/lib/calc/winWinRental";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, ResultTools, Segmented, useSavedState } from "./CalcKit";
import { RENTAL_TYPE_INITIAL, RENTAL_TYPE_KEY, rentalInput } from "./rentalTypeState";
import CrtExclusionFields, { CRT_INITIAL, CRT_KEY } from "./CrtExclusionFields";

const TWO = "grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3";
const LINK = "font-medium text-brand-700 underline decoration-brand-200 underline-offset-2 hover:text-brand-800";
const REF = "shrink-0 text-xs text-gray-400 underline decoration-gray-300 underline-offset-2 hover:text-brand-700";

const MARK = {
  ok: { mark: "✓", word: "통과", cls: "bg-teal-50 text-teal-700" },
  fail: { mark: "✕", word: "미달", cls: "bg-brand-50 text-brand-700" },
  wait: { mark: "·", word: "입력 전", cls: "bg-gray-100 text-gray-400" },
} as const;

const noSubscribe = () => () => {};
/** 오늘(한국 날짜). 서버에서 그릴 때는 빈 값 */
const useToday = () => useSyncExternalStore(noSubscribe, () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10), () => "");

/** "영 §97의3 ③2호"처럼 적은 조문의 세무인 주소. 제97·98조대는 조세특례제한법, "종부"로 시작하면 종합부동산세법, 나머지는 소득세법 */
function lawHref(ref: string): string {
  const m = ref.match(/§(\d+)(?:의(\d+))?/)!;
  const law = ref.startsWith("종부") ? "comprehensive-real-estate-tax" : m[1] === "97" || m[1] === "98" ? "tax-incentive" : "income-tax";
  return `/tax/${law}/${ref.includes("영 §") || ref.includes("령 §") || ref.includes("시행령") ? "enforcement-decree" : "law"}#a${m[1]}${m[2] ? `-${m[2]}` : ""}`;
}

const HOME_LAW: Record<TypeBenefit["id"], string> = {
  surcharge: "소득세법 시행령 §167의3",
  home: "소득세법 시행령 §155",
  "97-3": "조특법 §97의3",
  "97-4": "조특법 §97의4",
  "97-5": "조특법 §97의5",
};

/** 등록 유형 혜택과 옛 유형을 같은 줄로 보인다 */
type SaleRow = TypeBenefit | RentalTypeResult["legacy"][number];
type AnyRow = SaleRow | CrtResult;

/** 혜택 한 줄: 결론 낱말과 이유(걸린 요건 또는 팔 수 있는 기간) */
function show(b: SaleRow, sold: string, today: string): { word: string; tone: string; line: string } {
  const stuck = b.reqs.find((q) => q.status === b.verdict);
  const why = stuck ? `${stuck.title}: ${stuck.detail}` : "";
  if (b.verdict === "old") return { word: "판정 안 함", tone: "text-gray-400", line: `${fmtDate(b.id === "surcharge" ? SURCHARGE_SOLD_FROM : "also" in b ? LEGACY_SOLD_FROM : SOLD_FROM)} 전 양도는 요건이 달라요` };
  if (b.verdict === "fail") return { word: "해당 안 됨", tone: "text-brand-700", line: why };
  if (b.verdict === "wait") return { word: "입력 전", tone: "text-gray-400", line: why };
  const what = b.id === "home" ? "살던 집을 " : "";
  const passed = !sold && !!b.until && !!today && b.until < today;
  if (passed) return { word: "기한 지남", tone: "text-brand-700", line: `${what}${fmtDate(b.until!)}까지 팔아야 했어요` };
  const early = !sold && !!b.from && !!today && b.from > today;
  const when = sold && b.id !== "home" ? "" : early ? `${fmtDate(b.from!)}부터${b.until ? ` ${fmtDate(b.until)}까지` : ""} 팔면 돼요` : b.until ? `${what}${fmtDate(b.until)}까지 팔면 돼요` : "";
  return { word: b.oneOf ? "하나만" : early ? "해당 예정" : "해당", tone: b.oneOf ? "text-amber-800" : "text-teal-700", line: [b.gain, when].filter(Boolean).join(" · ") };
}

/** 종부세 합산배제 한 줄 */
function showCrt(b: CrtResult, year: number): ReturnType<typeof show> {
  const stuck = b.reqs.find((q) => q.status === b.verdict);
  if (b.verdict === "ok") return { word: "해당", tone: "text-teal-700", line: `${year}년 종부세 계산에서 빼요${b.until && b.until > `${year}-06-01` ? ` · ${fmtDate(b.until)}까지 임대해야 해요` : ""}` };
  const [word, tone] = b.verdict === "fail" ? ["해당 안 됨", "text-brand-700"] : ["입력 전", "text-gray-400"];
  return { word, tone, line: stuck ? `${stuck.title}: ${stuck.detail}` : "" };
}

function ReqList({ reqs }: { reqs: TypeReq[] }) {
  return (
    <ul className="mt-1 divide-y divide-gray-100 rounded-xl bg-gray-50 px-3">
      {reqs.map((q, n) => (
        <li key={`${q.key}${n}`} data-req={q.key} data-status={q.status} className="flex gap-2.5 py-2 print:py-1">
          <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${MARK[q.status].cls}`}>
            <span aria-hidden="true">{MARK[q.status].mark}</span>
            <span className="sr-only">{MARK[q.status].word}</span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="break-keep text-[13px] font-medium text-gray-900">{q.title}</span>
              <Link href={lawHref(q.ref)} className={REF}>
                {q.ref}
              </Link>
            </div>
            <p className={`break-keep text-[13px] tabular-nums ${q.status === "fail" ? "text-brand-700" : "text-gray-500"}`}>{q.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

const Arrow = () => (
  <span aria-hidden="true" className="text-gray-400 transition group-open:rotate-180">
    ⌄
  </span>
);

function Row({ b, s, law }: { b: AnyRow; s: ReturnType<typeof show>; law: string }) {
  const also = "also" in b && (b.verdict === "ok" || b.verdict === "wait") ? b.also : [];
  return (
    <li data-benefit={b.id} data-verdict={b.verdict} className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="break-keep text-[15px] font-semibold text-gray-900">{b.name}</span>
        <span data-word className={`shrink-0 text-[15px] font-bold ${s.tone}`}>
          {s.word}
        </span>
      </div>
      <p className={`mt-0.5 break-keep text-[13px] tabular-nums ${b.verdict === "fail" ? "text-brand-700" : "text-gray-600"}`}>{s.line}</p>
      {also.length > 0 && (
        <p data-also className="mt-0.5 break-keep text-[13px] text-gray-500">
          {b.verdict === "ok" ? "" : `요건이 맞으면 ${"gain" in b ? b.gain : ""} · `}
          {also.join(" · ")}
        </p>
      )}
      <div className="relative mt-1 min-h-7">
        {b.reqs.length > 0 ? (
          <details className="group">
            <summary className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 text-[13px] text-gray-500 hover:text-gray-800 [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">요건 {b.reqs.length}개 보기</span>
              <span className="hidden group-open:inline">접기</span>
              <Arrow />
            </summary>
            <ReqList reqs={b.reqs} />
            {b.notes.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-gray-500">
                {b.notes.map((n) => (
                  <li key={n} className="break-keep">
                    {n}
                  </li>
                ))}
              </ul>
            )}
          </details>
        ) : null}
        <Link href={lawHref(law)} className={`${REF} absolute right-0 top-0 flex min-h-7 items-center`}>
          {law.replace("소득세법 시행령 §167의3", "소득령 §167의3")}
        </Link>
      </div>
    </li>
  );
}

const UNITS: { value: LegacyInput["units"]; label: string }[] = [
  { value: "1", label: "1호" },
  { value: "2", label: "2~4호" },
  { value: "5", label: "5호 이상" },
];
const YES_NO: { value: YesNo; label: string }[] = [
  { value: "yes", label: "예" },
  { value: "no", label: "아니요" },
];

function Ask({ q, children }: { q: ReactNode; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[13px] font-medium text-gray-600">{q}</p>
      {children}
    </div>
  );
}

export default function RentalTypeFinder() {
  const [s, set, reset] = useSavedState(RENTAL_TYPE_KEY, RENTAL_TYPE_INITIAL);
  const [c, setC, resetC] = useSavedState(CRT_KEY, CRT_INITIAL);
  const today = useToday();

  /** 의무기간이 끝나 이미 자동 말소됐을 집을 "등록 중"으로 뒀으면 그날 말소된 것으로 보고 판정한다 */
  const autoDay = useMemo(() => {
    const x = toRental(rentalInput(s));
    return x ? autoCancelOf(x) : "";
  }, [s]);
  const overdue = s.state === "active" && !!autoDay && (s.sold ? s.sold > autoDay : !!today && autoDay <= today);
  const input = useMemo(() => {
    const x = rentalInput(s);
    return overdue ? { ...x, state: "auto" as const, cancelled: autoDay } : x;
  }, [s, overdue, autoDay]);
  const r = useMemo(() => findRentalType(input), [input]);
  const crt = useMemo(() => judgeCrt(input, c), [input, c]);
  const crtRow = { b: crt, s: showCrt(crt, c.year), law: "종부세법 시행령 §3" };
  const rental = toRental(input);
  const gone = !!rental && isAbolished(rental);
  const registered = s.kind !== "none";
  const deal = [s.contracted, s.acquired].filter(Boolean).sort()[0] ?? "";
  const askAdj = registered && s.supply === "buy" && deal > "2018-09-13" && (input.kind !== "short4" || !!input.converted);
  const rows = r.benefits.map((b) => ({ b, s: show(b, s.sold, today), law: HOME_LAW[b.id] }));
  const oldRows = r.legacy.map((b) => ({ b, s: show(b, s.sold, today), law: b.law }));
  const asks = useMemo(() => legacyAsks(input), [input]);
  /** 요건 기준일이 옛 부칙으로 갈리는 집: 취득 때 기준시가(2011.10.14. 전 등록 단기·전환), 임대 호수(2005.5.31. 전 사용승인 건설임대) */
  const oldBuild = isOldBuild(s) && registered;
  const askAcq = registered && !!s.applied && s.applied < "2011-10-14" && !oldBuild;
  const ask = (k: keyof LegacyInput) => r.errors.length === 0 && asks.has(k) && !(k === "stdPrice" && askAcq) && !(k === "units" && oldBuild);
  const has = (id: string) => r.legacy.some((x) => x.id === id);
  /** 건설사가 임대하던 미분양(제98조의6①1호)은 날짜로 알 수 없어 고르게 한다 */
  const askBuilder = s.supply === "buy" && s.acquired >= LEGACY_LIMITS.a98_6.builderFrom;
  const okCount = [...r.benefits, ...r.legacy, ...(r.type ? [crt] : [])].filter((b) => b.verdict === "ok").length;
  const oneOf = r.benefits.filter((b) => b.oneOf).length;
  const oldOneOf = r.legacy.some((b) => b.oneOf);

  const date = (label: string, k: "acquired" | "contracted" | "sold" | "applied" | "bizReg" | "cancelled" | "converted" | "leaseStart" | "homeAcquired" | "firstCancelled" | "rentFrom" | "rentTo" | "built" | "leaseSigned", hint?: string) => (
    <Field label={label} hint={hint}>
      <DateInput ariaLabel={label} value={s[k]} onChange={(v) => set({ [k]: v })} />
    </Field>
  );

  const copyText = () =>
    [
      "임대주택 유형 찾기",
      ["이 집의 유형", r.type?.name ?? "입력 전", r.type?.sub ?? ""].join("\t"),
      ...rows.map(({ b, s: w }) => [b.name, w.word, w.line].join("\t")),
      ...oldRows.map(({ b, s: w }) => [b.name, w.word, [w.line, ...(b.verdict === "fail" ? [] : b.also)].join(" · ")].join("\t")),
      ...(r.type ? [[`${c.year}년 종부세 합산배제 ${crt.clause ? crt.name : ""}`.trim(), crtRow.s.word, crtRow.s.line].join("\t")] : []),
      ...r.others.map((t) => [t.name, "해당 안 됨", t.why].join("\t")),
    ].join("\n");

  const inputs = (
    /* 인쇄는 두 칸을 나란히 놓아 결과까지 한 쪽에 담는다 */
    <div className="space-y-4 print:grid print:grid-cols-2 print:items-start print:gap-2 print:space-y-0">
      <Card title="1. 집">
        <div className="space-y-3">
          <Segmented ariaLabel="집 종류" value={s.apt ? "apt" : "etc"} onChange={(v) => set({ apt: v === "apt" })} options={[{ value: "apt", label: "아파트" }, { value: "etc", label: "빌라·오피스텔 등" }]} />
          <Segmented ariaLabel="지역" value={s.capital ? "in" : "out"} onChange={(v) => set({ capital: v === "in" })} options={[{ value: "in", label: "수도권" }, { value: "out", label: "수도권 밖" }]} />
          <Segmented ariaLabel="취득 방법" value={s.supply} onChange={(v) => set({ supply: v })} options={[{ value: "buy", label: "산 집" }, { value: "build", label: "직접 지은 집" }]} />
          <div className={TWO}>
            {date("취득일", "acquired", s.supply === "buy" ? "잔금 낸 날" : "사용승인일")}
            {s.supply === "buy" && date("계약일", "contracted", "계약금 낸 날, 몰라도 돼요")}
            {date("양도(예정)일", "sold", "몰라도 돼요")}
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip on={s.area85} onClick={() => set({ area85: !s.area85 })}>
              전용 85㎡ 이하
            </Chip>
            {askBuilder && (
              <Chip on={s.builderRented} onClick={() => set({ builderRented: !s.builderRented })}>
                건설사가 2년 넘게 세놓던 미분양
              </Chip>
            )}
            {s.supply === "build" && registered && (
              <>
                <Chip on={s.twoUnits} onClick={() => set({ twoUnits: !s.twoUnits })}>
                  2호 이상 임대
                </Chip>
                <Chip on={s.areaOk} onClick={() => set({ areaOk: !s.areaOk })}>
                  대지 298㎡·연면적 149㎡ 이하
                </Chip>
              </>
            )}
          </div>
          {oldBuild && (
            <Ask q="함께 임대한 집은 몇 호인가요?">
              <Segmented ariaLabel="임대한 집 수" value={s.units} onChange={(v) => set({ units: v })} options={UNITS} />
              <p className="mt-1.5 break-keep text-xs text-gray-400">2005.5.31. 전에 사용승인을 받은 집은 국민주택규모 5호 이상을 봐요. 다가구는 가구마다 1호로 세요.</p>
            </Ask>
          )}
          {askAdj && (
            <>
              <Ask q="취득(계약)할 때 세대에 다른 집이 있었나요?">
                <Segmented ariaLabel="취득할 때 다른 집" value={s.hadHome} onChange={(v) => set({ hadHome: v })} options={YES_NO} />
              </Ask>
              {s.hadHome === "yes" && (
                <Ask q="그때 조정대상지역이었나요?">
                  <Segmented ariaLabel="취득할 때 조정대상지역" value={s.adjusted} onChange={(v) => set({ adjusted: v })} options={YES_NO} />
                  <Link href="/realty" className="mt-1 inline-block text-xs text-gray-500 underline decoration-gray-300 underline-offset-2 hover:text-brand-700 print:hidden">
                    부동산 정보에서 주소와 날짜로 확인하기
                  </Link>
                </Ask>
              )}
            </>
          )}
        </div>
      </Card>

      <Card title="2. 임대 등록">
        <div className="space-y-3">
          <div>
            <Segmented ariaLabel="처음 등록한 유형" value={s.kind} onChange={(v) => set({ kind: v })} options={[{ value: "long", label: "장기" }, { value: "short", label: "단기" }, { value: "none", label: "안 함·모름" }]} />
            <p className="mt-1.5 break-keep text-xs text-gray-400">{s.kind === "long" ? "8년·10년, 옛 준공공임대" : s.kind === "short" ? "4년·6년, 옛 임대주택법 매입임대·건설임대" : "시·군·구에 임대사업자 등록을 안 했거나 모를 때"}</p>
          </div>
          {registered && (
            <>
              <div className={TWO}>
                {date("임대사업자 등록일", "applied", "시·군·구에 신청한 날")}
                {date("사업자등록일", "bizReg", "세무서")}
              </div>
              {gone || !s.applied ? (
                <Segmented ariaLabel="등록 상태" value={s.state} onChange={(v) => set({ state: v })} options={[{ value: "active", label: "등록 중" }, { value: "auto", label: "자동 말소" }, { value: "self", label: "자진 말소" }]} />
              ) : (
                <Segmented ariaLabel="등록 상태" value={s.state === "active" ? "active" : "auto"} onChange={(v) => set({ state: v })} options={[{ value: "active", label: "등록 중" }, { value: "auto", label: "말소함" }]} />
              )}
              {s.state !== "active" && date("말소일", "cancelled")}
              <div className="flex flex-wrap gap-2">
                {input.kind === "short4" && (
                  <Chip on={s.changed} onClick={() => set({ changed: !s.changed })}>
                    장기로 바꿈
                  </Chip>
                )}
                <Chip on={s.later} onClick={() => set({ later: !s.later })}>
                  등록 뒤에 임대 시작
                </Chip>
                <Chip on={s.overRaised} onClick={() => set({ overRaised: !s.overRaised })}>
                  5% 넘게 올린 적 있음
                </Chip>
              </div>
              {((input.kind === "short4" && s.changed) || s.later) && (
                <div className={TWO}>
                  {input.kind === "short4" && s.changed && date("장기로 바꾼 날", "converted", "변경 신고일")}
                  {s.later && date("임대 시작일", "leaseStart")}
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      {registered && (
        <Card title="3. 혜택 확인에 필요한 것">
          <div className="space-y-3">
            {/* 폰에서 10억이 넘는 기준시가가 잘리지 않게 금액 칸을 조금 넓게 */}
            <div className="flex flex-wrap gap-3 *:grow *:basis-[8.25rem] *:first:basis-[9.25rem]">
              <Field label="임대 시작 때 기준시가" hint="주택과 땅을 더한 값">
                <MoneyInput ariaLabel="임대 시작 때 기준시가" value={s.price} onChange={(v) => set({ price: v })} />
              </Field>
              {askAcq && (
                <Field label="취득 때 기준시가" hint="2011.10.14. 전 등록은 이 가격으로 봐요">
                  <MoneyInput ariaLabel="취득 때 기준시가" value={s.stdPrice} onChange={(v) => set({ stdPrice: v })} />
                </Field>
              )}
              {date("살던 집 취득일", "homeAcquired")}
            </div>
            <Segmented ariaLabel="살던 집에 산 기간" value={s.homeLived} onChange={(v) => set({ homeLived: v })} options={[{ value: "yes", label: "2년 이상 거주" }, { value: "no", label: "2년 미만" }]} />
            {gone && s.state !== "active" && (
              <>
                <Chip on={s.others} onClick={() => set({ others: !s.others })}>
                  먼저 말소된 임대주택이 또 있음
                </Chip>
                {s.others && date("가장 먼저 말소된 날", "firstCancelled", "이미 판 집도 넣고, 재건축 등 직권 말소와 의무기간 절반 전 자진 말소는 빼요")}
              </>
            )}
          </div>
        </Card>
      )}

      {registered && r.type && (
        <CrtExclusionFields
          title="4. 종부세 합산배제에 필요한 것"
          c={c}
          set={setC}
          asks={crt.asks}
          build={s.supply === "build"}
          hadHome={askAdj ? null : s.hadHome}
          setHadHome={(v) => set({ hadHome: v })}
          twoUnits={s.twoUnits}
        />
      )}

      {r.legacy.length > 0 && asks.size > 0 && r.errors.length === 0 && (
        <Card title={`${registered ? 5 : 3}. 옛 유형 확인에 필요한 것`}>
          <div data-legacy-asks className="space-y-3">
            <p className="break-keep text-[13px] text-gray-500">
              취득일로 보면 {r.legacy.map((x) => x.name).join(", ")}일 수 있어요.{(has("97") || has("97-2")) && " 상속받은 집은 돌아가신 분의 날짜와 호수를 넣으세요."}
            </p>
            {(ask("rentFrom") || ask("built")) && (
              <div className={TWO}>
                {ask("rentFrom") && date("실제 임대 시작일", "rentFrom", "등록 전이라도 처음 세놓은 날")}
                {ask("rentTo") && date("임대 끝난 날", "rentTo", "임대 중이면 비워 두세요")}
                {ask("built") && date("지은 날", "built", "건축물대장의 사용승인일")}
                {ask("leaseSigned") && date("임대계약일", "leaseSigned", "첫 임대차계약을 맺은 날")}
              </div>
            )}
            {ask("units") && (
              <Ask q={has("ra") ? "같은 시·군에서 함께 임대한 집은 몇 호인가요?" : "함께 임대한 집은 몇 호인가요?"}>
                <Segmented ariaLabel="임대한 집 수" value={s.units} onChange={(v) => set({ units: v })} options={UNITS} />
                <p className="mt-1.5 break-keep text-xs text-gray-400">임대기간 내내 유지한 수예요. 공동소유는 지분만큼 곱하고, 다가구는 가구마다 1호로 세요.</p>
              </Ask>
            )}
            {ask("how") && (
              <Ask q="어떻게 샀나요?">
                <Segmented ariaLabel="산 방법" value={s.how} onChange={(v) => set({ how: v })} options={[{ value: "first", label: "처음 분양" }, { value: "resale", label: "분양권 등" }, { value: "used", label: "살던 집" }]} />
                <p className="mt-1.5 break-keep text-xs text-gray-400">건설사와 처음 계약했으면 처음 분양, 다른 사람의 분양권이나 빈 새집을 샀으면 분양권 등이에요.</p>
              </Ask>
            )}
            {ask("empty86") && (
              <Ask q="1986.1.1.에 아무도 입주한 적 없는 공동주택이었나요?">
                <Segmented ariaLabel="1986.1.1. 미입주 공동주택" value={s.empty86} onChange={(v) => set({ empty86: v })} options={YES_NO} />
              </Ask>
            )}
            {ask("empty99") && (
              <Ask q="1999.8.20.에 아무도 입주한 적 없는 공동주택이었나요?">
                <Segmented ariaLabel="1999.8.20. 미입주 공동주택" value={s.empty99} onChange={(v) => set({ empty99: v })} options={YES_NO} />
              </Ask>
            )}
            {ask("approved") && (
              <Ask q="사업계획승인(20호·20세대 이상)을 받아 지은 임대주택인가요?">
                <Segmented ariaLabel="사업계획승인" value={s.approved} onChange={(v) => set({ approved: v })} options={YES_NO} />
              </Ask>
            )}
            {ask("seoul") && (
              <Ask q="서울에 있나요?">
                <Segmented ariaLabel="서울 소재" value={s.seoul} onChange={(v) => set({ seoul: v })} options={YES_NO} />
              </Ask>
            )}
            {ask("marked") && (
              <Ask q={has("98") || has("ra") ? "시·군·구가 확인한 미분양주택 확인서가 있나요?" : "매매계약서에 준공 후 미분양 확인 날인이 있나요?"}>
                <Segmented ariaLabel="미분양 확인" value={s.marked} onChange={(v) => set({ marked: v })} options={YES_NO} />
              </Ask>
            )}
            {(ask("stdPrice") || ask("dealPrice")) && (
              <div className="flex flex-wrap gap-3 *:grow *:basis-[9.25rem]">
                {ask("stdPrice") && (
                  <Field label={has("98-6-1") ? "건설사가 임대할 때 기준시가" : "취득 때 기준시가"} hint="주택과 땅을 더한 값">
                    <MoneyInput ariaLabel="취득 때 기준시가" value={s.stdPrice} onChange={(v) => set({ stdPrice: v })} />
                  </Field>
                )}
                {ask("dealPrice") && (
                  <Field label="실제 산 값" hint="취득세 등은 빼고">
                    <MoneyInput ariaLabel="실제 산 값" value={s.dealPrice} onChange={(v) => set({ dealPrice: v })} />
                  </Field>
                )}
              </div>
            )}
            {ask("sizeOk") && (
              <Ask q={has("ra") ? "대지 298㎡·연면적 149㎡ 이하인가요?" : `연면적(공동주택은 전용)이 ${has("98-8") ? LEGACY_LIMITS.a98_8.area : LEGACY_LIMITS.a98_6.area}㎡ 이하인가요?`}>
                <Segmented ariaLabel="면적 한도" value={s.sizeOk} onChange={(v) => set({ sizeOk: v })} options={YES_NO} />
              </Ask>
            )}
            {ask("nonResident") && (
              <Chip on={s.nonResident} onClick={() => set({ nonResident: !s.nonResident })}>
                팔 때 비거주자
              </Chip>
            )}
          </div>
        </Card>
      )}
    </div>
  );

  const result = (
    <>
      <Card>
        {r.errors.length > 0 ? (
          <div className="space-y-1.5">
            {r.errors.map((e) => (
              <p key={e} data-error className="break-keep text-sm text-brand-700">
                {e}
              </p>
            ))}
          </div>
        ) : (
          <div>
            <p className="text-[13px] text-gray-500">이 집의 유형</p>
            <p data-type className={`mt-1 break-keep text-2xl font-bold tracking-tight ${!r.type ? "text-gray-300" : r.type.id === "none" ? "text-gray-900" : "text-teal-700"}`}>
              {r.type?.name ?? "입력 전"}
            </p>
            <p className="mt-1 break-keep text-sm text-gray-600">{r.type?.sub ?? "취득일과 임대사업자 등록일을 넣으면 유형과 혜택이 나와요."}</p>
          </div>
        )}
        {overdue && r.errors.length === 0 && (
          <div className="mt-3">
            <Notice tone="warn">의무기간이 끝나 {fmtDate(autoDay)}에 자동 말소된 것으로 보고 판정했어요. 말소일이 다르면 등록 상태에서 &quot;자동 말소&quot;를 골라 날짜를 넣어 주세요.</Notice>
          </div>
        )}
      </Card>

      {rows.length > 0 && (
        <Card title="받을 수 있는 혜택">
          <ul className="divide-y divide-gray-100">
            {rows.map(({ b, s: w, law }) => (
              <Row key={b.id} b={b} s={w} law={law} />
            ))}
          </ul>
          {oneOf > 1 && <p className="mt-3 break-keep text-[13px] text-amber-800">&quot;하나만&quot;으로 나온 {oneOf}개는 함께 받을 수 없어요. 세금이 가장 적은 쪽을 고르세요.</p>}
        </Card>
      )}

      {r.legacy.length > 0 && (
        <Card title="옛 임대 유형">
          <ul data-legacy-list className="divide-y divide-gray-100">
            {oldRows.map(({ b, s: w, law }) => (
              <Row key={b.id} b={b} s={w} law={law} />
            ))}
          </ul>
          {oldOneOf && <p className="mt-3 break-keep text-[13px] text-amber-800">&quot;하나만&quot;으로 나온 감면은 함께 받을 수 없어요. 세금이 가장 적은 쪽을 고르세요(조특법 제127조 제7항).</p>}
        </Card>
      )}

      {r.type && (
        <Card title="종합부동산세" aside={<span className="shrink-0 text-xs text-gray-400">{c.year}.6.1. 기준</span>}>
          <ul data-crt>
            <Row b={crtRow.b} s={crtRow.s} law={crtRow.law} />
          </ul>
        </Card>
      )}

      {r.others.length > 0 && (
        <details data-others className="group rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-gray-700 [&::-webkit-details-marker]:hidden">
            <span>
              해당하지 않는 유형 {r.others.length}개<span className="ml-1.5 hidden font-normal text-gray-400 group-open:inline">접기</span>
            </span>
            <Arrow />
          </summary>
          <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
            {r.others.map((t) => (
              <li key={t.id} data-other={t.id} className="py-2 text-[13px]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="break-keep font-medium text-gray-800">{t.name}</span>
                  <Link href={lawHref(t.law)} className={REF}>
                    {t.law.replace("소득세법 시행령", "소득령")}
                  </Link>
                </div>
                <p className="break-keep text-gray-500">{t.why}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="print:hidden">
      <Card>
        <ul className="mb-4 space-y-1.5 text-[13px] text-gray-600">
          <li className="break-keep">
            재계약 때 5% 이하로 올렸다면{" "}
            <Link href="/calculator/win-win-rental" className={LINK}>
              상생임대주택 판정
            </Link>
            도 확인해 보세요.
          </li>
          <li className="break-keep">
            세금은{" "}
            <Link href="/calculator/capital-gains-calc" className={LINK}>
              양도소득세 시점별 비교계산기
            </Link>
            에서 볼 수 있어요. 임대주택 공제·감면은 아직 반영되지 않아요.
          </li>
          <li className="break-keep">
            종부세는{" "}
            <Link href="/calculator/comprehensive-real-estate-tax-calc" className={LINK}>
              종합부동산세 계산기
            </Link>
            에서 합산배제되는 집을 빼고 계산하세요.
          </li>
        </ul>
        <ResultTools copyText={copyText} onReset={() => {
            reset();
            resetC();
          }} />
      </Card>
      </div>

      <Basis
        items={[
          { text: "다주택 중과 배제 — 소득세법 시행령 제167조의3 제1항 제2호·제3호, 제11항", href: "/tax/income-tax/enforcement-decree#a167-3" },
          { text: "살던 집 비과세(거주주택 특례) — 같은 영 제155조 제20항부터 제23항", href: "/tax/income-tax/enforcement-decree#a155" },
          { text: "장기보유특별공제 50%·70% — 조세특례제한법 제97조의3", href: "/tax/tax-incentive/law#a97-3" },
          { text: "장기보유특별공제 추가 2~10%p — 같은 법 제97조의4", href: "/tax/tax-incentive/law#a97-4" },
          { text: "양도세 100% 감면 — 같은 법 제97조의5", href: "/tax/tax-incentive/law#a97-5" },
          { text: "옛 장기임대주택 50% 감면·면제 — 같은 법 제97조", href: "/tax/tax-incentive/law#a97" },
          { text: "신축임대주택 면제 — 같은 법 제97조의2", href: "/tax/tax-incentive/law#a97-2" },
          { text: "옛 미분양 국민주택 20% 세율 — 같은 법 제98조", href: "/tax/tax-incentive/law#a98" },
          { text: "준공 후 미분양 과세특례 — 같은 법 제98조의6", href: "/tax/tax-incentive/law#a98-6" },
          { text: "준공 후 미분양 과세특례(2015년) — 같은 법 제98조의8", href: "/tax/tax-incentive/law#a98-8" },
          { text: "감면이 겹칠 때 하나만 — 같은 법 제127조 제7항", href: "/tax/tax-incentive/law#a127" },
          { text: "종부세 합산배제 임대주택 — 종합부동산세법 제8조 제2항 제1호", href: "/tax/comprehensive-real-estate-tax/law#a8" },
          { text: "합산배제 임대주택 11가지와 요건 — 같은 법 시행령 제3조", href: "/tax/comprehensive-real-estate-tax/enforcement-decree#a3" },
          { text: "줄어든 세금을 돌려내는 경우 — 같은 법 제17조 제5항", href: "/tax/comprehensive-real-estate-tax/law#a17" },
          { text: "돌려내지 않는 경우와 이자 — 같은 영 제10조", href: "/tax/comprehensive-real-estate-tax/enforcement-decree#a10" },
          { text: "종부세 공시가격은 임대 시작일과 처음 신고하는 해 가운데 하나 — 국세청 서면-2020-부동산-5030", href: nts("010000000000584680") },
          { text: "장기임대도 두 등록을 2018.4.2.까지 마쳤으면 제2호, 그 뒤면 제8호 — 국세청 서면-2020-부동산-4233", href: nts("010000000000574854") },
          { text: "2018.4.2.까지 등록하고 나중에 장기로 바꾼 집 — 국세청 서면-2023-부동산-2171", href: nts("200000000000004635") },
          { text: "2018.3.31. 등록 기한은 토요일이라 4.2.까지 — 국세청 서면-2020-법규재산-3534", href: nts("010000000000585196") },
          { text: "개인은 6.1. 현재 조정대상지역인 집만 제외 — 국세청 서면-2022-부동산-5052", href: nts("010000000000584817") },
          { text: "조정대상지역은 6.1. 현재 유효한 공고로 — 국세청 서면-2025-부동산-3811", href: nts("200000000000015246") },
          { text: "공공지원민간임대는 조정대상지역 아파트도 합산배제 — 국세청 서면-2022-부동산-0904", href: nts("010000000000574910") },
          { text: "8년 의무기간은 2020.8.18. 전 신청분 — 국세청 사전-2021-법령해석재산-1774", href: nts("010000000000515678") },
          { text: "6.1.에 임대를 시작하지 않은 집 — 국세청 사전-2020-법령해석재산-0896", href: nts("010000000000464930") },
          { text: "2021.2.17. 이후 사용승인된 건설임대의 9억원 한도 — 국세청 서면-2021-부동산-7363", href: nts("010000000000585217") },
          { text: "단기로만 등록한 집은 50%·70% 공제 안 됨 — 국세청 사전-2025-법규재산-0564", href: nts("200000000000015177") },
          { text: "자동 말소된 아파트는 50%까지 — 국세청 서면-2020-법령해석재산-3286", href: nts("010000000000505131") },
          { text: "2019.2.12. 전에 장기로 바꾼 집의 임대기간 — 국세청 서면-2018-부동산-0650", href: nts("010000000000515113") },
          { text: "그 뒤에 장기로 바꾼 집의 임대기간 — 국세청 서면-2023-부동산-2963", href: nts("200000000000007310") },
          { text: "50%·70% 공제는 임대기간의 양도차익에만 — 국세청 사전-2026-법규재산-0439", href: nts("200000000000021612") },
          { text: "취득 3개월을 넘겨 등록하면 100% 감면 안 됨 — 국세청 서면-2016-부동산-5826", href: nts("010000000000224715") },
          { text: "자동 말소된 아파트는 100% 감면 안 됨 — 기획재정부 재산세제과-389", href: nts("200000000000011992") },
          { text: "단기를 장기로 바꾼 집의 중과 배제 기간 — 국세청 사전-2026-법규재산-1067", href: nts("200000000000024721") },
          { text: "옛 장기임대는 5호 모두 요건을 갖춰야 — 국세청 서면-2017-부동산-0602", href: nts("010000000000294674") },
          { text: "요건을 갖춘 옛 장기임대를 5호 미만 상속받아도 감면 — 국세청 기준-2024-법규재산-0062", href: nts("200000000000004572") },
          { text: "신축임대주택은 임대사업자 등록이 있어야 — 국세청 부동산거래관리과-1275", href: nts("010000000000141319") },
          { text: "분양권을 산 신축임대주택은 감면 안 됨 — 국세청 서면-2016-부동산-5643", href: nts("010000000000324841") },
          { text: "옛 미분양은 5년 이상 보유하거나 임대 — 국세청 서면인터넷방문상담4팀-1122", href: nts("010000000000027303") },
          { text: "취득 후 5년간 생긴 소득 계산 — 국세청 서면-2021-법규재산-8218", href: nts("010000000000515825") },
          { text: "여러 채면 가장 먼저 말소된 날부터 5년 — 국세청 서면-2023-법규재산-2340", href: nts("200000000000012107") },
        ]}
        notes={[
          "2026년 12월 23일 국가법령정보센터 조문·부칙(2027.1.1. 시행 예정본 포함)과 국세청·기획재정부 회신으로 확인했습니다. 다주택 중과 배제는 2017.1.1. 이후 양도, 나머지 혜택은 2025.2.28. 이후 양도를 판정합니다.",
          "제97조의3·제97조의5는 거주자만 받습니다. 제97조의4는 비거주자도 2028.12.31.까지 양도하면 받을 수 있습니다.",
          "2028년부터 일반 장기보유특별공제의 이름과 공제율이 바뀝니다. 여기 나온 비율은 임대주택 특례의 비율입니다.",
          "등록하지 않아도 중과에서 빠지는 집(지방 기준시가 3억원 이하, 소형 신축주택 등)은 여기서 판정하지 않습니다.",
          "임대 요건이 없는 미분양·신축 감면(제98조의2·3·5·7, 제99조·제99조의2·3), 1세대 1주택 비과세도 판정하지 않습니다.",
          "종부세 합산배제는 2022년부터 2027년까지 임대주택(종합부동산세법 시행령 제3조 제1항)을 판정합니다. 2027년은 지금 시행령으로 보고, 시행령이 바뀌면 달라질 수 있습니다. 2008년 리츠·펀드 매입임대(제5호), 분양전환공공임대(제9호), 공공주택사업자의 집, 임대주택 부속토지·사원용 주택·미분양주택 등(제4조), 6년 단기에서 장기로 바꾼 집은 판정하지 않습니다.",
          "종부세 공시가격과 5% 요건은 양도세와 기준이 다릅니다. 5%를 넘게 올리면 종부세는 그해와 다음 해 두 해만 빠집니다. 9.30.까지 두 등록을 마치면 6.1.에 이미 임대하던 집은 그해부터 됩니다.",
          "개인이 산 집의 조정대상지역 공고일은 법인에 대한 국세청 회신(서면-2025-부동산-3811)과 같이 6.1. 현재 유효한 공고로 봤습니다. 개인에 대한 다른 회신이 나오면 달라질 수 있습니다.",
          "부부 공동명의 집은 한 채로 봅니다(국세청 서면-2020-법규재산-2913). 별도 세대인 자녀에게 지분을 증여하는 등 소유자가 바뀐 집은 판정하지 않습니다.",
          "옛 유형(제97조·제97조의2·제98조·제98조의6·제98조의8, 소득세법 시행령 제167조의3 제1항 제2호 나목·라목)은 2017.1.1. 이후 양도를 지금 조문으로 판정합니다. 제97조·제97조의2·제98조의 양도 기한(수도권 아파트 2029.12.31., 그 밖 2031.12.31.)은 2026.12.22. 공포돼 2027.1.1. 시행합니다.",
          "제97조의2에서 분양권을 사서 취득한 집은 국세청(서면-2016-부동산-5643)은 감면 대상이 아니라고, 대법원(2010.1.14. 선고 2009두17483)은 대상이라고 봤습니다. 여기서는 국세청 회신대로 \"해당 안 됨\"으로 판정하고 대법원 판결을 함께 적습니다.",
          "2011.10.14. 전에 임대사업자로 등록한 집은 취득할 때 기준시가로(대통령령 제23218호 부칙 제3조), 2005.5.31. 전에 사용승인을 받은 건설임대는 국민주택규모 5호 이상으로(대통령령 제18850호 부칙 제3항) 봅니다.",
          "2018.3.31.까지였던 등록 기한은 그날이 토요일이라 2018.4.2.까지로, 신청한 날이 아니라 등록된 날로 봅니다(국세청 서면-2021-법규재산-3280).",
          "의무기간은 등록할 때의 법으로 봅니다. 산 집의 단기 등록은 2005.9.16.까지 3년, 2015.12.28.까지 5년, 그 뒤 4년이고, 준공공은 2015.12.28.까지 10년, 그 뒤 8년입니다. 2015.12.29.부터 2017.9.18. 사이에 장기로 바꾼 집은 세는 방법을 정한 규정이 없어 그 뒤 규정(민간임대주택법 시행령 제34조 제1항)과 같이 셌습니다.",
          "살던 집도 보유기간 등 1세대 1주택 요건을 갖춰야 하고, 양도가액 12억원을 넘는 부분은 과세됩니다. 임대주택이 여러 채면 한 채씩 넣어 보세요.",
          "임대주택에 살다가 1주택으로 팔 때는 앞서 비과세받은 집을 판 날 뒤의 이익만 비과세될 수 있습니다(소득세법 시행령 제161조).",
          "조정대상지역에서 새로 취득한 6년 단기 등록 주택(제167조의3 제1항 제2호 아목)은 살던 집 비과세에서도 뺐습니다. 제155조 제20항은 장기일반(마목)의 조정대상지역 새 취득 주택은 임대주택에 넣는다고 적었지만 아목에는 그런 문구가 없기 때문입니다. 시행령이 바뀌거나 국세청 회신이 나오면 달라질 수 있습니다.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="임대주택 유형 찾기"
      lead="취득일과 등록일로 임대주택 유형과 양도세·종부세 혜택을 찾습니다."
      asOf="2026년 12월 23일 현행 법령 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          {r.errors.length > 0 ? (
            <b className="text-brand-700">입력 확인</b>
          ) : r.type ? (
            <>
              <b className="text-teal-700">{r.type.id === "long" ? "장기일반" : r.type.id === "short4" ? "단기 4년" : r.type.id === "short6" ? "단기 6년" : "미등록"}</b>
              <span className="mx-1.5 text-gray-300">|</span>
              {r.type.id === "none" && !okCount ? `옛 유형 후보 ${r.legacy.length}개` : `혜택 ${okCount}개 해당`}
            </>
          ) : (
            "날짜를 넣어 주세요"
          )}
        </p>
      }
    />
  );
}

function nts(id: string) {
  return `https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=${id}`;
}
