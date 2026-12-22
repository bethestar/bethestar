"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { dutyOf, isAbolished, judgeRental, type BenefitResult, type RentalInput, type RentalReq, type YesNo } from "@/lib/calc/longTermRental";
import { fmtDate } from "@/lib/calc/winWinRental";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, ResultTools, Segmented, Select, useSavedState } from "./CalcKit";

/** 화면 상태는 판정 입력에 "켠 칩"만 더한 것 */
const INITIAL: RentalInput & { later: boolean; changed: boolean; others: boolean } = {
  supply: "buy",
  apt: true,
  capital: true,
  kind: "long",
  applied: "",
  bizReg: "",
  leaseStart: "",
  converted: "",
  price: null,
  twoUnits: true,
  areaOk: true,
  overRaised: false,
  acquired: "",
  hadHome: "",
  adjusted: "",
  state: "active",
  cancelled: "",
  sold: "",
  homeAcquired: "",
  homeLived: "",
  homeSold: "",
  firstCancelled: "",
  later: false,
  changed: false,
  others: false,
};

const DECREE = "/tax/income-tax/enforcement-decree";
const TWO = "grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3";

const MARK = {
  ok: { mark: "✓", word: "통과", cls: "bg-teal-50 text-teal-700" },
  fail: { mark: "✕", word: "미달", cls: "bg-brand-50 text-brand-700" },
  check: { mark: "!", word: "확인 필요", cls: "bg-amber-50 text-amber-800" },
  wait: { mark: "·", word: "입력 전", cls: "bg-gray-100 text-gray-400" },
} as const;

const noSubscribe = () => () => {};
/** 오늘(한국 날짜). 서버에서 그릴 때는 빈 값 */
const useToday = () => useSyncExternalStore(noSubscribe, () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10), () => "");

type Shown = { word: string; tone: string; when: string };

/** 카드에 크게 보일 말. 요건은 맞아도 기한이 지났거나 아직 기간을 못 채웠으면 그렇게 적는다 */
function show(b: BenefitResult, sold: string, today: string): Shown {
  const passed = !sold && !!b.until && !!today && b.until < today;
  const early = !sold && !!b.from && !!today && b.from > today;
  const when = b.from && early ? `${fmtDate(b.from)}부터${b.until ? ` ${fmtDate(b.until)}까지` : ""}` : b.until ? `${fmtDate(b.until)}까지` : "기한 없음";
  if (b.verdict === "ok") {
    if (passed) return { word: "기한 지남", tone: "text-brand-700", when };
    return { word: early ? "해당 예정" : "해당", tone: "text-teal-700", when };
  }
  if (b.verdict === "fail") return { word: "해당 안 됨", tone: "text-brand-700", when: "" };
  if (b.verdict === "check") return { word: "확인 필요", tone: "text-amber-800", when: "" };
  return { word: b.verdict === "old" ? "판정 안 함" : "입력 전", tone: "text-gray-400", when: "" };
}

/** 조문 표시와 링크. "③"처럼 항만 적힌 것은 모두 제167조의3이다 */
function refOf(ref: string) {
  const home = ref.startsWith("§155");
  return { text: home ? ref : `§167의3 ${ref}`, href: `${DECREE}#${home ? "a155" : "a167-3"}`, label: `소득세법 시행령 ${home ? `제155조 ${ref.slice(4)}` : `제167조의3 ${ref}`} 조문 보기` };
}

function ReqList({ reqs }: { reqs: RentalReq[] }) {
  return (
    <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
      {reqs.map((q) => {
        const ref = refOf(q.ref);
        return (
          <li key={q.key} data-req={q.key} data-status={q.status} className="flex gap-3 py-2.5 print:py-1">
            <span className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-xs font-bold ${MARK[q.status].cls}`}>
              <span aria-hidden="true">{MARK[q.status].mark}</span>
              <span className="sr-only">{MARK[q.status].word}</span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`break-keep text-sm font-medium ${q.status === "wait" ? "text-gray-500" : "text-gray-900"}`}>{q.title}</span>
                <Link href={ref.href} aria-label={ref.label} className="shrink-0 text-xs text-gray-400 underline decoration-gray-300 underline-offset-2 hover:text-brand-700">
                  {ref.text}
                </Link>
              </div>
              <p className={`mt-0.5 break-keep text-[13px] tabular-nums ${q.status === "fail" ? "text-brand-700" : "text-gray-500"}`}>{q.detail}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** 혜택 한 장: 접으면 결론과 걸린 요건만, 펼치면 요건 전부 */
function Benefit({ id, title, sub, b, shown }: { id: string; title: string; sub: string; b: BenefitResult; shown: Shown }) {
  const stuck = b.reqs.filter((q) => q.status === "fail" || q.status === "check");
  return (
    <details data-benefit={id} data-verdict={b.verdict} className="group rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-[15px] font-bold text-gray-900">{title}</span>
          <span data-word className={`shrink-0 text-lg font-bold ${shown.tone}`}>
            {shown.word}
          </span>
        </span>
        <span className="mt-0.5 block break-keep text-sm text-gray-500">{sub}</span>
        {stuck.map((q) => (
          <span key={q.key} className={`mt-1.5 flex gap-1.5 text-[13px] group-open:hidden ${q.status === "fail" ? "text-brand-700" : "text-amber-800"}`}>
            <span aria-hidden="true">{MARK[q.status].mark}</span>
            <span className="min-w-0 break-keep tabular-nums">
              {q.title}: {q.detail}
            </span>
          </span>
        ))}
        {b.reqs.length > 0 && (
          <span className="mt-2 flex items-center gap-1 text-[13px] text-gray-500 print:hidden">
            <span className="group-open:hidden">요건 {b.reqs.length}개 보기</span>
            <span className="hidden group-open:inline">접기</span>
            <span aria-hidden="true" className="transition group-open:rotate-180">
              ⌄
            </span>
          </span>
        )}
      </summary>
      {b.reqs.length > 0 && <ReqList reqs={b.reqs} />}
      {b.notes.length > 0 && (
        <div className="mt-3 space-y-2">
          {b.notes.map((n) => (
            <Notice key={n}>{n}</Notice>
          ))}
        </div>
      )}
    </details>
  );
}

/** 두 집을 언제 팔면 되는지 한 줄 막대로 */
function Timeline({ rows, today }: { rows: { name: string; b: BenefitResult; shown: Shown }[]; today: string }) {
  const live = rows.filter((r) => r.b.verdict === "ok" || r.b.verdict === "check");
  const dates = [today, ...live.flatMap((r) => [r.b.from ?? "", r.b.until ?? ""])].filter(Boolean).sort();
  const y0 = Number(dates[0].slice(0, 4)) - 1;
  const y1 = Number(dates.at(-1)!.slice(0, 4)) + 2;
  const [a, z] = [Date.parse(`${y0}-01-01`), Date.parse(`${y1}-01-01`)];
  const at = (d: string) => ((Date.parse(d) - a) / (z - a)) * 100;
  return (
    <div>
      {rows.map(({ name, b, shown }) => {
        const on = live.some((r) => r.name === name);
        const left = b.from ? at(b.from) : 0;
        return (
          <div key={name} className="mt-3 first:mt-0">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-gray-900">{name}</span>
              <span className={`text-right tabular-nums ${shown.when ? "font-semibold text-gray-900" : "text-gray-400"}`}>{shown.when || shown.word}</span>
            </div>
            <div aria-hidden="true" className="relative mt-1.5 h-2.5 rounded-full bg-gray-100 print:border print:border-gray-300">
              {on && (
                <div
                  className={`absolute inset-y-0 [print-color-adjust:exact] ${b.until ? "rounded-full" : "rounded-l-full"} ${b.verdict === "check" ? "bg-amber-300" : shown.word === "기한 지남" ? "bg-gray-300" : "bg-teal-600"}`}
                  style={{ left: `${left}%`, right: `${b.until ? 100 - at(b.until) : 0}%` }}
                />
              )}
              <div className="absolute -inset-y-1 w-0.5 bg-gray-900 [print-color-adjust:exact]" style={{ left: `${at(today)}%` }} />
            </div>
          </div>
        );
      })}
      <div aria-hidden="true" className="relative mt-2 h-4 text-[11px] tabular-nums text-gray-400">
        <span className="absolute left-0">{y0}</span>
        <span className="absolute -translate-x-1/2 font-medium text-gray-900" style={{ left: `${Math.min(Math.max(at(today), 16), 84)}%` }}>
          오늘
        </span>
        <span className="absolute right-0">{y1}</span>
      </div>
    </div>
  );
}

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

export default function LongTermRentalCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-long-term-rental-v1", INITIAL);
  const today = useToday();

  // 끈 칩에 남은 값은 판정에 넣지 않는다
  const input = useMemo<RentalInput>(() => {
    const i: RentalInput = { ...s, leaseStart: s.later ? s.leaseStart : "", converted: s.kind === "short4" && s.changed ? s.converted : "", firstCancelled: s.others ? s.firstCancelled : "" };
    // 자동·자진 말소 규정은 폐지된 유형에만 있다. 그 밖의 집은 기간을 채웠는지로 본다
    if (i.state !== "active" && !isAbolished(i)) i.state = "ended";
    return i;
  }, [s]);
  const gone = isAbolished(input);
  const r = useMemo(() => judgeRental(input), [input]);
  const sur = show(r.surcharge, s.sold, today);
  const home = show(r.home, s.homeSold, today);
  const duty = dutyOf(input);
  const overdue = gone && s.state === "active" && !!duty && !!today && duty.end <= today && r.errors.length === 0;
  // 장기로 볼 때(처음부터 장기, 단기에서 바꿈)와 6년 단기는 조정대상지역 신규 취득을 본다
  const askAdj = s.supply === "buy" && s.acquired > "2018-09-13" && (s.kind !== "short4" || !!input.converted);

  const date = (label: string, k: "applied" | "bizReg" | "leaseStart" | "converted" | "acquired" | "cancelled" | "sold" | "homeAcquired" | "homeSold" | "firstCancelled", hint?: string) => (
    <Field label={label} hint={hint}>
      <DateInput ariaLabel={label} value={s[k]} onChange={(v) => set({ [k]: v })} />
    </Field>
  );

  const copyText = () =>
    [
      "장기임대주택 판정",
      ...([
        ["다주택 중과 배제(임대주택 양도)", r.surcharge, sur],
        ["거주주택 비과세(거주주택 양도)", r.home, home],
      ] as const).flatMap(([t, b, w]) => [[t, w.word, w.when].join("\t"), ...b.reqs.map((q) => [q.title, MARK[q.status].word, q.detail].join("\t"))]),
    ].join("\n");

  const inputs = (
    <>
      {/* 인쇄는 두 칸을 나란히 놓아 결과까지 한 쪽에 담는다 */}
      <div className="space-y-4 print:grid print:grid-cols-2 print:items-start print:gap-2 print:space-y-0">
      <Card title="1. 임대주택">
        <div className="space-y-3">
          <Segmented ariaLabel="임대주택 종류" value={s.apt ? "apt" : "etc"} onChange={(v) => set({ apt: v === "apt" })} options={[{ value: "apt", label: "아파트" }, { value: "etc", label: "빌라·오피스텔 등" }]} />
          <Segmented ariaLabel="임대주택 지역" value={s.capital ? "in" : "out"} onChange={(v) => set({ capital: v === "in" })} options={[{ value: "in", label: "수도권" }, { value: "out", label: "수도권 밖" }]} />
          {/* 폰에서 10억이 넘는 기준시가가 잘리지 않게 금액 칸을 조금 넓게 */}
          <div className="flex flex-wrap gap-3 *:grow *:basis-[8.25rem] *:last:basis-[9.25rem] sm:*:basis-0 sm:*:last:basis-0">
            {date("임대주택 취득일", "acquired", "계약금 낸 날이 있으면 그날")}
            <Field label="임대 시작 때 기준시가" hint="주택과 땅을 더한 값">
              <MoneyInput ariaLabel="임대 시작 때 기준시가" value={s.price} onChange={(v) => set({ price: v })} />
            </Field>
          </div>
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
          {date("임대주택 양도(예정)일", "sold", "몰라도 돼요")}
          <div className="flex flex-wrap gap-2">
            <Chip on={s.supply === "build"} onClick={() => set({ supply: s.supply === "build" ? "buy" : "build" })}>
              직접 지은 집(건설임대)
            </Chip>
            {s.supply === "build" && (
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
        </div>
      </Card>

      <Card title="2. 등록">
        <div className="space-y-3">
          <Field label="처음 등록한 유형">
            <Select
              ariaLabel="처음 등록한 유형"
              value={s.kind}
              onChange={(v) => set({ kind: v })}
              options={[
                { value: "short4", label: "단기 4년" },
                { value: "long", label: "장기 8년·10년" },
                { value: "short6", label: "단기 6년 (2025.6.4. 이후)" },
              ]}
            />
          </Field>
          <div className={TWO}>
            {date("임대사업자 등록일", "applied", "시·군·구에 신청한 날")}
            {date("사업자등록일", "bizReg", "세무서")}
          </div>
          {gone ? (
            <Segmented ariaLabel="등록 상태" value={s.state === "ended" ? "auto" : s.state} onChange={(v) => set({ state: v })} options={[{ value: "active", label: "등록 중" }, { value: "auto", label: "자동 말소" }, { value: "self", label: "자진 말소" }]} />
          ) : (
            <Segmented ariaLabel="등록 상태" value={s.state === "active" ? "active" : "auto"} onChange={(v) => set({ state: v })} options={[{ value: "active", label: "등록 중" }, { value: "auto", label: "말소함" }]} />
          )}
          {s.state !== "active" && date("말소일", "cancelled")}
          <div className="flex flex-wrap gap-2">
            {s.kind === "short4" && (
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
          {((s.kind === "short4" && s.changed) || s.later) && (
            <div className={TWO}>
              {s.kind === "short4" && s.changed && date("장기로 바꾼 날", "converted", "변경 신고일")}
              {s.later && date("임대 시작일", "leaseStart")}
            </div>
          )}
        </div>
      </Card>

      </div>

      <Card title="3. 살던 집(거주주택)">
        <div className="space-y-3">
          <div className={TWO}>
            {date("거주주택 취득일", "homeAcquired")}
            {date("거주주택 양도(예정)일", "homeSold", "몰라도 돼요")}
          </div>
          <Segmented ariaLabel="거주주택에 산 기간" value={s.homeLived} onChange={(v) => set({ homeLived: v })} options={[{ value: "yes", label: "2년 이상 거주" }, { value: "no", label: "2년 미만" }]} />
          {gone && s.state !== "active" && (
            <>
              <Chip on={s.others} onClick={() => set({ others: !s.others })}>
                먼저 말소된 임대주택이 또 있음
              </Chip>
              {s.others && date("가장 먼저 말소된 날", "firstCancelled")}
            </>
          )}
        </div>
      </Card>
    </>
  );

  const empty = r.surcharge.verdict === "wait" && r.home.verdict === "wait";
  const result = (
    <>
      <Card title="언제 팔면 되나요?">
        {r.errors.length > 0 ? (
          <div className="space-y-1.5">
            {r.errors.map((e) => (
              <p key={e} data-error className="break-keep text-sm text-brand-700">
                {e}
              </p>
            ))}
          </div>
        ) : empty ? (
          <p className="break-keep text-sm text-gray-500">집과 등록 날짜를 넣으면 팔 수 있는 기간이 나와요.</p>
        ) : (
          today && (
            <Timeline
              today={today}
              rows={[
                { name: "임대주택", b: r.surcharge, shown: sur },
                { name: "거주주택", b: r.home, shown: home },
              ]}
            />
          )
        )}
        {overdue && (
          <div className="mt-3">
            <Notice tone="warn">
              이 유형은 {fmtDate(duty.end > "2020-08-18" ? duty.end : "2020-08-18")}에 의무기간이 끝나 자동 말소되는 집이에요. 등록 상태를 &quot;자동 말소&quot;로 바꾸고 말소일을 넣어 주세요.
            </Notice>
          </div>
        )}
      </Card>

      {r.errors.length === 0 && (
        <>
          <Benefit id="surcharge" title="다주택 중과 배제" sub="임대주택을 팔 때 중과세율을 쓰지 않아요" b={r.surcharge} shown={sur} />
          <Benefit id="home" title="거주주택 비과세" sub="살던 집을 팔 때 이 임대주택은 주택 수에서 빼요" b={r.home} shown={home} />
          {(r.surcharge.verdict === "old" || r.home.verdict === "old") && <Notice>2025.2.28. 전 양도는 요건이 다른 옛 규정이라 여기서 판정하지 않아요.</Notice>}
        </>
      )}

      <Card>
        <ResultTools copyText={copyText} onReset={reset} />
      </Card>

      <Basis
        items={[
          { text: "임대주택의 다주택 중과 배제 — 소득세법 시행령 제167조의3 제1항 제2호", href: `${DECREE}#a167-3` },
          { text: "2주택자도 같은 요건을 씀 — 같은 영 제167조의10 제1항 제2호", href: `${DECREE}#a167-10` },
          { text: "거주주택 비과세 특례, 말소 뒤 5년 — 같은 영 제155조 제20항부터 제23항", href: `${DECREE}#a155` },
          { text: "거주주택 비과세를 받은 뒤 임대주택에 살다가 팔 때의 양도소득금액 — 같은 영 제161조", href: `${DECREE}#a161` },
          { text: "자진 말소와 자동 말소 — 민간임대주택에 관한 특별법 제6조, 법률 제17482호 부칙 제5조·제7조" },
          { text: "단기를 장기로 바꾼 집의 기간 계산 — 국세청 사전-2026-법규재산-1067", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=200000000000024721" },
          { text: "여러 채면 가장 먼저 말소된 날부터 5년 — 국세청 서면-2023-법규재산-2340", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=200000000000012107" },
          { text: "말소된 뒤에 산 집은 특례 제외 — 국세청 서면-2021-법규재산-7929", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000564775" },
        ]}
        notes={[
          "2026년 12월 22일 국가법령정보센터 조문·부칙과 국세청·기획재정부 회신으로 확인했습니다. 2025.2.28. 이후 양도만 판정합니다.",
          "임대주택이 여러 채면 한 채씩 넣어 보세요. 거주주택 비과세는 임대주택이 모두 요건을 갖춰야 합니다.",
          "거주주택도 보유기간 등 1세대 1주택 요건을 갖춰야 하고, 양도가액 12억원을 넘는 부분은 과세됩니다.",
          "임대주택에 살다가 1주택으로 팔 때는 앞서 비과세받은 거주주택을 판 날 뒤의 이익만 비과세될 수 있습니다(제161조). 그 금액은 여기서 계산하지 않습니다.",
          "해석: 6년 단기로 등록한 조정대상지역 신규 취득 주택은 거주주택 비과세에도 예외 규정이 없어 해당하지 않는 것으로 봤습니다. 직접 다룬 회신은 찾지 못해 확실하지 않습니다.",
          "종합부동산세 합산배제와 조세특례제한법 감면은 요건이 달라 여기서 판정하지 않습니다.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="장기임대주택 판정"
      lead="등록한 임대주택의 양도세 혜택과 팔 수 있는 기한을 확인합니다."
      asOf="2026년 12월 22일 현행 법령 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          임대 <b className={sur.tone}>{sur.word}</b>
          <span className="mx-1.5 text-gray-300">|</span>
          거주 <b className={home.tone}>{home.word}</b>
        </p>
      }
    />
  );
}
