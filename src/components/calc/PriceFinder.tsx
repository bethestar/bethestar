"use client";

import { useEffect, useRef, useState } from "react";
import type { AddressCandidate, AptPrice, HousePrice } from "@/lib/realty/types";
import { getAptDongs, getAptPrices, getAptUnits, getHousePrices, getLandLedger, getLandPrices, searchAddress } from "@/lib/realty/vworld";
import { landTotal } from "@/lib/realty/detail";
import { won } from "./CalcKit";

/**
 * 계산기용 공시가격 찾기. 주소를 고르면
 *  - 주택: 공동주택이면 동·호를 고르게 하고 공동주택가격(브이월드 getApartHousingPriceAttr),
 *          아니면 개별주택가격(getIndvdHousingPriceAttr: 단독·다가구)
 *  - 토지: 개별공시지가(getIndvdLandPriceAttr) × 토지대장 면적(ladfrlList)
 * 의 올해·작년 값을 꺼내 onApply 로 넘긴다. 조회는 이용자 브라우저에서 직접 한다(vworld.ts).
 */
export type Found = { now: number | null; prev: number | null; label: string; kind: "apt" | "house" | "land"; note?: string };

export default function PriceFinder({
  mode,
  year,
  onApply,
  applyLabel = "채우기",
}: {
  mode: "house" | "land";
  /** 과세 연도(올해). 작년 = year − 1 */
  year: number;
  onApply: (f: Found) => void;
  applyLabel?: string;
}) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<AddressCandidate[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [lot, setLot] = useState<AddressCandidate | null>(null);
  const [dongs, setDongs] = useState<string[]>([]);
  const [dong, setDong] = useState("");
  const [units, setUnits] = useState<AptPrice[]>([]);
  const [ho, setHo] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  /** 한 필지에 개별주택이 여러 채일 때 고를 목록 */
  const [houseRows, setHouseRows] = useState<HousePrice[]>([]);
  const [hdong, setHdong] = useState("");
  const seq = useRef(0);

  // 주소 후보
  useEffect(() => {
    const text = q.trim();
    if (lot || text.length < 2) return;
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true);
      const r = await searchAddress(text);
      if (my !== seq.current) return;
      setBusy(false);
      setItems(r.data.slice(0, 8));
      setMsg(r.source === "error" ? `주소 검색 오류: ${r.message ?? ""}` : r.source === "demo" ? "예시 주소만 검색됩니다(인증키 연결 전)." : r.data.length ? "" : "맞는 주소가 없습니다. 지번은 번지까지(예: 대치동 316) 넣어 주세요.");
    }, 300);
    return () => clearTimeout(t);
  }, [q, lot]);

  const pickYears = <T extends { year: number }>(rows: T[], val: (r: T) => number | null) => {
    const at = (y: number) => {
      const r = rows.find((x) => x.year === y);
      return r ? val(r) : null;
    };
    return { now: at(year), prev: at(year - 1) };
  };

  const choose = async (c: AddressCandidate) => {
    setLot(c);
    setItems([]);
    setQ(c.jibun);
    setFound(null);
    setDongs([]);
    setUnits([]);
    setDong("");
    setHo("");
    setHouseRows([]);
    setHdong("");
    setBusy(true);
    setMsg("");
    try {
      if (mode === "land") {
        const [lp, lg] = await Promise.all([getLandPrices(c.pnu), getLandLedger(c.pnu)]);
        const area = lg.data?.area ?? null;
        const y = pickYears(lp.data.years, (r) => landTotal(r.pricePerM2, area));
        if (lp.source === "error") setMsg(lp.message ?? "조회 실패");
        else if (area === null) setMsg("토지대장 면적을 찾지 못했습니다.");
        else
          setFound({
            ...y,
            kind: "land",
            label: `${c.jibun} (${area.toLocaleString("ko-KR")}㎡${lg.data?.category ? ` · ${lg.data.category}` : ""})`,
            note: "면적은 현재 토지대장 면적입니다. 작년에 분할·합병이 있었으면 고쳐 주세요.",
          });
        return;
      }
      // 주택: 공동주택(세대 목록)이 있으면 동·호, 없으면 개별주택가격
      const [ds, hp] = await Promise.all([getAptDongs(c.pnu), getHousePrices(c.pnu)]);
      const first = ds[0] ?? undefined;
      const u = await getAptUnits(c.pnu, year, first);
      if (u.data.length) {
        setDongs(ds.length ? ds : [...new Set(u.data.map((x) => x.dong))]);
        setDong(first ?? u.data[0].dong);
        setUnits(u.data);
        return;
      }
      if (hp.data.length) {
        // 최근 연도에 가격이 있는 주택만(헐린 주택의 옛 자료는 뺀다)
        const top = Math.max(...hp.data.map((r) => r.year));
        const codes = [...new Set(hp.data.filter((r) => r.year === top).map((r) => r.dongCode ?? ""))];
        if (codes.length > 1) {
          // 한 필지에 주택이 여러 채: 어느 주택인지 고르게 한다
          setHouseRows(hp.data);
          return;
        }
        const y = pickYears(hp.data, (r) => r.price);
        setFound({ ...y, kind: "house", label: `${c.jibun} · 개별주택(단독·다가구)` });
        return;
      }
      setMsg(hp.source === "error" ? (hp.message ?? "조회 실패") : "이 필지에는 공동주택가격·개별주택가격이 없습니다. 다른 지번(건물이 선 필지)으로 찾아 보세요.");
    } finally {
      setBusy(false);
    }
  };

  const changeDong = async (d: string) => {
    if (!lot) return;
    setDong(d);
    setHo("");
    setFound(null);
    setBusy(true);
    const u = await getAptUnits(lot.pnu, year, d);
    setUnits(u.data);
    setBusy(false);
  };

  const changeHo = async (h: string) => {
    if (!lot || !h) return;
    setHo(h);
    setBusy(true);
    const r = await getAptPrices(lot.pnu, { dong: dong || undefined, ho: h });
    setBusy(false);
    if (r.source === "error") {
      setMsg(r.message ?? "조회 실패");
      return;
    }
    // 같은 해에 1월·6월 기준 두 번 공시된 경우(드묾) 가장 늦은 기준월 값
    const rows = [...r.data].sort((a, b) => b.year - a.year || (b.month ?? "").localeCompare(a.month ?? ""));
    const y = pickYears(rows, (x) => x.price);
    const any = rows[0];
    setFound({ ...y, kind: "apt", label: `${any?.complex || lot.jibun} ${dong ? `${dong}동 ` : ""}${h}호${any?.area ? ` (${any.area}㎡)` : ""}` });
  };

  const houseTop = houseRows.length ? Math.max(...houseRows.map((r) => r.year)) : 0;
  const houseCodes = [...new Set(houseRows.filter((r) => r.year === houseTop).map((r) => r.dongCode ?? ""))];
  const houseOption = (code: string, i: number) => {
    const rs = houseRows.filter((r) => (r.dongCode ?? "") === code);
    const cur = rs.find((r) => r.year === year) ?? rs[0];
    const area = cur?.buildingArea ?? cur?.calcBuildingArea;
    return `주택 ${i + 1}${cur?.price ? ` · ${cur.year}년 ${won(cur.price)}원` : ""}${area ? ` · 연면적 ${area}㎡` : ""}`;
  };
  const pickHouse = (code: string) => {
    setHdong(code);
    if (!lot || code === "") return setFound(null);
    const rs = houseRows.filter((r) => (r.dongCode ?? "") === code);
    const y = pickYears(rs, (r) => r.price);
    setFound({ ...y, kind: "house", label: `${lot.jibun} · 개별주택 ${houseCodes.indexOf(code) + 1}번째` });
  };

  const reset = () => {
    setLot(null);
    setQ("");
    setItems([]);
    setFound(null);
    setDongs([]);
    setUnits([]);
    setHouseRows([]);
    setHdong("");
    setMsg("");
  };

  const sel = "w-full min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm text-gray-900";
  const inDong = units.filter((x) => !dong || x.dong === dong);

  return (
    <div className="rounded-xl border border-brand-200 bg-white p-3">
      <div className="relative">
        <input
          value={q}
          onChange={(e) => {
            if (lot) reset();
            setQ(e.target.value);
          }}
          placeholder="지번·도로명 주소 (예: 대치동 316)"
          aria-label="주소로 공시가격 찾기"
          autoComplete="off"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
        {busy && <span className="absolute right-3 top-2 text-xs text-gray-400">찾는 중…</span>}
      </div>
      {!lot && items.length > 0 && (
        <ul className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-gray-100">
          {items.map((c) => (
            <li key={c.pnu}>
              <button type="button" onClick={() => choose(c)} className="block w-full border-b border-gray-50 px-3 py-2 text-left hover:bg-gray-50">
                <span className="text-sm text-gray-900">{c.jibun}</span>
                {(c.building || c.road) && <span className="block text-xs text-gray-400">{[c.building, c.road].filter(Boolean).join(" · ")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {lot && units.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {dongs.length > 0 && dongs[0] !== "" ? (
            <select aria-label="동" className={sel} value={dong} onChange={(e) => changeDong(e.target.value)}>
              {dongs.map((d) => (
                <option key={d} value={d}>
                  {d}동
                </option>
              ))}
            </select>
          ) : (
            <span className="self-center text-xs text-gray-400">동 없음</span>
          )}
          <select aria-label="호" className={sel} value={ho} onChange={(e) => changeHo(e.target.value)}>
            <option value="">호 선택</option>
            {inDong.map((x) => (
              <option key={`${x.dong}|${x.ho}`} value={x.ho}>
                {x.ho}호{x.area !== null ? ` (${x.area}㎡)` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {lot && houseCodes.length > 1 && (
        <div className="mt-2">
          <p className="mb-1 text-xs text-gray-500">이 필지에 개별주택이 {houseCodes.length}채 있습니다. 어느 주택인가요?</p>
          <select aria-label="주택 선택" className={sel} value={hdong} onChange={(e) => pickHouse(e.target.value)}>
            <option value="">주택 선택</option>
            {houseCodes.map((c, i) => (
              <option key={c} value={c}>
                {houseOption(c, i)}
              </option>
            ))}
          </select>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-amber-700">{msg}</p>}
      {found && (
        <div className="mt-2 rounded-lg bg-gray-50 px-3 py-2">
          <p className="text-xs text-gray-500">{found.label}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] tabular-nums text-gray-800">
              {year}년 <b>{found.now === null ? "없음" : `${won(found.now)}원`}</b>
              <span className="mx-1.5 text-gray-300">|</span>
              {year - 1}년 <b>{found.prev === null ? "없음" : `${won(found.prev)}원`}</b>
            </p>
            <button
              type="button"
              disabled={found.now === null && found.prev === null}
              onClick={() => onApply(found)}
              className="min-h-9 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:bg-gray-300"
            >
              {applyLabel}
            </button>
          </div>
          {found.note && <p className="mt-1 text-[11.5px] text-gray-400">{found.note}</p>}
          {found.now === null && <p className="mt-1 text-[11.5px] text-amber-700">{year}년 가격이 아직 없습니다(공시 전이거나 새로 지은 주택).</p>}
        </div>
      )}
    </div>
  );
}
