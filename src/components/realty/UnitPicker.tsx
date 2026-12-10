"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Unit } from "@/lib/realty/detail";

/**
 * 동 → 호 고르기 (공동주택·상업용건물). 고르면 주소의 동·호 값만 바꿔 같은 화면을 다시 연다.
 * prefix: 공동주택 "" (dong, ho), 상업용 "c" (cdong, cfloor, cho)
 */
export default function UnitPicker({
  units,
  prefix,
  label,
  dongs: dongList,
  curDong: loadedDong,
}: {
  units: Unit[];
  prefix: "" | "c";
  label: string;
  /** 동 목록을 따로 받은 경우(큰 단지): units 에는 loadedDong 의 세대만 있다. */
  dongs?: string[];
  curDong?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const withFloor = prefix === "c";
  const dong = sp.get(`${prefix}dong`) ?? "";
  const ho = sp.get(`${prefix}ho`) ?? "";
  const floor = sp.get("cfloor") ?? "";

  const split = Boolean(dongList?.length);
  const dongs = split ? dongList! : [...new Set(units.map((u) => u.dong))];
  const curDong = split ? (loadedDong ?? "") : dongs.includes(dong) ? dong : (dongs[0] ?? "");
  const inDong = units.filter((u) => u.dong === curDong);
  const key = (u: Unit) => (withFloor ? `${u.floor}|${u.ho}` : u.ho);
  const curKey = sp.has(`${prefix}ho`) ? (withFloor ? `${floor}|${ho}` : ho) : "";

  const go = (next: { dong: string; unitKey?: string }) => {
    const p = new URLSearchParams(sp);
    p.set(`${prefix}dong`, next.dong);
    p.delete(`${prefix}ho`);
    p.delete("cfloor");
    if (next.unitKey !== undefined) {
      if (withFloor) {
        const [f, h] = next.unitKey.split("|");
        p.set("cfloor", f);
        p.set("cho", h);
      } else p.set("ho", next.unitKey);
    }
    router.push(`${pathname}?${p}`, { scroll: false });
  };

  const cls = "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900";
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <span className="text-sm text-gray-600">{label}</span>
      {(dongs.length > 1 || dongs[0] !== "") && (
        <select aria-label="동" value={curDong} onChange={(e) => go({ dong: e.target.value })} className={cls}>
          {dongs.map((d) => (
            <option key={d} value={d}>
              {d ? `${d}동` : "동 없음"}
            </option>
          ))}
        </select>
      )}
      <select aria-label="호" value={curKey} onChange={(e) => e.target.value && go({ dong: curDong, unitKey: e.target.value })} className={cls}>
        <option value="">호 선택</option>
        {inDong.map((u) => (
          <option key={key(u)} value={key(u)}>
            {withFloor && u.floor ? `${u.floor}층 ` : ""}
            {u.ho}호{u.area !== null ? ` (${u.area}㎡)` : ""}
          </option>
        ))}
      </select>
    </div>
  );
}
