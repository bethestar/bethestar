"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AddressCandidate } from "@/lib/realty/types";
import { searchAddress } from "@/lib/realty/vworld";
import { refreshRealty } from "@/lib/realty/reload";

/**
 * 주소 검색창. 입력하는 동안 아래로 후보 필지를 띄우고, 입력한 지번과 정확히 같은 필지를 맨 위에 올린다.
 * 하나를 고르면 필지고유번호(PNU)로 확정해 basePath?pnu=… 로 간다.
 * 오른쪽 "조회" 단추와 Enter 는 누를 때마다 새로 조회한다: 목록에서 고른 필지가 있으면 그 필지로, 지금 보는 주소 그대로면
 * 같은 필지를 브라우저에 기억해 둔 응답 없이 처음부터 다시 받는다(공공데이터포털 일시 오류 뒤 다시 받기).
 */
export default function AddressSearch({ basePath, initial = "", date }: { basePath: string; initial?: string; date?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const [items, setItems] = useState<AddressCandidate[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const [note, setNote] = useState("");
  const seq = useRef(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2 || text === initial.trim()) return;
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setState("loading");
      try {
        // 브이월드 검색 API를 브라우저에서 직접 부른다
        const r = await searchAddress(text);
        if (my !== seq.current) return;
        setItems(r.data);
        setNote(r.source === "error" ? `주소 검색 오류: ${r.message ?? ""}` : r.source === "demo" ? "예시 주소만 검색됩니다(인증키 연결 전)." : "");
        setActive(0);
        setOpen(true);
      } catch {
        if (my === seq.current) setNote("주소 검색에 실패했습니다. 잠시 뒤 다시 시도해 주세요.");
      } finally {
        if (my === seq.current) setState("done");
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, initial]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (c: AddressCandidate) => {
    setOpen(false);
    setQ(c.jibun);
    refreshRealty();
    router.push(`${basePath}?${new URLSearchParams({ pnu: c.pnu, ...(date ? { date } : {}) })}`);
  };

  /** 조회 단추·Enter */
  const submit = async () => {
    const text = q.trim();
    if (open && items[active]) return pick(items[active]);
    if (!text) return;
    if (text === initial.trim()) {
      // 지금 보는 필지 그대로: 같은 필지를 처음부터 다시 받는다
      setOpen(false);
      refreshRealty();
      return;
    }
    // 목록이 아직 안 떴으면 바로 찾는다. 정확히 같은 필지가 하나면 그 필지로 가고, 아니면 목록을 띄운다.
    const my = ++seq.current;
    setState("loading");
    try {
      const r = await searchAddress(text);
      if (my !== seq.current) return;
      setItems(r.data);
      setNote(r.source === "error" ? `주소 검색 오류: ${r.message ?? ""}` : r.source === "demo" ? "예시 주소만 검색됩니다(인증키 연결 전)." : "");
      setActive(0);
      const exact = r.data.filter((c) => c.exact);
      if (exact.length === 1) pick(exact[0]);
      else setOpen(true);
    } catch {
      if (my === seq.current) setNote("주소 검색에 실패했습니다. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      if (my === seq.current) setState("done");
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, Math.max(items.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      void submit();
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div ref={box} className="relative print:hidden">
      <label htmlFor="realty-q" className="sr-only">
        주소 검색
      </label>
      <input
        id="realty-q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => items.length > 0 && setOpen(true)}
        onKeyDown={onKey}
        role="combobox"
        aria-expanded={open}
        aria-controls="realty-q-list"
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="지번 또는 도로명 주소 (예: 대치동 316, 삼성로 212)"
        className="w-full rounded-xl border-2 border-brand-600 bg-white py-3 pl-4 pr-[5.5rem] text-base text-gray-900 outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-brand-200"
      />
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
          <ul id="realty-q-list" role="listbox" className="max-h-[60vh] overflow-y-auto">
            {items.map((c, i) => (
              <li key={c.pnu} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(c)}
                  className={`block w-full border-b border-gray-100 px-4 py-2.5 text-left ${i === active ? "bg-gray-50" : "bg-white"}`}
                >
                  <span className="flex flex-wrap items-center gap-x-2 text-[15px] font-medium text-gray-900">
                    {c.jibun}
                    {c.exact && <span className="rounded bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700">정확히 일치</span>}
                  </span>
                  {(c.road || c.building) && <span className="mt-0.5 block text-[13px] text-gray-500">{[c.road, c.building].filter(Boolean).join(" · ")}</span>}
                </button>
              </li>
            ))}
          </ul>
          {items.length === 0 && state === "done" && <p className="px-4 py-3 text-sm text-gray-500">맞는 주소가 없습니다. 지번은 번지를 끝까지(예: 대치동 316) 넣어야 찾습니다.</p>}
          <p className="bg-gray-50 px-4 py-2 text-xs text-gray-500">
            {note || "목록에서 필지를 고르세요. ↑↓로 고르고 Enter. 산 번지는 “산 12-3”처럼 입력합니다."}
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={() => void submit()}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-brand-600 px-4 py-2 text-[15px] font-semibold text-white hover:bg-brand-700"
      >
        조회
      </button>
      {state === "loading" && <span className="absolute right-[5.5rem] top-1/2 -translate-y-1/2 text-sm text-gray-400">찾는 중…</span>}
    </div>
  );
}
