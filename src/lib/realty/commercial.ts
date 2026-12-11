import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, supabaseReady } from "@/lib/supabase/config";
import { gunzipSync } from "node:zlib";
import type { CommercialPrice, Fetched } from "./types";
import { latestUnits, unitHistory, type CommercialLot } from "./commercialLot";

/**
 * 국세청 상업용건물·오피스텔 기준시가(2005년~). API가 없어 공공데이터포털 파일(국세청_상업용건물 오피스텔 기준시가)을
 * scripts/import-nts-commercial.mjs 로 Supabase 표 realty_commercial_lots 에 넣어 두고 읽는다.
 * 필지마다 한 줄에 전 연도 호별 가격이 gzip 으로 묶여 있다(migration 0006).
 */
export async function getCommercialPrices(
  pnu: string,
  opt: { dong?: string; floor?: string; ho?: string; latestOnly?: boolean } = {},
): Promise<Fetched<CommercialPrice[]>> {
  if (!supabaseReady) return { data: [], source: "demo", message: "DB 연결 전이라 상업용 기준시가를 불러오지 못했습니다." };
  try {
    const sb = createSupabase(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    const { data, error } = await sb.from("realty_commercial_lots").select("data").eq("pnu", pnu).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data?.data) return { data: [], source: "live" };
    const lot = decodeLot(data.data as string);
    const list = opt.latestOnly ? latestUnits(lot) : unitHistory(lot, opt.dong ?? "", opt.floor ?? "", opt.ho ?? "");
    list.sort((a, b) => b.year - a.year || a.dong.localeCompare(b.dong, "ko", { numeric: true }) || a.ho.localeCompare(b.ho, "ko", { numeric: true }));
    return { data: list, source: "live" };
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}

/** bytea 는 "\\x16진수" 문자열로 온다 → gzip 풀기 → JSON */
function decodeLot(hex: string): CommercialLot {
  const buf = Buffer.from(hex.startsWith("\\x") ? hex.slice(2) : hex, "hex");
  return JSON.parse(gunzipSync(buf).toString("utf8")) as CommercialLot;
}
