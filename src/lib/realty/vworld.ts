import type { AddressCandidate, AptPrice, Fetched, HousePrice, LandLedger, LandYear } from "./types";
import { isPnu, lotLabel, readLotQuery } from "./pnu";
import * as demo from "./demo";

/**
 * 브이월드(국토교통부 디지털트윈국토) 오픈API.
 * - 검색 API 2.0: https://api.vworld.kr/req/search (type=ADDRESS, category=PARCEL|ROAD)
 * - 국가중점데이터 속성조회: https://api.vworld.kr/ned/data/{오퍼레이션}
 *   getIndvdLandPriceAttr(개별공시지가), getApartHousingPriceAttr(공동주택가격),
 *   getIndvdHousingPriceAttr(개별주택가격), ladfrlList(토지임야목록)
 * 요청변수·응답 항목은 브이월드 API 레퍼런스(2026-12-11 확인)를 따른다.
 * 인증키는 발급 때 등록한 도메인과 맞아야 한다(오류코드 INCORRECT_KEY). 키가 없으면 예시 자료(demo)를 쓴다.
 *
 * 이 파일은 이용자 브라우저에서 돈다. 브이월드는 Vercel 서버에서 오는 접속을 끊기 때문에(2026-12-11 실측:
 * https 502, http 연결 끊김) 서버를 거치지 않고 브라우저가 JSONP(callback)로 직접 부른다.
 * 그래서 인증키는 NEXT_PUBLIC_VWORLD_KEY 로 페이지 코드에 들어간다(브이월드 키는 도메인 등록형).
 */

const KEY = (process.env.NEXT_PUBLIC_VWORLD_KEY ?? "").trim();
const DOMAIN = "https://www.semuin.co.kr";

export const vworldConfigured = Boolean(KEY);

type Row = Record<string, unknown>;

/** 같은 주소는 화면을 떠날 때까지 한 번만 부른다 (통합검색이 같은 자료를 여러 번 찾는다). */
const cache = new Map<string, Promise<unknown>>();
let seq = 0;

/** JSONP: script 태그로 부르고, 브이월드가 callback(자료) 꼴로 돌려준 값을 받는다. */
function jsonp(url: string): Promise<unknown> {
  if (typeof window === "undefined") return Promise.reject(new Error("브이월드 조회는 브라우저에서만 됩니다."));
  return new Promise((resolve, reject) => {
    const name = `__semuinVw${Date.now().toString(36)}${seq++}`;
    const w = window as unknown as Record<string, unknown>;
    const el = document.createElement("script");
    const done = () => {
      clearTimeout(timer);
      delete w[name];
      el.remove();
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error("브이월드 응답이 늦습니다. 잠시 뒤 다시 시도해 주세요."));
    }, 15000);
    w[name] = (data: unknown) => {
      done();
      resolve(data);
    };
    el.onerror = () => {
      done();
      reject(new Error("브이월드에 연결하지 못했습니다."));
    };
    // 스크립트는 받았는데 callback 이 불리지 않았다: 오류 응답은 callback 으로 감싸지 않고 온다(인증키·도메인 문제 등).
    el.onload = () => {
      if (w[name]) {
        done();
        reject(new Error("브이월드 응답을 읽지 못했습니다(인증키 또는 등록 도메인을 확인해 주세요)."));
      }
    };
    el.src = `${url}&callback=${name}`;
    document.head.appendChild(el);
  });
}

function getJson(url: string): Promise<unknown> {
  let hit = cache.get(url);
  if (!hit) {
    hit = jsonp(url);
    cache.set(url, hit);
    hit.catch(() => cache.delete(url)); // 실패한 것은 다시 부를 수 있게
  }
  return hit;
}

/** 응답 JSON 안에서 첫 번째 '객체 배열'을 찾는다 (오퍼레이션마다 감싸는 이름이 달라서). */
function findRows(json: unknown): Row[] {
  const stack: unknown[] = [json];
  while (stack.length) {
    const v = stack.shift();
    if (Array.isArray(v)) {
      if (v.length && typeof v[0] === "object" && v[0] !== null) return v as Row[];
      continue;
    }
    if (v && typeof v === "object") {
      const o = v as Row;
      // 오류 응답: {"response":{"status":"ERROR","error":{"code":..,"text":..}}} 등
      const err = (o.error ?? (o.response as Row | undefined)?.error) as Row | undefined;
      if (err && (err.text || err.code)) throw new Error(String(err.text ?? err.code));
      // 국가중점데이터 오류: {"indvdLandPrices":{"resultCode":"INVALID_KEY","resultMsg":"…"}}
      if (typeof o.resultCode === "string" && o.resultCode !== "" && typeof o.resultMsg === "string" && o.resultMsg !== "") throw new Error(o.resultMsg);
      stack.push(...Object.values(o));
    }
  }
  return [];
}

function str(v: unknown): string {
  return v === undefined || v === null ? "" : String(v).trim();
}
function num(v: unknown): number | null {
  const s = str(v).replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function date(v: unknown): string {
  const s = str(v).replace(/[^\d]/g, "");
  return s.length >= 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : str(v);
}

/** 한 번에 1000건까지 준다. 1000건이 꽉 차면 다음 쪽도 받는다(최대 10쪽 = 1만 건, 큰 단지 대비). */
async function ned(op: string, params: Record<string, string>): Promise<Row[]> {
  const all: Row[] = [];
  for (let page = 1; page <= 10; page++) {
    const sp = new URLSearchParams({ key: KEY, domain: DOMAIN, format: "json", numOfRows: "1000", pageNo: String(page), ...params });
    const rows = findRows(await getJson(`https://api.vworld.kr/ned/data/${op}?${sp}`));
    all.push(...rows);
    if (rows.length < 1000) break;
  }
  return all;
}

/** 원자료에 똑같은 줄이 여러 번 들어 있는 경우가 있다(실측: 공동주택가격). 내용이 완전히 같은 줄은 한 번만 남긴다. */
function uniq<T extends object>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((r) => {
    const k = JSON.stringify(r);
    return seen.has(k) ? false : (seen.add(k), true);
  });
}

function fail<T>(data: T, e: unknown): Fetched<T> {
  return { data, source: "error", message: e instanceof Error ? e.message : "조회 실패" };
}

/* ───────── 주소 검색 ───────── */

const norm = (s: string) => s.replace(/\s+/g, "");

/** 검색어로 필지 후보를 찾는다. 입력한 지번과 정확히 같은 필지를 맨 위로 올린다. */
export async function searchAddress(q: string): Promise<Fetched<AddressCandidate[]>> {
  const query = q.trim();
  if (query.length < 2) return { data: [], source: vworldConfigured ? "live" : "demo" };
  if (!vworldConfigured) return { data: rank(query, demo.candidates(query)), source: "demo" };
  try {
    const road = /(로|길)\s*\d/.test(query);
    const items = await search(query, road ? "ROAD" : "PARCEL", 10);
    let out: AddressCandidate[];
    if (!road) {
      out = items
        .filter((it) => isPnu(str(it.id)))
        .map((it) => ({
          pnu: str(it.id),
          jibun: str((it.address as Row)?.parcel) || str(it.title),
          road: str((it.address as Row)?.road),
          building: str((it.address as Row)?.bldnm),
          exact: false,
        }));
    } else {
      // 도로명 결과에는 PNU가 없어서, 함께 오는 지번 주소로 한 번 더 찾는다 (앞 5건만).
      out = [];
      for (const it of items.slice(0, 5)) {
        const parcel = str((it.address as Row)?.parcel);
        if (!parcel) continue;
        const hit = (await search(parcel, "PARCEL", 1))[0];
        if (hit && isPnu(str(hit.id)))
          out.push({ pnu: str(hit.id), jibun: str((hit.address as Row)?.parcel) || parcel, road: str((it.address as Row)?.road), building: str((it.address as Row)?.bldnm), exact: false });
      }
    }
    return { data: rank(query, dedupe(out)), source: "live" };
  } catch (e) {
    return fail([], e);
  }
}

async function search(query: string, category: "PARCEL" | "ROAD", size: number): Promise<Row[]> {
  const sp = new URLSearchParams({
    service: "search", request: "search", version: "2.0", type: "ADDRESS", category,
    query, size: String(size), page: "1", format: "json", key: KEY, domain: DOMAIN,
  });
  const json = (await getJson(`https://api.vworld.kr/req/search?${sp}`)) as Row;
  const resp = json.response as Row | undefined;
  if (str(resp?.status) === "ERROR") throw new Error(str((resp?.error as Row)?.text) || "주소 검색 오류");
  return ((resp?.result as Row | undefined)?.items as Row[] | undefined) ?? [];
}

function dedupe(list: AddressCandidate[]): AddressCandidate[] {
  const seen = new Set<string>();
  return list.filter((c) => (seen.has(c.pnu) ? false : (seen.add(c.pnu), true)));
}

/** 정확히 같은 지번(동 이름 + 번지)을 맨 위로. */
export function rank(q: string, list: AddressCandidate[]): AddressCandidate[] {
  const lot = readLotQuery(q);
  const marked = list.map((c) => {
    if (!lot) return c;
    const want = `${lot.mountain ? "산" : ""}${lot.bun}${lot.ji ? `-${lot.ji}` : ""}`;
    const has = norm(lotLabel(c.pnu)) === want && (!lot.area || norm(c.jibun).includes(norm(lot.area)));
    return { ...c, exact: has };
  });
  return [...marked.filter((c) => c.exact), ...marked.filter((c) => !c.exact)];
}

/* ───────── 토지 ───────── */

/** 개별공시지가 전체 연도 (최근 연도가 위). 법정동 이름도 함께 돌려준다. */
export async function getLandPrices(pnu: string): Promise<Fetched<{ years: LandYear[]; ldName: string }>> {
  if (!vworldConfigured) return { data: demo.landPrices(pnu), source: "demo" };
  try {
    const rows = await ned("getIndvdLandPriceAttr", { pnu });
    const years = rows
      .map((r) => ({ year: Number(str(r.stdrYear)), pricePerM2: num(r.pblntfPclnd), noticeDate: date(r.pblntfDe) }))
      .filter((r) => r.year > 0)
      .sort((a, b) => b.year - a.year);
    return { data: { years: uniqBy(years, (r) => r.year), ldName: str(rows[0]?.ldCodeNm) }, source: "live" };
  } catch (e) {
    return fail({ years: [], ldName: "" }, e);
  }
}

/** 토지대장(현재 지목·면적). 과거 연도 값은 이 API에 없다. */
export async function getLandLedger(pnu: string): Promise<Fetched<LandLedger | null>> {
  if (!vworldConfigured) return { data: demo.landLedger(pnu), source: "demo" };
  try {
    const r = (await ned("ladfrlList", { pnu }))[0];
    if (!r) return { data: null, source: "live" };
    return { data: { category: str(r.lndcgrCodeNm), area: num(r.lndpclAr), ownership: str(r.posesnSeCodeNm), ldName: str(r.ldCodeNm) }, source: "live" };
  } catch (e) {
    return fail(null, e);
  }
}

/* ───────── 주택 ───────── */

/** 공동주택가격. dong·ho 를 주면 그 세대만. year 를 주면 그 연도만. */
export async function getAptPrices(pnu: string, opt: { dong?: string; ho?: string; year?: number } = {}): Promise<Fetched<AptPrice[]>> {
  if (!vworldConfigured) return { data: demo.aptPrices(pnu, opt), source: "demo" };
  try {
    const params: Record<string, string> = { pnu };
    if (opt.dong) params.dongNm = opt.dong;
    if (opt.ho) params.hoNm = opt.ho;
    if (opt.year) params.stdrYear = String(opt.year);
    const rows = await ned("getApartHousingPriceAttr", params);
    const list = rows
      .map((r) => ({
        year: Number(str(r.stdrYear)),
        complex: str(r.aphusNm),
        dong: str(r.dongNm),
        ho: str(r.hoNm),
        floor: str(r.floorNm),
        area: num(r.prvuseAr),
        price: num(r.pblntfPc),
      }))
      .filter((r) => r.year > 0)
      .sort((a, b) => b.year - a.year || a.dong.localeCompare(b.dong, "ko", { numeric: true }) || a.ho.localeCompare(b.ho, "ko", { numeric: true }));
    return { data: uniq(list), source: "live" };
  } catch (e) {
    return fail([], e);
  }
}

/**
 * 이 필지 공동주택의 세대(동·호) 목록. 가장 최근 공시연도 한 해치만 받아 동·호 고르기에 쓴다.
 * 올해 자료가 아직 없으면 2년 전까지 거슬러 찾는다.
 */
export async function getAptUnits(pnu: string, thisYear: number): Promise<Fetched<AptPrice[]>> {
  let last: Fetched<AptPrice[]> = { data: [], source: vworldConfigured ? "live" : "demo" };
  for (let y = thisYear; y >= thisYear - 2; y--) {
    last = await getAptPrices(pnu, { year: y });
    if (last.source === "error") return last;
    if (last.data.length) {
      // 실측(2026-12-11): stdrYear 를 줘도 여러 연도가 함께 올 수 있다. 가장 최근 연도만 남기고 같은 동·호는 한 번만.
      const top = Math.max(...last.data.map((r) => r.year));
      const seen = new Set<string>();
      const data = last.data.filter((r) => r.year === top && !seen.has(`${r.dong}|${r.ho}`) && Boolean(seen.add(`${r.dong}|${r.ho}`)));
      return { ...last, data };
    }
  }
  return last;
}

/** 개별주택가격 전체 연도 (최근 연도가 위) */
export async function getHousePrices(pnu: string): Promise<Fetched<HousePrice[]>> {
  if (!vworldConfigured) return { data: demo.housePrices(pnu), source: "demo" };
  try {
    const rows = await ned("getIndvdHousingPriceAttr", { pnu });
    const list = rows
      .map((r) => ({
        year: Number(str(r.stdrYear)),
        price: num(r.housePc),
        landArea: num(r.ladRegstrAr),
        plotArea: num(r.calcPlotAr),
        buildingArea: num(r.buldAllTotAr),
        calcBuildingArea: num(r.buldCalcTotAr),
      }))
      .filter((r) => r.year > 0)
      .sort((a, b) => b.year - a.year);
    return { data: uniq(list), source: "live" };
  } catch (e) {
    return fail([], e);
  }
}

function uniqBy<T>(list: T[], key: (t: T) => unknown): T[] {
  const seen = new Set<unknown>();
  return list.filter((t) => {
    const k = key(t);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
