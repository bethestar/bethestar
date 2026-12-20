import "server-only";

// 정부지원사업 조회 — connectors/gov-support-mcp 의 클라이언트 코드를 그대로 재사용한다.
// API 키는 서버 환경변수에만 있고 브라우저로 전달되지 않는다.
import { unstable_cache } from "next/cache";
import { searchAll as searchAllRaw, SOURCES as SOURCES_RAW } from "../../connectors/gov-support-mcp/src/search.mjs";
import { FIELDS as FIELDS_RAW } from "../../connectors/gov-support-mcp/src/normalize.mjs";
import { fetchBizinfoItems } from "../../connectors/gov-support-mcp/src/sources/bizinfo.mjs";
import { fetchPanpanItems } from "../../connectors/gov-support-mcp/src/sources/panpan.mjs";
import { fetchKstartupItems } from "../../connectors/gov-support-mcp/src/sources/kstartup.mjs";
import { fetchGov24Items } from "../../connectors/gov-support-mcp/src/sources/gov24.mjs";
import {
  classify,
  GOV24_ORG_QUERIES,
  REGIONS as ELIGIBLE_REGIONS_RAW,
  STAGES as STAGES_RAW,
} from "../../connectors/gov-support-mcp/src/eligibility.mjs";

export type SupportSource = "bizinfo" | "kstartup" | "panpan" | "gov24";

export interface SupportItem {
  source: SupportSource;
  sourceName: string;
  id: string;
  title: string;
  summary: string;
  category: string;
  organization: string;
  executor: string;
  target: string;
  region: string;
  applyPeriodText: string;
  applyStart?: string;
  applyEnd?: string;
  status: "open" | "upcoming" | "closed" | "always" | "unknown";
  url: string;
}

export interface SourceReport {
  ok: boolean;
  error?: string;
  fetched?: number;
  /** 출처 서버에 있는 전체 건수(받은 조건 기준). */
  total?: number;
  /** 전체 중 일부만 받아 와서 걸렀는지. */
  partial?: boolean;
  matched?: number;
  /** 기관·위원 모집 공고라서 뺀 건수. */
  hidden?: number;
  returned?: number;
}

export interface SupportSearchResult {
  complete: boolean;
  sources: Partial<Record<SupportSource, SourceReport>>;
  count: number;
  items: SupportItem[];
}

export interface SupportQuery {
  keyword?: string;
  region?: string;
  target?: string;
  userType?: string;
  sources?: SupportSource[];
  includeClosed?: boolean;
  /** 출처마다 보여 줄 개수 (기본 20, 최대 100). */
  limitPerSource?: number;
  /** 분야 칩 (SUPPORT_FIELDS 의 키). */
  field?: SupportField;
  /** 기관·위원 모집 공고도 보기 (기본: 숨김). */
  includeInstitutional?: boolean;
}

/** 분야 칩 — 사장님 상담 때 관심 분야로 바로 좁힌다. 출처별 분야 이름을 묶는 규칙은 connectors/gov-support-mcp/src/normalize.mjs fieldsFor. */
export const SUPPORT_FIELDS = FIELDS_RAW as Record<"fund" | "hr" | "startup" | "market" | "export" | "tech", string>;
export type SupportField = keyof typeof SUPPORT_FIELDS;

export const SUPPORT_SOURCES = SOURCES_RAW as SupportSource[];

export const SOURCE_INFO: Record<SupportSource, { label: string; description: string; portal: string; envName: string }> = {
  bizinfo: {
    label: "기업마당",
    description: "중소벤처기업부 · 중소기업·소상공인 지원사업",
    portal: "https://www.bizinfo.go.kr",
    envName: "BIZINFO_API_KEY",
  },
  kstartup: {
    label: "K-Startup",
    description: "창업진흥원 · 창업지원사업 공고",
    portal: "https://www.k-startup.go.kr",
    envName: "DATA_GO_KR_API_KEY",
  },
  panpan: {
    label: "판판대로",
    description: "중소기업유통원 · 판로·마케팅 지원사업",
    portal: "https://fanfandaero.kr",
    envName: "DATA_GO_KR_API_KEY",
  },
  gov24: {
    label: "보조금24",
    description: "행정안전부 · 중앙부처·지자체 혜택",
    portal: "https://www.gov.kr/portal/rcvfvrSvc/main",
    envName: "DATA_GO_KR_API_KEY",
  },
};

/** 어떤 소스의 API 키가 설정되어 있는지 (값은 노출하지 않음). */
export function configuredSources(env: NodeJS.ProcessEnv = process.env): Record<SupportSource, boolean> {
  const dataGoKr = Boolean(env.DATA_GO_KR_API_KEY?.trim());
  return {
    bizinfo: Boolean(env.BIZINFO_API_KEY?.trim()),
    kstartup: dataGoKr || Boolean(env.KSTARTUP_API_KEY?.trim()),
    panpan: dataGoKr || Boolean(env.PANPAN_API_KEY?.trim()),
    gov24: dataGoKr || Boolean(env.GOV24_API_KEY?.trim()),
  };
}

/** 정부 API 응답을 1시간 동안 Next.js Data Cache 에 보관하는 fetch. */
const cachedFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, next: { revalidate: 3600 } } as RequestInit);

/**
 * 기업마당 공고 전체(2026-12-20 기업마당 화면 기준 1,043건)를 1시간 동안 보관한다.
 * 기업마당 API는 검색어를 받지 않아(apiDetail.do 요청메시지 표) 전체를 받아 두고 그 안에서 검색한다.
 * 서버 메모리에 먼저 두고, Next.js 데이터 캐시에도 둔다(정규화한 목록이라 원문 응답보다 작다).
 */
const BIZINFO_TTL_MS = 3600 * 1000;
let bizinfoMemory: { at: number; items: unknown[] } | null = null;
const bizinfoShared = unstable_cache(
  async () => (await fetchBizinfoItems({}, process.env, ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, cache: "no-store" })) as typeof fetch)).items as unknown[],
  ["gov-support-bizinfo-all-v2"],
  { revalidate: 3600 },
);
async function bizinfoAll(): Promise<unknown[] | undefined> {
  if (bizinfoMemory && Date.now() - bizinfoMemory.at < BIZINFO_TTL_MS) return bizinfoMemory.items;
  try {
    const items = await bizinfoShared();
    bizinfoMemory = { at: Date.now(), items };
    return items;
  } catch {
    // 실패하면 searchAll 이 기업마당을 직접 불러서 오류를 출처 표시에 담는다("0건"으로 보이지 않게).
    return undefined;
  }
}

/**
 * 판판대로 올해 지원사업 전체를 6시간 동안 보관한다.
 * 판판대로 API(data.go.kr 15163956)는 검색어·지역 변수가 없고(활용명세 요청변수는 serviceKey·pageNo·numOfRows·sprtBizYr뿐)
 * 개발계정 호출 한도가 하루 100회라서, 한 번 받아 두고 그 안에서 검색한다. 원천 자료는 하루 1회 갱신된다.
 */
const PANPAN_TTL_MS = 6 * 3600 * 1000;
let panpanMemory: { at: number; items: unknown[] } | null = null;
const panpanShared = unstable_cache(
  async () => (await fetchPanpanItems({}, process.env, ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, cache: "no-store" })) as typeof fetch)).items as unknown[],
  ["gov-support-panpan-all-v3"],
  { revalidate: 6 * 3600 },
);
async function panpanAll(): Promise<unknown[] | undefined> {
  if (panpanMemory && Date.now() - panpanMemory.at < PANPAN_TTL_MS) return panpanMemory.items;
  try {
    const items = await panpanShared();
    panpanMemory = { at: Date.now(), items };
    return items;
  } catch {
    // 실패하면 searchAll 이 직접 불러서 오류를 출처 표시에 담는다("0건"으로 보이지 않게).
    return undefined;
  }
}

export async function searchSupportPrograms(query: SupportQuery): Promise<SupportSearchResult> {
  const configured = configuredSources();
  const wanted = (query.sources?.length ? query.sources : SUPPORT_SOURCES).filter((s) => configured[s]);
  if (wanted.length === 0) {
    return { complete: false, sources: {}, count: 0, items: [] };
  }
  const [bizinfoItems, panpanItems] = await Promise.all([
    wanted.includes("bizinfo") ? bizinfoAll() : undefined,
    wanted.includes("panpan") ? panpanAll() : undefined,
  ]);
  const result = (await searchAllRaw(
    {
      bizinfoItems,
      panpanItems,
      keyword: query.keyword,
      region: query.region,
      target: query.target,
      userType: query.userType,
      sources: wanted,
      openOnly: !query.includeClosed,
      field: query.field,
      includeInstitutional: query.includeInstitutional,
      limitPerSource: Math.min(100, Math.max(1, query.limitPerSource ?? 20)),
    },
    process.env,
    cachedFetch,
  )) as SupportSearchResult;
  return result;
}

// ── 받을 수 있는 지원사업 찾기(/support/match) ──────────────────────────────
// 사업장 조건(지역·업력·대표자 나이)으로 공고를 "조건에 맞음 / 공고문 확인 필요 / 안 맞음"으로 나눈다.
// 판정 규칙과 필드 근거는 connectors/gov-support-mcp/src/eligibility.mjs.

export const ELIGIBLE_REGIONS = ELIGIBLE_REGIONS_RAW as string[];
export const STAGES = STAGES_RAW as Record<string, { label: string; lo: number; hi: number }>;
export type StageKey = keyof typeof STAGES;
export type CheckValue = "match" | "mismatch" | "unknown";

export interface EligibleProfile {
  region?: string;
  stage?: string;
  /** 대표자 만 나이 */
  age?: number;
  field?: SupportField;
}

export type JudgedItem = SupportItem & { checks: Record<string, CheckValue> };

export interface EligibleResult {
  match: JudgedItem[];
  check: JudgedItem[];
  out: number;
  outBy: Record<string, number>;
  sources: Partial<Record<SupportSource, SourceReport>>;
  complete: boolean;
}

export async function matchSupportPrograms(profile: EligibleProfile): Promise<EligibleResult> {
  const configured = configuredSources();
  const sources: Partial<Record<SupportSource, SourceReport>> = {};
  const all: unknown[] = [];
  const govQueries = profile.region ? GOV24_ORG_QUERIES[profile.region as keyof typeof GOV24_ORG_QUERIES] ?? [] : [];

  const jobs: [SupportSource, () => Promise<{ items: unknown[]; total?: number }>][] = [
    ["bizinfo", async () => {
      const items = (await bizinfoAll()) ?? (await fetchBizinfoItems({}, process.env, cachedFetch)).items;
      return { items };
    }],
    ["kstartup", async () => {
      const r = await fetchKstartupItems({ openOnly: true, maxPages: 5 }, process.env, cachedFetch);
      return { items: r.items, total: r.totalCount };
    }],
    ["panpan", async () => {
      const items = (await panpanAll()) ?? (await fetchPanpanItems({}, process.env, cachedFetch)).items;
      return { items };
    }],
  ];
  // 보조금24는 약 1만 건이라 지역을 골랐을 때만 그 지역 지자체(소관기관명) 혜택을 받는다.
  if (govQueries.length) {
    jobs.push(["gov24", async () => {
      const parts = await Promise.all(govQueries.map((org) => fetchGov24Items({ organization: org, maxPages: 10 }, process.env, cachedFetch)));
      const seen = new Set<string>();
      const items = parts.flatMap((p) => p.items).filter((i) => {
        const id = String((i as { id?: string }).id ?? "");
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      const total = parts.reduce((n, p) => n + (p.totalCount ?? p.items.length), 0);
      return { items, total };
    }]);
  }

  const active = jobs.filter(([s]) => configured[s]);
  const settled = await Promise.allSettled(active.map(([, run]) => run()));
  settled.forEach((r, i) => {
    const s = active[i][0];
    if (r.status === "fulfilled") {
      const fetched = r.value.items.length;
      const total = r.value.total ?? fetched;
      sources[s] = { ok: true, fetched, total, partial: total > fetched };
      all.push(...r.value.items);
    } else {
      sources[s] = { ok: false, error: r.reason instanceof Error ? r.reason.message : String(r.reason) };
    }
  });

  const r = classify(all, { region: profile.region, stage: profile.stage, age: profile.age }, { field: profile.field }) as {
    match: JudgedItem[];
    check: JudgedItem[];
    out: number;
    outBy: Record<string, number>;
  };
  for (const s of Object.keys(sources) as SupportSource[]) {
    const rep = sources[s];
    if (rep?.ok) rep.matched = r.match.filter((i) => i.source === s).length + r.check.filter((i) => i.source === s).length;
  }
  return { ...r, sources, complete: Object.values(sources).every((x) => x?.ok) };
}
