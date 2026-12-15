"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type SearchOption = { value: number; label: string; group?: string; /** 목록엔 안 보이지만 검색에 쓰는 글자 */ keywords?: string };

const norm = (s: string) => s.replace(/[\s·()（）,]/g, "").toLowerCase();

/**
 * 글자를 치면 그 글자가 든 항목만 걸러 보여 주는 고르기 칸(주소 검색처럼).
 * 클릭만 하면 전체 목록이 나오고, 묶음 이름(예: "위락시설")으로 찾아도 그 묶음 항목이 나온다.
 */
export default function SearchSelect({
  value,
  options,
  onChange,
  placeholder,
  ariaLabel,
  className,
}: {
  value: number;
  options: SearchOption[];
  onChange: (v: number) => void;
  placeholder: string;
  ariaLabel: string;
  className: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value);

  const shown = useMemo(() => {
    const q = norm(query);
    if (!q) return options;
    return options.filter((o) => norm(`${o.group ?? ""}${o.label}${o.keywords ?? ""}`).includes(q));
  }, [options, query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const pick = (o: SearchOption) => {
    onChange(o.value);
    setOpen(false);
    setQuery("");
  };

  const start = () => {
    setOpen(true);
    setQuery("");
    const i = options.findIndex((o) => o.value === value);
    setActive(i >= 0 ? i : 0);
  };

  return (
    <div className="relative">
      <input
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        value={open ? query : selected?.label ?? ""}
        placeholder={open ? selected?.label ?? "검색어를 입력하세요" : placeholder}
        onFocus={start}
        onClick={() => !open && start()}
        onBlur={() => {
          setOpen(false);
          setQuery("");
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) start();
            else setActive((a) => Math.min(a + 1, shown.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            if (open && shown[active]) {
              e.preventDefault();
              pick(shown[active]);
            }
          } else if (e.key === "Escape") {
            setOpen(false);
            setQuery("");
          }
        }}
        className={`${className} truncate pr-7`}
      />
      <span aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400">
        ▼
      </span>
      {open && (
        <ul
          id={`${id}-list`}
          ref={listRef}
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-auto rounded-lg border border-gray-200 bg-white py-1 text-sm shadow-lg sm:min-w-[22rem]"
        >
          {shown.length === 0 && <li className="px-3 py-2 text-gray-400">맞는 항목이 없습니다</li>}
          {shown.map((o, i) => (
            <li
              key={o.value}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-1.5 ${i === active ? "bg-brand-50" : ""} ${o.value === value ? "font-semibold text-brand-700" : "text-gray-800"}`}
            >
              {o.group && <span className="mr-1.5 text-[12px] text-gray-400">{o.group}</span>}
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
