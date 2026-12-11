import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, supabaseReady } from "@/lib/supabase/config";
import type { CommercialPrice, Fetched } from "./types";

/**
 * 국세청 상업용건물·오피스텔 기준시가. API가 없어 공공데이터포털 파일(국세청_상업용건물 오피스텔 기준시가, XLSX)을
 * scripts/import-nts-commercial.mjs 로 Supabase 표 realty_commercial_prices 에 넣어 두고 읽는다.
 */
export async function getCommercialPrices(
  pnu: string,
  opt: { dong?: string; floor?: string; ho?: string; latestOnly?: boolean } = {},
): Promise<Fetched<CommercialPrice[]>> {
  if (!supabaseReady) return { data: [], source: "demo", message: "DB 연결 전이라 상업용 기준시가를 불러오지 못했습니다." };
  try {
    const sb = createSupabase(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    // 건물(필지·연도·상가건물번호) 한 줄에 호 목록(units)이 묶여 있다 (migration 0005)
    const { data, error } = await sb
      .from("realty_commercial_prices")
      .select("year, notice_date, building_no, name, units")
      .eq("pnu", pnu)
      .order("year", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    // 호 고르기용: 가장 최근 고시연도 한 해치만
    const top = rows.length ? (rows[0].year as number) : 0;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    const s = (v: unknown) => (typeof v === "string" ? v : "");
    const list: CommercialPrice[] = [];
    for (const r of rows) {
      if (opt.latestOnly && r.year !== top) continue;
      const units = Array.isArray(r.units) ? (r.units as unknown[]) : [];
      for (const u of units) {
        if (!Array.isArray(u)) continue;
        const [dong, floor, ho] = [s(u[0]), s(u[1]), s(u[2])];
        if (opt.dong !== undefined && opt.dong !== dong) continue;
        if (opt.floor !== undefined && opt.floor !== floor) continue;
        if (opt.ho !== undefined && opt.ho !== ho) continue;
        list.push({
          year: r.year as number,
          noticeDate: (r.notice_date as string | null) ?? "",
          building: s(r.name) || s(r.building_no),
          dong,
          floor,
          ho,
          pricePerM2: n(u[3]),
          privateArea: n(u[4]),
          sharedArea: n(u[5]),
        });
      }
    }
    list.sort((a, b) => b.year - a.year || a.dong.localeCompare(b.dong, "ko", { numeric: true }) || a.ho.localeCompare(b.ho, "ko", { numeric: true }));
    return { data: list, source: "live" };
  } catch (e) {
    // 표를 아직 만들지 않았으면(마이그레이션 0005 전) 값 없음으로 본다
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}
