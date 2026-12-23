import "server-only";
import type { AttachedLot, BuildingInfo, BuildingRecap, Fetched, FloorInfo } from "./types";
import * as demo from "./demo";
import { isAreaExcluded, isUnderFloor } from "./floors";
import { lotLabel, makePnu, parsePnu } from "./pnu";

/**
 * 국토교통부 건축HUB 건축물대장정보 서비스 (공공데이터포털, https://apis.data.go.kr/1613000/BldRgstHubService).
 * 요청변수: sigunguCd, bjdongCd, platGbCd(0 대지·1 산·2 블록), bun, ji, _type=json, numOfRows, pageNo, serviceKey.
 * 제공 항목에 '부속지번'이 있다. 오퍼레이션 이름(getBrAtchJibunInfo)과 응답 항목 이름(atch*)은
 * 옛 건축물대장 서비스 기준이며, 키 발급 뒤 실제 호출로 확인해야 한다.
 * 표제부(getBrTitleInfo: 대지면적·건축면적·연면적·주용도·층수·사용승인일)도 같은 사정이다.
 */

const KEY = (process.env.DATA_GO_KR_API_KEY ?? "").trim();
const BASE = "https://apis.data.go.kr/1613000/BldRgstHubService";

export const buildingHubConfigured = Boolean(KEY);

type Row = Record<string, unknown>;
const s = (v: unknown) => (v === undefined || v === null ? "" : String(v).trim());

const n = (v: unknown) => {
  const t = s(v);
  if (t === "") return null;
  const x = Number(t);
  return Number.isFinite(x) ? x : null;
};
const ymd = (v: unknown) => {
  const t = s(v);
  return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : "";
};

/**
 * 건축물대장 관리번호(mgmBldrgstPk·mgmUpBldrgstPk 등)는 22자리 안팎 숫자로 온다. JSON.parse 가 숫자로 읽으면
 * 2^53 을 넘어 끝자리가 뭉개지고, 같은 필지의 다른 동이 같은 번호가 되어 층별 자료가 섞인다. 읽기 전에 따옴표로 감싼다.
 */
export function quoteLongIds(text: string): string {
  return text.replace(/("[A-Za-z]*Pk"\s*:\s*)(-?\d+)(?=\s*[,}\]])/g, '$1"$2"');
}

/** 다시 시도하기 전 기다리는 시간(ms). 길이 = 다시 시도 횟수 */
const RETRY_WAIT = [400, 1200];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 한 쪽 요청. 공공데이터포털이 잠깐 막히면(503 SERVICETIMEOUT_ERROR, 일시 오류 쪽지 등 JSON 이 아닌 응답)
 * 조금 기다렸다 캐시를 거치지 않고 최대 두 번 더 받는다. 4xx(키·신청 문제)는 다시 받아도 같으므로 바로 알린다.
 */
async function fetchPage(url: string): Promise<Row> {
  for (let attempt = 0; ; attempt++) {
    const init = attempt === 0 ? ({ next: { revalidate: 60 * 60 * 24 } } as RequestInit) : ({ cache: "no-store" } as RequestInit);
    let res: Response | null = null;
    let text = "";
    try {
      res = await fetch(url, init);
      text = await res.text();
    } catch {
      res = null; // 연결 끊김 등
    }
    // 공공데이터포털은 키·신청 문제를 XML 이나 다른 모양의 JSON 으로 알려 준다. 사유 코드만 뽑아 보인다(키·주소는 넣지 않는다).
    const reason = /<returnAuthMsg>([^<]+)</.exec(text)?.[1] ?? /"(?:errMsg|returnAuthMsg|resultMsg)"\s*:\s*"([^"]+)"/.exec(text)?.[1] ?? "";
    let json: Row | null = null;
    try {
      json = res?.ok ? (JSON.parse(quoteLongIds(text)) as Row) : null;
    } catch {
      json = null;
    }
    if (json) return json;
    const clientError = res !== null && res.status >= 400 && res.status < 500;
    if (attempt >= RETRY_WAIT.length || clientError) {
      if (!res) throw new Error("건축물대장 연결 오류");
      if (!res.ok) throw new Error(`건축물대장 응답 오류 ${res.status}${reason ? ` (${reason})` : ""}`);
      throw new Error(`건축물대장 응답을 읽지 못했습니다${reason ? ` (${reason})` : ""}`);
    }
    await sleep(RETRY_WAIT[attempt]);
  }
}

const PAGE_ROWS = 100;
const MAX_PAGES = 10;
/** 층별개요는 최대 10,000줄 */
const FLOOR_MAX_PAGES = 100;
const PARALLEL = 6;

/** 필지 하나, 한 쪽 요청 */
async function callPage(op: string, pnu: string, page: number): Promise<{ rows: Row[]; total: number }> {
  const p = parsePnu(pnu);
  const sp = new URLSearchParams({
    serviceKey: KEY,
    sigunguCd: p.sigunguCd,
    bjdongCd: p.bjdongCd,
    platGbCd: p.mountain ? "1" : "0",
    bun: String(p.bun).padStart(4, "0"),
    ji: String(p.ji).padStart(4, "0"),
    _type: "json",
    numOfRows: String(PAGE_ROWS),
    pageNo: String(page),
  });
  const json = await fetchPage(`${BASE}/${op}?${sp}`);
  const header = (json.response as Row | undefined)?.header as Row | undefined;
  if (header && s(header.resultCode) !== "" && s(header.resultCode) !== "00") throw new Error(`건축물대장 오류 ${s(header.resultCode)} ${s(header.resultMsg)}`.trim());
  const body = (json.response as Row | undefined)?.body as Row | undefined;
  const raw = (body?.items as Row | undefined)?.item;
  const rows = Array.isArray(raw) ? (raw as Row[]) : raw ? [raw as Row] : [];
  return { rows, total: n(body?.totalCount) ?? 0 };
}

/**
 * 필지 하나에 대한 오퍼레이션 호출 (하루 캐시). 첫 쪽의 totalCount 를 보고 나머지 쪽을 몇 개씩 나란히 받는다.
 * maxPages 쪽(×100줄)까지만 받는다. 층별개요는 큰 단지(헬리오시티 등)가 1,000줄을 넘어 더 많이 받는다.
 */
async function call(op: string, pnu: string, maxPages = MAX_PAGES): Promise<Row[]> {
  const first = await callPage(op, pnu, 1);
  const out = [...first.rows];
  if (first.rows.length < PAGE_ROWS) return out;
  const pages = Math.min(Math.ceil(first.total / PAGE_ROWS), maxPages);
  for (let start = 2; start <= pages; start += PARALLEL) {
    const batch = [];
    for (let pg = start; pg < start + PARALLEL && pg <= pages; pg++) batch.push(callPage(op, pnu, pg));
    for (const r of await Promise.all(batch)) out.push(...r.rows);
  }
  return out;
}

/** 이 필지에 있는 건물 목록 (건축물대장 표제부). 주건축물이 위, 연면적 큰 순. */
export async function getBuildings(pnu: string): Promise<Fetched<BuildingInfo[]>> {
  if (!buildingHubConfigured) return { data: demo.buildings(pnu), source: "demo", message: "건축물대장 API 키가 없어 예시 건물 정보를 보여 줍니다." };
  try {
    const rows = await call("getBrTitleInfo", pnu);
    const out: BuildingInfo[] = rows.map((r) => ({
      name: s(r.bldNm),
      dong: s(r.dongNm),
      mainOrSub: s(r.mainAtchGbCdNm),
      purpose: s(r.mainPurpsCdNm) || s(r.etcPurps),
      structure: s(r.strctCdNm),
      platArea: n(r.platArea),
      archArea: n(r.archArea),
      totalArea: n(r.totArea),
      floorsUp: n(r.grndFlrCnt),
      floorsDown: n(r.ugrndFlrCnt),
      approvalDate: ymd(r.useAprDay),
      pk: s(r.mgmBldrgstPk),
      roof: s(r.roofCdNm) || s(r.etcRoof),
    }));
    // 주건축물 먼저, 그 안에서는 동 이름 순(숫자는 숫자 크기대로: 2동 < 10동)
    out.sort(
      (a, b) =>
        Number(b.mainOrSub.startsWith("주")) - Number(a.mainOrSub.startsWith("주")) ||
        (a.dong || a.name).localeCompare(b.dong || b.name, "ko", { numeric: true }),
    );
    if (!out.length) return { data: await outlineBuildings(pnu), source: "live" };
    return { data: out, source: "live" };
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}

/** 모든 값이 같을 때만 그 값(층마다 다르면 고르지 않는다) */
const same = (vals: string[]) => {
  const u = [...new Set(vals.filter(Boolean))];
  return u.length === 1 ? u[0] : "";
};

/**
 * 표제부가 0건인데 대장은 있는 필지(건축HUB 가 표제부를 빼고 주는 경우, 수원 인계동 946-6 등)는 "건물 없음"이 아니다.
 * 기본개요(getBrBasisOulnInfo)와 층별개요로 건물을 세운다. 연면적은 층별개요의 연면적 산입 합계, 층수는 층별개요의 가장 높은·깊은 층.
 * 건축면적·대지면적·사용승인일은 표제부에만 있어 비워 둔다. 둘 다 0건이면 빈 목록(정말 건물 없음).
 */
async function outlineBuildings(pnu: string): Promise<BuildingInfo[]> {
  const [basis, floors] = await Promise.all([
    call("getBrBasisOulnInfo", pnu).catch(() => [] as Row[]),
    getFloors(pnu),
  ]);
  const fl = floors.data;
  // 기본개요에는 총괄표제부·전유부 줄도 섞여 온다. 건물(표제부) 단위만 남긴다.
  const heads = new Map<string, { name: string; dong: string; mainOrSub: string }>();
  for (const r of basis) {
    const kind = s(r.regstrKindCdNm);
    if (/총괄|전유/.test(kind)) continue;
    const pk = s(r.mgmBldrgstPk);
    if (pk && !heads.has(pk)) heads.set(pk, { name: s(r.bldNm), dong: s(r.dongNm), mainOrSub: s(r.mainAtchGbCdNm) });
  }
  // 기본개요가 비어도 층별개요가 있으면 그 관리번호로 세운다
  for (const f of fl) if (f.pk && !heads.has(f.pk)) heads.set(f.pk, { name: "", dong: f.dong, mainOrSub: f.mainOrSub });
  const out: BuildingInfo[] = [];
  for (const [pk, h] of heads) {
    const mine = fl.filter((f) => f.pk === pk);
    const counted = mine.filter((f) => !isAreaExcluded(f));
    const total = counted.length ? Math.round(counted.reduce((a, f) => a + (f.area ?? 0), 0) * 100) / 100 : null;
    const up = mine.filter((f) => !isUnderFloor(f) && !/옥탑/.test(`${f.floorKind}${f.floorName}`) && f.floorNo !== null).map((f) => f.floorNo as number);
    const down = mine.filter((f) => isUnderFloor(f) && f.floorNo !== null).map((f) => f.floorNo as number);
    out.push({
      name: h.name,
      dong: h.dong,
      mainOrSub: h.mainOrSub || same(mine.map((f) => f.mainOrSub)),
      purpose: same(counted.map((f) => f.purpose)),
      structure: same(counted.map((f) => f.structure)),
      platArea: null,
      archArea: null,
      totalArea: total,
      floorsUp: up.length ? Math.max(...up) : null,
      floorsDown: down.length ? Math.max(...down) : null,
      approvalDate: "",
      pk,
      fromOutline: true,
    });
  }
  out.sort(
    (a, b) =>
      Number(b.mainOrSub.startsWith("주")) - Number(a.mainOrSub.startsWith("주")) ||
      (a.dong || a.name).localeCompare(b.dong || b.name, "ko", { numeric: true }),
  );
  return out;
}

/**
 * 총괄표제부(getBrRecapTitleInfo). 여러 동으로 된 단지는 동별 표제부의 대지면적이 0이라 단지 대지면적은 여기서 본다.
 * 응답 항목 이름(platArea·archArea·totArea·bcRat·vlRat·hhldCnt·mainBldCnt·atchBldCnt·useAprDay)은 표제부와 같은 꼴로 보고 썼다.
 * 총괄표제부가 없는 필지(동 하나짜리 건물)는 null.
 */
export async function getRecap(pnu: string): Promise<Fetched<BuildingRecap | null>> {
  if (!buildingHubConfigured) return { data: null, source: "demo" };
  try {
    const rows = await call("getBrRecapTitleInfo", pnu);
    if (!rows.length) return { data: null, source: "live" };
    // 한 필지에 총괄표제부가 여럿이면(드묾) 대지면적이 가장 큰 것
    const r = [...rows].sort((a, b) => (n(b.platArea) ?? 0) - (n(a.platArea) ?? 0))[0];
    return {
      data: {
        name: s(r.bldNm),
        platArea: n(r.platArea),
        archArea: n(r.archArea),
        totalArea: n(r.totArea),
        bcRat: n(r.bcRat),
        vlRat: n(r.vlRat),
        households: n(r.hhldCnt),
        mainCount: n(r.mainBldCnt),
        subCount: n(r.atchBldCnt),
        approvalDate: ymd(r.useAprDay),
      },
      source: "live",
    };
  } catch (e) {
    return { data: null, source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}

/** 이 필지에 있는 건축물의 부속지번(부수토지) 목록. 대표 필지 자신은 빼고 돌려준다. */
export async function getAttachedLots(pnu: string, ldName: string): Promise<Fetched<AttachedLot[]>> {
  if (!buildingHubConfigured) return { data: [], source: "demo", message: "건축물대장 API 키가 없어 부수토지를 불러오지 못했습니다." };
  const p = parsePnu(pnu);
  try {
    const rows = await call("getBrAtchJibunInfo", pnu);
    const seen = new Set<string>([pnu]);
    const out: AttachedLot[] = [];
    for (const r of rows) {
      const ld = s(r.atchSigunguCd) + s(r.atchBjdongCd);
      if (ld.length !== 10) continue;
      const lotPnu = makePnu(ld, s(r.atchPlatGbCd) === "1", Number(s(r.atchBun)) || 0, Number(s(r.atchJi)) || 0);
      if (seen.has(lotPnu)) continue;
      seen.add(lotPnu);
      const dongName = ld === p.ldCode ? ldName : s(r.atchBjdongNm) || "";
      out.push({ pnu: lotPnu, jibun: `${dongName ? `${dongName} ` : ""}${lotLabel(lotPnu)}`.trim() });
    }
    return { data: out, source: "live" };
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}

/**
 * 층별개요(getBrFlrOulnInfo). 응답 항목 이름(mgmBldrgstPk·dongNm·mainAtchGbCdNm·flrGbCdNm·flrNo·flrNoNm·strctCdNm·etcStrct·
 * mainPurpsCdNm·etcPurps·area)은 공개 라이브러리 PublicDataReader 의 건축HUB 층별개요 열 목록 기준이며, 실제 호출로 확인해야 한다.
 */
export async function getFloors(pnu: string): Promise<Fetched<FloorInfo[]>> {
  if (!buildingHubConfigured) return { data: demo.floors(pnu), source: "demo" };
  try {
    const rows = await call("getBrFlrOulnInfo", pnu, FLOOR_MAX_PAGES);
    return {
      data: rows.map((r) => ({
        pk: s(r.mgmBldrgstPk),
        dong: s(r.dongNm),
        mainOrSub: s(r.mainAtchGbCdNm),
        floorKind: s(r.flrGbCdNm),
        floorNo: n(r.flrNo),
        floorName: s(r.flrNoNm),
        structure: s(r.strctCdNm) || s(r.etcStrct),
        purpose: s(r.mainPurpsCdNm),
        etcPurpose: s(r.etcPurps),
        area: n(r.area),
        etcStructure: s(r.etcStrct),
        areaExcluded: s(r.areaExctYn) === "1" || s(r.areaExctYn).toUpperCase() === "Y",
      })),
      source: "live",
    };
  } catch (e) {
    return { data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" };
  }
}
