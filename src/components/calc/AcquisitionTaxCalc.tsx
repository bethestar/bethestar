"use client";

import { useMemo } from "react";
import { calcAcq, type Cause, type Kind, type Who } from "@/lib/calc/acquisitionTax";
import { Basis, CalcPage, Card, Chip, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, Steps, lawUrl, useSavedState, won } from "./CalcKit";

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
};

const CAUSE_LABEL: Record<Cause, string> = { buy: "매매", inherit: "상속", gift: "증여", build: "신축" };

export default function AcquisitionTaxCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-acq-v1", INITIAL);
  const kind: Kind = s.cause === "build" && s.kind === "farm" ? "other" : s.kind;
  const who: Who = s.cause === "inherit" ? "person" : s.who;
  const r = useMemo(
    () =>
      calcAcq({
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
  const house = kind === "house";
  const buyHouse = house && s.cause === "buy";

  const copyText = () => {
    if (!r.ok) return "";
    return [
      `취득세 ${CAUSE_LABEL[s.cause]} · 과세표준 ${s.price ?? 0} · ${r.mode}`,
      ["세목", "세율", "세액"].join("\t"),
      ...r.rows.map((x) => [x.label, x.ratePct, x.amount].join("\t")),
      ["합계", r.effPct, r.total].join("\t"),
    ].join("\n");
  };

  const inputs = (
    <>
      <Card title="1. 무엇을 어떻게">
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
        </div>
      </Card>

      <Card title="2. 과세표준">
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
          {s.share && buyHouse && <p className="text-xs leading-relaxed text-gray-400">세율은 지분 가액을 전체 주택 가액으로 환산해 정합니다.</p>}
        </div>
      </Card>

      {house && (
        <Card title="3. 주택 조건">
          <div className="space-y-4">
            {buyHouse && who === "person" && (
              <Field label="이번 주택을 포함한 세대 주택 수" hint="입주권·분양권·주거용 오피스텔 포함">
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
              {buyHouse && who === "person" && s.houses === 2 && s.adjusted && (
                <Chip on={s.temp2} onClick={() => set({ temp2: !s.temp2 })}>
                  일시적 2주택
                </Chip>
              )}
              {buyHouse && (who === "corp" || s.houses >= 3 || (s.houses === 2 && s.adjusted && !s.temp2)) && (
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
            {buyHouse && who === "person" && s.houses === 2 && s.adjusted && s.temp2 && !s.excluded && (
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
            {buyHouse && s.excluded && (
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
    </>
  );

  const result = (
    <>
      <Card title="내야 할 세금">
        {!r.ok ? (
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
            <div className="mt-4 border-t border-gray-100 pt-4">
              <ResultTools copyText={copyText} onReset={reset} />
            </div>
          </>
        )}
      </Card>

      {r.ok && (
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
          { text: "10원 미만 끝수 — 지방회계법 제55조, 국고금 관리법 제47조①", href: lawUrl("지방회계법", "제55조") },
        ]}
        notes={[
          "반영하지 않은 것: 생애최초 등 감면, 사치성재산·대도시 법인 중과, 비영리사업자 무상취득(2.8%), 공유물 분할 등 그 밖 특례, 조례로 정한 세율 가감, 차량·회원권 등 부동산 외 물건.",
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
      inputs={inputs}
      result={result}
      mobileBar={
        r.ok ? (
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
