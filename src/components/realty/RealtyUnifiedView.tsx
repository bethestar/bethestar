"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import RealtyShell, { Empty, Guide, Loading, SourceNote } from "@/components/realty/RealtyShell";
import BuildingSection from "@/components/realty/BuildingSection";
import DateField from "@/components/realty/DateField";
import UnitPicker from "@/components/realty/UnitPicker";
import { useDetail } from "@/components/realty/useDetail";
import { isPnu } from "@/lib/realty/pnu";
import { formatCell, readDetailParams, type Cell, type Detail } from "@/lib/realty/detail";
import { adjustmentArea, fmt, overcrowdedArea, todayKst, type RegionResult } from "@/lib/realty/regions";
import { growthManagementArea, natureConservationArea } from "@/lib/realty/capitalZones";
import { transferRateView } from "@/lib/realty/transferRates";
import { speculationArea } from "@/lib/realty/speculation";
import { overheatArea } from "@/lib/realty/overheat";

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
      <RealtyShell current="all" pnu={pnu}>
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
    <RealtyShell current="all" pnu={pnu} address={land.address}>
      <SourceNote source={land.source} message={land.message} />

      <section className="mt-5 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="text-sm text-gray-500">소재지</p>
            <h2 className="text-xl font-bold text-gray-900">{land.address}</h2>
          </div>
          <div className="print:hidden">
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
        </Card>
      )}

      {(house.years.length > 0 || house.source === "error") && (
        <Card title="개별주택가격" href={house.years.length ? more("/realty/house", []) : undefined}>
          <PriceRows d={house} asOf={asOf} cols={["plotArea", "price"]} head={["산정 대지면적(㎡)", "개별주택가격(원)"]} />
        </Card>
      )}

      {(commercial.units.length > 0 || commercial.source === "error") && (
        <Card title="상업용건물 기준시가" href={commercial.units.length ? more("/realty/commercial", ["cdong", "cfloor", "cho"]) : undefined}>
          <UnitSection d={commercial} prefix="c" label="동·층·호" asOf={asOf} cols={["buildingArea", "pricePerM2", "total"]} head={["건물면적(㎡)", "기준시가(원/㎡)", "총 기준시가(원)"]} />
        </Card>
      )}

      {(() => {
        const none = [
          !apt.units.length && apt.source !== "error" && "공동주택가격",
          !house.years.length && house.source !== "error" && "개별주택가격",
          !commercial.units.length && commercial.source !== "error" && "상업용건물 기준시가",
        ].filter(Boolean);
        return none.length ? (
          <p className="mt-4 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600 sm:px-5">
            <span className="font-semibold text-gray-900">{none.join(" · ")}</span>
            <span className="ml-2 text-gray-500">해당사항 없음</span>
          </p>
        ) : null;
      })()}

      <TransferRatesCard
        keep={keep}
        sale={date}
        today={today}
        acq={/^\d{4}-\d{2}-\d{2}$/.test(sp.acq ?? "") ? sp.acq : ""}
        asset={sp.asset === "house" || sp.asset === "other" ? sp.asset : apt.units.length > 0 || house.years.length > 0 ? "house" : "other"}
        live={/^\d{1,2}$/.test(sp.live ?? "") ? Number(sp.live) : undefined}
      />

      {(house.buildings.length > 0 || house.lots.length > 0 || apt.units.length > 0 || house.years.length > 0 || commercial.units.length > 0) && (
        <section className="mt-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <BuildingSection pnu={pnu} address={land.address} buildings={house.buildings} buildingsMessage={house.buildingsMessage} recap={house.recap} lots={house.lots} lotsMessage={house.lotsMessage} asOf={asOf} limit={5} moreHref={more(apt.units.length ? "/realty/apt" : commercial.units.length && !house.years.length ? "/realty/commercial" : "/realty/house", apt.units.length ? ["dong", "ho"] : [])} />
        </section>
      )}

      <p className="mt-6 text-xs text-gray-400">
        출처: 국토교통부 개별공시지가·공동주택가격·개별주택가격·토지대장(브이월드), 국세청 상업용건물·오피스텔 기준시가, 국토교통부 건축물대장(건축HUB). 신고 전에는 원자료(부동산공시가격알리미·홈택스)로 다시 확인하세요.
      </p>
    </RealtyShell>
  );
}

type Pick = { rows: { year: number; tag: string }[]; note: string };

/**
 * 통합검색에 보일 연도: 최근 연도 + (기준일을 고른 때) 기준일 당시 적용되던 연도.
 * 새 기준시가가 고시되기 전에 취득·양도하면 직전 기준시가에 의한다(소득세법 시행령 제164조 제3항).
 * 그래서 공시일자가 기준일 이전인 것 중 가장 늦은 연도를 고른다.
 * 공시일자가 없는 자료는 어느 쪽인지 정할 수 없어 기준일이 속한 연도와 직전 연도를 함께 보인다.
 */
function pickYears(d: Detail, asOf?: string): Pick {
  const latest = d.years[0];
  if (latest === undefined) return { rows: [], note: "" };
  const rows = [{ year: latest, tag: "최근" }];
  if (!asOf) return { rows, note: "" };
  const add = (year: number, tag: string) => {
    const same = rows.find((r) => r.year === year);
    if (same) same.tag = `${same.tag}·${tag}`;
    else rows.push({ year, tag });
  };
  const basis = "새 가격이 고시되기 전이면 직전 가격을 씁니다(소득세법 시행령 제164조 제3항).";
  const dated = d.rows.length > 0 && d.rows.every((r) => typeof r.noticeDate === "string" && r.noticeDate !== "");
  if (dated) {
    const hit = d.rows
      .filter((r) => (r.noticeDate as string) <= asOf)
      .map((r) => Number(r.year))
      .sort((a, b) => b - a)[0];
    if (hit === undefined) return { rows, note: `기준일(${fmt(asOf)})에는 고시된 가격이 없습니다.` };
    add(hit, "기준일 적용");
    return { rows, note: `기준일(${fmt(asOf)}) 이전에 고시된 가격 중 가장 최근 것을 골랐습니다. ${basis}` };
  }
  const y = Number(asOf.slice(0, 4));
  add(y, "기준일 연도");
  add(y - 1, "직전 연도");
  return { rows, note: `이 자료에는 공시일자가 없어 기준일이 속한 연도와 직전 연도를 함께 보여 줍니다. 기준일이 그 해 공시일 전이면 직전 연도 가격입니다. ${basis}` };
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
  // 인쇄·PDF 저장 때는 접힌 설명·근거도 모두 나오게 펼친다
  useEffect(() => {
    const open = () => document.querySelectorAll<HTMLDetailsElement>("details[data-region]").forEach((el) => (el.open = true));
    window.addEventListener("beforeprint", open);
    return () => window.removeEventListener("beforeprint", open);
  }, []);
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
      {/* 판정만 한 줄씩 보이고, 설명·근거는 눌러서 펼친다(인쇄 때는 모두 펼친 것과 같게 보인다) */}
      <div className="mt-1.5 grid gap-x-3 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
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
    <Card title="양도소득세율·장기보유특별공제율">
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
        보유기간은 취득일부터 양도일까지(소득세법 제95조 제4항·제104조 제2항, 첫날 불산입: 국세기본법 제4조·민법 제157조). 상속·이월과세 등 취득일 특례는 반영하지 않습니다.
        세율·공제율은 양도일 당시 소득세법 제104조 제1항·제95조 제2항 표에서 고릅니다. 다주택 중과(제104조 제7항, 조정대상지역 여부는 위 칸 참고)·비사업용 토지·미등기 세율과 1세대 1주택 비과세·고가주택 계산, 1세대 1주택 거주요건은 판단하지 않습니다.
      </p>
    </Card>
  );
}

function Card({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="mt-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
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
