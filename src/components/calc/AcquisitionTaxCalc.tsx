"use client";

import { useMemo } from "react";
import { calcAcq, type AcqInput, type Cause, type Kind, type Who } from "@/lib/calc/acquisitionTax";
import { calcBurden, calcClaw, calcRelief, dot, filingDue, isPast, reliefChoices, reliefDef, sumTrio } from "@/lib/calc/acqRelief";
import { Badge, BurdenFields, ClawFields, ClawResultCard, EXTRA_INITIAL, MobileSum, ReliefFields, Tools, Total, TrioTable, type ReliefPick } from "./AcqExtras";
import { Basis, CalcPage, Card, Chip, Field, MoneyInput, Notice, DateInput, NumberInput, Segmented, Steps, lawUrl, useSavedState, won } from "./CalcKit";

const INITIAL = {
  who: "person" as Who,
  cause: "buy" as Cause,
  kind: "house" as Kind,
  price: 700_000_000 as number | null,
  share: false,
  sharePct: 50 as number | null,
  small: true,
  houses: 1,
  adjusted: false,
  temp2: false,
  temp2PrevAdjusted: false,
  temp2OldRule: false,
  excluded: false,
  inheritOneHouse: false,
  giftOver3: false,
  giftFamilyOneHouse: false,
  ...EXTRA_INITIAL,
};

const CAUSE_LABEL: Record<Cause, string> = { buy: "매매", inherit: "상속", gift: "증여", build: "신축" };

export default function AcquisitionTaxCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-acq-v1", INITIAL);
  const kind: Kind = s.cause === "build" && s.kind === "farm" ? "other" : s.kind;
  const who: Who = s.cause === "inherit" ? "person" : s.who;
  const input: AcqInput = useMemo(
    () => ({
      who,
      cause: s.cause,
      kind,
      price: s.price ?? 0,
      sharePct: s.share ? (s.sharePct ?? 0) : null,
      small: s.small,
      houses: s.houses,
      adjusted: s.adjusted,
      temp2: s.temp2,
      temp2PrevAdjusted: s.temp2PrevAdjusted,
      temp2OldRule: s.temp2OldRule,
      excluded: s.excluded,
      inheritOneHouse: s.inheritOneHouse,
      giftOver3: s.giftOver3,
      giftFamilyOneHouse: s.giftFamilyOneHouse,
    }),
    [s, kind, who],
  );
  const r = useMemo(() => calcAcq(input), [input]);
  const claw = s.view === "claw";
  // 부담부증여는 감면과 함께 계산하지 않는다
  const burdenOn = s.cause === "gift" && s.debtOn && !claw;
  const choices = reliefChoices(input);
  const pick: ReliefPick = !burdenOn && choices.some((d) => d.key === s.relief) ? s.relief : "none";
  const past = claw && isPast(pick, s.acqDate);
  const relief = useMemo(() => (pick === "none" || past ? null : calcRelief(input, { ...s, key: pick, met: claw ? reliefDef(pick).needs.map((n) => n.key) : s.met })), [input, pick, past, claw, s]);
  const burden = useMemo(() => (burdenOn ? calcBurden({ base: input, debt: s.debt ?? 0, family: s.family, proven: s.proven }) : null), [burdenOn, input, s.debt, s.family, s.proven]);
  const temp2On = s.cause === "buy" && kind === "house" && who === "person" && s.houses === 2 && s.adjusted && s.temp2 && !s.excluded;
  const clawResult = useMemo(() => {
    if (!claw) return null;
    const q = { ...s, partPct: s.partPct ?? 0 };
    if (isPast(pick, s.acqDate)) return calcClaw(input, null, q, { key: pick, acq: s.pastAcq ?? 0, edu: s.pastEdu ?? 0, due: s.pastDue });
    if (relief && !relief.ok) return { ok: false as const, message: relief.reasons[0] };
    if (relief?.ok && relief.def.reasons.length === 0)
      return { ok: true as const, hit: false as const, why: `${relief.def.label} 감면 조문에는 추징 사유와 용도 요건이 없어 추징하지 않는 것으로 봅니다(지특법 ${relief.def.jo}, 제178조①).` };
    return calcClaw(input, relief?.ok ? relief : null, q);
  }, [claw, s, pick, input, relief]);
  const due = s.acqDate ? filingDue(s.acqDate, s.cause) : "";
  const house = kind === "house";
  const buyHouse = house && s.cause === "buy";

  const copyText = () => {
    if (claw) {
      if (!clawResult?.ok || !clawResult.hit) return "";
      const c = clawResult;
      const head = pick === "none" ? "일시적 2주택 기한 넘김" : `${reliefDef(pick).label} 추징`;
      return [
        `취득세 ${head} · 사유 발생일 ${dot(c.causeDate)} · 신고·납부 기한 ${dot(c.due)}`,
        ["항목", "금액"].join("\t"),
        ...[
          ["취득세", c.tax.acq],
          ["지방교육세", c.tax.edu],
          ["농어촌특별세", Math.max(0, c.tax.farm)],
          ["이자상당액", c.interest],
          ["무신고가산세", c.noFile],
          ["납부지연가산세", c.late],
          ["합계", c.total],
        ].map((x) => x.join("\t")),
        ...(c.farmRefund ? [["따로 돌려받을 농어촌특별세", c.farmRefund].join("\t")] : []),
      ].join("\n");
    }
    if (burden?.ok) {
      const cols = [burden.paid, burden.free].map((x) => (x ? x.rows.map((y) => y.amount) : [0, 0, 0]));
      const sum = [burden.total.acq, burden.total.edu, burden.total.farm];
      return [
        `취득세 부담부증여 · 시가인정액 ${s.price ?? 0} · 채무액 ${s.debt ?? 0}`,
        ["세목", "유상(채무)", "무상", "합계"].join("\t"),
        ...["취득세", "지방교육세", "농어촌특별세"].map((l, k) => [l, cols[0][k], cols[1][k], sum[k]].join("\t")),
        ["합계", "", "", sumTrio(burden.total)].join("\t"),
      ].join("\n");
    }
    if (relief?.ok) {
      const { before: b, after: a } = relief;
      return [
        `취득세 ${CAUSE_LABEL[s.cause]} · 과세표준 ${s.price ?? 0} · ${relief.def.label} ${relief.cutLabel}`,
        ["세목", "감면 전", "감면", "낼 세금"].join("\t"),
        ["취득세", b.acq, b.acq - a.acq, a.acq].join("\t"),
        ["지방교육세", b.edu, b.edu - a.edu, a.edu].join("\t"),
        ["농어촌특별세", b.farm, b.farm - a.farm, a.farm].join("\t"),
        ["합계", sumTrio(b), sumTrio(b) - sumTrio(a), sumTrio(a)].join("\t"),
      ].join("\n");
    }
    if (!r.ok || burden || relief) return "";
    return [
      `취득세 ${CAUSE_LABEL[s.cause]} · 과세표준 ${s.price ?? 0} · ${r.mode}`,
      ["세목", "세율", "세액"].join("\t"),
      ...r.rows.map((x) => [x.label, x.ratePct, x.amount].join("\t")),
      ["합계", r.effPct, r.total].join("\t"),
    ].join("\n");
  };

  const reliefCard = (title: string) => (
    <Card title={title}>
      <ReliefFields s={s} set={set} choices={choices} pick={pick} past={past} canPop={!!input.sharePct && input.sharePct < 100} />
    </Card>
  );
  const inputs = (
    <>
      {claw && (
        <>
          {reliefCard("받은 감면")}
          {(pick !== "none" || temp2On) && (
            <Card title={pick === "none" ? "일시적 2주택 기한 넘김" : "추징 사유"}>
              <ClawFields s={s} set={set} pick={pick} past={past} dueHint={due} />
            </Card>
          )}
        </>
      )}
      {!past && (
        <>
          <Card title={claw ? "취득한 때의 조건" : "1. 무엇을 어떻게"}>
            <div className="space-y-4">
              <Field label="취득 원인">
                <Segmented
                  ariaLabel="취득 원인"
                  value={s.cause}
                  onChange={(v) => set({ cause: v })}
                  options={(["buy", "inherit", "gift", "build"] as Cause[]).map((v) => ({ value: v, label: CAUSE_LABEL[v] }))}
                />
              </Field>
              <Field label="물건">
                <Segmented
                  ariaLabel="물건"
                  value={kind}
                  onChange={(v) => set({ kind: v })}
                  options={[
                    { value: "house", label: "주택" },
                    ...(s.cause === "build" ? [] : [{ value: "farm" as Kind, label: "농지" }]),
                    { value: "other", label: s.cause === "build" ? "주택 외 건물" : "그 밖 토지·건물" },
                  ]}
                />
              </Field>
              {s.cause !== "inherit" && (
                <Field label="취득자">
                  <Segmented
                    ariaLabel="취득자"
                    value={who}
                    onChange={(v) => set({ who: v })}
                    options={[
                      { value: "person", label: "개인" },
                      { value: "corp", label: "법인" },
                    ]}
                  />
                </Field>
              )}
              {!claw && (
                <Field
                  label={s.cause === "inherit" ? "상속개시일" : "취득일"}
                  hint={due ? `신고·납부 기한 ${dot(due)}${s.cause === "inherit" ? " (외국에 주소를 둔 상속인이 있으면 9개월)" : ""}` : undefined}
                >
                  <DateInput ariaLabel="취득일" value={s.acqDate} onChange={(v) => set({ acqDate: v })} />
                </Field>
              )}
            </div>
          </Card>

          <Card title={claw ? "과세표준" : "2. 과세표준"}>
            <div className="space-y-3">
              <Field
                label={s.share ? "내 지분 취득가액" : "취득가액"}
                hint={`과세표준 기준: 지방세법 ${s.cause === "buy" ? "제10조의3(유상승계취득)" : s.cause === "build" ? "제10조의4(원시취득)" : "제10조의2(무상취득)"}`}
              >
                <MoneyInput ariaLabel="취득가액" value={s.price} onChange={(v) => set({ price: v })} />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Chip on={s.share} onClick={() => set({ share: !s.share })}>
                  지분으로 취득(공동명의)
                </Chip>
                {s.share && (
                  <div className="w-32">
                    <NumberInput ariaLabel="지분율" value={s.sharePct} onChange={(v) => set({ sharePct: v })} unit="%" min={0.01} max={100} step={0.01} />
                  </div>
                )}
              </div>
              {s.cause === "gift" && !claw && <BurdenFields s={s} set={set} />}
              {s.share && buyHouse && <p className="text-xs leading-relaxed text-gray-400">세율은 지분 가액을 전체 주택 가액으로 환산해 정합니다.</p>}
            </div>
          </Card>

          {house && (
            <Card title={claw ? "주택 조건" : "3. 주택 조건"}>
              <div className="space-y-4">
                {(buyHouse || burdenOn) && who === "person" && (
                  <Field label={burdenOn ? "이번 주택을 포함한 받는 사람 세대의 주택 수" : "이번 주택을 포함한 세대 주택 수"} hint="입주권·분양권·주거용 오피스텔 포함">
                    <Segmented
                      ariaLabel="세대 주택 수"
                      value={String(s.houses)}
                      onChange={(v) => set({ houses: Number(v) })}
                      options={[
                        { value: "1", label: "1주택" },
                        { value: "2", label: "2주택" },
                        { value: "3", label: "3주택" },
                        { value: "4", label: "4주택+" },
                      ]}
                    />
                  </Field>
                )}
                <div className="flex flex-wrap gap-2">
                  <Chip on={s.small} onClick={() => set({ small: !s.small })}>
                    전용 85㎡ 이하
                  </Chip>
                  {(buyHouse || s.cause === "gift") && (
                    <Chip on={s.adjusted} onClick={() => set({ adjusted: !s.adjusted })}>
                      조정대상지역
                    </Chip>
                  )}
                  {(buyHouse || burdenOn) && who === "person" && s.houses === 2 && s.adjusted && (
                    <Chip on={s.temp2} onClick={() => set({ temp2: !s.temp2 })}>
                      일시적 2주택
                    </Chip>
                  )}
                  {(buyHouse || burdenOn) && (who === "corp" || s.houses >= 3 || (s.houses === 2 && s.adjusted && !s.temp2)) && (
                    <Chip on={s.excluded} onClick={() => set({ excluded: !s.excluded })}>
                      중과 제외 주택
                    </Chip>
                  )}
                  {s.cause === "inherit" && (
                    <Chip on={s.inheritOneHouse} onClick={() => set({ inheritOneHouse: !s.inheritOneHouse })}>
                      상속 후 1가구 1주택
                    </Chip>
                  )}
                  {s.cause === "gift" && s.adjusted && (
                    <Chip on={s.giftOver3} onClick={() => set({ giftOver3: !s.giftOver3 })}>
                      시가표준액 3억원 이상
                    </Chip>
                  )}
                  {s.cause === "gift" && s.adjusted && s.giftOver3 && (
                    <Chip on={s.giftFamilyOneHouse} onClick={() => set({ giftFamilyOneHouse: !s.giftFamilyOneHouse })}>
                      1세대 1주택자가 배우자·직계에게
                    </Chip>
                  )}
                </div>
                {(buyHouse || burdenOn) && who === "person" && s.houses === 2 && s.adjusted && s.temp2 && !s.excluded && (
                  <Field label="종전 주택등 처분 기한" hint={s.temp2PrevAdjusted ? "예전 규정: 2026.9.30.까지 취득했거나, 1주택일 때 2026.8.26.까지 계약하고 계약금을 낸 경우" : undefined}>
                    <div className="flex flex-wrap gap-2">
                      <Chip on={s.temp2PrevAdjusted} onClick={() => set({ temp2PrevAdjusted: !s.temp2PrevAdjusted })}>
                        종전 주택도 조정대상지역
                      </Chip>
                      {s.temp2PrevAdjusted && (
                        <Chip on={s.temp2OldRule} onClick={() => set({ temp2OldRule: !s.temp2OldRule })}>
                          예전 규정 적용
                        </Chip>
                      )}
                    </div>
                  </Field>
                )}
                {s.cause === "gift" && s.adjusted && (
                  <p className="text-xs leading-relaxed text-gray-400">
                    3억원은 지분이나 부속토지만 받아도 전체 주택의 시가표준액으로 따집니다.
                    {s.giftOver3 && " 배우자·직계에는 직계존속의 배우자(계부모)와 배우자의 직계비속(의붓자녀)도 들어가고, 사실혼은 빠집니다."} (지방세법 시행령 제28조의6)
                  </p>
                )}
                {(buyHouse || burdenOn) && s.excluded && (
                  <p className="text-xs leading-relaxed text-gray-400">
                    중과 제외 주택: 시가표준액 1억원 이하(수도권 밖 2억원 이하, 정비구역 등 제외), 문화유산, 가정어린이집·노인복지주택, 멸실 목적 주택 등(지방세법 시행령 제28조의2 각 호).
                  </p>
                )}
                {s.cause === "inherit" && s.inheritOneHouse && (
                  <p className="text-xs leading-relaxed text-gray-400">상속인이 속한 가구가 상속받은 이 주택 하나만 갖게 되는 경우(시행령 제29조, 고급주택 제외).</p>
                )}
              </div>
            </Card>
          )}
          {!claw && !burdenOn && choices.length > 0 && reliefCard(house ? "4. 감면" : "3. 감면")}
        </>
      )}
    </>
  );

  const extraSteps = burden?.ok ? [...burden.steps, ...(burden.paid ? burden.paid.steps.map((x) => `[유상] ${x}`) : []), ...(burden.free ? burden.free.steps.map((x) => `[무상] ${x}`) : [])] : null;
  const special = burden ? (
    !burden.ok ? (
      <p className="py-6 text-center text-sm text-gray-400">{burden.message}</p>
    ) : (
      <>
        <Total amount={sumTrio(burden.total)} side={`전부 증여로 보면 ${won(sumTrio(burden.allGift))}원`} />
        <Badge heavy={!!burden.paid?.heavy || !!burden.free?.heavy}>
          {burden.paid ? `부담부증여${burden.paid.heavy ? ` · 유상 ${burden.paid.mode}` : ""}${burden.free?.heavy ? " · 무상 12%" : ""}` : "채무도 증여로 봄"}
        </Badge>
        <TrioTable
          heads={["유상(채무)", "무상", "합계"]}
          cols={[burden.paid, burden.free, null]
            .map((x) => (x ? { acq: x.rows[0].amount, edu: x.rows[1].amount, farm: x.rows[2].amount } : { acq: 0, edu: 0, farm: 0 }))
            .map((c, k) => (k === 2 ? burden.total : c))}
        />
        {[
          ...burden.notes,
          ...(burden.debtOnlyGap > 0
            ? [`유상 부분 세율은 주택 전체 가액으로 정했습니다(조심 2026방2736). 채무액만으로 정해야 한다는 납세자 주장대로면 ${won(burden.debtOnlyGap)}원 적지만 심판에서 받아들여지지 않았습니다.`]
            : []),
          "유상으로 보려면 취득일이 속하는 달의 말일부터 3개월 안에 채무를 넘겨받은 사실을 증명해야 합니다(지방세법 시행령 제14조의4).",
        ].map((x) => (
          <div key={x} className="mt-3">
            <Notice>{x}</Notice>
          </div>
        ))}
        <Tools copyText={copyText} onReset={reset} />
      </>
    )
  ) : relief ? (
    !relief.ok ? (
      <>
        <p className="text-sm font-semibold text-gray-900">{reliefDef(pick as Exclude<ReliefPick, "none">).label} 감면을 계산하려면</p>
        <ul className="mt-2 space-y-1 text-sm leading-relaxed text-gray-600">
          {relief.reasons.map((x) => (
            <li key={x} className="flex gap-2">
              <span className="text-gray-300">·</span>
              <span>{x}</span>
            </li>
          ))}
        </ul>
        {r.ok && (
          <p className="mt-4 border-t border-gray-100 pt-3 text-sm text-gray-600">
            감면 없이 내는 세금 <b className="tabular-nums text-gray-900">{won(r.total)}</b>원
          </p>
        )}
      </>
    ) : (
      <>
        <Total amount={sumTrio(relief.after)} side={`감면 ${won(sumTrio(relief.before) - sumTrio(relief.after))}원`} />
        <Badge>{`${relief.def.short} ${relief.cutLabel}`}</Badge>
        <TrioTable
          heads={["감면 전", "감면", "낼 세금"]}
          cols={[relief.before, { acq: relief.before.acq - relief.after.acq, edu: relief.before.edu - relief.after.edu, farm: relief.before.farm - relief.after.farm }, relief.after]}
        />
        {[
          ...relief.notes,
          ...(relief.after.farm > relief.before.farm ? ["농어촌특별세가 늘어난 것은 감면받은 취득세의 20%가 농어촌특별세로 붙기 때문입니다(농어촌특별세법 제5조①1호)."] : []),
          ...(relief.eduGap > 0
            ? [`지방교육세는 취득세가 줄어든 비율만큼 줄였습니다. 법에는 감면율을 정한 감면만 줄인다고 적혀 있어(지방세법 제151조①1호다목), 그대로 읽으면 ${won(relief.eduGap)}원을 더 냅니다.`]
            : []),
          "다른 감면도 받을 수 있으면 감면세액이 큰 것 하나만 적용합니다(지방세특례제한법 제180조).",
        ].map((x) => (
          <div key={x} className="mt-3">
            <Notice>{x}</Notice>
          </div>
        ))}
        <Tools copyText={copyText} onReset={reset} />
      </>
    )
  ) : null;

  const result = (
    <>
      {claw && clawResult ? (
        <ClawResultCard r={clawResult} past={past} tools={<Tools copyText={copyText} onReset={reset} />} />
      ) : (
        <Card title="내야 할 세금">
          {special ??
            (!r.ok ? (
              <p className="py-6 text-center text-sm text-gray-400">{r.message}</p>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-[38px] font-bold leading-none tracking-tight tabular-nums text-gray-900 sm:text-[44px]">
                    {won(r.total)}
                    <span className="ml-1 text-base font-medium text-gray-400">원</span>
                  </span>
                  <span className="text-sm text-gray-500">과세표준의 {r.effPct}</span>
                </div>
                <p className="mt-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.heavy ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-700"}`}>{r.mode}</span>
                </p>
                <div className="mt-4 -mx-1 overflow-x-auto">
                  <table className="w-full text-[13.5px] tabular-nums">
                    <thead>
                      <tr className="border-b border-gray-200 text-xs text-gray-500">
                        <th className="px-1 py-2 text-left font-medium">세목</th>
                        <th className="px-1 py-2 text-right font-medium">세율</th>
                        <th className="px-1 py-2 text-right font-medium">세액(원)</th>
                      </tr>
                    </thead>
                    <tbody className="text-gray-800">
                      {r.rows.map((x) => (
                        <tr key={x.key} className="border-b border-gray-100">
                          <td className="px-1 py-2 text-left">{x.label}</td>
                          <td className="px-1 py-2 text-right text-gray-500">{x.ratePct}</td>
                          <td className="px-1 py-2 text-right">{won(x.amount)}</td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-gray-900 font-bold">
                        <td className="px-1 py-2 text-left">합계</td>
                        <td className="px-1 py-2 text-right text-gray-500">{r.effPct}</td>
                        <td className="px-1 py-2 text-right">{won(r.total)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {r.warnings.map((w, i) => (
                  <div key={i} className="mt-3">
                    <Notice tone="warn">{w}</Notice>
                  </div>
                ))}
                <Tools copyText={copyText} onReset={reset} />
              </>
            ))}
        </Card>
      )}

      {claw
        ? clawResult?.ok &&
          clawResult.hit && (
            <Card title="계산 과정">
              <Steps items={[clawResult.why, ...clawResult.steps]} />
            </Card>
          )
        : burden
          ? extraSteps && (
              <Card title="계산 과정">
                <Steps items={extraSteps} />
              </Card>
            )
          : relief
            ? relief.ok && (
                <Card title="계산 과정">
                  <Steps items={relief.steps} />
                </Card>
              )
            : r.ok && (
                <Card title="계산 과정">
                  <Steps items={r.steps} />
                </Card>
              )}

      <Basis
        items={[
          { text: "부동산 취득 표준세율(상속·무상·원시·유상, 주택 1~3%) — 지방세법 제11조①", href: lawUrl("지방세법", "제11조") },
          { text: "법인·다주택 주택 취득, 조정대상지역 주택 무상취득 중과 — 같은 법 제13조의2, 주택 수 — 제13조의3", href: lawUrl("지방세법", "제13조의2") },
          { text: "중과 제외 주택 — 같은 법 시행령 제28조의2", href: lawUrl("지방세법시행령", "제28조의2") },
          { text: "일시적 2주택 — 시행령 제28조의5, 예전 규정 3년 — 부칙(대통령령 제36736호) 제2조", href: lawUrl("지방세법시행령", "제28조의5") },
          { text: "무상취득 3억원·중과 제외 — 시행령 제28조의6", href: lawUrl("지방세법시행령", "제28조의6") },
          { text: "상속 1가구 1주택 세율 특례(표준세율 − 2%) — 같은 법 제15조①2호가목, 시행령 제29조", href: lawUrl("지방세법", "제15조") },
          { text: "중과기준세율 1천분의 20 — 같은 법 제6조19호", href: lawUrl("지방세법", "제6조") },
          { text: "지방교육세 — 같은 법 제151조①1호", href: lawUrl("지방세법", "제151조") },
          { text: "농어촌특별세(표준세율을 2%로 본 취득세액 × 10%) — 농어촌특별세법 제5조①6호", href: lawUrl("농어촌특별세법", "제5조") },
          { text: "농어촌특별세 비과세(85㎡ 이하 서민주택, 상속 1가구 1주택 등) — 같은 법 제4조10의4호·11호, 시행령 제4조⑤", href: lawUrl("농어촌특별세법", "제4조") },
          { text: "면세점(취득가액 50만원 이하) — 지방세법 제17조", href: lawUrl("지방세법", "제17조") },
          { text: "배우자·직계존비속에게서 산 부동산 — 같은 법 제7조⑪, 시행령 제11조의3", href: lawUrl("지방세법", "제7조") },
          ...(pick !== "none" ? [{ text: `${reliefDef(pick).label} 감면: 지방세특례제한법 ${reliefDef(pick).jo}`, href: lawUrl("지방세특례제한법", reliefDef(pick).jo) }] : []),
          ...(pick === "rental60" ? [{ text: "면제여도 200만원을 넘으면 85%만 감면: 지방세특례제한법 제177조의2", href: lawUrl("지방세특례제한법", "제177조의2") }] : []),
          ...(burdenOn
            ? [
                { text: "부담부증여의 채무액은 유상: 지방세법 제7조⑫, 배우자·직계존비속은 ⑪", href: lawUrl("지방세법", "제7조") },
                { text: "부담부증여 과세표준: 지방세법 제10조의2⑥", href: lawUrl("지방세법", "제10조의2") },
                { text: "채무액 한도·증명 기한: 지방세법 시행령 제14조의4", href: lawUrl("지방세법시행령", "제14조의4") },
              ]
            : []),
          ...(claw
            ? [
                { text: "추징분 60일 안 신고·납부: 지방세법 제20조②③", href: lawUrl("지방세법", "제20조") },
                { text: "이자상당액: 지방세특례제한법 제178조②", href: lawUrl("지방세특례제한법", "제178조") },
                { text: "이자율과 붙지 않는 사유: 지방세특례제한법 시행령 제123조의2", href: lawUrl("지방세특례제한법시행령", "제123조의2") },
                { text: "무신고가산세: 지방세기본법 제53조", href: lawUrl("지방세기본법", "제53조") },
                { text: "납부지연가산세: 지방세기본법 제55조", href: lawUrl("지방세기본법", "제55조") },
                { text: "기한 후 신고 때 가산세 감면: 지방세기본법 제57조", href: lawUrl("지방세기본법", "제57조") },
              ]
            : []),
          { text: "10원 미만 끝수 — 지방회계법 제55조, 국고금 관리법 제47조①", href: lawUrl("지방회계법", "제55조") },
        ]}
        notes={[
          "감면은 2026년 6월 2일 시행본과 2027년 1월 1일 시행본(법률 제22158호)을 기준으로 했습니다. 국회에서 심사 중인 지방세특례제한법 개정안이 공포되면 2026년 12월 31일에 끝나는 감면의 기한과 생애최초 금액이 바뀔 수 있습니다.",
          "반영하지 않은 것: 화면에 없는 감면, 부담부증여와 감면을 함께 받는 경우, 다가구주택 가운데 60㎡ 이하 호수만 감면받는 경우, 사치성재산·대도시 법인 중과, 비영리사업자 무상취득(2.8%), 공유물 분할 등 그 밖 특례, 조례로 정한 세율 가감, 차량·회원권 등 부동산 외 물건.",
          "배우자·직계존비속에게서 사면 증여로 봅니다. 대가를 치른 사실이 소득·재산으로 증명되면 매매로 보되, 대가가 시가인정액보다 3억원 이상 또는 30% 이상 낮으면 증여로 계산합니다(지방세법 제7조⑪, 시행령 제11조의3). 증여로 보는 경우 취득 원인에서 증여를 고르세요.",
          "85㎡ 이하 농특세 비과세는 부속토지가 용도지역별 배율(주택 바닥면적의 3~7배) 안일 때입니다(농어촌특별세법 시행령 제4조⑤).",
          "주택 수·조정대상지역은 취득일 기준입니다. 조정대상지역 지정 전 계약은 지정 전 취득으로 봅니다(지방세법 제13조의2④).",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="취득세 계산기"
      lead="부동산을 사거나 상속·증여받거나 새로 지을 때 내는 취득세·지방교육세·농어촌특별세를 한 번에 계산합니다."
      asOf="2026년 12월 25일 현행 지방세법 기준"
      tabs={
        <div className="mt-5 max-w-sm">
          <Segmented
            ariaLabel="계산할 것"
            value={s.view}
            onChange={(v) => set({ view: v })}
            options={[
              { value: "tax", label: "낼 세금" },
              { value: "claw", label: "추징 세금" },
            ]}
          />
        </div>
      }
      inputs={inputs}
      result={result}
      mobileBar={
        claw || special ? (
          <MobileSum
            total={claw ? (clawResult?.ok ? (clawResult.hit ? clawResult.total : 0) : null) : burden ? (burden.ok ? sumTrio(burden.total) : null) : relief?.ok ? sumTrio(relief.after) : null}
            label={claw ? "추징" : "합계"}
          />
        ) : r.ok ? (
          <p className="truncate text-sm text-gray-600">
            합계 <b className="text-lg tabular-nums text-gray-900">{won(r.total)}</b>원<span className="ml-1 text-xs text-gray-400">{r.effPct}</span>
          </p>
        ) : (
          <p className="truncate text-sm text-gray-500">{r.message}</p>
        )
      }
    />
  );
}
