"use client";

import { useEffect, useRef, useState } from "react";
import type { AddressCandidate } from "@/lib/realty/types";
import { loadDetail, type Detail, type Unit } from "@/lib/realty/detail";
import { stdRows, type StdKind, type StdPlace } from "@/lib/realty/stdAt";
import { withUnit } from "@/lib/realty/unitName";
import { searchAddress } from "@/lib/realty/vworld";
import type { AssetKind } from "@/lib/calc/ltcg";

/**
 * 주소로 그 집·건물·토지의 해마다 기준시가를 찾아 넘긴다(양도소득세 계산기). 자료는 부동산 통합검색과 같은 loadDetail.
 * 어느 해 가격을 쓸지는 계산기가 취득일·양도일로 고른다(stdAt.ts) → 날짜를 바꿔도 다시 조회하지 않는다.
 */
export default function StdPriceFinder({ asset, onFound }: { asset: AssetKind; onFound: (p: StdPlace) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<AddressCandidate[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [d, setD] = useState<Detail | null>(null);
  const search = useRef(0);
  const load = useRef(0);

  useEffect(() => {
    const text = q.trim();
    const my = ++search.current;
    if (d || text.length < 2) return;
    const t = setTimeout(async () => {
      setBusy(true);
      const r = await searchAddress(text);
      if (my !== search.current) return;
      setBusy(false);
      setItems(r.data.slice(0, 8));
      setMsg(r.source === "error" ? `주소를 찾지 못했어요. ${r.message ?? ""}` : r.data.length ? "" : "맞는 주소가 없어요. 지번은 번지까지 넣어 주세요(예: 대치동 316).");
    }, 300);
    return () => clearTimeout(t);
  }, [q, d]);

  const done = (x: Detail, kind: StdKind, price: string, sub = x.subtitle, rows = x.rows) => {
    const list = stdRows(kind, rows.map((r) => ({ year: Number(r.year), date: typeof r.noticeDate === "string" ? r.noticeDate : "", price: typeof r[price] === "number" ? r[price] : null })));
    if (!list.length) return setMsg(x.message || "이 주소의 가격을 찾지 못했어요.");
    onFound({ kind, label: [x.address, sub].filter(Boolean).join(" "), ldName: x.ldName, rows: list });
  };

  /** 조회 하나를 돌리고, 그사이 다른 조회를 시작했으면 결과를 버린다 */
  const ask = async (job: (live: () => boolean) => Promise<void>) => {
    const my = ++load.current;
    const live = () => my === load.current;
    setBusy(true);
    setMsg("");
    try {
      await job(live);
    } catch {
      if (live()) setMsg("가격을 불러오지 못했어요. 잠시 뒤 다시 찾아 주세요.");
    } finally {
      if (live()) setBusy(false);
    }
  };

  const choose = (c: AddressCandidate) => {
    search.current++;
    setItems([]);
    ask(async (live) => {
      if (asset !== "land") {
        const x = await loadDetail(asset === "house" ? "apt" : "commercial", c.pnu);
        if (!live()) return;
        if (x.units.length) return setD(x);
        // 조회가 실패했는데 "고시가격 없음"으로 넘어가지 않게 한다
        if (x.source === "error") return setMsg(x.message || "가격을 불러오지 못했어요. 잠시 뒤 다시 찾아 주세요.");
      }
      if (asset === "house") {
        const x = await loadDetail("house", c.pnu);
        if (!live()) return;
        if (codesOf(x).length > 1) return setD(x);
        if (!x.rows.length && x.source !== "error") return setMsg("이 필지에는 주택가격이 없어요. 건물이 선 다른 지번으로 찾아 보세요.");
        return done(x, "house", "price");
      }
      const x = await loadDetail("land", c.pnu);
      if (!live()) return;
      const area = x.rows[0]?.area;
      if (x.rows.length && typeof area !== "number") return setMsg("토지대장 면적을 찾지 못했어요. 기준시가를 직접 넣어 주세요.");
      done(x, asset === "land" ? "land" : "landOnly", "landTotal", typeof area === "number" ? `(${area.toLocaleString("ko-KR")}㎡)` : "");
    });
  };

  const changeDong = (dong: string) =>
    d &&
    ask(async (live) => {
      const x = await loadDetail(d.kind, d.pnu, { unit: { dong } });
      if (live()) setD(d.dongs.length ? x : { ...x, curDong: dong });
    });

  const pickUnit = (u: Unit) =>
    d &&
    ask(async (live) => {
      const x = await loadDetail(d.kind, d.pnu, { unit: { dong: u.dong, floor: u.floor, ho: u.ho } });
      if (live()) done(x, d.kind === "apt" ? "apt" : "commercial", d.kind === "apt" ? "price" : "total");
    });

  const dongs = d ? (d.dongs.length ? d.dongs : [...new Set(d.units.map((u) => u.dong))]) : [];
  const dong = d ? d.curDong || dongs[0] || "" : "";
  const inDong = d ? d.units.filter((u) => u.dong === dong) : [];
  const codes = d?.kind === "house" ? codesOf(d) : [];
  const sel = "w-full min-w-0 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm text-gray-900";

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
      <div className="relative">
        <input
          value={d ? d.address : q}
          onChange={(e) => {
            load.current++;
            setBusy(false);
            setD(null);
            setItems([]);
            setMsg("");
            setQ(e.target.value);
          }}
          placeholder="지번·도로명 주소"
          aria-label="주소로 공시가격 찾기"
          autoComplete="off"
          className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-16 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
        {busy && <span role="status" className="absolute right-3 top-2.5 text-xs text-gray-400">찾는 중</span>}
      </div>
      {!d && items.length > 0 && (
        <ul className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-gray-200 bg-white">
          {items.map((c) => (
            <li key={`${c.pnu}${c.road}`}>
              <button type="button" onClick={() => choose(c)} className="block w-full border-b border-gray-50 px-3 py-2 text-left hover:bg-gray-50">
                <span className="text-sm text-gray-900">{c.jibun}</span>
                {(c.building || c.road) && <span className="block text-xs text-gray-400">{[c.building, c.road].filter(Boolean).join(" · ")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {d && d.units.length > 0 && (
        <div className={`mt-2 grid gap-2 ${dongs.length > 1 || dongs[0] ? "grid-cols-2" : ""}`}>
          {(dongs.length > 1 || dongs[0]) && (
            <select aria-label="동" className={sel} value={dong} onChange={(e) => (d.dongs.length ? changeDong(e.target.value) : setD({ ...d, curDong: e.target.value }))}>
              {dongs.map((x) => (
                <option key={x} value={x}>{x ? withUnit(x, "동") : "동 없음"}</option>
              ))}
            </select>
          )}
          <select aria-label="호" className={sel} value="" onChange={(e) => e.target.value && pickUnit(inDong[Number(e.target.value)])}>
            <option value="">호 선택</option>
            {inDong.map((u, i) => (
              <option key={`${u.floor}|${u.ho}`} value={i}>
                {d.kind === "commercial" && u.floor ? `${u.floor}층 ` : ""}
                {withUnit(u.ho, "호")}
                {u.area !== null ? ` (${u.area}㎡)` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {d && codes.length > 1 && (
        <select aria-label="주택 선택" className={`${sel} mt-2`} value="" onChange={(e) => e.target.value && done(d, "house", "price", `주택 ${Number(e.target.value) + 1}`, d.rows.filter((r) => (r.dongCode ?? "") === codes[Number(e.target.value)]))}>
          <option value="">이 필지의 주택 {codes.length}채 중 선택</option>
          {codes.map((code, i) => {
            const r = d.rows.find((x) => (x.dongCode ?? "") === code);
            const area = r?.buildingArea ?? r?.calcBuildingArea;
            return (
              <option key={String(code)} value={i}>
                주택 {i + 1}
                {typeof r?.price === "number" ? ` · ${r.year}년 ${r.price.toLocaleString("ko-KR")}원` : ""}
                {area ? ` · ${area}㎡` : ""}
              </option>
            );
          })}
        </select>
      )}
      {msg && <p className="mt-2 text-xs leading-relaxed text-amber-700">{msg}</p>}
    </div>
  );
}

/** 한 필지에 개별주택이 여러 채면 나누는 코드들. 최근 해에 가격이 있는 주택만(헐린 주택 제외) */
function codesOf(x: Detail) {
  const top = Math.max(0, ...x.rows.map((r) => Number(r.year)));
  return [...new Set(x.rows.filter((r) => r.year === top).map((r) => r.dongCode ?? ""))];
}
