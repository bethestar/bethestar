"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import RealtyShell, { Guide, Loading, SourceNote } from "@/components/realty/RealtyShell";
import DateField from "@/components/realty/DateField";
import { BuildingKindChips } from "@/components/realty/RealtyDetailView";
import { loadOne } from "@/components/realty/LotsLandTable";
import { isPnu, lotLabel } from "@/lib/realty/pnu";
import { getLandLedger } from "@/lib/realty/vworld";
import { getBuildingData } from "@/lib/realty/remote";
import { todayKst } from "@/lib/realty/regions";
import type { BuildingInfo, DataSource } from "@/lib/realty/types";
import {
  DAMAGE,
  NO_WALL,
  POSITION,
  REBUILD,
  ROOF,
  SMART,
  STD_FROM,
  STD_TO,
  STRUCTURES,
  USES,
  calcBuildingStd,
  guessStructure,
  guessUse,
  structureOf,
  weightedLandPrice,
  type StdPart,
  type Tax,
} from "@/data/tax-tables/buildingStd2026";

const SOURCE = "국세청 건물 기준시가 계산방법 고시(제2025-39호, 2026.1.1. 시행) · 건축물대장(건축HUB) · 개별공시지가(브이월드)";
const won = (v: number) => v.toLocaleString("ko-KR");
const num = (v: number | null | undefined) => (v === null || v === undefined ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
const field = "w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900";

type LotLand = { pnu: string; label: string; area: number | null; pricePerM2: number | null; year: number | null };
type Loaded = { address: string; buildings: BuildingInfo[]; buildingsMessage: string; lots: LotLand[]; source: DataSource; message: string };

/** /realty/std?pnu=…&tax=transfer|gift&date=YYYY-MM-DD */
export default function BuildingStdView() {
  const params = useSearchParams();
  const pnu = params.get("pnu") ?? "";
  const tax: Tax = params.get("tax") === "gift" ? "gift" : "transfer";
  const today = todayKst();
  const rawDate = params.get("date") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;
  const ok = isPnu(pnu);
  const key = `${pnu}|${date}`;
  const [state, setState] = useState<{ key: string; data: Loaded | null }>({ key: "", data: null });

  useEffect(() => {
    if (!ok) return;
    let alive = true;
    (async () => {
      const ledger = await getLandLedger(pnu);
      const ldName = ledger.data?.ldName ?? "";
      const address = `${ldName ? `${ldName} ` : ""}${lotLabel(pnu)}`;
      const b = await getBuildingData(pnu, ldName);
      const lotRows = [{ pnu, label: address }, ...b.lots.data.map((l) => ({ pnu: l.pnu, label: l.jibun }))].slice(0, 30);
      const lands = await Promise.all(lotRows.map((l) => loadOne(l.pnu, date).catch(() => null)));
      const lots: LotLand[] = lotRows.map((l, i) => ({ ...l, area: lands[i]?.area ?? null, pricePerM2: lands[i]?.pricePerM2 ?? null, year: lands[i]?.year ?? null }));
      const source: DataSource = b.buildings.source === "error" || ledger.source === "error" ? "error" : b.buildings.source === "demo" || ledger.source === "demo" ? "demo" : "live";
      if (alive) setState({ key, data: { address, buildings: b.buildings.data, buildingsMessage: b.buildings.message ?? "", lots, source, message: b.buildings.message ?? ledger.message ?? "" } });
    })();
    return () => {
      alive = false;
    };
  }, [ok, pnu, date, key]);

  if (!ok) {
    return (
      <RealtyShell current="building">
        <Guide />
      </RealtyShell>
    );
  }
  const d = state.key === key ? state.data : null;
  if (!d) {
    return (
      <RealtyShell current="building" pnu={pnu}>
        <Loading />
      </RealtyShell>
    );
  }

  const inRange = date >= STD_FROM && date <= STD_TO;
  const tabHref = (t: Tax) => `/realty/std?${new URLSearchParams({ pnu, tax: t, ...(rawDate ? { date: rawDate } : {}) })}`;

  return (
    <RealtyShell current="building" pnu={pnu} address={d.address}>
      <SourceNote source={d.source} message={d.message} />
      <section className="mt-5">
        <PrintNote source={SOURCE} />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-gray-500">건물 기준시가</p>
            <h2 className="text-xl font-bold text-gray-900">{d.address}</h2>
          </div>
          <div className="print:hidden">
            <PrintButton fileName={`건물기준시가_${d.address}`.replace(/\s+/g, "_")} className="py-1.5" />
          </div>
        </div>

        <BuildingKindChips kind="std" pnu={pnu} />

        <form method="get" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm print:hidden">
          <input type="hidden" name="pnu" value={pnu} />
          <input type="hidden" name="tax" value={tax} />
          <div role="tablist" aria-label="세목" className="inline-flex rounded-lg border border-gray-300 p-0.5">
            {(["transfer", "gift"] as const).map((t) => (
              <Link
                key={t}
                role="tab"
                aria-selected={tax === t}
                href={tabHref(t)}
                className={`rounded-md px-3 py-1 ${tax === t ? "bg-gray-900 font-medium text-white" : "text-gray-600 hover:text-gray-900"}`}
              >
                {t === "transfer" ? "양도소득세" : "상속·증여세"}
              </Link>
            ))}
          </div>
          <span className="inline-flex items-center gap-2">
            <span className="text-gray-600">{tax === "transfer" ? "양도일" : "상속·증여일"}</span>
            <DateField name="date" label="평가 기준일" defaultValue={date === today ? "" : date} min={STD_FROM} max={STD_TO} placeholder="비우면 오늘" width="w-[8.5rem]" />
          </span>
          <button type="submit" className="rounded-lg bg-gray-900 px-3 py-1.5 font-medium text-white hover:bg-gray-700">
            적용
          </button>
        </form>

        {!inRange ? (
          <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            지금은 2026.1.1. 시행 고시 표만 들어 있어 2026년 양도·상속·증여분만 계산합니다. 2025년 이전 날짜는 그해 고시 표가 필요합니다.
          </p>
        ) : d.buildings.length === 0 ? (
          <div className="mt-5">
            <p className="text-sm text-gray-600">
              이 필지에서 건축물대장을 찾지 못했습니다{d.buildingsMessage ? ` (${d.buildingsMessage})` : ""}. 대장이 없는 건물(무허가 등)은 아래에 값을 직접 넣어 계산하세요.
            </p>
            <Calculator key={`${key}|none|${tax}`} tax={tax} building={null} lots={d.lots} />
          </div>
        ) : (
          <BuildingPicker buildings={d.buildings} lots={d.lots} tax={tax} k={key} />
        )}

        <div className="mt-8 space-y-1 text-[13px] leading-relaxed text-gray-500">
          <p>
            적용 대상: 일반건물(무허가 건물 포함). 개별주택·공동주택가격이 공시된 주택과 국세청이 따로 고시한 오피스텔·상업용건물, 공공업무·교정·군사시설에는 쓰지 않습니다(고시 제3조).
          </p>
          <p>건물 가격만입니다. 부속토지 가격은 들어 있지 않습니다.</p>
          <p>
            근거: 「소득세법」 제99조 제1항 제1호 나목, 「상속세 및 증여세법」 제61조 제1항 제2호, 국세청 「2026 건물 기준시가 계산방법 해설」. 신고 전에는 홈택스 건물 기준시가 조회 결과와 맞춰 보세요.
          </p>
        </div>
        <p className="mt-6 text-xs text-gray-400">출처: {SOURCE}</p>
      </section>
    </RealtyShell>
  );
}

/** 한 필지에 건물이 여럿이면 고른다. 고르면 계산 칸을 그 건물 값으로 다시 채운다. */
function BuildingPicker({ buildings, lots, tax, k }: { buildings: BuildingInfo[]; lots: LotLand[]; tax: Tax; k: string }) {
  const [idx, setIdx] = useState(0);
  const b = buildings[idx] ?? buildings[0];
  const name = (x: BuildingInfo) => [x.name, x.dong, x.mainOrSub && `(${x.mainOrSub})`].filter(Boolean).join(" ") || "건물";
  return (
    <div className="mt-5">
      {buildings.length > 1 && (
        <label className="mb-3 flex flex-wrap items-center gap-2 text-sm print:hidden">
          <span className="text-gray-600">건물</span>
          <select value={idx} onChange={(e) => setIdx(Number(e.target.value))} className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm">
            {buildings.map((x, i) => (
              <option key={i} value={i}>
                {name(x)} · {num(x.totalArea)}㎡
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="text-[13px] text-gray-500">
        건축물대장: {name(b)} · 구조 {b.structure || "-"} · 주용도 {b.purpose || "-"} · 연면적 {num(b.totalArea)}㎡ · 지상 {b.floorsUp ?? "-"}층{b.floorsDown ? `/지하 ${b.floorsDown}층` : ""} · 사용승인 {b.approvalDate ? b.approvalDate.replace(/-/g, ".") : "-"}
      </p>
      <Calculator key={`${k}|${idx}|${tax}`} tax={tax} building={b} lots={lots} />
    </div>
  );
}

function initialPart(b: BuildingInfo | null): StdPart & { guessed: { structure: boolean; use: boolean } } {
  const st = b ? guessStructure(b.structure) : null;
  const use = b ? guessUse(b.purpose) : null;
  const year = b?.approvalDate ? Number(b.approvalDate.slice(0, 4)) : NaN;
  return {
    structureNo: st ?? 0,
    useNo: use ?? 0,
    area: b?.totalArea ?? 0,
    builtYear: Number.isFinite(year) ? year : 0,
    guessed: { structure: st !== null, use: use !== null },
  };
}

type EditPart = StdPart & { guessed?: { structure: boolean; use: boolean } };

function Calculator({ tax, building, lots }: { tax: Tax; building: BuildingInfo | null; lots: LotLand[] }) {
  const gift = tax === "gift";
  const [parts, setParts] = useState<EditPart[]>(() => [initialPart(building)]);
  const autoLand = useMemo(
    () => weightedLandPrice(lots.filter((l) => l.area !== null && l.pricePerM2 !== null).map((l) => ({ area: l.area!, pricePerM2: l.pricePerM2! }))),
    [lots],
  );
  const [landText, setLandText] = useState(autoLand !== null ? String(Math.round(autoLand)) : "");
  const [floorsText, setFloorsText] = useState(building?.floorsUp ? String(building.floorsUp) : "");
  const [totalText, setTotalText] = useState(building?.totalArea ? String(building.totalArea) : "");
  const [roofNo, setRoofNo] = useState(1);
  const [smartNo, setSmartNo] = useState(0);
  const [noWallNo, setNoWallNo] = useState(0);
  const [damageNo, setDamageNo] = useState(0);

  const landPrice = Number(landText.replace(/,/g, ""));
  const floorsUp = Number(floorsText) || 0;
  const totalArea = Number(totalText) || parts.reduce((s, p) => s + (p.area || 0), 0);
  const ready = parts.every((p) => p.structureNo && p.useNo && p.area > 0 && p.builtYear > 1800) && landText !== "" && Number.isFinite(landPrice);
  const result = ready ? calcBuildingStd({ tax, landPricePerM2: landPrice, floorsUp, totalArea, roofNo, smartNo, noWallNo, damageNo }, parts) : null;
  const needRoof = parts.some((p) => (structureOf(p.structureNo)?.index ?? 100) < 100);
  const usedLots = lots.filter((l) => l.area !== null && l.pricePerM2 !== null);
  const years = [...new Set(usedLots.map((l) => l.year).filter(Boolean))];

  const set = (i: number, patch: Partial<EditPart>) => setParts((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch, guessed: { structure: false, use: false, ...p.guessed, ...(patch.structureNo !== undefined ? { structure: false } : {}), ...(patch.useNo !== undefined ? { use: false } : {}) } } : p)));
  const add = () => setParts((ps) => [...ps, { structureNo: ps[0]?.structureNo ?? 0, useNo: ps[0]?.useNo ?? 0, area: 0, builtYear: ps[0]?.builtYear ?? 0 }]);
  const remove = (i: number) => setParts((ps) => ps.filter((_, j) => j !== i));

  return (
    <div className="mt-3 space-y-5">
      {/* 부분별 입력 */}
      <div className="space-y-3">
        {parts.map((p, i) => (
          <fieldset key={i} className="rounded-xl border border-gray-200 bg-white p-4">
            <legend className="sr-only">부분 {i + 1}</legend>
            <div className="mb-3 flex items-center justify-between">
              <input
                value={p.label ?? ""}
                onChange={(e) => set(i, { label: e.target.value })}
                placeholder={parts.length > 1 ? `부분 ${i + 1} (예: 1층 상가)` : "건물 전체"}
                aria-label="부분 이름"
                className="w-48 border-0 border-b border-transparent bg-transparent p-0 text-sm font-semibold text-gray-900 placeholder:text-gray-900 focus:border-gray-300 focus:outline-none print:placeholder:text-gray-900"
              />
              {parts.length > 1 && (
                <button type="button" onClick={() => remove(i)} className="text-[13px] text-gray-400 hover:text-red-600 print:hidden">
                  삭제
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="col-span-2 block text-[13px] text-gray-600 sm:col-span-1">
                구조{p.guessed?.structure && <Auto />}
                <select value={p.structureNo} onChange={(e) => set(i, { structureNo: Number(e.target.value) })} className={`${field} mt-1`}>
                  <option value={0}>고르세요</option>
                  {STRUCTURES.map((s) => (
                    <option key={s.no} value={s.no}>
                      {s.label} ({s.index})
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 block text-[13px] text-gray-600 sm:col-span-1">
                용도{p.guessed?.use && <Auto />}
                <select value={p.useNo} onChange={(e) => set(i, { useNo: Number(e.target.value) })} className={`${field} mt-1`}>
                  <option value={0}>고르세요</option>
                  {[...new Set(USES.map((u) => u.group))].map((g) => (
                    <optgroup key={g} label={g}>
                      {USES.filter((u) => u.group === g).map((u) => (
                        <option key={u.no} value={u.no}>
                          {u.label} ({u.index})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className="block text-[13px] text-gray-600">
                면적(㎡)
                <input inputMode="decimal" value={p.area || ""} onChange={(e) => set(i, { area: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} className={`${field} mt-1 tabular-nums`} />
              </label>
              <label className="block text-[13px] text-gray-600">
                신축연도
                <input inputMode="numeric" value={p.builtYear || ""} onChange={(e) => set(i, { builtYear: Number(e.target.value.replace(/\D/g, "").slice(0, 4)) || 0 })} className={`${field} mt-1 tabular-nums`} />
              </label>
              {gift && (
                <>
                  <label className="col-span-2 block text-[13px] text-gray-600">
                    위치(상가 층·지하·부속시설)
                    <select value={p.positionNo ?? 0} onChange={(e) => set(i, { positionNo: Number(e.target.value) })} className={`${field} mt-1`}>
                      {POSITION.map((x) => (
                        <option key={x.no} value={x.no}>
                          {x.label}
                          {x.no ? ` (${x.index})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[13px] text-gray-600">
                    일부 개축
                    <select value={p.rebuildNo ?? 0} onChange={(e) => set(i, { rebuildNo: Number(e.target.value) })} className={`${field} mt-1`}>
                      {REBUILD.map((x) => (
                        <option key={x.no} value={x.no}>
                          {x.label}
                          {x.no ? ` (${x.index})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[13px] text-gray-600">
                    대수선 연도
                    <input inputMode="numeric" placeholder="없으면 비움" value={p.remodelYear || ""} onChange={(e) => set(i, { remodelYear: Number(e.target.value.replace(/\D/g, "").slice(0, 4)) || undefined })} className={`${field} mt-1 tabular-nums placeholder:text-gray-400`} />
                  </label>
                </>
              )}
            </div>
          </fieldset>
        ))}
        <button type="button" onClick={add} className="rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:border-brand-400 hover:text-brand-700 print:hidden">
          + 부분 추가 (층별 구조·용도가 다르거나 증축한 경우)
        </button>
      </div>

      {/* 위치(부속토지 공시지가) */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <label className="block text-[13px] text-gray-600">
          부속토지 ㎡당 개별공시지가(원)
          <input inputMode="numeric" value={landText ? won(Number(landText.replace(/,/g, "")) || 0) : ""} onChange={(e) => setLandText(e.target.value.replace(/\D/g, ""))} className={`${field} mt-1 max-w-[14rem] tabular-nums`} />
        </label>
        <p className="mt-2 text-[13px] text-gray-500">
          {usedLots.length > 1
            ? `부속토지 ${usedLots.length}필지를 토지면적으로 가중평균한 값입니다${autoLand !== null ? `(${won(Math.round(autoLand))}원)` : ""}.`
            : usedLots.length === 1
              ? `기준일에 공시돼 있던 가장 최근 개별공시지가${years[0] ? `(${years[0]}년)` : ""}입니다.`
              : "공시지가를 찾지 못했습니다. 직접 넣어 주세요."}{" "}
          기준일 현재 공시된 가장 최근 공시지가를 씁니다(해설 33쪽).
        </p>
      </div>

      {/* 상속·증여 조정률 중 건물 전체에 걸리는 것 */}
      {gift && (
        <details className="rounded-xl border border-gray-200 bg-white p-4 [&_summary::-webkit-details-marker]:hidden" open={needRoof}>
          <summary className="cursor-pointer text-sm font-semibold text-gray-900">
            조정률 항목 <span className="font-normal text-gray-500">층수·연면적은 대장 값, 나머지는 해당할 때만</span>
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block text-[13px] text-gray-600">
              지상 최고층수
              <input inputMode="numeric" value={floorsText} onChange={(e) => setFloorsText(e.target.value.replace(/\D/g, ""))} className={`${field} mt-1 tabular-nums`} />
            </label>
            <label className="block text-[13px] text-gray-600">
              연면적(지하 포함, ㎡)
              <input inputMode="decimal" value={totalText} onChange={(e) => setTotalText(e.target.value.replace(/[^\d.]/g, ""))} className={`${field} mt-1 tabular-nums`} />
            </label>
            {needRoof && (
              <label className="col-span-2 block text-[13px] text-gray-600">
                지붕재료(구조지수 100 미만)
                <select value={roofNo} onChange={(e) => setRoofNo(Number(e.target.value))} className={`${field} mt-1`}>
                  {ROOF.map((x) => (
                    <option key={x.no} value={x.no}>
                      {x.label} ({x.index})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Pick label="지능형건축물 인증" value={smartNo} onChange={setSmartNo} list={SMART} />
            <Pick label="무벽건물(입증 시)" value={noWallNo} onChange={setNoWallNo} list={NO_WALL} />
            <Pick label="안전진단·철거대상(입증 시)" value={damageNo} onChange={setDamageNo} list={DAMAGE} wide />
          </div>
        </details>
      )}

      {/* 결과 */}
      <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
        {result ? (
          <>
            <p className="text-sm text-gray-600">{gift ? "상속·증여세" : "양도소득세"} 건물 기준시가</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-gray-900">{won(result.total)}원</p>
            {/* 폰: 부분마다 짧은 줄 */}
            <div className="mt-3 space-y-3 sm:hidden">
              {result.parts.map((r, i) => (
                <div key={i} className="border-t border-brand-100 pt-2 text-[13px]">
                  <p className="flex justify-between font-semibold text-gray-900">
                    <span>{r.part.label || (parts.length > 1 ? `부분 ${i + 1}` : "건물 전체")}</span>
                    <span className="tabular-nums">{won(r.amount)}원</span>
                  </p>
                  <dl className="mt-1 grid grid-cols-[4.5rem_1fr] gap-x-2 gap-y-0.5 text-gray-600">
                    {r.factors.map((f) => (
                      <div key={f.label} className="contents">
                        <dt>{f.label}</dt>
                        <dd className="tabular-nums text-gray-900">
                          {f.value} <span className="text-gray-500">· {f.basis}</span>
                        </dd>
                      </div>
                    ))}
                    {gift && (
                      <>
                        <dt>조정률</dt>
                        <dd className="tabular-nums text-gray-900">
                          {r.adjust} <span className="text-gray-500">· {r.adjustBasis.join(" × ") || "해당 없음"}</span>
                        </dd>
                      </>
                    )}
                    <dt>㎡당 금액</dt>
                    <dd className="tabular-nums text-gray-900">
                      {won(r.perM2)}원 × {num(r.part.area)}㎡
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
            <div className="mt-3 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr className="border-b border-brand-200 text-gray-600">
                    {[parts.length > 1 ? "부분" : "", "구조", "용도", "위치", "잔가율", gift ? "조정률" : "", "㎡당 금액", "면적", "금액"].filter((h) => h !== "").map((h) => (
                      <th key={h} className="whitespace-nowrap px-2 py-2 text-center font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.parts.map((r, i) => (
                    <tr key={i} className="border-b border-brand-100 last:border-0 align-top">
                      {parts.length > 1 && <td className="whitespace-nowrap px-2 py-2 text-center text-gray-900">{r.part.label || `부분 ${i + 1}`}</td>}
                      {r.factors.map((f) => (
                        <td key={f.label} className="px-2 py-2 text-center">
                          <span className="tabular-nums text-gray-900">{f.value}</span>
                          <span className="block text-[11px] leading-tight text-gray-500">{f.basis}</span>
                        </td>
                      ))}
                      {gift && (
                        <td className="px-2 py-2 text-center">
                          <span className="tabular-nums text-gray-900">{r.adjust}</span>
                          <span className="block text-[11px] leading-tight text-gray-500">{r.adjustBasis.join(" × ") || "해당 없음"}</span>
                        </td>
                      )}
                      <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums text-gray-900">{won(r.perM2)}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums text-gray-900">{num(r.part.area)}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums font-semibold text-gray-900">{won(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[13px] text-gray-500">
              ㎡당 금액 = 860,000원 × 구조 × 용도 × 위치 × 잔가율{gift ? " × 조정률" : ""}, 천 원 미만 버림 → × 면적(원 미만 반올림).
              {gift ? " 조정률은 상속·증여세에만 씁니다." : " 양도소득세는 조정률을 쓰지 않습니다."}
            </p>
          </>
        ) : (
          <p className="text-sm text-gray-600">구조·용도·면적·신축연도와 공시지가를 모두 채우면 기준시가가 나옵니다.</p>
        )}
      </div>

      <details className="text-[13px] text-gray-500 [&_summary::-webkit-details-marker]:hidden">
        <summary className="cursor-pointer text-gray-600 underline underline-offset-2 print:hidden">입력 도움말</summary>
      <ul className="mt-2 list-disc space-y-0.5 pl-5">
        <li>구조·용도는 건축물대장 이름으로 자동으로 고른 값입니다. 사실상 구조·용도가 다르면 사실상 기준으로 바꾸세요(해설 9·16쪽).</li>
        <li>신축연도는 사용승인일 연도입니다. 가사용승인일·사실상 사용일이 더 빠르면 그 연도, 증축한 부분은 증축 연도로 부분을 나눠 넣으세요(해설 36쪽).</li>
        <li>집합건물(구분소유)은 전유면적과 공용면적을 더한 면적을 넣으세요(해설 4쪽).</li>
        <li>주차장·기계실 등 부속시설은 주용도 지수를 쓰고, 어느 용도에 딸렸는지 불분명하면 주용도별 면적으로 나눠 부분을 만드세요(해설 16쪽).</li>
      </ul>
      </details>
    </div>
  );
}

function Auto() {
  return <span className="ml-1 rounded bg-gray-100 px-1 text-[11px] text-gray-500">대장 기준 자동</span>;
}

function Pick({ label, value, onChange, list, wide }: { label: string; value: number; onChange: (v: number) => void; list: readonly { no: number; label: string; index: number }[]; wide?: boolean }) {
  return (
    <label className={`block text-[13px] text-gray-600 ${wide ? "col-span-2" : ""}`}>
      {label}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${field} mt-1`}>
        {list.map((x) => (
          <option key={x.no} value={x.no}>
            {x.label}
            {x.no ? ` (${x.index})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
