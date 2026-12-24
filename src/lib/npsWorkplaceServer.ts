import "server-only";
import { NPS_MAX_SHOWN, inSido, toWorkplace, type NpsSearchResult } from "./npsWorkplace";

// 국민연금공단 가입 사업장 내역 V2(공공데이터포털 3046071).
// getBassInfoSearchV2: 사업장명·사업자등록번호 앞 6자리로 찾기 → seq·자료생성년월
// getDetailInfoSearchV2: seq·자료생성년월로 가입자 수·당월고지금액·업종·등록일·탈퇴일
const RAW = (process.env.DATA_GO_KR_API_KEY ?? "").trim();
const KEY = RAW.includes("%") ? decodeURIComponent(RAW) : RAW;
const BASE = "https://apis.data.go.kr/B552015/NpsBplcInfoInqireServiceV2";
/** 공단 자료는 한 달에 한 번 바뀌므로 하루 동안 다시 부르지 않는다 */
const DAY = 60 * 60 * 24;
const PAGE = 100;
const SCAN_PAGES = 5;

export const npsConfigured = Boolean(KEY);
export class NpsError extends Error {}

type Item = Record<string, unknown>;

async function call(op: string, params: Record<string, string>): Promise<{ items: Item[]; total: number }> {
  const sp = new URLSearchParams({ serviceKey: KEY, dataType: "json", ...params });
  const res = await fetch(`${BASE}/${op}?${sp}`, { next: { revalidate: DAY } } as RequestInit);
  const text = await res.text();
  let json: { response?: { header?: { resultCode?: string; resultMsg?: string }; body?: { items?: { item?: Item | Item[] } | ""; totalCount?: number } } };
  try {
    json = JSON.parse(text);
  } catch {
    // 키 오류 등은 XML로 온다. 사유만 보인다(키·주소는 넣지 않음).
    const msg = /<returnAuthMsg>([^<]*)</.exec(text)?.[1] ?? /<resultMsg>([^<]*)</.exec(text)?.[1] ?? "";
    throw new NpsError(`국민연금 조회 오류 ${res.status}${msg ? ` (${msg})` : ""}`);
  }
  const code = json.response?.header?.resultCode ?? "";
  if (!res.ok || (code && code !== "00")) throw new NpsError(`국민연금 조회 오류 ${res.status}${json.response?.header?.resultMsg ? ` (${json.response.header.resultMsg})` : ""}`);
  const body = json.response?.body;
  const raw = body && typeof body.items === "object" ? body.items.item : undefined;
  const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return { items, total: Number(body?.totalCount ?? items.length) || 0 };
}

/** 사업장명(필수)·사업자번호 앞 6자리·시도로 찾고, 앞 20곳은 상세(가입자 수 등)를 붙인다. */
export async function searchNps(name: string, bNo6: string, sido: string): Promise<NpsSearchResult> {
  const params: Record<string, string> = { wkplNm: name, pageNo: "1", numOfRows: String(PAGE) };
  if (bNo6) params.bzowrRgstNo = bNo6;
  const first = await call("getBassInfoSearchV2", params);
  const total = first.total;
  let items = first.items;
  // 지역으로 거를 때는 앞 500곳까지 살핀다(시도 코드 대신 도로명 주소로 거른다)
  if (sido && total > PAGE) {
    const pages = Math.min(Math.ceil(total / PAGE), SCAN_PAGES);
    const more = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => call("getBassInfoSearchV2", { ...params, pageNo: String(i + 2) })));
    items = items.concat(...more.map((m) => m.items));
  }
  const picked = items.filter((it) => inSido(String(it.wkplRoadNmDtlAddr ?? ""), sido));
  // 등록된 곳 먼저, 일용 공사 현장은 뒤로, 그다음 이름이 짧은(검색어와 가까운) 곳
  const rank = (it: Item) => {
    const nm = String(it.wkplNm ?? "");
    return (String(it.wkplJnngStcd) === "2" ? 2 : 0) + (nm.includes("/일용/") ? 1 : 0);
  };
  picked.sort((a, b) => rank(a) - rank(b) || String(a.wkplNm ?? "").length - String(b.wkplNm ?? "").length);
  const shown = picked.slice(0, NPS_MAX_SHOWN);
  let failed = 0;
  const details: (Item | null)[] = [];
  // 상세는 5곳씩 나눠 부른다
  for (let i = 0; i < shown.length; i += 5) {
    const part = await Promise.all(
      shown.slice(i, i + 5).map(async (it) => {
        try {
          const r = await call("getDetailInfoSearchV2", { seq: String(it.seq ?? ""), dataCrtYm: String(it.dataCrtYm ?? "") });
          return r.items[0] ?? null;
        } catch {
          failed++;
          return null;
        }
      }),
    );
    details.push(...part);
  }
  return {
    data: shown.map((it, i) => toWorkplace(it, details[i])),
    total: sido ? picked.length : total,
    ...(sido && items.length < total ? { scanned: items.length } : {}),
    ...(failed ? { message: `${failed}곳은 가입자 수를 불러오지 못했어요. 잠시 뒤 다시 찾아 주세요.` } : {}),
  };
}
