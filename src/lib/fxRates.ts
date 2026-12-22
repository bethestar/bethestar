import "server-only";
import { ECOS_FROM, addDays, isIsoDate, isWeekend, parseEcos, parseEximRows, type FxErrorCode, type FxRates, type FxResponse } from "./calc/fx";
import { later, readStored, writeStored } from "./lawStore";
import { todayKst } from "./realty/regions";
import { HOLIDAY_YEARS, holidayName } from "@/data/tax-tables/holidays";

// 수출입은행 환율 API → 날짜별 서울외국환중개 매매기준율.
// 한 번 부르면 그날의 모든 통화가 온다. 하루 1,000회 한도라 지난 날짜는 저장소(lawStore)에 두고 다시 부르지 않는다.
// 명세: 영업일 11시 전후 갱신, 비영업일과 11시 전은 null, RESULT 1 성공·2 코드 오류·3 인증 오류·4 한도 마감.

const KEY = (process.env.KOREAEXIM_API_KEY ?? "").replace(/\s+/g, "");
const URL_BASE = "https://oapi.koreaexim.go.kr/site/program/financial/exchangeJSON";
/** 이보다 앞 날짜는 부르지 않는다(한도 보호) */
const MIN_DATE = "2000-01-01";
/** 연휴가 길어도 이만큼 거슬러 가면 고시일이 나온다(2025년 추석 연휴 10일) */
const MAX_BACK = 14;
const DAY = 86_400_000;

class FxError extends Error {
  constructor(
    readonly code: FxErrorCode,
    message: string,
  ) {
    super(message);
  }
}

type Saved = { rates: FxRates | null };
const memory = new Map<string, FxRates>();
const inflight = new Map<string, Promise<FxRates | null>>();

async function callApi(date: string): Promise<FxRates | null> {
  if (!KEY) throw new FxError("unavailable", "환율 조회가 아직 설정되지 않았어요. 환율을 직접 넣어 계산할 수 있어요.");
  let json: unknown;
  try {
    const res = await fetch(`${URL_BASE}?${new URLSearchParams({ authkey: KEY, searchdate: date.replaceAll("-", ""), data: "AP01" })}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = (await res.text()).trim();
    json = text ? JSON.parse(text) : null;
  } catch (e) {
    // 주소에 인증키가 있어 오류 원문은 남기지 않고 종류만 적는다
    const cause = e instanceof Error ? ((e.cause as { code?: string } | undefined)?.code ?? (e.message.startsWith("HTTP ") ? e.message : e.name)) : "unknown";
    console.error("[fx] fetch failed:", date, cause);
    throw new FxError("unavailable", "수출입은행 환율 조회가 지금 안 돼요. 잠시 뒤 다시 하거나 환율을 직접 넣어 주세요.");
  }
  const first = (Array.isArray(json) ? json[0] : json) as Record<string, unknown> | null | undefined;
  const result = Number(first?.result ?? first?.RESULT ?? 1);
  if (result === 4) throw new FxError("quota", "오늘 환율 조회 한도가 찼어요. 이미 조회된 날짜만 나와요. 환율을 직접 넣거나 내일 다시 해 주세요.");
  if (result !== 1) {
    console.error("[fx] api result:", date, result);
    throw new FxError("key", "환율 조회에 문제가 생겨 확인이 필요해요. 환율을 직접 넣어 계산할 수 있어요.");
  }
  const rates = parseEximRows(json);
  // 자료는 왔는데 서울외국환중개 값이 없으면 비영업일로 오해하지 않게 오류로 둔다(수출입은행 자체 기준율로 대신하지 않는다)
  if (!rates && Array.isArray(json) && json.length > 0) {
    console.error("[fx] no KFTC rate:", date, json.length);
    throw new FxError("unavailable", "이 날짜는 서울외국환중개 매매기준율 자료가 없어요. 환율을 직접 넣어 주세요.");
  }
  return rates;
}

/** 그날의 환율. 고시가 없는 날은 null */
async function ratesOf(date: string, today: string): Promise<FxRates | null> {
  const hit = memory.get(date);
  if (hit) return hit;
  const running = inflight.get(date);
  if (running) return running;
  const job = (async () => {
    const saved = await readStored<Saved>(`fx/${date}`);
    if (saved?.value.rates) {
      memory.set(date, saved.value.rates);
      return saved.value.rates;
    }
    // "고시 없음"은 일시 오류로 빈 답이 온 것일 수 있어 최근 날짜는 하루, 오래된 날짜는 30일 뒤 다시 확인한다
    if (saved) {
      const recent = date > addDays(today, -30);
      if (Date.now() - saved.savedAt < (recent ? DAY : 30 * DAY)) return null;
    }
    const rates = await callApi(date);
    if (rates) memory.set(date, rates);
    if (rates || date < today) later(() => writeStored<Saved>(`fx/${date}`, { rates }));
    return rates;
  })().finally(() => inflight.delete(date));
  inflight.set(date, job);
  return job;
}

// 수출입은행 API에 없는 통화(대만 달러·필리핀 페소·베트남 동·인도 루피)는 한국은행 ECOS에서 받는다.
// 이용 조건: 출처를 ECOS로 적는다. 작성기관이 서울외국환중개라 유료·광고 등 상업적으로 쓰려면 그 기관의 승인이 필요하다(ECOS 통계정보이용지침).
const ECOS_KEY = (process.env.ECOS_API_KEY ?? "").replace(/\s+/g, "");
const bokMemory = new Map<string, FxRates>();

/** 그날의 ECOS 환율. 보조 자료라 실패해도 오류를 내지 않고 null 을 준다(그 통화만 직접 입력). */
async function bokRatesOf(date: string): Promise<FxRates | null> {
  if (!ECOS_KEY || date < ECOS_FROM) return null;
  const hit = bokMemory.get(date);
  if (hit) return hit;
  try {
    const saved = await readStored<{ rates: FxRates }>(`fx-bok/${date}`);
    let rates = saved?.value.rates ?? null;
    if (!rates) {
      const d = date.replaceAll("-", "");
      const res = await fetch(`https://ecos.bok.or.kr/api/StatisticSearch/${ECOS_KEY}/json/kr/1/100/731Y001/D/${d}/${d}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const json: unknown = res.ok ? await res.json() : null;
      const parsed = parseEcos(json, date);
      if (parsed === undefined) console.error("[fx] ecos:", date, res.status, (json as { RESULT?: { CODE?: string } } | null)?.RESULT?.CODE ?? "");
      rates = parsed ?? null;
      if (rates) {
        const value = { rates };
        later(() => writeStored(`fx-bok/${date}`, value));
      }
    }
    if (rates) bokMemory.set(date, rates);
    return rates;
  } catch (e) {
    // 주소에 인증키가 있어 오류 종류만 적는다
    console.error("[fx] ecos failed:", date, e instanceof Error ? e.name : "unknown");
    return null;
  }
}

/** 쉬는 날로 알려진 날인가. 공휴일 표가 없는 해는 판단하지 않는다(null) */
const knownClosed = (d: string): boolean | null => (isWeekend(d) ? true : HOLIDAY_YEARS.includes(Number(d.slice(0, 4))) ? Boolean(holidayName(d)) : null);

/** 기준일 환율. 고시가 없는 날이면 직전 고시일로 거슬러 간다. */
export async function lookupFx(date: string): Promise<FxResponse> {
  const fail = (code: FxErrorCode, message: string): FxResponse => ({ ok: false, date, code, message });
  if (!isIsoDate(date)) return fail("date", "날짜를 확인해 주세요.");
  const today = todayKst();
  if (date > today) return fail("future", "아직 오지 않은 날짜라 환율이 없어요.");
  if (date < MIN_DATE) return fail("none", "2000년 이전 환율은 조회하지 않아요. 환율을 직접 넣어 주세요.");
  try {
    let gap = false;
    for (let i = 0, cur = date; i <= MAX_BACK; i++, cur = addDays(cur, -1)) {
      if (isWeekend(cur)) continue;
      const closed = knownClosed(cur);
      const [rates, bok] = await Promise.all([ratesOf(cur, today), closed ? null : bokRatesOf(cur)]);
      if (rates) return { ok: true, date, applied: cur, rates: { ...bok, ...rates }, ...(gap ? { gap } : {}), ...(!bok && cur >= ECOS_FROM ? { partial: true } : {}) };
      if (cur === today && !closed) return fail("pending", "오늘 환율은 아직 고시 전이에요. 영업일 오전 11시쯤 나와요.");
      if (closed === false) gap = true;
    }
    return fail("none", "이 날짜의 환율 자료가 없어요. 환율을 직접 넣어 주세요.");
  } catch (e) {
    if (e instanceof FxError) return fail(e.code, e.message);
    console.error("[fx] lookup failed:", date, e instanceof Error ? e.name : "unknown");
    return fail("unavailable", "환율 조회 중 오류가 났어요. 환율을 직접 넣어 계산할 수 있어요.");
  }
}
