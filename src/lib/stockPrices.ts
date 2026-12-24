import "server-only";
import { addDays, isIsoDate } from "./calc/fx";
import { DATA_FROM, SETTLE_DAYS, fullWindow, isStockCode, parseApi, searchHits, toHits, toPriceRows, type PriceResponse, type PriceRow, type SearchResponse, type StockErrorCode, type StockHit } from "./calc/listedStock";
import { later, readStored, writeStored } from "./lawStore";
import { todayKst } from "./realty/regions";

// 금융위원회 주식시세정보(공공데이터포털 15094808) → 종목별 일별 종가와 날짜별 종목 목록.
// 2020-01-02부터, 기준일 다음 영업일 13시 이후 갱신, 개발계정 하루 10,000회. 지난 구간은 저장소(lawStore)에 두고 다시 부르지 않는다.
// endBasDt 는 "미만"이라 하루를 더해 보낸다.

const KEY = (process.env.DATA_GO_KR_API_KEY ?? "").trim();
const URL_BASE = "https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V3/getStockPriceInfo_V3";
/** 증시가 열린 날을 세는 기준 종목(삼성전자). 이 자료가 있는 날 = 증시가 열린 날 */
const REFERENCE = "005930";
/** 기준일이 연휴면 거슬러 가야 하므로 앞으로 더 받는다(2025년 추석 연휴 10일) */
const LEAD = 15;
const MAX_SEARCH_BACK = 14;

class StockError extends Error {
  constructor(
    readonly code: StockErrorCode,
    message: string,
  ) {
    super(message);
  }
}
const compact = (iso: string) => iso.replaceAll("-", "");

async function callApi(params: Record<string, string>): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  if (!KEY) throw new StockError("unavailable", "종가 조회가 아직 설정되지 않았어요.");
  let status = 0;
  let body = "";
  try {
    const res = await fetch(`${URL_BASE}?${new URLSearchParams({ serviceKey: KEY, resultType: "json", pageNo: "1", ...params })}`, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
    status = res.status;
    body = await res.text();
  } catch (e) {
    // 주소에 인증키가 있어 오류 종류만 적는다
    console.error("[stock] fetch failed:", e instanceof Error ? e.name : "unknown");
    throw new StockError("unavailable", "종가 조회가 지금 안 돼요. 잠시 뒤 다시 조회해 주세요.");
  }
  let parsed: ReturnType<typeof parseApi> = null;
  try {
    parsed = parseApi(JSON.parse(body));
  } catch {}
  if (status === 200 && parsed) return parsed;
  // 한도 초과는 22번(LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR) 또는 429
  const quota = status === 429 || /LIMITED_NUMBER|"?resultCode"?\s*[:>]\s*"?22/.test(body);
  console.error("[stock] api error:", status, /(?:resultCode|returnReasonCode)"?\s*[:>]\s*"?(\w+)/.exec(body)?.[1] ?? "");
  if (quota) throw new StockError("quota", "오늘 종가 조회 한도가 찼어요. 내일 다시 조회해 주세요.");
  throw new StockError("unavailable", "종가 조회가 지금 안 돼요. 잠시 뒤 다시 조회해 주세요.");
}

/** 한 쪽에 주는 줄 수에 상한이 있을 수 있어 전체 건수가 찰 때까지 다음 쪽을 받는다 */
async function callAll(params: Record<string, string>, size: number): Promise<Record<string, unknown>[]> {
  const first = await callApi({ ...params, numOfRows: String(size) });
  const rows = [...first.rows];
  for (let page = 2; rows.length < first.total && page <= 10; page++) {
    const next = await callApi({ ...params, numOfRows: String(size), pageNo: String(page) });
    if (!next.rows.length) break;
    rows.push(...next.rows);
  }
  if (rows.length < first.total) {
    console.error("[stock] incomplete:", rows.length, first.total);
    throw new StockError("unavailable", "종가 자료를 다 받지 못했어요. 잠시 뒤 다시 조회해 주세요.");
  }
  return rows;
}

const memory = new Map<string, unknown>();
const inflight = new Map<string, Promise<unknown>>();
/** 메모리 → 저장소 → API. keep 이 거짓이면 저장하지 않는다. 같은 요청이 겹치면 한 번만 부른다 */
async function cached<T>(key: string, load: () => Promise<{ value: T; keep: boolean }>): Promise<T> {
  if (memory.has(key)) return memory.get(key) as T;
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const job = (async () => {
    const saved = await readStored<T>(key);
    if (saved) {
      remember(key, saved.value);
      return saved.value;
    }
    const { value, keep } = await load();
    if (keep) {
      remember(key, value);
      later(() => writeStored(key, value));
    }
    return value;
  })().finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}
function remember(key: string, value: unknown) {
  if (memory.size > 300) memory.delete(memory.keys().next().value!);
  memory.set(key, value);
}

interface Series {
  name: string;
  market: string;
  rows: PriceRow[];
}
/** 한 종목의 from~to 종가. 종가가 다 들어온 구간만 저장한다 */
function seriesOf(code: string, from: string, to: string): Promise<Series> {
  return cached<Series>(`stock/${code}/${from}_${to}`, async () => {
    const rows = await callAll({ likeSrtnCd: code, beginBasDt: compact(from), endBasDt: compact(addDays(to, 1)) }, 300);
    const prices = toPriceRows(rows);
    if (!prices) {
      console.error("[stock] unreadable rows:", code, rows.length);
      throw new StockError("unavailable", "받은 종가 자료를 읽지 못했어요. 확인이 필요해요.");
    }
    const latest = toHits([...rows].sort((a, b) => (String(a.basDt) < String(b.basDt) ? 1 : -1)))[0];
    return { value: { name: latest?.name ?? "", market: latest?.market ?? "", rows: prices }, keep: prices.length > 0 && to < addDays(todayKst(), -SETTLE_DAYS) };
  });
}

const fail = (code: StockErrorCode, message: string) => ({ ok: false as const, code, message });
const failOf = (e: unknown, where: string) => {
  if (e instanceof StockError) return fail(e.code, e.message);
  console.error(`[stock] ${where} failed:`, e instanceof Error ? e.name : "unknown");
  return fail("unavailable", "종가 조회 중 오류가 났어요. 잠시 뒤 다시 조회해 주세요.");
};

/** 평가기준일 앞뒤 2개월을 덮는 종가와 증시가 열린 날 */
export async function lookupPrices(code: string, date: string): Promise<PriceResponse> {
  if (!isStockCode(code) || !isIsoDate(date)) return fail("input", "종목과 평가기준일을 확인해 주세요.");
  const today = todayKst();
  if (date > today) return fail("future", "아직 오지 않은 날짜예요. 평가기준일을 확인해 주세요.");
  if (date < DATA_FROM) return fail("early", "2020년 1월 2일 이후 종가만 조회돼요. 그 전 평가기준일은 계산할 수 없어요.");
  const w = fullWindow(date);
  const lead = addDays(w.from, -LEAD);
  const from = lead < DATA_FROM ? DATA_FROM : lead;
  const to = w.to > today ? today : w.to;
  try {
    const [own, ref] = await Promise.all([seriesOf(code, from, to), seriesOf(REFERENCE, from, to)]);
    if (!own.rows.length) return fail("none", "이 기간에 이 종목의 종가가 없어요. 상장일과 평가기준일을 확인해 주세요.");
    return { ok: true, series: { code, name: own.name, market: own.market, rows: own.rows, days: ref.rows.map((r) => r[0]), asOf: today } };
  } catch (e) {
    return failOf(e, "prices");
  }
}

/** 그날 상장돼 있던 모든 종목. 하루치를 한 번에 받아 두고 이름은 서버에서 찾는다(글자마다 API를 부르지 않는다) */
function listOf(date: string): Promise<StockHit[]> {
  return cached<StockHit[]>(`stock-list/${date}`, async () => {
    const hits = toHits(await callAll({ basDt: compact(date) }, 1000));
    return { value: hits, keep: hits.length > 0 };
  });
}

/** 종목 찾기. 평가기준일이 있으면 그때 상장돼 있던 종목에서 찾는다(지금은 상장폐지된 종목도 나온다) */
export async function searchStocks(q: string, date: string): Promise<SearchResponse> {
  const query = q.trim().slice(0, 40);
  if (!query || (date && !isIsoDate(date))) return fail("input", "종목 이름이나 코드를 넣어 주세요.");
  const today = todayKst();
  let day = !date || date > today ? today : date < DATA_FROM ? DATA_FROM : date;
  try {
    // 증시가 열린 마지막 날을 먼저 찾아 목록을 한 번만 받는다
    const from = addDays(day, -MAX_SEARCH_BACK);
    const ref = await seriesOf(REFERENCE, from < DATA_FROM ? DATA_FROM : from, day);
    day = ref.rows.at(-1)?.[0] ?? "";
    if (!day) return fail("none", "이 날짜의 종목 목록이 없어요.");
    return { ok: true, date: day, hits: searchHits(await listOf(day), query) };
  } catch (e) {
    return failOf(e, "search");
  }
}
