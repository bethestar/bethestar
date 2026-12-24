"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import RealtyShell, { Guide, Loading, SourceNote } from "@/components/realty/RealtyShell";
import DateField from "@/components/realty/DateField";
import { useRoadAddress } from "@/components/realty/RoadAddress";
import { useAddressMap } from "@/components/realty/AddressMap";
import SearchSelect from "@/components/realty/SearchSelect";
import { loadOne } from "@/components/realty/LotsLandTable";
import { isPnu, lotLabel } from "@/lib/realty/pnu";
import { getLandLedger } from "@/lib/realty/vworld";
import { getBuildingData } from "@/lib/realty/remote";
import { useRealtyReload } from "@/lib/realty/reload";
import { todayKst } from "@/lib/realty/regions";
import type { BuildingInfo, DataSource, FloorInfo } from "@/lib/realty/types";
import {
  BASE_PRICE,
  DAMAGE,
  NO_WALL,
  POSITION,
  REBUILD,
  ROOF,
  SMART,
  STD_TO,
  STRUCTURES,
  USES,
  autoPosition,
  calcBuildingStd,
  guessFloorUse,
  splitAccessory,
  purposeOf,
  areaLimitAlerts,
  ACCESSORY_USE,
  ACCESSORY_KEYWORDS,
  guessStructure,
  guessUse,
  structureOf,
  weightedLandPrice,
  type StdPart,
  type Tax,
} from "@/data/tax-tables/buildingStd2026";
import {
  HIST_FROM_YEAR,
  HIST_TO_YEAR,
  calcHistStd,
  guessHistFloorUse,
  guessHistStructure,
  guessHistUse,
  loadHistYear,
  type HistYear,
} from "@/data/tax-tables/buildingStdHistory";

const SOURCE = "국세청 건물 기준시가 계산방법 고시(제2025-39호, 2026.1.1. 시행) · 건축물대장(건축HUB) · 개별공시지가(브이월드)";
const won = (v: number) => v.toLocaleString("ko-KR");
const num = (v: number | null | undefined) => (v === null || v === undefined ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
const field = "w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900";
const fieldWarn = "w-full rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1.5 text-sm text-gray-900";

const STRUCTURE_OPTIONS = STRUCTURES.map((st) => ({ value: st.no, label: `${st.label} (${st.index})` }));
/** 계단실·전기실처럼 용도분류표에 없는 부속시설: 고르면 주용도 지수를 따른다(해설 16쪽 (4)) */
const ACCESSORY_OPTION = { value: ACCESSORY_USE, label: "계단실·전기실·기계실·주차장 등 (주용도 따름)", group: "부속시설", keywords: ACCESSORY_KEYWORDS };
const USE_OPTIONS = [ACCESSORY_OPTION, ...USES.map((u) => ({ value: u.no, label: `${u.label} (${u.index})`, group: u.group }))];
/** 2025년 이전: 구조는 하나하나(내용연수 그룹이 달라서), 용도는 그해 번호 그대로. 용도 검색은 그 번호에 든 대상 건물 전부로 */
const histStructureOptions = (h: HistYear) => h.materials.map((m) => ({ value: m.id, label: `${m.name} (${m.index})`, group: `${m.group}그룹` }));
const histUseOptions = (h: HistYear) => [ACCESSORY_OPTION, ...h.uses.map((u) => ({ value: u.no, label: `${u.label} (${u.index})`, group: `${u.no}번`, keywords: u.text }))];
const HIST_FROM = `${HIST_FROM_YEAR}-01-01`;

type LotLand = { pnu: string; label: string; area: number | null; pricePerM2: number | null; year: number | null };
type Loaded = { address: string; buildings: BuildingInfo[]; buildingsMessage: string; buildingsFailed: boolean; floors: FloorInfo[]; floorsMessage: string; lots: LotLand[]; source: DataSource; message: string };

/** /realty/std?pnu=…&tax=transfer|gift&date=YYYY-MM-DD */
export default function BuildingStdView() {
  const params = useSearchParams();
  const pnu = params.get("pnu") ?? "";
  const tax: Tax = params.get("tax") === "gift" ? "gift" : "transfer";
  const today = todayKst();
  const rawDate = params.get("date") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;
  const ok = isPnu(pnu);
  const reload = useRealtyReload();
  const key = `${pnu}|${date}|${reload}`;
  const [state, setState] = useState<{ key: string; data: Loaded | null }>({ key: "", data: null });
  const year = Number(date.slice(0, 4));
  const needHist = year >= HIST_FROM_YEAR && year <= HIST_TO_YEAR;
  const [hist, setHist] = useState<{ year: number; data: HistYear | null } | null>(null);
  useEffect(() => {
    if (!needHist) return;
    let alive = true;
    loadHistYear(year).then((h) => alive && setHist({ year, data: h }));
    return () => {
      alive = false;
    };
  }, [needHist, year]);

  useEffect(() => {
    if (!ok) return;
    let alive = true;
    (async () => {
      const ledger = await getLandLedger(pnu);
      const ldName = ledger.data?.ldName ?? "";
      const address = `${ldName ? `${ldName} ` : ""}${lotLabel(pnu)}`;
      const b = await getBuildingData(pnu, ldName, { floors: true });
      const lotRows = [{ pnu, label: address }, ...b.lots.data.map((l) => ({ pnu: l.pnu, label: l.jibun }))].slice(0, 30);
      const lands = await Promise.all(lotRows.map((l) => loadOne(l.pnu, date).catch(() => null)));
      const lots: LotLand[] = lotRows.map((l, i) => ({ ...l, area: lands[i]?.area ?? null, pricePerM2: lands[i]?.pricePerM2 ?? null, year: lands[i]?.year ?? null }));
      const source: DataSource = b.buildings.source === "error" || ledger.source === "error" ? "error" : b.buildings.source === "demo" || ledger.source === "demo" ? "demo" : "live";
      if (alive) setState({ key, data: { address, buildings: b.buildings.data, buildingsMessage: b.buildings.message ?? "", buildingsFailed: b.buildings.source === "error", floors: b.floors?.data ?? [], floorsMessage: b.floors?.source === "error" ? (b.floors.message ?? "조회 실패") : "", lots, source, message: b.buildings.message ?? ledger.message ?? "" } });
    })();
    return () => {
      alive = false;
    };
  }, [ok, pnu, date, key]);
  const map = useAddressMap(state.key === key ? (state.data?.address ?? "") : "");
  const road = useRoadAddress(isPnu(pnu) ? pnu : "", state.key === key ? (state.data?.address ?? "") : "");

  if (!ok) {
    return (
      <RealtyShell current="std">
        <Guide />
      </RealtyShell>
    );
  }
  const d = state.key === key ? state.data : null;
  const h = needHist && hist?.year === year ? hist.data : null;
  if (!d || (needHist && hist?.year !== year)) {
    return (
      <RealtyShell current="std" pnu={pnu} date={rawDate && date !== today ? date : undefined}>
        <Loading />
      </RealtyShell>
    );
  }

  const source = h ? `국세청 건물 기준시가(${h.year}.1.1. 시행, 국세청 「2026 건물 기준시가 계산방법 해설」 부록 연도별 표) · 건축물대장(건축HUB) · 개별공시지가(브이월드)` : SOURCE;
  const inRange = date >= HIST_FROM && date <= STD_TO && (!needHist || h !== null);
  const giftOld = needHist && tax === "gift";
  const tabHref = (t: Tax) => `/realty/std?${new URLSearchParams({ pnu, tax: t, ...(rawDate ? { date: rawDate } : {}) })}`;

  return (
    <RealtyShell current="std" pnu={pnu} address={d.address} date={rawDate && date !== today ? date : undefined}>
      <SourceNote source={d.source} message={d.message} />
      <section className="mt-5">
        {/* 머리글은 쪽 위 한 줄이라 짧게(전체 출처는 화면 맨 아래 문단) */}
        <PrintNote source={`국세청 건물 기준시가(${h ? `${h.year}.1.1. 시행` : "고시 제2025-39호"}) · 건축물대장 · 개별공시지가`} />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-gray-500">건물 기준시가</p>
            <h2 className="text-xl font-bold text-gray-900">
              {d.address} <span className="ml-1">{map.button}</span>
              {road.inline}
            </h2>
            {road.below}
          </div>
          <div className="print:hidden">
            <PrintButton fileName={`건물기준시가_${d.address}`.replace(/\s+/g, "_")} className="py-1.5" />
          </div>
        </div>
        {map.panel}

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
            <span className="text-gray-600">{tax === "transfer" ? "양도·취득일" : "상속·증여일"}</span>
            <DateField name="date" label="평가 기준일" defaultValue={date === today ? "" : date} min={HIST_FROM} max={STD_TO} placeholder="비우면 오늘" width="w-[8.5rem]" />
          </span>
          <button type="submit" className="rounded-lg bg-gray-900 px-3 py-1.5 font-medium text-white hover:bg-gray-700">
            적용
          </button>
        </form>

        {!inRange ? (
          <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {date < HIST_FROM
              ? "2009.1.1. 시행분부터 표가 들어 있어 2009년 이후 날짜만 계산합니다. 2008년 이전 날짜는 그해 고시 표가 필요합니다."
              : "2027년 이후 날짜는 그해 고시 표가 나오면 계산합니다."}
          </p>
        ) : giftOld ? (
          <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            2025년 이전 날짜는 양도소득세(양도·취득 당시)만 계산합니다. 상속·증여세는 그해 조정률 표가 필요해 아직 2026년분만 계산합니다.
          </p>
        ) : d.buildings.length === 0 ? (
          <div className="mt-5">
            <p className="text-sm text-gray-600">
              {d.buildingsFailed
                ? `건축물대장을 불러오지 못했습니다${d.buildingsMessage ? ` (${d.buildingsMessage})` : ""}. 건물이 없다는 뜻이 아닙니다. 잠시 뒤 다시 열거나, 아래에 값을 직접 넣어 계산하세요.`
                : "이 필지에서 건축물대장을 찾지 못했습니다. 대장이 없는 건물(무허가 등)은 아래에 값을 직접 넣어 계산하세요."}
            </p>
            <Calculator key={`${key}|none|${tax}`} tax={tax} building={null} floors={[]} lots={d.lots} ctx={{ address: d.address, date, demo: d.source === "demo" }} hist={h} />
          </div>
        ) : (
          <BuildingPicker buildings={d.buildings} floors={d.floors} floorsMessage={d.floorsMessage} lots={d.lots} tax={tax} k={key} ctx={{ address: d.address, date, demo: d.source === "demo" }} hist={h} />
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
        <p className="mt-6 text-xs text-gray-400">출처: {source}</p>
      </section>
    </RealtyShell>
  );
}

/** 한 필지에 건물이 여럿이면 고른다. 고르면 계산 칸을 그 건물 값으로 다시 채운다. */
function BuildingPicker({ buildings, floors, floorsMessage, lots, tax, k, ctx, hist }: { buildings: BuildingInfo[]; floors: FloorInfo[]; floorsMessage: string; lots: LotLand[]; tax: Tax; k: string; ctx: FormCtx; hist: HistYear | null }) {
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
        {b.fromOutline && <span className="block text-amber-700">표제부 자료를 API에서 받지 못해 층별개요로 채웠습니다. 사용승인일이 없으니 아래 신축연도를 직접 넣으세요.</span>}
      </p>
      {floorsMessage && <p className="mt-1 text-[13px] text-amber-700">층별개요를 받지 못해 건물 전체를 주용도 하나로 넣었습니다({floorsMessage}). 층마다 용도가 다르면 부분을 추가하세요.</p>}
      <Calculator key={`${k}|${idx}|${tax}`} tax={tax} building={b} floors={floorsOf(b, floors, buildings.length)} lots={lots} ctx={ctx} hist={hist} />
    </div>
  );
}

/** 이 건물(표제부 한 줄)의 층별개요. 관리번호가 있으면 그것으로, 없으면 동 이름으로 잇는다. 건물이 하나면 전부. */
function floorsOf(b: BuildingInfo, floors: FloorInfo[], count: number): FloorInfo[] {
  if (b.pk && floors.some((f) => f.pk)) return floors.filter((f) => f.pk === b.pk);
  if (count === 1) return floors;
  return floors.filter((f) => f.dong === b.dong && f.mainOrSub === b.mainOrSub);
}

const isUnder = (f: FloorInfo) => /지하/.test(f.floorKind) || /^지/.test(f.floorName);
const excluded = (f: FloorInfo) => /연면적\s*제외/.test(`${f.purpose} ${f.etcPurpose}`);
const floorLabel = (f: FloorInfo) => f.floorName || `${isUnder(f) ? "지하" : ""}${f.floorNo ?? ""}층`;

/**
 * 처음 채울 부분. 층별개요가 있으면 층마다 한 부분(지하 깊은 층부터, 양코·홈택스 계산서와 같은 순서),
 * 없으면 표제부 값으로 건물 전체 한 부분.
 */
function initialParts(b: BuildingInfo | null, floors: FloorInfo[], hist: HistYear | null): EditPart[] {
  const year = b?.approvalDate ? Number(b.approvalDate.slice(0, 4)) : NaN;
  const builtYear = Number.isFinite(year) ? year : 0;
  const stOf = (name: string) => (hist ? guessHistStructure(hist, name) : guessStructure(name));
  const floorUseOf = (f: FloorInfo) => (hist ? guessHistFloorUse(hist, f.purpose, f.etcPurpose, f.area) : guessFloorUse(f.purpose, f.etcPurpose, f.area));
  const mainSt = b ? stOf(b.structure) : null;
  const mainUse = b ? (hist ? guessHistUse(hist, b.purpose) : guessUse(b.purpose)) : null;
  // 물탱크 등 대장에 "연면적 제외"로 적힌 층은 연면적에 들어가지 않으므로 계산에서 뺀다(건물 면적 = 연면적)
  const usable = floors.filter((f) => (f.area ?? 0) > 0 && !excluded(f));
  if (!usable.length) {
    return [{ structureNo: mainSt ?? 0, useNo: mainUse ?? 0, area: b?.totalArea ?? 0, builtYear, guessed: { structure: mainSt !== null, use: mainUse !== null }, source: b ? `대장: ${b.purpose || "-"}` : undefined }];
  }
  const sorted = [...usable].sort((x, y) => {
    const ux = isUnder(x), uy = isUnder(y);
    if (ux !== uy) return ux ? -1 : 1;
    return ux ? (y.floorNo ?? 0) - (x.floorNo ?? 0) : (x.floorNo ?? 0) - (y.floorNo ?? 0);
  });
  const floorsUp = b?.floorsUp ?? 0;
  const guesses = sorted.map(floorUseOf);
  // 부속 층(계단실·전기실·주차장 등)은 "주용도 따름"으로 두고 계산할 때 나머지 층 용도를 따른다.
  // 나머지 층이 전부 부속이거나 용도가 하나도 안 정해지면 표제부 주용도를 쓴다.
  const hasMain = guesses.some((g) => !g.accessory && g.useNo !== null);
  // 면적 기준이 있는 근린생활시설 용도(사무소·학원 500㎡ 등)는 같은 건물 합계가 기준 이상인지 본다 — 2026년 표만
  const alerts = hist ? [] : areaLimitAlerts(sorted.map((f) => ({ purpose: f.purpose, etc: f.etcPurpose, area: f.area })));
  return sorted.map((f, i) => {
    const st = stOf(f.structure) ?? mainSt;
    const g = guesses[i];
    const useNo = g.accessory ? (hasMain ? ACCESSORY_USE : mainUse) : g.useNo;
    const alert = useNo === 41 ? alerts[i] : null;
    const hint: Hint | undefined = g.assumed
      ? { text: g.note ?? "대장에 업종이 없어 유흥주점(130)으로 골랐어요. 무도장(140)·단란주점(115)·풍속영업시설(105) 등이면 바꾸세요.", alternatives: hist ? undefined : g.alternatives }
      : alert
        ? { text: `같은 건물 ${alert.name} 면적 합계가 ${num(alert.sum)}㎡로 기준 ${num(alert.limit)}㎡ 이상이에요(대장 층별 면적 합계). 근린생활시설이 아닐 수 있으니 확인하세요(해설 13~14쪽).`, alternatives: [alert.over] }
        : undefined;
    return {
      label: floorLabel(f),
      structureNo: st ?? 0,
      useNo: useNo ?? 0,
      area: f.area ?? 0,
      builtYear,
      positionNo: autoPosition({ underground: isUnder(f), floorNo: f.floorNo, floorsUp, useNo, accessory: g.accessory && !g.assumed }),
      guessed: { structure: st !== null, use: useNo !== null },
      hint,
      accessory: g.accessory,
      source: `대장: ${[f.purpose, f.etcPurpose].filter(Boolean).join(" · ") || "-"}${f.structure && f.structure !== b?.structure ? ` · ${f.structure}` : ""}`,
    };
  });
}

type FormCtx = { address: string; date: string; demo: boolean };

/** 노란 칸 안내: 기본값으로 고른 까닭이나 면적 기준 알림, 한 번 눌러 바꿀 대안 용도 번호 */
type Hint = { text: string; alternatives?: number[] };
type EditPart = StdPart & { guessed?: { structure: boolean; use: boolean }; source?: string; hint?: Hint; /** 대장 용도가 계단실·주차장 등 부속시설인 층 */ accessory?: boolean };

function Calculator({ tax, building, floors, lots, ctx, hist }: { tax: Tax; building: BuildingInfo | null; floors: FloorInfo[]; lots: LotLand[]; ctx: FormCtx; hist: HistYear | null }) {
  // 2025년 이전 표(hist)는 양도소득세만 — 상속·증여는 화면 위에서 막는다
  const gift = tax === "gift" && !hist;
  const [parts, setParts] = useState<EditPart[]>(() => initialParts(building, floors, hist));
  const structureOptions = useMemo(() => (hist ? histStructureOptions(hist) : STRUCTURE_OPTIONS), [hist]);
  const useOptions = useMemo(() => (hist ? histUseOptions(hist) : USE_OPTIONS), [hist]);
  const basePrice = hist ? hist.base : BASE_PRICE;
  const floorSum = floors.filter((f) => !excluded(f)).reduce((a, f) => a + (f.area ?? 0), 0);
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
  const missing = parts.flatMap((p, i) => {
    const need = [!p.structureNo && "구조", !p.useNo && "용도", !(p.area > 0) && "면적", !(p.builtYear > 1800) && "신축연도"].filter(Boolean);
    return need.length ? [`${p.label || `부분 ${i + 1}`} ${need.join("·")}`] : [];
  });
  if (landText === "" || !Number.isFinite(landPrice)) missing.push("부속토지 공시지가");
  // 부속시설(주용도 따름) 부분을 주용도로 바꾸거나 주용도별 면적 비율로 나눈 계산용 부분(해설 16쪽 (4))
  const calcParts = useMemo(() => splitAccessory(parts), [parts]);
  if (!calcParts && !missing.some((m) => m.includes("용도"))) missing.push("부속시설이 따를 주용도(부속시설이 아닌 부분의 용도)");
  const ready = !!calcParts && parts.every((p) => p.structureNo && p.useNo && p.area > 0 && p.builtYear > 1800) && landText !== "" && Number.isFinite(landPrice);
  const result = !ready || !calcParts ? null : hist ? calcHistStd(hist, landPrice, calcParts) : calcBuildingStd({ tax, landPricePerM2: landPrice, floorsUp, totalArea, roofNo, smartNo, noWallNo, damageNo }, calcParts);
  const needRoof = !hist && parts.some((p) => (structureOf(p.structureNo)?.index ?? 100) < 100);
  const usedLots = lots.filter((l) => l.area !== null && l.pricePerM2 !== null);
  const years = [...new Set(usedLots.map((l) => l.year).filter(Boolean))];

  // 확인할 곳: 구조·용도가 비었거나, 기본값·면적 기준 알림이 붙은 채 그대로인 부분
  const hinted = (p: EditPart) => !!p.hint && !!p.guessed?.use;
  const needsCheck = (p: EditPart) => !p.structureNo || !p.useNo || hinted(p);
  const checkList = parts.map((p, i) => (needsCheck(p) ? p.label || `부분 ${i + 1}` : null)).filter((x): x is string => x !== null);
  // 층이 많으면(6줄 이상) 자동으로 정해진 층은 구조·용도·연도가 같은 것끼리 한 줄로 접는다(상속·증여는 위치·개축·대수선도 같아야 함).
  // 같은 안내가 붙은 노란 줄(예: "병원" 5개 층)도 한 줄로 모아 한 번에 바꾸거나 그대로 둘 수 있게 한다.
  // 직접 추가한 부분, 빈 칸이 있는 줄, 부속시설(안내가 붙는 줄)은 접지 않는다.
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const groupKey = (p: EditPart) =>
    parts.length >= 6 && p.source && p.structureNo && p.useNo && p.useNo !== ACCESSORY_USE && p.area > 0 && p.builtYear > 1800
      ? [p.structureNo, p.useNo, p.builtYear, ...(gift ? [p.positionNo ?? 0, p.rebuildNo ?? 0, p.remodelYear ?? 0] : []), hinted(p) ? p.hint!.text : ""].join("|")
      : null;
  const groups = new Map<string, number[]>();
  parts.forEach((p, i) => {
    const k = groupKey(p);
    if (k) groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const groupOf = (i: number) => {
    const k = groupKey(parts[i]);
    const idxs = k ? groups.get(k)! : [];
    return k && idxs.length >= 2 ? { key: k, idxs } : null;
  };
  const toggleGroup = (k: string) => setOpenGroups((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const optLabel = (opts: { value: number; label: string }[], v: number) => opts.find((o) => o.value === v)?.label ?? "-";
  /** 접힌 줄에 쓰는 짧은 구조 이름: "철근콘크리트조·석조·… (100)" → "철근콘크리트조 등 (100)" */
  const shortStructure = (label: string) => label.replace(/^([^·(]+)·.*?(\s*\(\d+\))?$/, "$1 등$2");

  const setUse = (idxs: number[], pick: (p: EditPart) => number) => setParts((ps) => ps.map((p, j) => (idxs.includes(j) ? { ...p, useNo: pick(p), guessed: { structure: false, ...p.guessed, use: false } } : p)));
  const set = (i: number, patch: Partial<EditPart>) => setParts((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch, guessed: { structure: false, use: false, ...p.guessed, ...(patch.structureNo !== undefined ? { structure: false } : {}), ...(patch.useNo !== undefined ? { use: false } : {}) } } : p)));
  const add = () => setParts((ps) => [...ps, { structureNo: ps[0]?.structureNo ?? 0, useNo: ps[0]?.useNo ?? 0, area: 0, builtYear: ps[0]?.builtYear ?? 0 }]);
  const remove = (i: number) => setParts((ps) => ps.filter((_, j) => j !== i));

  return (
    <div className="mt-3 space-y-5">
      {/* 부분별 입력: 한 줄에 한 부분(층). 상속·증여면 둘째 줄에 위치·개축·대수선.
          결과가 나오면 인쇄물에서는 뺀다(구조·용도·위치·잔가율·조정률·면적이 아래 결과 표에 모두 나온다) */}
      <div className={`rounded-xl border border-gray-200 bg-white ${result ? "print:hidden" : ""}`}>
        <div className="hidden grid-cols-[5.5rem_1fr_1.3fr_6.5rem_5rem_2.5rem] gap-2 border-b border-gray-100 px-4 py-2 text-[12px] font-semibold text-gray-500 sm:grid">
          <span>{parts.length > 1 ? "층·부분" : ""}</span>
          <span>구조</span>
          <span>용도</span>
          <span>면적(㎡)</span>
          <span>신축연도</span>
          <span />
        </div>
        {checkList.length > 0 && parts.length > 1 && (
          <p className="border-b border-gray-100 px-4 py-2 text-[13px] text-amber-800">
            <span className="font-semibold">확인할 곳 {checkList.length}곳</span> {checkList.slice(0, 8).join(", ")}{checkList.length > 8 ? ` 외 ${checkList.length - 8}곳` : ""} · 노란 칸만 보면 됩니다.
          </p>
        )}
        {parts.map((p, i) => {
          const g = groupOf(i);
          if (g && !openGroups.has(g.key)) {
            if (g.idxs[0] !== i) return null;
            const names = [...new Set(g.idxs.map((j) => parts[j].label || `부분 ${j + 1}`))];
            const warn = hinted(p);
            return (
              <div key={`g-${g.key}`} className="border-b border-gray-100 px-4 py-3 text-sm last:border-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold text-gray-900">{names.slice(0, 5).join("·")}{names.length > 5 ? ` 외 ${names.length - 5}` : ""}</span>
                  <span className="min-w-0 text-[13px] text-gray-600">
                    {shortStructure(optLabel(structureOptions, p.structureNo))} · {optLabel(useOptions, p.useNo)} · {p.builtYear}년 · 합계 {num(Math.round(g.idxs.reduce((a, j) => a + parts[j].area, 0) * 100) / 100)}㎡
                  </span>
                  <button type="button" onClick={() => toggleGroup(g.key)} aria-expanded={false} className="ml-auto rounded-md border border-gray-300 px-2 py-1 text-[13px] text-gray-600 hover:border-brand-400 hover:text-brand-700 print:hidden">
                    {g.idxs.length}줄 펼치기
                  </button>
                </div>
                {warn && (
                  <>
                    <p className="mt-1 text-[12px] text-amber-700">{p.hint!.text}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 print:hidden">
                      {(p.hint!.alternatives ?? []).map((no) => {
                        const u = purposeOf(no);
                        return u ? (
                          <button key={no} type="button" onClick={() => setUse(g.idxs, () => no)} className="rounded-md border border-amber-400 bg-white px-2 py-1 text-[13px] text-amber-900 hover:bg-amber-50">
                            {g.idxs.length}줄 모두 {u.label.split("(")[0]}({u.index})로 바꾸기
                          </button>
                        ) : null;
                      })}
                      <button type="button" onClick={() => setUse(g.idxs, (x) => x.useNo)} className="rounded-md border border-gray-300 bg-white px-2 py-1 text-[13px] text-gray-600 hover:border-gray-400">
                        {g.idxs.length}줄 모두 그대로 두기
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          }
          return (
          <fieldset key={i} className="border-b border-gray-100 px-4 py-3 last:border-0">
            <legend className="sr-only">부분 {i + 1}</legend>
            <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[5.5rem_1fr_1.3fr_6.5rem_5rem_2.5rem]">
              <input
                value={p.label ?? ""}
                onChange={(e) => set(i, { label: e.target.value })}
                placeholder={parts.length > 1 ? `부분 ${i + 1}` : "건물 전체"}
                aria-label="층·부분 이름"
                className="col-span-2 min-w-0 border-0 bg-transparent p-0 text-sm font-semibold text-gray-900 placeholder:text-gray-900 focus:outline-none sm:col-span-1"
              />
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <span className="mb-0.5 block text-[12px] text-gray-500 sm:hidden">구조</span>
                <SearchSelect ariaLabel="구조" value={p.structureNo} options={structureOptions} onChange={(v) => set(i, { structureNo: v })} placeholder="구조 고르기" className={p.structureNo ? field : fieldWarn} />
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <span className="mb-0.5 block text-[12px] text-gray-500 sm:hidden">용도</span>
                <SearchSelect ariaLabel="용도" value={p.useNo} options={useOptions} onChange={(v) => set(i, { useNo: v })} placeholder="용도 고르기 · 글자로 찾기" className={p.useNo && !hinted(p) ? field : fieldWarn} />
              </div>
              <label className="min-w-0">
                <span className="mb-0.5 block text-[12px] text-gray-500 sm:hidden">면적(㎡)</span>
                <input aria-label="면적(㎡)" inputMode="decimal" value={p.area || ""} onChange={(e) => set(i, { area: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} className={`${field} tabular-nums`} />
              </label>
              <label className="min-w-0">
                <span className="mb-0.5 block text-[12px] text-gray-500 sm:hidden">신축연도</span>
                <input aria-label="신축연도" inputMode="numeric" value={p.builtYear || ""} onChange={(e) => set(i, { builtYear: Number(e.target.value.replace(/\D/g, "").slice(0, 4)) || 0 })} className={`${field} tabular-nums`} />
              </label>
              <span className="col-span-2 text-right sm:col-span-1">
                {parts.length > 1 && (
                  <button type="button" onClick={() => remove(i)} aria-label={`${p.label || `부분 ${i + 1}`} 삭제`} className="text-[13px] text-gray-400 hover:text-red-600 print:hidden">
                    삭제
                  </button>
                )}
              </span>
            </div>
            {gift && (
              <div className="mt-2 grid grid-cols-2 gap-2 sm:ml-[6rem] sm:grid-cols-[1.6fr_1fr_6rem]">
                <label className="col-span-2 min-w-0 sm:col-span-1">
                  <span className="mb-0.5 block text-[12px] text-gray-500">위치 조정률</span>
                  <select value={p.positionNo ?? 0} onChange={(e) => set(i, { positionNo: Number(e.target.value) })} className={field}>
                    {POSITION.map((x) => (
                      <option key={x.no} value={x.no}>
                        {x.label}
                        {x.no ? ` (${x.index})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[12px] text-gray-500">일부 개축</span>
                  <select value={p.rebuildNo ?? 0} onChange={(e) => set(i, { rebuildNo: Number(e.target.value) })} className={field}>
                    {REBUILD.map((x) => (
                      <option key={x.no} value={x.no}>
                        {x.label}
                        {x.no ? ` (${x.index})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="mb-0.5 block text-[12px] text-gray-500">대수선 연도</span>
                  <input inputMode="numeric" placeholder="없으면 비움" value={p.remodelYear || ""} onChange={(e) => set(i, { remodelYear: Number(e.target.value.replace(/\D/g, "").slice(0, 4)) || undefined })} className={`${field} tabular-nums placeholder:text-gray-400`} />
                </label>
              </div>
            )}
            {(p.source || p.guessed?.structure || p.guessed?.use) && (
              <p className="mt-1.5 text-[12px] text-gray-400 sm:ml-[6rem]">
                {p.source}
                {(p.guessed?.structure || p.guessed?.use) && " → 자동 선택, 다르면 바꾸세요"}
                {p.useNo === ACCESSORY_USE && (
                  <span className="block">용도표에 없는 부속시설이라 주용도 지수를 따릅니다. 주용도가 여럿이면 면적 비율로 나눠 계산하고, 딸린 용도가 분명하면 그 용도로 바꾸세요(해설 16쪽).</span>
                )}
                {gift && p.accessory && p.positionNo === 24 && /계단|전기실|발전기실|공조실/.test(p.source ?? "") && (
                  <span className="block text-amber-700">고시의 위치 조정률 24번(60) 대상은 주차장·기계실·보일러실·대피소·옥탑·물탱크실입니다. 계단실·전기실 등은 비슷한 부속시설로 보아 60을 적용했으며, 적용하지 않으려면 위치 조정률을 바꾸세요.</span>
                )}
                {p.hint && hinted(p) && <span className="block text-amber-700">{p.hint.text}</span>}
              </p>
            )}
            {p.hint && hinted(p) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5 sm:ml-[6rem] print:hidden">
                {(p.hint.alternatives ?? []).map((no) => {
                  const u = purposeOf(no);
                  return u ? (
                    <button key={no} type="button" onClick={() => set(i, { useNo: no })} className="rounded-md border border-amber-400 bg-white px-2 py-1 text-[13px] text-amber-900 hover:bg-amber-50">
                      {u.label.split("(")[0]}({u.index})로 바꾸기
                    </button>
                  ) : null;
                })}
                <button type="button" onClick={() => set(i, { useNo: p.useNo })} className="rounded-md border border-gray-300 bg-white px-2 py-1 text-[13px] text-gray-600 hover:border-gray-400">
                  그대로 두기
                </button>
              </div>
            )}
            {g && g.idxs[0] === i && (
              <button type="button" onClick={() => toggleGroup(g.key)} aria-expanded className="mt-1.5 text-[13px] text-gray-500 underline underline-offset-2 sm:ml-[6rem] print:hidden">
                같은 구조·용도 {g.idxs.length}줄 접기
              </button>
            )}
          </fieldset>
          );
        })}
      </div>
      <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" onClick={add} className="rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:border-brand-400 hover:text-brand-700 print:hidden">
          + 부분 추가
        </button>
        {floors.length > 0 && building?.totalArea && Math.abs(floorSum - building.totalArea) >= 0.01 && (
          <span className="text-[13px] text-amber-700">
            층별 면적 합계({num(floorSum)}㎡)가 연면적({num(building.totalArea)}㎡)과 다릅니다. 건축물대장으로 확인하세요.
          </span>
        )}
      </div>

      {/* 위치(부속토지 공시지가) */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <label className="block text-[13px] text-gray-600">
          부속토지 ㎡당 개별공시지가(원)
          <input inputMode="numeric" value={landText ? won(Number(landText.replace(/,/g, "")) || 0) : ""} onChange={(e) => setLandText(e.target.value.replace(/\D/g, ""))} className={`${field} mt-1 max-w-[14rem] tabular-nums print:hidden`} />
          {/* 인쇄물에는 입력 상자 대신 값만 */}
          <span className="ml-2 hidden font-semibold tabular-nums text-gray-900 print:inline">{landText ? `${won(Number(landText.replace(/,/g, "")) || 0)}원` : "-"}</span>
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
        <details className={`rounded-xl border border-gray-200 bg-white p-4 [&_summary::-webkit-details-marker]:hidden ${result ? "print:hidden" : ""}`} open={needRoof}>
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
            <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-2xl font-bold tabular-nums text-gray-900">{won(result.total)}원</p>
              <FormButton
                body={{
                  tax,
                  date: ctx.date,
                  address: ctx.address,
                  demo: ctx.demo,
                  lots: usedLots.map((l) => ({ label: l.label, area: l.area, pricePerM2: l.pricePerM2 })),
                  building: { landPricePerM2: landPrice, floorsUp, totalArea, roofNo, smartNo, noWallNo, damageNo },
                  parts: (calcParts ?? []).map((p) => ({ label: p.label, structureNo: p.structureNo, useNo: p.useNo, area: p.area, builtYear: p.builtYear, remodelYear: p.remodelYear, positionNo: p.positionNo, rebuildNo: p.rebuildNo, aptPrivateArea: p.aptPrivateArea })),
                }}
                fileName={`건물기준시가계산서_${ctx.address}`}
              />
            </div>
            {/* 폰: 부분마다 짧은 줄 */}
            <div className="mt-3 space-y-3 sm:hidden">
              {result.parts.map((r, i) => (
                <div key={i} className="border-t border-brand-100 pt-2 text-[13px]">
                  <p className="flex justify-between font-semibold text-gray-900">
                    <span>{r.part.label || (result.parts.length > 1 ? `부분 ${i + 1}` : "건물 전체")}</span>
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
                    {[result.parts.length > 1 ? "부분" : "", "구조", "용도", "위치", "잔가율", gift ? "조정률" : "", "㎡당 금액", "면적", "금액"].filter((h) => h !== "").map((h) => (
                      <th key={h} className="whitespace-nowrap px-2 py-2 text-center font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.parts.map((r, i) => (
                    <tr key={i} className="border-b border-brand-100 last:border-0 align-top">
                      {result.parts.length > 1 && <td className="whitespace-nowrap px-2 py-2 text-center text-gray-900">{r.part.label || `부분 ${i + 1}`}</td>}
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
              {hist ? `${hist.year}.1.1. 시행 고시 기준. ` : ""}㎡당 금액 = {won(basePrice)}원 × 구조 × 용도 × 위치 × 잔가율{gift ? " × 조정률" : ""}, 천 원 미만 버림 → × 면적(원 미만 반올림).
              {gift ? " 조정률은 상속·증여세에만 씁니다." : " 양도소득세는 조정률을 쓰지 않습니다."}
            </p>
          </>
        ) : (
          <p className="text-sm text-gray-600">
            {missing.length ? <><span className="font-semibold text-amber-700">{missing.join(", ")}</span>을(를) 채우면 기준시가가 나옵니다.</> : "구조·용도·면적·신축연도와 공시지가를 모두 채우면 기준시가가 나옵니다."}
          </p>
        )}
      </div>

      <details className="text-[13px] text-gray-500 [&_summary::-webkit-details-marker]:hidden">
        <summary className="cursor-pointer text-gray-600 underline underline-offset-2 print:hidden">입력 도움말</summary>
      <ul className="mt-2 list-disc space-y-0.5 pl-5">
        <li>구조·용도는 건축물대장 이름으로 자동으로 고른 값입니다. 사실상 구조·용도가 다르면 사실상 기준으로 바꾸세요(해설 9·16쪽).</li>
        <li>신축연도는 사용승인일 연도입니다. 가사용승인일·사실상 사용일이 더 빠르면 그 연도, 증축한 부분은 증축 연도로 부분을 나눠 넣으세요(해설 36쪽).</li>
        <li>집합건물(구분소유)은 전유면적과 공용면적을 더한 면적을 넣으세요(해설 4쪽).</li>
        <li>계단실·전기실·기계실·주차장 등 부속시설은 용도표에 없어 주용도 지수를 씁니다. 용도 칸에서 &ldquo;부속시설(주용도 따름)&rdquo;을 고르면 주용도가 여럿일 때 면적 비율로 자동으로 나눠 계산합니다(해설 16쪽).</li>
      </ul>
      </details>
    </div>
  );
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

/** 국세청 해설책자 ｢별지｣ 건물 기준시가 계산서 모양 엑셀을 받는다(서버에서 다시 계산). */
function FormButton({ body, fileName }: { body: unknown; fileName: string }) {
  const [state, setState] = useState<"idle" | "busy" | "fail">("idle");
  const download = async () => {
    setState("busy");
    try {
      const res = await fetch("/api/realty/std-form", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${fileName}.xlsx`.replace(/\s+/g, "_");
      a.click();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch {
      setState("fail");
    }
  };
  return (
    <button
      type="button"
      onClick={download}
      disabled={state === "busy"}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-[13px] text-gray-700 hover:border-brand-400 hover:text-brand-700 disabled:opacity-60 print:hidden"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4">
        <path d="M10 3v9m0 0l-3.5-3.5M10 12l3.5-3.5M3.5 14.5v2h13v-2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {state === "busy" ? "만드는 중…" : state === "fail" ? "실패, 다시" : "계산서 받기(엑셀)"}
    </button>
  );
}
