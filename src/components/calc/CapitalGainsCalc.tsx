"use client";

import { useMemo, useState, type ReactNode } from "react";
import { DEFAULT_SALES, REGIME_LABEL, SALE_RANGE, calcCapitalGains, regimeOf, residenceOf, ymdText, type Asset, type CgResult, type Regime } from "@/lib/calc/capitalGains";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Steps, lawUrl, useSavedState, won } from "./CalcKit";

/** 거주기간 한 줄. 가장 늦게 시작한 기간의 to를 비우면 양도일까지 거주 */
type Period = { from: string; to: string };

const INITIAL = {
  asset: "house1" as Asset,
  price: 1_800_000_000 as number | null,
  cost: 700_000_000 as number | null,
  expense: 20_000_000 as number | null,
  acq: "2016-03-15",
  lived: true,
  resFrom: "2016-03-15",
  resTo: "",
  /** 두 번째부터의 거주기간(첫 번째는 resFrom·resTo) */
  resMore: [] as Period[],
  share: false,
  sharePct: 50 as number | null,
  spouseCo: true,
  inherit: false,
  inheritAcq: "",
  /** 보유 2년을 안 채워도 비과세되는 예외 */
  holdWaived: false,
  sales: [...DEFAULT_SALES] as string[],
};

const ASSET_LABEL: Record<Asset, string> = {
  house1: "1세대 1주택",
  house: "그 밖의 주택",
  land: "주택 외 부동산",
  landNb: "비사업용 토지",
};
const COL_TITLE = ["2027년에 팔면", "2028년에 팔면", "2029년 이후 팔면"];
const COL_REGIME: Regime[] = ["now", "y2028", "y2029"];
/** 소득세법 법률 제22151호(2026.12.22. 공포) 판 — 국가법령정보센터 (시행일,공포번호,공포일)/조문 주소. 제95조·제104조①8호는 2028.1.1. 시행판에 있다 */
const law22151 = (from: "20270101" | "20280101", jo: string) => `https://www.law.go.kr/법령/소득세법/(${from},22151,20261222)/${jo}`;
const dot = (d: string) => d.replaceAll("-", ".");
/** 비교표 금액: 폰은 세 칸이 한 화면에 들어오게 만원 단위(반올림), sm 이상은 원 단위 */
const Amt = ({ n }: { n: number }) => (
  <>
    <span className="sm:hidden">{n > 0 && n < 10_000 ? `${won(n)}원` : Math.round(n / 10_000).toLocaleString("ko-KR")}</span>
    <span className="hidden sm:inline">{won(n)}</span>
  </>
);
/** 폰 아래 막대용 짧은 금액: 1억 이상 "1.44억", 그 아래 "870만" */
const short = (n: number) => (n >= 100_000_000 ? `${(Math.round(n / 1_000_000) / 100).toLocaleString("ko-KR")}억` : n >= 10_000 ? `${Math.round(n / 10_000).toLocaleString("ko-KR")}만` : won(n));

export default function CapitalGainsCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-cg-v1", INITIAL);
  const [open, setOpen] = useState(0);
  const isHouse = s.asset === "house1" || s.asset === "house";

  /** 지금 고른 칸의 양도일(끝난 날을 비웠을 때 회색으로 보이는 날) */
  const lastSale = s.sales[open] ?? "";
  const periods = useMemo<Period[]>(() => [{ from: s.resFrom, to: s.resTo }, ...s.resMore], [s.resFrom, s.resTo, s.resMore]);
  const setPeriods = ([a, ...more]: Period[]) => set({ resFrom: a.from, resTo: a.to, resMore: more });
  const patchPeriod = (k: number, p: Partial<Period>) => setPeriods(periods.map((o, n) => (n === k ? { ...o, ...p } : o)));
  // 끝난 날이 비면 양도일까지로 본다. 단, 뒤에 다시 들어와 산 기간이 있으면 그 전에 나간 날이 있어야 하므로 빼고 안내한다
  const lastFrom = periods.reduce((m, p) => (p.from > m ? p.from : m), "");
  const needsEnd = (p: Period) => !p.to && p.from !== "" && p.from < lastFrom;
  const residences = useMemo(
    () => (isHouse && s.lived ? periods.filter((p) => p.from && (p.to || p.from === lastFrom)).map((p) => ({ from: p.from, to: p.to || null })) : []),
    [isHouse, s.lived, periods, lastFrom],
  );

  const cols: CgResult[] = useMemo(
    () =>
      s.sales.map((sale, k) => {
        const r = calcCapitalGains(
          {
            asset: s.asset,
            price: s.price ?? 0,
            cost: s.cost ?? 0,
            expense: s.expense ?? 0,
            acq: s.acq,
            residences,
            sharePct: s.share ? (s.sharePct ?? 0) : 100,
            spouseCo: s.spouseCo,
            holdWaived: s.holdWaived,
            inheritAcq: s.inherit ? s.inheritAcq || null : null,
          },
          sale,
        );
        if (r.ok && regimeOf(sale) !== COL_REGIME[k]) {
          const g = SALE_RANGE[k];
          return { ...r, ok: false, error: `${dot(g.min)}${k === 2 ? " 이후" : ` ~ ${dot(g.max)}`} 날짜를 넣어 주세요.` };
        }
        return r;
      }),
    [s, residences],
  );

  const live = residences.length && s.acq && lastSale ? residenceOf(residences, s.acq, lastSale) : null;

  const okCols = cols.filter((c) => c.ok);
  const min = okCols.length ? Math.min(...okCols.map((c) => c.total)) : 0;
  /** 보유 2년 예외 단추는 2년을 못 채운 칸이 있을 때만 보인다 */
  const askWaive = s.asset === "house1" && okCols.some((c) => c.holdYears < 2);
  const allSame = okCols.length > 1 && okCols.every((c) => c.total === okCols[0].total);
  const notes = Array.from(new Set(okCols.flatMap((c) => c.notes)));

  const copyText = () => {
    const rows: [string, (c: CgResult) => string | number][] = [
      ["양도 예정일", (c) => c.sale],
      ["보유·거주(년)", (c) => `${c.holdYears} / ${c.resYears}`],
      ["과세 양도차익", (c) => c.gain],
      ["공제율(%)", (c) => c.ratePct],
      ["공제액", (c) => c.ded],
      ["기본공제", (c) => c.basic],
      ["과세표준", (c) => c.base],
      ["양도소득세", (c) => c.tax],
      ["지방소득세", (c) => c.local],
      ["합계", (c) => c.total],
    ];
    return [
      `양도소득세 시점별 비교계산기 · ${ASSET_LABEL[s.asset]} · 양도가액 ${s.price ?? 0}`,
      ["항목", ...COL_TITLE].join("\t"),
      ...rows.map(([label, f]) => [label, ...cols.map((c) => (c.ok ? (c.exempt ? "비과세" : f(c)) : "-"))].join("\t")),
      "개정 내용은 소득세법 법률 제22151호(2026.12.22. 공포) 기준",
    ].join("\n");
  };

  const inputs = (
    <>
      <Card title="1. 무엇을 파나요">
        <div className="space-y-3">
          <div role="radiogroup" aria-label="자산 종류" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-[repeat(4,auto)]">
            {(Object.keys(ASSET_LABEL) as Asset[]).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={s.asset === v}
                onClick={() => set({ asset: v })}
                className={`min-h-11 break-keep rounded-xl border px-1.5 text-[14px] font-medium transition ${s.asset === v ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"}`}
              >
                {ASSET_LABEL[v]}
              </button>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-gray-400">
            {s.asset === "house1" && "1세대 1주택 비과세 요건(보유 2년 등)을 갖춘 주택. 12억원까지 비과세, 넘는 부분만 과세합니다. 거주 10년 이상·30억원 이하면 기본공제 2,500만원(특수관계인에게 팔면 제외)."}
            {s.asset === "house" && "다주택자 주택 등 비과세가 안 되는 주택. 조정대상지역 중과 주택은 이 계산기로 계산하지 않습니다."}
            {s.asset === "land" && "주택이 아닌 건물(상가·사무실)이나 사업용 토지."}
            {s.asset === "landNb" && "소득세법 제104조의3 비사업용 토지. 2028년부터 공제가 없어지고 세율이 오릅니다."}
          </p>
        </div>
      </Card>

      <Card title="2. 금액">
        <div className="space-y-3">
          <Field label={s.share ? "주택(자산) 전체 양도가액" : "양도가액"}>
            <MoneyInput ariaLabel="양도가액" value={s.price} onChange={(v) => set({ price: v })} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="취득가액">
              <MoneyInput ariaLabel="취득가액" value={s.cost} onChange={(v) => set({ cost: v })} />
            </Field>
            <Field label="필요경비" hint="취득세·중개보수·자본적 지출">
              <MoneyInput ariaLabel="필요경비" value={s.expense} onChange={(v) => set({ expense: v })} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip on={!s.share} onClick={() => set({ share: false })}>
              단독 소유
            </Chip>
            {s.asset === "house1" ? (
              <>
                <Chip on={s.share && s.spouseCo} onClick={() => set({ share: true, spouseCo: true })}>
                  부부 공동소유
                </Chip>
                <Chip on={s.share && !s.spouseCo} onClick={() => set({ share: true, spouseCo: false })}>
                  부부 외 공동소유
                </Chip>
              </>
            ) : (
              <Chip on={s.share} onClick={() => set({ share: true })}>
                공동소유
              </Chip>
            )}
          </div>
          {s.share && (
            <Field label="내 지분">
              <div className="w-32">
                <NumberInput ariaLabel="내 지분" value={s.sharePct} onChange={(v) => set({ sharePct: v })} unit="%" min={0.01} max={100} step={0.01} />
              </div>
            </Field>
          )}
          {s.share && (
            <p className="text-xs leading-relaxed text-gray-400">
              금액은 전체로 넣으면 내 지분만큼 나눠 내 세금만 계산합니다. 12억원 판정은 전체 양도가액으로 합니다.
              {s.asset === "house1" &&
                (s.spouseCo
                  ? " 10년 이상 거주한 30억원 이하 주택의 기본공제는 부부가 각각 2,500만원입니다."
                  : " 10년 이상 거주한 30억원 이하 주택의 기본공제 2,500만원은 지분 비율로 나눕니다.")}
            </p>
          )}
        </div>
      </Card>

      <Card title="3. 보유·거주">
        <div className="space-y-3">
          <Field label="취득일" hint="상속은 상속개시일, 증여는 증여받은 날(이월과세 대상이면 증여자 취득일)">
            <DateInput ariaLabel="취득일" value={s.acq} onChange={(v) => set({ acq: v })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Chip on={s.inherit} onClick={() => set({ inherit: !s.inherit })}>
              상속받은 자산
            </Chip>
            {isHouse && (
              <Chip on={s.lived} onClick={() => set({ lived: !s.lived })}>
                이 집에 살았음
              </Chip>
            )}
            {askWaive && (
              <Chip on={s.holdWaived} onClick={() => set({ holdWaived: !s.holdWaived })}>
                보유 2년 예외
              </Chip>
            )}
          </div>
          {askWaive && (
            <p className="text-xs leading-relaxed text-gray-400">
              보유 2년 미만이면 1세대 1주택도 전액 과세됩니다. 수용, 해외이주, 1년 이상 거주 후 근무·취학·요양 등 부득이한 양도, 같은 세대 피상속인과 합쳐 2년 이상이면 &quot;보유 2년 예외&quot;를 누르세요(소득세법 시행령 §154①⑧).
            </p>
          )}
          {s.inherit && (
            <Field label="피상속인이 취득한 날" hint="2년 안에 팔 때 단기 보유 세율은 이 날부터 셉니다(소득세법 §104②1호). 공제용 보유기간은 상속개시일부터.">
              <DateInput ariaLabel="피상속인 취득일" value={s.inheritAcq} onChange={(v) => set({ inheritAcq: v })} />
            </Field>
          )}
          {isHouse && s.lived && (
            <>
              <div className="space-y-1">
                {periods.map((p, k) => {
                  const nth = periods.length > 1 ? `${k + 1}번째 ` : "";
                  return (
                    <div key={k}>
                      <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2">
                        <Field label={`${nth}거주 시작일`}>
                          <DateInput ariaLabel={`${nth}거주 시작일`} value={p.from} onChange={(v) => patchPeriod(k, { from: v })} />
                        </Field>
                        <Field label="거주 끝난 날">
                          <DateInput ariaLabel={`${nth}거주 끝난 날`} value={p.to} onChange={(v) => patchPeriod(k, { to: v })} emptyDate={p.from === lastFrom ? lastSale : undefined} />
                        </Field>
                      </div>
                      {periods.length > 1 && (
                        <div className="flex justify-end text-xs print:hidden">
                          <button type="button" aria-label={`${nth}거주기간 빼기`} onClick={() => setPeriods(periods.filter((_, n) => n !== k))} className="py-1.5 text-gray-500 hover:text-gray-900 hover:underline">
                            빼기
                          </button>
                        </div>
                      )}
                      {needsEnd(p) && <p className="text-xs text-amber-700">뒤에 다시 산 기간이 있어요. 이 기간에서 나간 날을 넣어야 합계에 들어갑니다.</p>}
                      {p.from && p.to && p.to < p.from && <p className="text-xs text-amber-700">끝난 날이 시작일보다 앞섭니다.</p>}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setPeriods([...periods, { from: "", to: "" }])}
                className="min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm font-medium text-gray-600 hover:border-gray-400 print:hidden"
              >
                + 거주기간 추가
              </button>
              {live && periods.length > 1 && (
                <p className="rounded-xl bg-gray-50 px-3 py-2 text-[13px] text-gray-600">
                  거주 합계 <b className="tabular-nums text-gray-900">{ymdText(live)}</b> <span className="text-xs text-gray-400">({dot(lastSale)} 양도 기준)</span>
                </p>
              )}
              <p className="text-xs leading-relaxed text-gray-400">끝난 날을 비우면 양도일까지 산 것으로 봅니다. 여러 번 나눠 살았으면 기간을 추가하세요. 취득 전·양도 후 기간은 빼고, 겹친 날은 한 번만 셉니다.</p>
            </>
          )}
        </div>
      </Card>

      <Card title="4. 언제 팔지 비교">
        <div className="space-y-3">
          {COL_TITLE.map((t, k) => (
            <Field key={k} label={t} hint={REGIME_LABEL[COL_REGIME[k]]}>
              <DateInput
                ariaLabel={`${t} 양도 예정일`}
                value={s.sales[k] ?? ""}
                onChange={(v) => {
                  const next = [...s.sales];
                  next[k] = v;
                  set({ sales: next });
                }}
              />
            </Field>
          ))}
          <p className="text-xs leading-relaxed text-gray-400">늦게 팔수록 보유·거주 연수도 늘어난 것으로 계산합니다(양도가액은 같다고 봅니다).</p>
        </div>
      </Card>
    </>
  );

  const result = (
    <>
      <Card
        title="양도 시점별 내야 할 세금"
        aside={<span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">공포됨</span>}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {cols.map((c, k) => {
            const best = c.ok && !allSame && okCols.length > 1 && c.total === min;
            return (
              <button
                type="button"
                key={k}
                onClick={() => setOpen(k)}
                className={`rounded-xl border p-3 text-left transition ${open === k ? "border-gray-900" : "border-gray-200 hover:border-gray-400"} ${best ? "bg-brand-50" : "bg-white"}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[13px] font-semibold text-gray-700">{COL_TITLE[k]}</span>
                  {best && <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">가장 적음</span>}
                </div>
                <p className="mt-0.5 text-[11px] text-gray-400">{c.ok ? `${dot(c.sale)} · ${REGIME_LABEL[c.regime]}` : REGIME_LABEL[COL_REGIME[k]]}</p>
                {c.ok ? (
                  c.exempt ? (
                    <p className="mt-2 text-2xl font-bold text-gray-900">비과세</p>
                  ) : (
                    <p className="mt-2 whitespace-nowrap text-2xl font-bold tabular-nums text-gray-900 sm:text-[17px] sm:leading-[26px] sm:tracking-[-0.02em] xl:text-xl">
                      {won(c.total)}
                      <span className="ml-0.5 text-sm font-medium text-gray-400 sm:text-xs">원</span>
                    </p>
                  )
                ) : (
                  <p className="mt-2 text-sm text-gray-400">{c.error}</p>
                )}
                {c.ok && !c.exempt && okCols.length > 1 && c.total !== min && <p className="text-xs tabular-nums text-red-600">가장 적은 때보다 +{won(c.total - min)}원</p>}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-gray-400">양도소득세 + 지방소득세. 칸을 누르면 아래에 계산 과정이 나옵니다.</p>
        {isHouse && (
          <p className="mt-1 text-xs leading-relaxed text-gray-400">
            2028년부터 공제 한도(2028년 20억원, 2029년부터 10억원)는 한 사람이 한 해에 받는 합계 기준입니다. 같은 해에 주택을 두 채 이상 팔면 공제가 이 결과보다 줄 수 있습니다(개정법 §95⑤).
          </p>
        )}

        {okCols.some((c) => !c.exempt) && (
          <div className="mt-4 -mx-1 overflow-x-auto">
            <p className="px-1 text-right text-[11px] text-gray-400 sm:hidden">단위: 만원(반올림)</p>
            <table className="w-full text-[12px] tabular-nums sm:text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="px-1 py-2 text-left font-medium">항목</th>
                  {COL_TITLE.map((t, k) => (
                    <th key={k} className="px-1 py-2 text-right font-medium">
                      {t.replace("에 팔면", "").replace(" 이후 팔면", "~")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-gray-800">
                {(
                  [
                    ["보유 · 거주", (c) => `${c.holdYears}년 · ${c.resYears}년`],
                    ["과세 양도차익", (c) => <Amt n={c.gain} />],
                    ["공제율", (c) => `${c.ratePct}%`],
                    ["공제액", (c) => <Amt n={c.ded} />],
                    ["양도소득금액", (c) => <Amt n={c.income} />],
                    ["기본공제", (c) => <Amt n={c.basic} />],
                    ["과세표준", (c) => <Amt n={c.base} />],
                    ["양도소득세", (c) => <Amt n={c.tax} />],
                    ["지방소득세", (c) => <Amt n={c.local} />],
                  ] as [string, (c: CgResult) => ReactNode][]
                ).map(([label, f]) => (
                  <tr key={label} className="border-b border-gray-100">
                    <td className="whitespace-nowrap px-1 py-2 text-left text-gray-600">{label}</td>
                    {cols.map((c, k) => (
                      <td key={k} className="px-1 py-2 text-right">
                        {c.ok ? (c.exempt ? "비과세" : f(c)) : "-"}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-900 font-bold">
                  <td className="px-1 py-2 text-left">합계</td>
                  {cols.map((c, k) => (
                    <td key={k} className="px-1 py-2 text-right">
                      {c.ok ? (c.exempt ? "0" : <Amt n={c.total} />) : "-"}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {notes.map((n, i) => (
          <div key={i} className="mt-3">
            <Notice tone="warn">{n}</Notice>
          </div>
        ))}
        <div className="mt-3">
          <Notice>
            2028년·2029년 칸은 2026년 12월 22일 공포된 소득세법(법률 제22151호) 기준입니다. 거주 판정 등 세부 기준은 아직 시행령이 개정되지 않아 결과가 바뀔 수 있습니다.
          </Notice>
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>

      {cols[open]?.ok && (
        <Card title={`계산 과정 · ${COL_TITLE[open]} (${dot(cols[open].sale)})`}>
          <Steps items={cols[open].steps} />
        </Card>
      )}

      <Basis
        items={[
          { text: "2028년 양도분부터 장기거주·장기보유 소득공제 — 소득세법 법률 제22151호(2026.12.22. 공포, 2028.1.1. 시행) 제95조, 부칙 제1·11조", href: law22151("20280101", "제95조") },
          { text: "2028년 양도분부터 비사업용 토지 세율 26~65% — 같은 법률 제104조①8호, 부칙 제1·23조", href: law22151("20280101", "제104조") },
          { text: "2027년 양도분부터 장기거주주택 기본공제 2,500만원 — 같은 법률(2027.1.1. 시행) 제103조①단서·④, 부칙 제13조", href: law22151("20270101", "제103조") },
          { text: "1세대 1주택 비과세·고가주택 12억원 — 소득세법 제89조①3호", href: lawUrl("소득세법", "제89조") },
          { text: "1세대 1주택 비과세 보유 2년·거주 요건과 예외 — 같은 법 시행령 제154조①⑧", href: lawUrl("소득세법시행령", "제154조") },
          { text: "장기보유 특별공제 표 1·표 2, 보유기간 계산 — 같은 법 제95조②④(개정 후 ⑩)", href: lawUrl("소득세법", "제95조") },
          { text: "표 2의 1세대 1주택(보유기간 중 거주 2년 이상) — 같은 법 시행령 제159조의4", href: lawUrl("소득세법시행령", "제159조의4") },
          { text: "고가주택 양도차익·공제액 안분 — 같은 법 제95조③(개정 후 ⑨), 시행령 제160조①", href: lawUrl("소득세법시행령", "제160조") },
          { text: "양도소득 기본공제 250만원 — 같은 법 제103조①", href: lawUrl("소득세법", "제103조") },
          { text: "세율(기본세율·단기 보유·비사업용 토지), 상속 자산 단기 보유기간 — 같은 법 제104조①②, 제55조①", href: lawUrl("소득세법", "제104조") },
          { text: "양도소득 개인지방소득세 세율(비사업용 토지 1.6~5.5%) — 지방세법 제103조의3①", href: lawUrl("지방세법", "제103조의3") },
          { text: "보유기간은 취득일을 첫날로 넣어 계산 — 재산46014-205(2002.12.18.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000017528" },
          { text: "여러 번 나눠 산 거주기간은 모두 더해 계산 — 재산세과-646(2009.2.24.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000077506" },
          { text: "거주기간도 전입일을 첫날로 넣어 계산 — 서면4팀-82(2006.1.19.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000027245" },
        ]}
        notes={[
          "2027년 칸: 법률 제22151호 부칙 제11조에 따라 2027년까지 양도분은 종전 장기보유 특별공제를 그대로 씁니다. 장기거주주택 기본공제 2,500만원(개정 제103조①단서)은 2027년 1월 1일 양도분부터 적용됩니다.",
          "계산하지 않는 것: 조정대상지역 중과 주택(2027·2028년 한시 완화 포함), 미등기, 분양권·조합원입주권, 감면, 같은 해 여러 건 합산, 임대주택·어린이집·재건축 공사기간 특례, 부득이한 사유의 거주기간 의제.",
          "세액은 원 미만을 버린 산출세액입니다. 실제 납부는 10원 미만을 버립니다(국고금 관리법 제47조①).",
        ]}
      />
    </>
  );

  const bar = okCols.length ? (
    <p className="truncate text-sm text-gray-600">
      {cols.map((c, k) => (
        <span key={k} className="mr-2">
          <span className="text-xs text-gray-400">{["27", "28", "29~"][k]}</span> <b className="tabular-nums text-gray-900">{c.ok ? (c.exempt ? "0" : short(c.total)) : "-"}</b>
        </span>
      ))}
    </p>
  ) : (
    <p className="truncate text-sm text-gray-500">{cols[0]?.error}</p>
  );

  return (
    <CalcPage
      title="양도소득세 시점별 비교계산기"
      lead="부동산을 2027년·2028년·2029년 이후에 팔 때 양도세를 나란히 계산합니다. 2028년부터 바뀌는 장기보유특별공제(장기거주 소득공제)를 반영했습니다."
      asOf="2026년 12월 19일 현행 소득세법 + 2026년 12월 22일 공포 개정법(법률 제22151호) 기준"
      inputs={inputs}
      result={result}
      mobileBar={bar}
    />
  );
}
