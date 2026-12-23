"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import RealtyShell, { Empty, Guide, Loading, SourceNote } from "@/components/realty/RealtyShell";
import BuildingSection from "@/components/realty/BuildingSection";
import AptTradesSection from "@/components/realty/AptTradesSection";
import DateField from "@/components/realty/DateField";
import { useRoadAddress } from "@/components/realty/RoadAddress";
import { useAddressMap } from "@/components/realty/AddressMap";
import { pickYears } from "@/lib/realty/pickYears";
import UnitPicker from "@/components/realty/UnitPicker";
import { useDetail } from "@/components/realty/useDetail";
import { useBuildingData } from "@/components/realty/useBuildingData";
import { isPnu } from "@/lib/realty/pnu";
import { formatCell, readDetailParams, type Cell, type Detail } from "@/lib/realty/detail";
import { adjustmentArea, fmt, overcrowdedArea, todayKst, type RegionResult } from "@/lib/realty/regions";
import { growthManagementArea, natureConservationArea } from "@/lib/realty/capitalZones";
import { transferRateView } from "@/lib/realty/transferRates";
import { speculationArea } from "@/lib/realty/speculation";
import { overheatArea } from "@/lib/realty/overheat";

/** 인쇄물 머리글 출처(화면 맨 아래 출처 문단과 같은 기관) */
const PRINT_SOURCE = "국토교통부 공시가격·토지대장·건축물대장, 국세청 기준시가";

/** /realty?pnu=…&date=2024-05-01&dong=101&ho=1203&cdong=&cfloor=3&cho=301 */
export default function RealtyUnifiedView() {
  const params = useSearchParams();
  const sp: Record<string, string> = Object.fromEntries(params);
  const pnuRaw = sp.pnu ?? "";
  const pnu = isPnu(pnuRaw) ? pnuRaw : "";
  const land = useDetail("land", pnu);
  const apt = useDetail("apt", pnu, { unit: readDetailParams(sp, "apt").unit });
  const house = useDetail("house", pnu);
  const commercial = useDetail("commercial", pnu, { unit: readDetailParams(sp, "commercial").unit });
  const bld = useBuildingData(pnu, land?.ldName ?? "");
  const map = useAddressMap(land?.address ?? "");
  const road = useRoadAddress(isPnu(pnu) ? pnu : "", land?.address ?? "");
  if (!isPnu(pnu)) {
    return (
      <RealtyShell current="all">
        <Guide />
      </RealtyShell>
    );
  }

  const today = todayKst();
  const dateRaw = sp.date ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) && dateRaw <= today ? dateRaw : today;
  /** 기준일을 따로 고른 때만 값이 있다 */
  const asOf = date !== today ? date : undefined;
  // 기준일은 공시가격이 있는 첫 해부터 고를 수 있다(이 필지 개별공시지가의 가장 오래된 연도. 못 받았으면 1990년부터).
  const dateMin = `${land && land.years.length ? Math.min(...land.years) : 1990}-01-01`;

  if (!land || !apt || !house || !commercial) {
    return (
      <RealtyShell current="all" pnu={pnu} date={asOf}>
        <Loading />
      </RealtyShell>
    );
  }

  const landPick = pickYears(land, asOf);
  const keep = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (v !== "" && k !== "base") keep.set(k, v);
  const more = (path: string, keys: string[]) => {
    const p = new URLSearchParams({ pnu });
    for (const k of keys) if (keep.has(k)) p.set(k, keep.get(k)!);
    return `${path}?${p}`;
  };

  return (
    <RealtyShell current="all" pnu={pnu} address={land.address} date={asOf}>
      <SourceNote source={land.source} message={land.message} />

      <PrintNote source={PRINT_SOURCE} />
      <section className="mt-5 rounded-xl border border-gray-200 bg-white p-2 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-sm text-gray-500">소재지</p>
            <h2 className="text-xl font-bold text-gray-900">
              {land.address} <span className="ml-1">{map.button}</span>
              {road.inline}
            </h2>
            {road.below}
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <PrintButton fileName={`부동산정보_${land.address}`.replace(/\s+/g, "_")} className="py-1.5" />
            <form method="get" className="flex flex-wrap items-center gap-2 text-sm">
              {[...keep].map(([k, v]) => (k !== "date" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
              <span className="flex items-center gap-2 text-gray-600">
                기준일
                <DateField name="date" label="기준일" defaultValue={date === today ? "" : date} min={dateMin} max={today} placeholder="예: 20260101" placeholderWide="예: 20260101 · 비우면 오늘" width="w-[8.5rem] sm:w-[12.5rem]" />
              </span>
              <button type="submit" className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700">
                적용
              </button>
            </form>
          </div>
        </div>
        {map.panel}

        <RegionRows label={`현재 (${fmt(today)})`} ldName={land.ldName} date={today} />
        {date !== today && <RegionRows label={`기준일 (${fmt(date)})`} ldName={land.ldName} date={date} />}
      </section>

      <Card title="토지정보" href={more("/realty/land", [])}>
        {landPick.rows.length ? (
          <MiniTable
            head={["가격 기준연도", "면적(㎡)", "지목", "개별공시지가(원/㎡)", "공시지가 총액(원)"]}
            rows={landPick.rows.map(({ year, tag }) => {
              const r = land.rows.find((x) => x.year === year);
              return [`${year} (${tag})`, formatCell(r?.area ?? null, "area"), formatCell(r?.category ?? null), r ? formatCell(r.pricePerM2, "int") : "등록된 가격이 없음", r ? formatCell(r.landTotal, "int") : "-"];
            })}
          />
        ) : land.source === "error" ? (
          // 연결 실패를 "가격 없음"으로 보이지 않는다(화면 재발 오류 점검표 4)
          <Empty>개별공시지가를 불러오지 못했습니다. 가격이 없다는 뜻이 아닙니다. 잠시 뒤 다시 시도해 주세요.</Empty>
        ) : (
          <Empty>등록된 개별공시지가가 없습니다.</Empty>
        )}
        {landPick.rows.length > 0 && <p className="mt-2 text-[13px] text-gray-500">면적·지목은 현재 토지대장 기준입니다. 공시지가 총액 = 개별공시지가 × 현재 면적(원 미만 반올림).</p>}
        <PickNote note={landPick.note} />
      </Card>

      {/* 자료가 있는(또는 불러오지 못한) 가격 종류만 카드로, 해당사항 없는 종류는 한 줄로 묶는다 */}
      {(apt.units.length > 0 || apt.source === "error") && (
        <Card title="공동주택가격" href={apt.units.length ? more("/realty/apt", ["dong", "ho"]) : undefined}>
          <UnitSection d={apt} prefix="" label="동·호" asOf={asOf} cols={["area", "price"]} head={["전용면적(㎡)", "공동주택가격(원)"]} />
          {/* 공동주택가격 화면과 같은 실거래가 한 줄 요약(기본 접힘) */}
          {apt.units.length > 0 && (
            <AptTradesSection pnu={pnu} complex={typeof apt.rows[0]?.complex === "string" ? apt.rows[0].complex : ""} unitArea={typeof apt.rows[0]?.area === "number" ? apt.rows[0].area : null} ld={land.ldName} className="mt-4" />
          )}
        </Card>
      )}

      {(house.years.length > 0 || house.source === "error") && (
        <Card title="개별주택가격" href={house.years.length ? more("/realty/house", []) : undefined}>
          <PriceRows d={house} asOf={asOf} cols={["plotArea", "price"]} head={["산정 대지면적(㎡)", "개별주택가격(원)"]} />
        </Card>
      )}

      {(commercial.units.length > 0 || commercial.source === "error") && (
        <Card title="상업용건물 기준시가" href={commercial.units.length ? more("/realty/commercial", ["cdong", "cfloor", "cho"]) : undefined}>
          <UnitSection d={commercial} prefix="c" label="동·층·호" asOf={asOf} cols={["buildingArea", "pricePerM2", "total"]} head={["건물면적(전용+공유, ㎡)", "기준시가(원/㎡)", "총 기준시가(원)"]} />
        </Card>
      )}

      {(() => {
        const none = [
          !apt.units.length && apt.source !== "error" && "공동주택가격",
          !house.years.length && house.source !== "error" && "개별주택가격",
          !commercial.units.length && commercial.source !== "error" && "상업용건물 기준시가",
        ].filter(Boolean);
        return none.length ? (
          <p className="mt-4 rounded-xl border border-gray-200 bg-white p-2 text-sm text-gray-600 sm:px-5 sm:py-3">
            <span className="font-semibold text-gray-900">{none.join(" · ")}</span>
            <span className="ml-2 text-gray-500">해당사항 없음</span>
          </p>
        ) : null;
      })()}

      {/* 건축물대장이 비었거나 조회에 실패해도 칸은 남겨 그 사실을 보인다(전에는 칸 전체가 숨어 "건물 정보가 사라진" 것처럼 보였다) */}
      <section className="mt-4 rounded-xl border border-gray-200 bg-white p-2 sm:p-5">
        {/* 나머지 건물·필지는 그 자리에서 펼친다(상세 화면으로 가면 기준일이 빠진다) */}
        <BuildingSection pnu={pnu} address={land.address} buildings={bld.buildings} buildingsMessage={bld.buildingsMessage} recap={bld.recap} lots={bld.lots} lotsMessage={bld.lotsMessage} loading={bld.loading} asOf={asOf} limit={5} />
      </section>

      <TransferRatesCard
        keep={keep}
        sale={date}
        today={today}
        acq={/^\d{4}-\d{2}-\d{2}$/.test(sp.acq ?? "") ? sp.acq : ""}
        asset={sp.asset === "house" || sp.asset === "other" ? sp.asset : apt.units.length > 0 || house.years.length > 0 ? "house" : "other"}
        live={/^\d{1,2}$/.test(sp.live ?? "") ? Number(sp.live) : undefined}
      />

      <p className="mt-6 text-xs text-gray-400">
        출처: 국토교통부 개별공시지가·공동주택가격·개별주택가격·토지대장(브이월드), 국세청 상업용건물·오피스텔 기준시가, 국토교통부 건축물대장(건축HUB). 신고 전에는 원자료(부동산공시가격알리미·홈택스)로 다시 확인하세요.
      </p>
    </RealtyShell>
  );
}

function PickNote({ note }: { note: string }) {
  return note ? <p className="mt-1 text-[13px] text-gray-500">{note}</p> : null;
}

const VERDICT: Record<RegionResult["verdict"], { text: string; cls: string }> = {
  yes: { text: "해당", cls: "bg-brand-50 text-brand-700" },
  no: { text: "해당 없음", cls: "bg-gray-100 text-gray-700" },
  check: { text: "확인 필요", cls: "bg-amber-50 text-amber-800" },
  unknown: { text: "판단 불가", cls: "bg-gray-100 text-gray-500" },
  na: { text: "해당사항 없음", cls: "bg-gray-100 text-gray-700" },
};

function RegionRows({ label, ldName, date }: { label: string; ldName: string; date: string }) {
  const items = [
    { name: "조정대상지역", r: adjustmentArea(ldName, date) },
    { name: "투기지역", r: speculationArea(ldName, date) },
    { name: "투기과열지구", r: overheatArea(ldName, date) },
    { name: "과밀억제권역", r: overcrowdedArea(ldName, date) },
    { name: "성장관리권역", r: growthManagementArea(ldName, date) },
    { name: "자연보전권역", r: natureConservationArea(ldName, date) },
  ];
  return (
    <div className="mt-4">
      <p className="text-[13px] font-semibold text-gray-700">{label}</p>
      {/* 판정만 한 줄씩 보이고, 설명·근거는 눌러서 펼친다. 인쇄는 화면에 접히고 펼쳐진 그대로 나온다.
          items-start: 옆 칸을 펼쳐도 같은 줄의 접힌 칸이 따라 늘어나지 않게 */}
      <div className="mt-1.5 grid items-start gap-x-3 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ name, r }) => (
          <details key={name} data-region className="group rounded-lg border border-gray-200 px-3 py-2">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm text-gray-700 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-1">
                {name}
                <span aria-hidden="true" className="text-xs text-gray-400 transition-transform group-open:rotate-180 print:hidden">
                  ▾
                </span>
              </span>
              <span className={`rounded px-2 py-0.5 text-[13px] font-semibold ${VERDICT[r.verdict].cls}`}>{VERDICT[r.verdict].text}</span>
            </summary>
            <p className="mt-1 text-[13px] leading-snug text-gray-500">
              {r.note}
              <span className="block text-gray-400">근거: {r.basis}</span>
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}

/**
 * 취득일을 넣으면 기준일(없으면 오늘)을 양도일로 보고 보유기간·세율·장기보유특별공제율을 보인다.
 * 계산은 src/lib/realty/transferRates.ts. 중과·비과세 판단은 하지 않는다.
 */
function TransferRatesCard({ keep, sale, today, acq, asset, live }: { keep: URLSearchParams; sale: string; today: string; acq: string; asset: "house" | "other"; live?: number }) {
  const housing = asset === "house";
  const v = acq ? transferRateView({ acq, sale, housing, liveYears: housing ? live : undefined }) : null;
  const pct = (n: number | null | undefined) => (n === null || n === undefined ? "-" : `${n}%`);
  return (
    // 취득일을 넣지 않았으면 계산 결과가 없으니 인쇄물에서 뺀다(안내 문구만 남는 빈 카드)
    <Card title="양도소득세율·장기보유특별공제율" className={v ? "" : "print:hidden"}>
      <form method="get" className="flex flex-wrap items-center gap-2 text-sm print:hidden">
        {[...keep].map(([k, val]) => (!["acq", "asset", "live"].includes(k) ? <input key={k} type="hidden" name={k} value={val} /> : null))}
        <span className="flex items-center gap-2 text-gray-600">
          취득일
          <DateField name="acq" label="취득일" defaultValue={acq} min="1900-01-01" max={sale} placeholder="예: 20150110" width="w-[8.5rem]" />
        </span>
        <select name="asset" defaultValue={asset} aria-label="자산 종류" className="rounded-lg border border-gray-300 px-2 py-1.5">
          <option value="house">주택(딸린 토지 포함)</option>
          <option value="other">주택 외 토지·건물</option>
        </select>
        {housing && (
          <label className="flex items-center gap-1.5 text-gray-600">
            거주
            <input name="live" type="number" min={0} max={99} defaultValue={live ?? ""} placeholder="년" className="w-16 rounded-lg border border-gray-300 px-2 py-1.5" />
            년
          </label>
        )}
        <button type="submit" className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700">
          계산
        </button>
      </form>
      {/* 입력 칸은 종이에서 빠지므로 넣은 값을 한 줄로 남긴다 */}
      {v && (
        <p className="hidden text-[9pt] text-gray-600 print:block">
          취득일 {fmt(acq)} · {housing ? "주택(딸린 토지 포함)" : "주택 외 토지·건물"}
          {housing && live !== undefined ? ` · 거주 ${live}년` : ""}
        </p>
      )}
      {!acq ? (
        <p className="mt-3 text-sm text-gray-600">취득일을 넣으면 양도일({fmt(sale)}{sale === today ? ", 오늘" : ", 기준일"}) 기준 보유기간과 적용 세율·공제율을 보여 줍니다.</p>
      ) : !v ? (
        <p className="mt-3 text-sm text-gray-600">취득일이 양도일({fmt(sale)})보다 앞서야 합니다.</p>
      ) : (
        <MiniTable
          head={["항목", "값"]}
          rows={[
            ["양도일", `${fmt(sale)}${sale === today ? " (오늘)" : " (기준일)"}`],
            ["보유기간", `${v.hold.years}년 ${v.hold.months}개월`],
            ["세율", v.rate ? v.rate.text : "수록 전 기간"],
            ["장기보유특별공제율(일반)", v.hold.years < 3 ? "0% (보유 3년 미만)" : pct(v.ltdGeneral)],
            ...(v.ltdOneHouse
              ? [
                  ["1세대 1주택 보유기간분", v.hold.years < 3 ? "0% (보유 3년 미만)" : pct(v.ltdOneHouse.hold)],
                  ["1세대 1주택 거주기간분", v.ltdOneHouse.live === null ? "거주기간을 넣으면 계산" : pct(v.ltdOneHouse.live)],
                  ...(v.ltdOneHouse.total !== null ? [["1세대 1주택 합계", pct(v.ltdOneHouse.total)]] : []),
                ]
              : []),
          ]}
        />
      )}
      <p className="mt-2 text-[13px] text-gray-500">
        보유기간은 취득일부터 양도일까지(소득세법 제95조 제4항·제104조 제2항)이며 취득일을 첫날로 넣어 셉니다(
        <a href="https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000017528" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">재산46014-205</a>
        ). 상속·이월과세 등 취득일 특례는 반영하지 않습니다.
        세율·공제율은 양도일 당시 소득세법 제104조 제1항·제95조 제2항 표에서 고릅니다. 다주택 중과(제104조 제7항, 조정대상지역 여부는 위 칸 참고)·비사업용 토지·미등기 세율과 1세대 1주택 비과세·고가주택 계산, 1세대 1주택 거주요건은 판단하지 않습니다.
      </p>
    </Card>
  );
}

function Card({ title, href, className = "", children }: { title: string; href?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`mt-4 rounded-xl border border-gray-200 bg-white p-2 sm:p-5 ${className}`}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-base font-bold text-gray-900">{title}</h3>
        {href && (
          <Link href={href} className="shrink-0 text-sm text-brand-700 hover:underline print:hidden">
            전체 연도 보기 ›
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function MiniTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-gray-600">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`px-2 py-2 align-bottom font-semibold text-center ${i < head.length - 1 ? "whitespace-nowrap" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-gray-100 last:border-0">
              {r.map((c, i) => (
                <td key={i} className={`whitespace-nowrap px-2 py-2 text-gray-900 text-center tabular-nums`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 최근 연도와 기준일 당시 연도 */
function PriceRows({ d, asOf, cols, head }: { d: Detail; asOf?: string; cols: string[]; head: string[] }) {
  if (d.source === "error") return <Empty>자료를 불러오지 못했습니다. {d.message}</Empty>;
  if (!d.years.length) return <Empty>해당사항 없음</Empty>;
  const pick = pickYears(d, asOf);
  const fmtOf = (k: string) => d.columns.find((c) => c.key === k)?.fmt;
  const cell = (r: Record<string, Cell> | undefined, k: string) => (r ? formatCell(r[k], fmtOf(k)) : "-");
  return (
    <>
      {d.subtitle && <p className="mb-1 text-sm text-gray-700">{d.subtitle}</p>}
      <MiniTable
        head={["가격 기준연도", ...head]}
        rows={pick.rows.map(({ year, tag }) => {
          const r = d.rows.find((x) => x.year === year);
          return [`${year} (${tag})`, ...cols.map((k, i) => (!r && i === cols.length - 1 ? "등록된 가격이 없음" : cell(r, k)))];
        })}
      />
      <PickNote note={pick.note} />
    </>
  );
}

/** 동·호를 골라야 하는 종류(공동주택·상업용) */
function UnitSection({ d, prefix, label: unitLabel, ...rest }: { d: Detail; prefix: "" | "c"; label: string; asOf?: string; cols: string[]; head: string[] }) {
  if (d.source === "error") return <Empty>자료를 불러오지 못했습니다. {d.message}</Empty>;
  if (!d.units.length) return <Empty>해당사항 없음</Empty>;
  return (
    <>
      <div className="mb-3">
        <UnitPicker units={d.units} prefix={prefix} label={unitLabel} dongs={d.dongs} curDong={d.curDong} />
      </div>
      {d.needUnit ? <Empty>동과 호를 고르면 가격이 나옵니다.</Empty> : <PriceRows d={d} {...rest} />}
    </>
  );
}
