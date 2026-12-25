"use client";

/** 취득세 계산기의 감면 · 부담부증여 · 추징 입력과 결과 (계산은 src/lib/calc/acqRelief.ts) */

import type { ReactNode } from "react";
import { dot, PAST_FROM, RELIEFS, reliefDef, type ClawResult, type ReliefDef, type ReliefKey, type Trio } from "@/lib/calc/acqRelief";
import { Card, Chip, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, Select, won } from "./CalcKit";

export type ReliefPick = "none" | ReliefKey;

export const EXTRA_INITIAL = {
  view: "tax" as "tax" | "claw",
  acqDate: "2027-03-02",
  // 부담부증여
  debtOn: false,
  debt: null as number | null,
  family: true,
  proven: true,
  // 감면
  relief: "none" as ReliefPick,
  met: [] as string[],
  metro: true,
  firstType: "general" as "general" | "small" | "pop",
  popArea: "out" as "out" | "etc",
  extraPct: 0,
  joint: true,
  farmHome: false,
  // 추징
  reason: "sell",
  causeDate: "",
  leaseOn: false,
  leaseEnd: "",
  useDate: "",
  payDate: "",
  partPct: 100 as number | null,
  noInterest: false,
  pastAcq: null as number | null,
  pastEdu: null as number | null,
  pastDue: "",
};
type Extra = typeof EXTRA_INITIAL;
type Set = (p: Partial<Extra>) => void;

const small = "text-xs leading-relaxed text-gray-400";

export function BurdenFields({ s, set }: { s: Extra; set: Set }) {
  return (
    <div className="space-y-3">
      <Chip on={s.debtOn} onClick={() => set({ debtOn: !s.debtOn })}>
        채무를 함께 넘겨받음(부담부증여)
      </Chip>
      {s.debtOn && (
        <>
          <Field label="넘겨받는 채무액" hint="담보대출·전세보증금 등. 취득가액에는 시가인정액 전체를 넣습니다">
            <MoneyInput ariaLabel="채무액" value={s.debt} onChange={(v) => set({ debt: v })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Chip on={s.family} onClick={() => set({ family: !s.family })}>
              배우자·직계존비속에게서 받음
            </Chip>
            {s.family && (
              <Chip on={s.proven} onClick={() => set({ proven: !s.proven })}>
                갚을 소득·재산이 증명됨
              </Chip>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function ReliefFields({ s, set, choices, pick, past, canPop }: { s: Extra; set: Set; choices: ReliefDef[]; pick: ReliefPick; past: boolean; canPop: boolean }) {
  const claw = s.view === "claw";
  const def = pick === "none" ? null : reliefDef(pick);
  const list = claw ? RELIEFS.filter((d) => choices.includes(d)) : choices;
  const all = !!def && def.needs.every((n) => s.met.includes(n.key));
  // 감면을 바꾸면 요건을 다시 고르게 한다(같은 이름의 요건이 감면마다 뜻이 다르다)
  const change = (v: ReliefPick) => set({ relief: v, met: [], reason: v === "none" ? "" : (reliefDef(v).reasons[0]?.key ?? "") });
  return (
    <div className="space-y-4">
      <Field label="감면 종류">
        <Select
          ariaLabel="감면 종류"
          value={pick}
          onChange={change}
          options={[{ value: "none" as ReliefPick, label: claw ? "감면 고르기" : "감면 없음" }, ...list.map((d) => ({ value: d.key as ReliefPick, label: `${d.label} (~${d.until.slice(0, 4)}년)` }))]}
        />
      </Field>
      {claw && pick === "none" && (
        <p className={small}>여기에 없는 감면은 아래에서 취득 원인·물건을 바꾸면 나옵니다. 일시적 2주택 기한을 넘긴 때는 아래 주택 조건에서 2주택·조정대상지역·일시적 2주택을 고르세요.</p>
      )}
      {claw && (
        <Field label="취득일">
          <DateInput ariaLabel="취득일" value={s.acqDate} onChange={(v) => set({ acqDate: v })} />
        </Field>
      )}
      {def && !past && (
        <>
          {!claw && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-gray-600">요건 (모두 해당해야 감면)</span>
                <button type="button" onClick={() => set({ met: all ? [] : def.needs.map((n) => n.key) })} className="min-h-8 shrink-0 text-[13px] font-medium text-brand-700 print:hidden">
                  {all ? "모두 해제" : "모두 해당"}
                </button>
              </div>
              <ul className="space-y-1">
                {def.needs.map((n) => (
                  <li key={n.key}>
                    <label className="flex min-h-9 cursor-pointer items-start gap-2.5 py-1.5 text-sm leading-snug text-gray-700">
                      <input
                        type="checkbox"
                        checked={s.met.includes(n.key)}
                        onChange={() => set({ met: s.met.includes(n.key) ? s.met.filter((k) => k !== n.key) : [...s.met, n.key] })}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-gray-900"
                      />
                      {n.label}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {def.key === "first" && (
            <Field label="주택 유형" hint={s.firstType === "small" ? "아파트가 아닌 공동주택·도시형 생활주택·다가구로 전용 60㎡ 이하, 3억원(수도권 6억원) 이하면 300만원" : undefined}>
              <Segmented
                ariaLabel="주택 유형"
                value={s.firstType}
                onChange={(v) => set({ firstType: v })}
                options={[
                  { value: "general", label: "일반" },
                  { value: "small", label: "비아파트" },
                  { value: "pop", label: "인구감소지역" },
                ]}
              />
            </Field>
          )}
          {def.key === "pop" && (
            <Field label="지역" hint={AREA_HINT}>
              <Segmented
                ariaLabel="지역"
                value={s.popArea}
                onChange={(v) => set({ popArea: v })}
                options={[
                  { value: "out", label: "수도권 밖 인구감소" },
                  { value: "etc", label: "접경 인구감소·관심" },
                ]}
              />
            </Field>
          )}
          {(def.key === "pop" || def.key === "unsold") && (
            <Field label="조례로 더 깎아 주는 비율" hint="시·도 조례에서 정한 추가 감면율(0~25%p)">
              <NumberInput ariaLabel="조례 추가 감면율" value={s.extraPct} onChange={(v) => set({ extraPct: v ?? 0 })} unit="%p" min={0} max={25} />
            </Field>
          )}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {((def.key === "first" && s.firstType === "small") || def.key.startsWith("rental")) && (
              <Chip on={s.metro} onClick={() => set({ metro: !s.metro })}>
                수도권
              </Chip>
            )}
            {canPop && ["first", "birth", "pop", "jeonse", "rural"].includes(def.key) && (
              <Chip on={s.joint} onClick={() => set({ joint: !s.joint })}>
                공동취득자도 감면받음
              </Chip>
            )}
            {def.key === "rural" && (
              <Chip on={s.farmHome} onClick={() => set({ farmHome: !s.farmHome })}>
                농가주택
              </Chip>
            )}
          </div>
        </>
      )}
    </div>
  );
}
const AREA_HINT =
  "수도권 밖 인구감소지역은 12억원까지, 수도권 접경 인구감소지역과 인구감소관심지역은 3억원까지입니다. 광역시(군 제외)·세종은 빠지고, 관심지역은 수도권 전체와 광역시도 빠집니다(지특법 시행령 제35조의6④)";

export function ClawFields({ s, set, pick, past, dueHint }: { s: Extra; set: Set; pick: ReliefPick; past: boolean; dueHint: string }) {
  const def = pick === "none" ? null : reliefDef(pick);
  const reason = def?.reasons.find((r) => r.key === s.reason);
  if (def && !def.reasons.length) return <p className="text-sm text-gray-500">이 감면 조문에는 추징 사유가 없습니다.</p>;
  return (
    <div className="space-y-4">
      {past && (
        <>
          <Field label="감면받은 취득세" hint={`${dot(PAST_FROM[pick as "first" | "birth"])}부터 2025년까지 취득한 집은 신고서의 감면세액을 넣습니다`}>
            <MoneyInput ariaLabel="감면받은 취득세" value={s.pastAcq} onChange={(v) => set({ pastAcq: v })} />
          </Field>
          <Field label="함께 줄어든 지방교육세">
            <MoneyInput ariaLabel="줄어든 지방교육세" value={s.pastEdu} onChange={(v) => set({ pastEdu: v })} />
          </Field>
          <Field label="당초 납부기한" hint="비워 두면 취득일부터 60일로 계산합니다">
            <DateInput ariaLabel="당초 납부기한" value={s.pastDue} onChange={(v) => set({ pastDue: v })} emptyDate={dueHint || undefined} />
          </Field>
        </>
      )}
      {def && (
        <Field label="어떤 일이 있었나요">
          <Select
            ariaLabel="추징 사유"
            value={reason?.key ?? ""}
            onChange={(v) => set({ reason: v })}
            options={[...(reason ? [] : [{ value: "", label: "고르기" }]), ...def.reasons.map((r) => ({ value: r.key, label: r.label }))]}
          />
        </Field>
      )}
      {reason && reason.type !== "never" && (
        <>
          {reason.start === "use" && (
            <Field label={reason.startLabel ?? def?.useLabel ?? "시작일"}>
              <DateInput ariaLabel="사용 시작일" value={s.useDate} onChange={(v) => set({ useDate: v })} />
            </Field>
          )}
          {reason.type === "within" && (
            <Field label="그 일이 생긴 날">
              <DateInput ariaLabel="사유 발생일" value={s.causeDate} onChange={(v) => set({ causeDate: v })} />
            </Field>
          )}
          {(pick === "first" || pick === "birth") && (
            <>
              <Chip on={s.leaseOn} onClick={() => set({ leaseOn: !s.leaseOn, leaseEnd: "" })}>
                세입자가 살던 집을 삼
              </Chip>
              {s.leaseOn && (
                <Field label="임대차 만료일" hint="남은 기간이 1년 이내면 만료일부터 3년을 셉니다">
                  <DateInput ariaLabel="임대차 만료일" value={s.leaseEnd} onChange={(v) => set({ leaseEnd: v })} />
                </Field>
              )}
            </>
          )}
          <Field label="추징 대상 비율" hint="지분 일부만 넘기거나 일부만 임대하면 그 비율">
            <NumberInput ariaLabel="추징 대상 비율" value={s.partPct} onChange={(v) => set({ partPct: v })} unit="%" min={0.01} max={100} step={0.01} />
          </Field>
          <Chip on={s.noInterest} onClick={() => set({ noInterest: !s.noInterest })}>
            파산·천재지변 등으로 생긴 일
          </Chip>
        </>
      )}
      {(!def || (reason && reason.type !== "never")) && (
        <Field label="신고·납부하는 날" hint="비워 두면 기한 안에 내는 것으로 계산합니다">
          <DateInput ariaLabel="추징분 신고·납부일" value={s.payDate} onChange={(v) => set({ payDate: v })} />
        </Field>
      )}
    </div>
  );
}

/* ── 결과 ── */

export function Total({ amount, side }: { amount: number; side?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-[38px] font-bold leading-none tracking-tight tabular-nums text-gray-900 sm:text-[44px]">
        {won(amount)}
        <span className="ml-1 text-base font-medium text-gray-400">원</span>
      </span>
      {side && <span className="text-sm tabular-nums text-gray-500">{side}</span>}
    </div>
  );
}

export function Badge({ heavy = false, children }: { heavy?: boolean; children: ReactNode }) {
  return (
    <p className="mt-2">
      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${heavy ? "bg-red-50 text-red-700" : "bg-gray-100 text-gray-700"}`}>{children}</span>
    </p>
  );
}

export function Tools({ copyText, onReset }: { copyText: () => string; onReset: () => void }) {
  return (
    <div className="mt-4 border-t border-gray-100 pt-4">
      <ResultTools copyText={copyText} onReset={onReset} />
    </div>
  );
}

export function MobileSum({ total, label }: { total: number | null; label: string }) {
  if (total === null) return <p className="truncate text-sm text-gray-500">조건을 채우면 계산합니다</p>;
  return (
    <p className="truncate text-sm text-gray-600">
      {label} <b className="text-lg tabular-nums text-gray-900">{won(total)}</b>원
    </p>
  );
}

const minus = (n: number) => (n < 0 ? `−${won(-n)}` : won(n));

export function TrioTable({ heads, cols }: { heads: string[]; cols: Trio[] }) {
  const rows: [string, (t: Trio) => number][] = [
    ["취득세", (t) => t.acq],
    ["지방교육세", (t) => t.edu],
    ["농어촌특별세", (t) => t.farm],
  ];
  // 폰 폭에서 세 칸 금액이 다 보이게 이름을 줄인다
  const short = (label: string) => (label === "농어촌특별세" ? "농특세" : label === "지방교육세" ? "교육세" : label);
  return (
    <div className="mt-4 -mx-1 overflow-x-auto">
      <table className="w-full text-[12px] tabular-nums tracking-tight sm:text-[13.5px] sm:tracking-normal">
        <thead>
          <tr className="border-b border-gray-200 text-xs text-gray-500">
            <th className="whitespace-nowrap px-1 py-2 text-left font-medium">세목(원)</th>
            {heads.map((h) => (
              <th key={h} className="whitespace-nowrap px-1 py-2 text-right font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="text-gray-800">
          {rows.map(([label, get]) => (
            <tr key={label} className="border-b border-gray-100">
              <td className="whitespace-nowrap px-1 py-2 text-left">
                <span className="sm:hidden print:hidden">{short(label)}</span>
                <span className="hidden sm:inline print:inline">{label}</span>
              </td>
              {cols.map((c, i) => (
                <td key={i} className={`px-1 py-2 text-right ${i === cols.length - 1 ? "font-semibold text-gray-900" : "text-gray-500"}`}>
                  {minus(get(c))}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-t-2 border-gray-900 font-bold">
            <td className="px-1 py-2 text-left">합계</td>
            {cols.map((c, i) => (
              <td key={i} className="px-1 py-2 text-right">
                {minus(c.acq + c.edu + c.farm)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function ClawResultCard({ r, past, tools }: { r: ClawResult; past: boolean; tools: ReactNode }) {
  if (!r.ok)
    return (
      <Card title="추징 세금">
        <p className="py-6 text-center text-sm text-gray-400">{r.message}</p>
      </Card>
    );
  if (!r.hit)
    return (
      <Card title="추징 세금">
        <Total amount={0} side="추징 없음" />
        <p className="mt-3 text-sm leading-relaxed text-gray-600">{r.why}</p>
      </Card>
    );
  const rows: [string, number][] = [
    ["취득세", r.tax.acq],
    ["지방교육세", r.tax.edu],
    ...(r.tax.farm > 0 ? ([["농어촌특별세", r.tax.farm]] as [string, number][]) : []),
    [`이자상당액${r.interestDays ? ` (${r.interestDays.toLocaleString("ko-KR")}일)` : ""}`, r.interest],
    ...(r.noFile || r.late
      ? ([
          [`무신고가산세${r.noFileCutPct ? ` (${r.noFileCutPct}% 감면)` : ""}`, r.noFile],
          [`납부지연가산세 (${r.lateDays.toLocaleString("ko-KR")}일)`, r.late],
        ] as [string, number][])
      : []),
  ];
  return (
    <Card title="추징 세금">
      <Total amount={r.total} />
      <Badge heavy={r.lateDays > 0}>{`${dot(r.due)}까지 신고·납부${r.lateDays > 0 ? " · 기한 지남" : ""}`}</Badge>
      <p className="mt-3 text-sm leading-relaxed text-gray-600">{r.why}</p>
      <table className="mt-4 w-full text-[13.5px] tabular-nums">
        <tbody className="text-gray-800">
          {rows.map(([label, n]) => (
            <tr key={label} className="border-b border-gray-100">
              <td className="py-2 text-left">{label}</td>
              <td className="py-2 text-right">{won(n)}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-gray-900 font-bold">
            <td className="py-2 text-left">합계(원)</td>
            <td className="py-2 text-right">{won(r.total)}</td>
          </tr>
        </tbody>
      </table>
      {r.farmRefund > 0 && (
        <div className="mt-3">
          <Notice>감면이 없어지면 농어촌특별세는 {won(r.farmRefund)}원 줄어듭니다. 취득세와 상계하지 않고 따로 경정청구해 돌려받습니다(조심 2023지4333).</Notice>
        </div>
      )}
      {past && (
        <div className="mt-3">
          <Notice>전용 85㎡를 넘는 집은 감면 때문에 낸 농어촌특별세(감면세액의 20%)를 따로 돌려받을 수 있습니다. 이 금액은 합계에 넣지 않았습니다.</Notice>
        </div>
      )}
      {tools}
    </Card>
  );
}
