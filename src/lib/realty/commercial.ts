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
    let query = sb
      .from("realty_commercial_prices")
      .select("year, notice_date, building_no, block, dong, floor, ho, price_per_m2, private_area, shared_area")
      .eq("pnu", pnu);
    if (opt.dong !== undefined) query = query.eq("dong", opt.dong);
    if (opt.floor !== undefined) query = query.eq("floor", opt.floor);
    if (opt.ho !== undefined) query = query.eq("ho", opt.ho);
    if (opt.latestOnly) {
      // 호 고르기용: 가장 최근 고시연도 한 해치만
      const { data: top } = await sb.from("realty_commercial_prices").select("year").eq("pnu", pnu).order("year", { ascending: false }).limit(1);
      if (!top?.length) return { data: [], source: "live" };
      query = query.eq("year", top[0].year as number);
    }
    const { data, error } = await query.order("year", { ascending: false }).limit(5000);
    if (error) throw new Error(error.message);
    const list: CommercialPrice[] = (data ?? []).map((r) => ({
      year: r.year as number,
      noticeDate: (r.notice_date as string | null) ?? "",
      building: [r.block, r.building_no].filter(Boolean).join(" "),
      dong: (r.dong as string) ?? "",
      floor: (r.floor as string) ?? "",
      ho: (r.ho as string) ?? "",
      pricePerM2: r.price_per_m2 === null ? null : Number(r.price_per_m2),
      privateArea: r.private_area === null ? null : Number(r.private_area),
      sharedArea: r.shared_area === null ? null : Number(r.shared_area),
    }));
    list.sort((a, b) => b.year - a.year || a.dong.localeCompare(b.dong, "ko", { numeric: true }) || a.ho.localeCompare(b.ho, "ko", { numeric: true }));
    return { data: list, source: "live" };
  } catch (e) {
    // 표를 아직 만들지 않았으면(마이그레이션 0005 전) 값 없음으로 본다
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}
