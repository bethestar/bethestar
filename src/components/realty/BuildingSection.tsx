"use client";

import Link from "next/link";
import { Fragment, useCallback, useState } from "react";
import LotsLandTable from "@/components/realty/LotsLandTable";
import { floorLabel, floorsOf, isAreaExcluded, isUnderFloor, sortFloors } from "@/lib/realty/floors";
import { getFloorsData } from "@/lib/realty/remote";
import { useRealtyReload } from "@/lib/realty/reload";
import type { AttachedLot, BuildingInfo, BuildingRecap, FloorInfo } from "@/lib/realty/types";

const num = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
/** 대지면적: 단지형 건물은 동별 대장에 0으로 적혀 있다(단지 전체 값은 총괄표제부에 있다). 0은 값 없음으로 보인다. */
const plat = (v: number | null) => (v === null || v === 0 ? "-" : num(v));
/** 건물 이름에 동이 이미 들어 있으면(예: "은마아파트17동" + "17") 동을 다시 붙이지 않는다. */
const title = (b: BuildingInfo) => {
  const dong = b.dong.replace(/동$/, "");
  if (!b.name) return b.dong || "-";
  if (!dong || b.name.replace(/\s/g, "").includes(`${dong}동`) || b.name.includes(b.dong)) return b.name;
  return `${b.name} ${b.dong}${/동$/.test(b.dong) || !/^\d+$/.test(b.dong) ? "" : "동"}`;
};
/** 총괄표제부를 건물 표 한 줄 모양으로. 동별 표제부가 없을 때만 쓴다(관리번호 없음 → 층별개요 전부가 이 줄 것). */
function recapRow(r: BuildingRecap): BuildingInfo {
  return {
    name: r.name || "총괄표제부",
    dong: "",
    mainOrSub: r.mainCount ? `총괄표제부 · 주건축물 ${r.mainCount}` : "총괄표제부",
    purpose: "",
    structure: "",
    platArea: r.platArea,
    archArea: r.archArea,
    totalArea: r.totalArea,
    floorsUp: null,
    floorsDown: null,
    approvalDate: r.approvalDate,
    pk: "",
  };
}
const day = (v: string) => (v ? v.replace(/-/g, ".") : "-");
const floors = (b: BuildingInfo) => {
  if (b.floorsUp === null && b.floorsDown === null) return "-";
  return [b.floorsUp ? `지상 ${b.floorsUp}` : "", b.floorsDown ? `지하 ${b.floorsDown}` : ""].filter(Boolean).join(" / ") || "-";
};

/**
 * 부수토지 목록은 대부분 같은 시군구라, 앞의 시·도·시군구(·읍면)는 제목 옆에 한 번만 적고 줄에서는 동·리부터 보인다.
 * 대표 주소에서 마지막 동·리·가 낱말 앞까지를 지역으로 본다(예: "경기도 용인시 수지구 풍덕천동 239-3" → "경기도 용인시 수지구").
 * 지역이 다른 필지는 전체 주소를 그대로 보인다.
 */
function regionOf(address: string) {
  const words = address.trim().split(/\s+/);
  for (let i = words.length - 2; i > 0; i--) if (/(동|리|가)$/.test(words[i])) return words.slice(0, i).join(" ");
  return "";
}
const shortLot = (jibun: string, region: string) => (region && jibun.startsWith(`${region} `) ? jibun.slice(region.length + 1) : jibun);

/** 면적 합계와 견줄 건축물대장 대지면적: 총괄표제부 값, 없으면 동별 대장에 적힌 값이 하나로 같을 때 그 값. */
function platAreaOf(recap: BuildingRecap | null | undefined, buildings: BuildingInfo[]) {
  if (recap?.platArea) return recap.platArea;
  const vals = [...new Set(buildings.map((b) => b.platArea).filter((v): v is number => !!v))];
  return vals.length === 1 ? vals[0] : null;
}

type FloorsState = { status: "idle" | "loading" | "done"; data: FloorInfo[]; message: string };

const structureText = (f: FloorInfo) => f.etcStructure || f.structure || "-";
const purposeText = (f: FloorInfo) => f.etcPurpose || f.purpose || "-";

/**
 * 같은 층 구분(지하·지상·옥탑)에서 번호가 이어지고 구조·용도·면적·연면적 제외가 모두 같은 층을 한 줄로 묶는다
 * (예: 2~31층 · 공동주택 · 각 410.5㎡). 내용이 같은 층만 묶어서 빠지는 정보는 없다. 같은 층 번호가 둘 이상 적힌 층은 묶지 않는다.
 */
function groupFloors(rows: FloorInfo[]) {
  const kind = (f: FloorInfo) => (isUnderFloor(f) ? "지하" : /옥탑/.test(`${f.floorKind}${f.floorName}`) ? "옥탑" : "지상");
  const key = (f: FloorInfo) => [kind(f), structureText(f), purposeText(f), f.area ?? "", isAreaExcluded(f)].join("|");
  const groups: { first: FloorInfo; last: FloorInfo; count: number; label: string }[] = [];
  for (const f of rows) {
    const g = groups[groups.length - 1];
    const step = kind(f) === "지하" ? -1 : 1;
    if (g && key(g.first) === key(f) && g.last.floorNo !== null && f.floorNo !== null && f.floorNo === g.last.floorNo + step) {
      g.last = f;
      g.count++;
    } else groups.push({ first: f, last: f, count: 1, label: "" });
  }
  for (const g of groups) {
    if (g.count === 1) g.label = floorLabel(g.first);
    else if (kind(g.first) === "지하") g.label = `지${g.first.floorNo}~지${g.last.floorNo}층`;
    else if (kind(g.first) === "옥탑") g.label = `${floorLabel(g.first)}~${floorLabel(g.last)}`; // 대장 원문 이름 그대로(옥탑층~옥탑2층)
    else g.label = `${g.first.floorNo}~${g.last.floorNo}층`;
  }
  return groups;
}

/** 건물 한 동의 층별 현황(건축물대장 층별개요). 대장과 같은 순서·글자(구조·용도는 대장에 적힌 그대로). */
function FloorTable({ building, state, count, recap = false }: { building: BuildingInfo; state: FloorsState; count: number; recap?: boolean }) {
  if (state.status !== "done") return <p className="py-1 text-center text-[13px] text-gray-500">층별 현황을 불러오는 중…</p>;
  const rows = sortFloors(floorsOf(building, state.data, count));
  if (!rows.length) return <p className="py-1 text-center text-[13px] text-gray-500">{state.message ? `층별 현황을 받지 못했습니다(${state.message}).` : "건축물대장에 층별 현황이 없습니다."}</p>;
  const sum = rows.filter((f) => !isAreaExcluded(f)).reduce((a, f) => a + (f.area ?? 0), 0);
  const diff = building.totalArea !== null && Math.abs(sum - building.totalArea) >= 0.01;
  return (
    <>
      <table className="mx-auto w-full max-w-[760px] text-[13px]">
        <thead>
          <tr className="border-b border-gray-200 text-gray-600">
            {["층", "구조", "용도", "면적(㎡)"].map((h) => (
              <th key={h} scope="col" className={`whitespace-nowrap px-2 py-1.5 text-center font-semibold ${h === "구조" ? "hidden sm:table-cell" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupFloors(rows).map((g, i) => {
            const f = g.first;
            const ex = isAreaExcluded(f);
            return (
              <tr key={i} className={`border-b border-gray-100 last:border-0 ${ex ? "text-gray-400" : "text-gray-900"}`}>
                <td className="whitespace-nowrap px-2 py-1.5 text-center">{g.label}</td>
                <td className="hidden px-2 py-1.5 text-center sm:table-cell">{structureText(f)}</td>
                <td className="px-2 py-1.5 text-center">
                  {purposeText(f)}
                  {ex && !/연면적\s*제외/.test(f.etcPurpose) && <span className="ml-1 text-[12px]">(연면적 제외)</span>}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-center tabular-nums">{g.count > 1 ? `각 ${num(f.area)}` : num(f.area)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1.5 text-center text-[12px] text-gray-500 tabular-nums">
        연면적 산입 합계 {num(sum)}㎡{diff && (recap ? <span className="text-amber-700"> · 총괄표제부 연면적 {num(building.totalArea)}㎡와 다릅니다. 건축물대장 원본으로 확인하세요.</span> : <> · 표제부 연면적 {num(building.totalArea)}㎡와 다릅니다</>)}
      </p>
    </>
  );
}

/** 나머지 보기: moreHref 가 있으면 상세 화면으로 가는 링크, 없으면 그 자리에서 펼치는 단추. 펼친 뒤에는 접기 단추(onClose). */
function More({ href, rest, unit, onOpen, onClose }: { href?: string; rest: number; unit: string; onOpen?: () => void; onClose?: () => void }) {
  if (!href && onClose)
    return (
      <p className="mt-2 text-sm print:hidden">
        <button type="button" onClick={onClose} className="text-brand-700 underline underline-offset-2">
          접기 ▴
        </button>
      </p>
    );
  if (rest <= 0 || (!href && !onOpen)) return null;
  return (
    <p className="mt-2 text-sm print:hidden">
      {href ? (
        <Link href={href} className="text-brand-700 underline underline-offset-2">
          나머지 {rest}
          {unit} 더보기 ›
        </Link>
      ) : (
        <button type="button" onClick={onOpen} className="text-brand-700 underline underline-offset-2">
          나머지 {rest}
          {unit} 펼치기 ▾
        </button>
      )}
    </p>
  );
}

/** 건물 정보(건축물대장 표제부) 표와 부수토지 지번 목록. 통합검색·상세 화면이 함께 쓴다. */
export default function BuildingSection({
  address,
  buildings,
  buildingsMessage,
  recap,
  lots,
  lotsMessage,
  limit,
  moreHref,
  pnu,
  asOf,
  loading = false,
}: {
  address: string;
  /** 대표 지번의 PNU. 있으면 대표 지번 줄에도 토지정보 링크를 단다 */
  pnu?: string;
  buildings: BuildingInfo[];
  buildingsMessage: string;
  /** 총괄표제부(단지 전체). 있으면 건물 표 위에 단지 대지면적 등을 한 줄로 보인다 */
  recap?: BuildingRecap | null;
  lots: AttachedLot[];
  lotsMessage: string;
  /** 앞에서 이만큼만 보인다. 나머지는 moreHref(상세 화면)로 보내거나, moreHref 가 없으면 그 자리에서 펼친다. 없으면 전부 보인다. */
  limit?: number;
  moreHref?: string;
  /** 기준일(YYYY-MM-DD). 부수토지 표의 개별공시지가 연도를 고를 때 쓴다. 없으면 최근 연도 */
  asOf?: string;
  /** 건축물대장을 아직 받는 중(화면 나머지는 먼저 보인다) */
  loading?: boolean;
}) {
  const [openBuildings, setOpenBuildings] = useState(false);
  const [openLots, setOpenLots] = useState(false);
  // 층별 현황: 필지 하나의 층별개요를 한 번 받아 동마다 나눠 보인다. 동 수와 관계없이 처음엔 접어 두고, 처음 누를 때 받는다(사용자 12/23 "깔끔하게").
  const [floorsState, setFloorsState] = useState<FloorsState>({ status: "idle", data: [], message: "" });
  /** 이용자가 펼친 줄 */
  const [toggled, setToggled] = useState<Set<number>>(() => new Set());
  const reload = useRealtyReload();
  const floorsKey = `${pnu ?? ""}|${reload}`;
  const [floorsFor, setFloorsFor] = useState(floorsKey);
  if (floorsFor !== floorsKey) {
    // 다른 필지로 바뀌거나 조회를 다시 누르면 처음 상태로
    setFloorsFor(floorsKey);
    setFloorsState({ status: "idle", data: [], message: "" });
    setToggled(new Set());
  }
  const fetchFloors = useCallback(() => {
    if (!pnu) return;
    const forPnu = pnu;
    getFloorsData(forPnu).then((r) => setFloorsState({ status: "done", data: r.data, message: r.source === "error" ? (r.message ?? "조회 실패") : "" }));
  }, [pnu]);
  // 동별 표제부가 없고 총괄표제부만 있으면(수원시청 등) 총괄표제부를 한 줄로 세워 층별개요를 그 아래 펼친다
  const recapOnly = !loading && !buildings.length && !buildingsMessage && Boolean(recap) && Boolean(pnu);
  const rows: BuildingInfo[] = recapOnly && recap ? [recapRow(recap)] : buildings;
  // 기본개요·층별개요로 세운 건물의 합계가 총괄표제부 연면적과 다르면 알린다(층별 자료가 일부만 온 경우, 수원시청 등)
  const outlineSum = buildings.some((b) => b.fromOutline) ? Math.round(buildings.reduce((a, b) => a + (b.totalArea ?? 0), 0) * 100) / 100 : null;
  const outlineGap = outlineSum !== null && recap?.totalArea && Math.abs(outlineSum - recap.totalArea) >= 1 ? { sum: outlineSum, total: recap.totalArea } : null;
  const isOpen = (i: number) => toggled.has(i);
  const toggleFloors = (i: number) => {
    setToggled((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
    if (floorsState.status === "idle") {
      setFloorsState((st) => ({ ...st, status: "loading" }));
      fetchFloors();
    }
  };
  const withFloors = Boolean(pnu);
  const shownBuildings = limit && !openBuildings ? rows.slice(0, limit) : rows;
  const shownLots = limit && !openLots ? lots.slice(0, Math.max(limit - 1, 0)) : lots; // 대표 지번까지 합쳐 limit 줄
  const region = regionOf(address);
  const head = shortLot(address, region);
  if (loading) {
    return (
      <>
        <h3 className="text-[15px] font-bold text-gray-900">
          건물 정보 <span className="font-normal text-gray-500">받는 중…</span>
        </h3>
        <p className="mt-2 animate-pulse rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm text-gray-600 print:animate-none">
          건축물대장(건물 정보·부수토지)을 받는 중입니다. 공공데이터포털이 늦으면 20초 넘게 걸릴 수 있습니다.
        </p>
      </>
    );
  }
  return (
    <>
      <h3 className="text-[15px] font-bold text-gray-900">
        건물 정보 <span className="font-normal text-gray-500">{buildings.length ? `${buildings.length}동` : buildingsMessage ? "조회 실패" : recap ? "동별 자료 못 찾음" : "0동"}</span>
      </h3>
      {recap && (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm sm:grid-cols-4 print:rounded-none">
          {[
            ["단지 대지면적(㎡)", plat(recap.platArea)],
            ["단지 연면적(㎡)", plat(recap.totalArea)],
            ["세대수", recap.households ? recap.households.toLocaleString("ko-KR") : "-"],
            ["건폐율·용적률(%)", !recap.bcRat && !recap.vlRat ? "-" : `${plat(recap.bcRat)} · ${plat(recap.vlRat)}`],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[12px] text-gray-500">{k}</dt>
              <dd className="tabular-nums text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {rows.length ? (
        <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none">
          <table className="w-full text-sm sm:min-w-[640px]">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                {["건물·동", "주용도", "연면적(㎡)", "건축면적(㎡)", "대지면적(㎡)", "층수", "사용승인일", ...(withFloors ? ["층별"] : [])].map((h, i) => (
                  <th key={h} scope="col" className={`whitespace-nowrap px-3 py-2.5 font-semibold text-center ${i >= 3 && i <= 6 ? "hidden sm:table-cell" : ""} ${i === 7 ? "hidden sm:table-cell print:hidden" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* 인쇄는 화면 그대로: 접혀 있으면 앞 줄만, 펼쳤으면 전부 */}
              {shownBuildings.map((b, i) => {
                const open = isOpen(i);
                return (
                <Fragment key={i}>
                <tr className="border-b border-gray-100 last:border-0">
                  <td className="whitespace-nowrap px-3 py-2 text-center text-gray-900">
                    {title(b)}
                    {b.mainOrSub && !b.mainOrSub.startsWith("주") && <span className="ml-1.5 text-xs text-gray-500">{b.mainOrSub}</span>}
                    {/* 폰은 층별 칸이 없어 건물 이름 아래에 단추를 둔다 */}
                    {withFloors && (
                      <button type="button" onClick={() => toggleFloors(i)} aria-expanded={open} className="mx-auto mt-0.5 block text-[12px] text-brand-700 underline underline-offset-2 sm:hidden print:hidden">
                        층별 {open ? "접기 ▴" : "보기 ▾"}
                      </button>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-center text-gray-900">{b.purpose || "-"}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{num(b.totalArea)}</td>
                  <td className="hidden whitespace-nowrap px-3 py-2 text-center sm:table-cell tabular-nums text-gray-900">{num(b.archArea)}</td>
                  <td className="hidden whitespace-nowrap px-3 py-2 text-center sm:table-cell tabular-nums text-gray-900">{plat(b.platArea)}</td>
                  <td className="hidden whitespace-nowrap px-3 py-2 text-center sm:table-cell text-gray-900">{floors(b)}</td>
                  <td className="hidden whitespace-nowrap px-3 py-2 text-center sm:table-cell tabular-nums text-gray-900">{day(b.approvalDate)}</td>
                  {withFloors && (
                    <td className="hidden whitespace-nowrap px-3 py-2 text-center sm:table-cell print:hidden">
                      <button type="button" onClick={() => toggleFloors(i)} aria-expanded={open} className="text-brand-700 underline underline-offset-2">
                        {open ? "접기 ▴" : "보기 ▾"}
                      </button>
                    </td>
                  )}
                </tr>
                {open && (
                  <tr className="border-b border-gray-100 bg-gray-50 last:border-0">
                    <td colSpan={8} className="px-3 py-2.5">
                      <FloorTable building={b} state={floorsState} count={rows.length} recap={recapOnly} />
                    </td>
                  </tr>
                )}
                </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">{buildingsMessage ? `${buildingsMessage}. 공공데이터포털 일시 오류라면 위 주소 칸의 조회를 누르면 다시 받습니다.` : (recap ? "총괄표제부 자료만 받았고, 동별 표제부 자료는 건축물대장 API에서 받지 못했습니다. 위 숫자는 총괄표제부 기준입니다." : "건축물대장에 등록된 건물이 없습니다.")}</p>
      )}
      <More href={moreHref} rest={rows.length - shownBuildings.length} unit="동" onOpen={() => setOpenBuildings(true)} onClose={limit && openBuildings && rows.length > limit ? () => setOpenBuildings(false) : undefined} />
      {rows.length > 0 && <p className="mt-2 text-[13px] text-gray-500 sm:hidden print:hidden">폰에서는 건물·동·주용도·연면적과 층별 현황만 보입니다. 나머지 칸은 PC 화면에서 볼 수 있습니다.</p>}
      <p className="mt-2 text-[13px] text-gray-500">{buildings.some((b) => b.fromOutline) ? `표제부 자료는 건축물대장 API에서 받지 못해, 기본개요·층별개요로 보입니다. 연면적은 층별 면적 합계(연면적 제외 층 빼고)이고, 건축면적·대지면적·사용승인일은 표제부에만 있어 - 로 보입니다.${outlineGap ? ` 층별 합계 ${num(outlineGap.sum)}㎡가 총괄표제부 연면적 ${num(outlineGap.total)}㎡와 다릅니다. 건축물대장 원본으로 확인하세요.` : ""}` : recapOnly ? "동별 표제부 자료는 건축물대장 API에서 받지 못해, 총괄표제부와 층별개요로 보입니다." : (buildings.length && buildingsMessage) || (recap && !buildings.length ? "건축물대장 총괄표제부 기준입니다." : recap ? "건축물대장 기준입니다. 단지 대지면적 등 위 칸은 총괄표제부, 아래 표는 동별 표제부입니다. 동별 대장에는 대지면적이 없어 - 로 보입니다." : "건축물대장 표제부 기준입니다. 여러 동으로 된 단지는 동별 대장에 대지면적이 없어 - 로 보입니다.")}</p>

      <h3 className="mt-6 text-[15px] font-bold text-gray-900">
        부수토지 지번 <span className="font-normal text-gray-500">{lots.length + 1}필지</span>
        {region && <span className="ml-1.5 text-[13px] font-normal text-gray-500">· {region}</span>}
      </h3>
      <LotsLandTable
        lots={[{ pnu: pnu ?? "", label: head, main: true }, ...lots.map((l) => ({ pnu: l.pnu, label: shortLot(l.jibun, region) }))]}
        shown={shownLots.length + 1}
        asOf={asOf}
        platArea={platAreaOf(recap, buildings)}
      />
      <More href={moreHref} rest={lots.length - shownLots.length} unit="필지" onOpen={() => setOpenLots(true)} onClose={limit && openLots && lots.length > limit - 1 ? () => setOpenLots(false) : undefined} />
      <p className="mt-2 text-[13px] text-gray-500">{lotsMessage || "건축물대장의 부속지번 기준입니다. 대지권이 등록된 필지와 다를 수 있습니다."}</p>
    </>
  );
}
