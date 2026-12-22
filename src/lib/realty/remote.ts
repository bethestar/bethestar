import type { AttachedLot, BuildingInfo, BuildingRecap, CommercialPrice, Fetched, FloorInfo } from "./types";

/**
 * 서버를 거쳐야 하는 자료(공공데이터포털 건축물대장, DB의 상업용 기준시가)를 브라우저에서 받아 온다.
 * 같은 요청은 화면을 떠날 때까지 한 번만 한다. 다만 조회 실패가 섞인 응답은 기억하지 않아, 다시 검색하면 새로 받는다.
 */
const cache = new Map<string, Promise<unknown>>();

/** 응답(또는 그 안의 칸)에 source "error" 가 있는가 */
function hasError(v: unknown): boolean {
  if (!v || typeof v !== "object") return false;
  if ((v as { source?: unknown }).source === "error") return true;
  return Object.values(v as Record<string, unknown>).some((x) => !!x && typeof x === "object" && (x as { source?: unknown }).source === "error");
}

/** 기억해 둔 응답을 모두 지운다(주소 검색창의 조회 단추). */
export function clearRemoteCache() {
  cache.clear();
}

function get<T>(url: string): Promise<T> {
  let hit = cache.get(url) as Promise<T> | undefined;
  if (!hit) {
    hit = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`조회 오류 ${r.status}`);
      return r.json() as Promise<T>;
    });
    cache.set(url, hit);
    const mine = hit;
    hit.then(
      (v) => {
        if (hasError(v) && cache.get(url) === mine) cache.delete(url);
      },
      () => cache.delete(url),
    );
  }
  return hit;
}

/** 조회 실패가 섞인 응답이면 이만큼 기다렸다 한 번 더 받는다(공공데이터포털은 처음 묻는 필지에서 시간 초과가 잦고, 잠시 뒤엔 빨리 준다). */
const AUTO_RETRY_MS = 3000;

/** 한 번 받고, 실패한 칸이 있으면 AUTO_RETRY_MS 뒤 한 번 더 받아 실패한 칸만 새 값으로 바꾼다. */
async function getWithRetry<T extends object>(url: string): Promise<T> {
  let first: T;
  try {
    first = await get<T>(url);
  } catch {
    // 우리 서버 응답 자체가 실패(504 등)면 기다렸다 한 번 더, 그래도 실패면 그 오류를 그대로 알린다
    await new Promise((r) => setTimeout(r, AUTO_RETRY_MS));
    return get<T>(url);
  }
  if (!hasError(first)) return first;
  await new Promise((r) => setTimeout(r, AUTO_RETRY_MS));
  let second: T;
  try {
    second = await get<T>(url);
  } catch {
    return first;
  }
  if ((first as { source?: unknown }).source !== undefined) return hasError(second) ? first : second;
  const out: Record<string, unknown> = { ...(first as Record<string, unknown>) };
  for (const [k, v] of Object.entries(first as Record<string, unknown>)) {
    const nv = (second as Record<string, unknown>)[k];
    if (v && typeof v === "object" && (v as { source?: unknown }).source === "error" && nv !== undefined) out[k] = nv;
  }
  return out as T;
}

export async function getBuildingData(
  pnu: string,
  ldName: string,
  opt: { floors?: boolean } = {},
): Promise<{ lots: Fetched<AttachedLot[]>; buildings: Fetched<BuildingInfo[]>; recap?: Fetched<BuildingRecap | null>; floors?: Fetched<FloorInfo[]> }> {
  try {
    return await getWithRetry(`/api/realty/building?${new URLSearchParams({ pnu, ld: ldName, ...(opt.floors ? { floors: "1" } : {}) })}`);
  } catch (e) {
    const message = e instanceof Error ? e.message : "조회 실패";
    return { lots: { data: [], source: "error", message }, buildings: { data: [], source: "error", message } };
  }
}

/** 층별개요만 (건물 정보 표의 층별 펼치기) */
export async function getFloorsData(pnu: string): Promise<Fetched<FloorInfo[]>> {
  try {
    return (await getWithRetry<{ floors: Fetched<FloorInfo[]> }>(`/api/realty/building?${new URLSearchParams({ pnu, only: "floors" })}`)).floors;
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}

export async function getCommercialPrices(pnu: string, opt: { dong?: string; floor?: string; ho?: string; latestOnly?: boolean } = {}): Promise<Fetched<CommercialPrice[]>> {
  const sp = new URLSearchParams({ pnu });
  if (opt.latestOnly) sp.set("latest", "1");
  else for (const k of ["dong", "floor", "ho"] as const) if (opt[k] !== undefined) sp.set(k, opt[k]!);
  try {
    return await get(`/api/realty/commercial?${sp}`);
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}

/** 아파트 매매 실거래가(최근 12개월, 서버 /api/realty/trades). 금액은 원. */
export interface AptTradeRow {
  date: string;
  complex: string;
  dong: string;
  floor: string;
  area: number | null;
  amount: number | null;
  /** 아파트·연립·다세대 */
  type?: string;
}

export interface AptRentRow {
  date: string;
  complex: string;
  floor: string;
  area: number | null;
  deposit: number | null;
  monthly: number | null;
  contract: string;
  term: string;
  renewRight: boolean;
}

/** ld: 법정동 이름(연립다세대·전월세를 고르는 데 쓴다) */
export async function getAptTrades(pnu: string, name = "", range?: { from: string; to: string }, ld = ""): Promise<Fetched<AptTradeRow[]>> {
  try {
    return await get(`/api/realty/trades?${new URLSearchParams({ pnu, ...(name ? { name } : {}), ...(ld ? { ld } : {}), ...(range ?? {}) })}`);
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}

export async function getAptRents(pnu: string, name = "", ld = ""): Promise<Fetched<AptRentRow[]>> {
  try {
    return await get(`/api/realty/trades?${new URLSearchParams({ pnu, kind: "rent", ...(name ? { name } : {}), ...(ld ? { ld } : {}) })}`);
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}
