"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import RealtyShell, { Empty, Guide, Loading, SourceNote } from "@/components/realty/RealtyShell";
import BuildingSection from "@/components/realty/BuildingSection";
import UnitPicker from "@/components/realty/UnitPicker";
import DateField from "@/components/realty/DateField";
import { useRoadAddress } from "@/components/realty/RoadAddress";
import { useAddressMap } from "@/components/realty/AddressMap";
import { pickYears } from "@/lib/realty/pickYears";
import { fmt, todayKst } from "@/lib/realty/regions";
import AptTradesSection from "@/components/realty/AptTradesSection";
import { useDetail } from "@/components/realty/useDetail";
import { isPnu } from "@/lib/realty/pnu";
import { BUILDING_KINDS } from "@/lib/realty/menu";
import { useBuildingKinds } from "@/components/realty/useBuildingKinds";
import { useBuildingData } from "@/components/realty/useBuildingData";
import { getBuildingData } from "@/lib/realty/remote";
import { KIND_LABEL, KIND_SOURCE, formatCell, readDetailParams, type Detail, type Kind } from "@/lib/realty/detail";


/** 폰(640px 미만)에서 보일 칸. 나머지 칸은 PC 화면·엑셀에서 본다 */
const PHONE_COLS: Record<Kind, string[]> = {
  land: ["year", "pricePerM2", "landTotal"],
  apt: ["year", "noticeDate", "price"],
  house: ["year", "price"],
  commercial: ["year", "pricePerM2", "total"],
};
/** 폰에서 표를 옆으로 밀어도 첫 열(기준연도)은 왼쪽에 남긴다 */
const STICKY_FIRST = "sticky left-0 z-[1] shadow-[1px_0_0_#e5e7eb] print:static print:shadow-none";
/** /realty/{land|apt|house|commercial}?pnu=…&from=2015&to=2026&dong=101&ho=1203 */
export default function RealtyDetailView({ kind }: { kind: Kind }) {
  const params = useSearchParams();
  const sp: Record<string, string> = Object.fromEntries(params);
  const { pnu, from, to, unit } = readDetailParams(sp, kind);
  const d = useDetail(kind, isPnu(pnu) ? pnu : "", { from, to, unit });
  const bld = useBuildingData(kind !== "land" && isPnu(pnu) && d ? pnu : "", d?.ldName ?? "");
  const map = useAddressMap(d?.address ?? "");
  const road = useRoadAddress(isPnu(pnu) ? pnu : "", d?.address ?? "");
  /** 공동주택·개별주택·상업용은 위쪽 탭에서 "건물정보" 하나로 묶인다 */
  const tab = kind === "land" ? "land" : "building";
  // 기준일: 통합검색에서 넣은 값이 탭을 옮겨도 따라온다. 오늘이거나 없으면 기준일 없이 본다.
  const today = todayKst();
  const rawDate = sp.date ?? "";
  const asOf = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && rawDate < today ? rawDate : undefined;

  if (!isPnu(pnu)) {
    return (
      <RealtyShell current={tab} date={asOf}>
        <Guide />
      </RealtyShell>
    );
  }

  if (!d) {
    return (
      <RealtyShell current={tab} pnu={pnu} date={asOf}>
        <Loading />
      </RealtyShell>
    );
  }

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (v !== "") qs.set(k, v);
  const hasRows = d.rows.length > 0;
  const prefix = kind === "commercial" ? "c" : "";
  /** 기준일에 적용되는 연도(표에서 색으로 표시) */
  const pick = asOf ? pickYears(d, asOf) : null;
  const pickTag = new Map((pick?.rows ?? []).filter((r) => r.tag !== "최근").map((r) => [r.year, r.tag.replace(/^최근·/, "")]));
  const selCls = "rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900";

  return (
    <RealtyShell current={tab} pnu={pnu} address={d.address} date={asOf}>
      <SourceNote source={d.source} message={d.message} />
      <section className="mt-5">
        <PrintNote source={KIND_SOURCE[kind]} />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-gray-500">{KIND_LABEL[kind]}</p>
            <h2 className="text-xl font-bold text-gray-900">
              {d.address} <span className="ml-1">{map.button}</span>
              {road.inline}
            </h2>
            {road.below}
            {d.subtitle && <p className="mt-0.5 text-[15px] text-gray-700">{d.subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <PrintButton fileName={`${KIND_LABEL[kind]}_${d.address}`.replace(/\s+/g, "_")} className="py-1.5" />
            {hasRows && (
<ExcelButton kind={kind} d={d} from={from} to={to} />
            )}
          </div>
        </div>
        {map.panel}

        {kind !== "land" && <BuildingKindChips kind={kind} pnu={pnu} date={asOf} />}

        {d.units.length > 0 && (
          <div className="mt-4">
            <UnitPicker units={d.units} prefix={prefix} label={kind === "apt" ? "동·호" : "동·층·호"} dongs={d.dongs} curDong={d.curDong} />
          </div>
        )}

        {d && (
          <form method="get" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm print:hidden">
            {Object.entries(sp).map(([k, v]) => (k !== "from" && k !== "to" && k !== "date" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <span className="flex items-center gap-2 text-gray-600">
              기준일
              <DateField name="date" label="기준일" defaultValue={asOf ?? ""} min="1990-01-01" max={today} placeholder="예: 20260101" placeholderWide="예: 20260101 · 비우면 오늘" width="w-[8.5rem] sm:w-[12.5rem]" />
            </span>
            {d.years.length > 0 && (
            <span className="flex flex-wrap items-center gap-2">
            <span className="text-gray-600">연도 범위</span>
            <select name="from" defaultValue={from ?? ""} aria-label="시작 연도" className={selCls}>
              <option value="">처음</option>
              {d.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <span className="text-gray-400">~</span>
            <select name="to" defaultValue={to ?? ""} aria-label="끝 연도" className={selCls}>
              <option value="">최근</option>
              {d.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            </span>
            )}
            <button type="submit" className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700">
              적용
            </button>
            {d.years.length > 0 && (from || to) && (
              <Link href={`/realty/${kind}?${withoutRange(qs)}`} className="text-gray-500 underline underline-offset-2">
                전체 연도
              </Link>
            )}
          </form>
        )}
        {asOf && <p className="mt-2 hidden text-[9pt] text-gray-600 print:block">기준일: {fmt(asOf)}</p>}
        {(from || to) && (
          <p className="mt-2 hidden text-[9pt] text-gray-600 print:block">
            연도 범위: {from ?? "처음"} ~ {to ?? "최근"}
          </p>
        )}

        <div className="mt-4 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none print:border-0">
          {hasRows ? (
            <table className="w-full text-sm sm:min-w-[560px]">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                  {d.columns.map((c, ci) => (
                    <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-2.5 font-semibold text-center ${ci === 0 ? STICKY_FIRST + " bg-gray-50" : ""} ${PHONE_COLS[kind].includes(c.key) ? "" : "hidden sm:table-cell"}`}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r, i) => {
                  const tag = pickTag.get(Number(r.year));
                  return (
                  <tr key={i} className={`border-b border-gray-100 last:border-0 ${tag ? "bg-brand-50" : ""}`}>
                    {d.columns.map((c, ci) => (
                      <td key={c.key} className={`whitespace-nowrap px-3 py-2 text-gray-900 text-center tabular-nums ${ci === 0 ? STICKY_FIRST + (tag ? " bg-brand-50" : " bg-white") : ""} ${PHONE_COLS[kind].includes(c.key) ? "" : "hidden sm:table-cell"}`}>
                        {formatCell(r[c.key], c.fmt)}
                        {ci === 0 && tag && <span className="ml-1.5 block text-[11px] font-semibold text-brand-700 sm:inline">{tag}</span>}
                      </td>
                    ))}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="px-4">
              <Empty>{d.source === "error" && !d.years.length ? "자료를 불러오지 못했습니다. 가격이 없다는 뜻이 아닙니다. 잠시 뒤 다시 시도해 주세요." : d.needUnit ? "동과 호를 고르면 연도별 가격이 나옵니다." : d.years.length ? "고른 연도 범위에 고시된 가격이 없습니다." : kind === "land" ? "등록된 가격이 없습니다." : "해당사항 없음"}</Empty>
            </div>
          )}
        </div>
        {hasRows && pick?.note && <p className="mt-2 text-[13px] text-gray-500">{pick.note}</p>}
        {hasRows && <p className="mt-2 text-[13px] text-gray-500 sm:hidden print:hidden">폰에서는 주요 칸만 보입니다. 나머지 칸은 PC 화면이나 엑셀에서 볼 수 있습니다.</p>}
        {d.notes.map((n) => (
          <p key={n} className="mt-2 text-[13px] text-gray-500">
            {n}
          </p>
        ))}

        {kind === "apt" && d.units.length > 0 && (
          <AptTradesSection pnu={pnu} complex={typeof d.rows[0]?.complex === "string" ? d.rows[0].complex : ""} unitArea={typeof d.rows[0]?.area === "number" ? d.rows[0].area : null} ld={d.ldName} />
        )}

        {kind !== "land" && (hasRows || bld.loading || bld.lots.length > 0 || bld.buildings.length > 0) && (
          <div className="mt-6">
            <BuildingSection pnu={pnu} address={d.address} buildings={bld.buildings} buildingsMessage={bld.buildingsMessage} recap={bld.recap} lots={bld.lots} lotsMessage={bld.lotsMessage} loading={bld.loading} asOf={asOf} limit={5} />
          </div>
        )}
        <p className="mt-6 text-xs text-gray-400">출처: {KIND_SOURCE[kind]}</p>
      </section>
    </RealtyShell>
  );
}

/** 건물정보 탭 안에서 가격 종류 고르기. 고른 필지는 따라간다. 자료가 없는 종류는 흐리게 보인다. 폰에서는 짧은 이름. */
export function BuildingKindChips({ kind, pnu, date }: { kind: Kind; pnu: string; date?: string }) {
  const has = useBuildingKinds(pnu);
  return (
    <nav aria-label="건물 가격 종류" className="mt-4 flex gap-x-4 overflow-x-auto whitespace-nowrap border-b border-gray-200 text-[15px] sm:gap-x-5 print:hidden">
      {BUILDING_KINDS.map((b) => {
        const cur = b.kind === kind;
        const empty = !cur && has !== null && !has[b.kind];
        return (
          <Link
            key={b.kind}
            href={`/realty/${b.kind}?${new URLSearchParams({ pnu, ...(date ? { date } : {}) })}`}
            aria-current={cur ? "page" : undefined}
            title={empty ? "이 필지에는 자료가 없습니다" : undefined}
            className={`shrink-0 border-b-2 pb-2 ${cur ? "border-brand-600 font-semibold text-gray-900" : empty ? "border-transparent text-gray-300 hover:text-gray-500" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            <span className="sm:hidden">{b.short}</span>
            <span className="hidden sm:inline">{b.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function withoutRange(qs: URLSearchParams): string {
  const p = new URLSearchParams(qs);
  p.delete("from");
  p.delete("to");
  return p.toString();
}

/** 화면에 보이는 자료를 서버로 보내 엑셀 파일로 받는다. */
function ExcelButton({ kind, d, from, to }: { kind: Kind; d: Detail; from?: number; to?: number }) {
  const [state, setState] = useState<"idle" | "busy" | "fail">("idle");
  const download = async () => {
    setState("busy");
    try {
      // 건물 정보·부수토지는 화면과 따로 받으므로(useBuildingData), 같은 요청(기억해 둔 값)을 받아 붙여 보낸다
      let bld = {};
      if (kind !== "land") {
        const b = await getBuildingData(d.pnu, d.ldName);
        bld = { buildings: b.buildings.data, buildingsMessage: b.buildings.source === "live" ? "" : (b.buildings.message ?? ""), lots: b.lots.data, lotsMessage: b.lots.source === "live" ? "" : (b.lots.message ?? "") };
      }
      const res = await fetch("/api/realty/excel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, from, to, detail: { ...d, ...bld } }) });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${KIND_LABEL[kind]}_${d.address}`.replace(/\s+/g, "_") + ".xlsx";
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
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-[13px] text-gray-700 hover:border-brand-400 hover:text-brand-700 disabled:opacity-60"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4">
        <path d="M10 3v9m0 0l-3.5-3.5M10 12l3.5-3.5M3.5 14.5v2h13v-2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {state === "busy" ? "만드는 중…" : state === "fail" ? "엑셀 실패, 다시" : "엑셀"}
    </button>
  );
}
