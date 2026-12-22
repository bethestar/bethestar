/**
 * 국세청 업종코드 → 표준산업분류(KSIC) → 정책자금 융자제외 업종 여부(중진공·소진공).
 *
 * 1) 국세청 업종코드(6자리) → KSIC 10차 세세분류: 국세청 연계표(2021.9.23)
 * 2) KSIC 10차 → 11차: 국가데이터처 산업직업분류 연계표(2026.4.30)
 *    중진공 융자제외 표(20260101판)·소진공 융자제외 표(공고 제2025-656호 별표1)는 11차 코드
 *    (예: 63992 가상자산 매매 및 중개업, 91242 카지노 운영업)를 쓰므로 거쳐 간다.
 * 3) 11차 코드 → 융자제외 표의 표준산업분류 칸과 앞자리 대조
 *
 * 공고 목록을 업종으로 거르지 않는다(출처 API에 업종 칸이 없다). 참고 표시만 한다.
 */

export type ExcludeLevel = "all" | "part" | "none";
export type FundId = "kosmes" | "semas";

export interface ExcludeRow {
  cat?: string;
  code: string;
  text: string;
  codes: string[];
  level: "all" | "part";
  /** 이 앞자리로 시작하면 제외에서 빠진다(신청 가능) */
  except?: string[];
  /** 조건을 갖추면 신청 가능하다고 적힌 코드: 이 코드는 part로 본다 */
  cond?: string[];
}

export interface RowHit {
  row: ExcludeRow;
  /** 이 코드에 대해 이 행이 내는 판정. none이면 예외로 빠진 것 */
  level: ExcludeLevel;
}

export interface Ksic11Hit {
  code: string;
  name: string;
  funds: Record<FundId, { level: ExcludeLevel; rows: RowHit[] }>;
}

export interface KsicLink {
  /** KSIC 10차 세세분류 코드(연계표의 '+' 표시는 떼고 둔다) */
  code: string;
  name: string;
  /** 국세청 세세분류명이 표준산업분류명과 다를 때만 */
  ntsName?: string;
  detail?: string;
  k11: Ksic11Hit[];
}

export interface FundResult {
  /** 연계된 11차 코드 판정이 모두 같으면 그 값, 갈리면 part, 이을 11차 코드가 없으면 unknown */
  level: ExcludeLevel | "unknown";
  /** 11차 코드마다 판정이 갈림 */
  mixed: boolean;
  /** part인데 걸린 행이 모두 2~3자리 넓은 분류의 '중'(예: 46~47 中)뿐: 특정 품목·업태만 제외 */
  broad: boolean;
}

export interface BizCodeResult {
  code: string;
  /** 2021 연계표에 있음 */
  found: boolean;
  /** 2021 연계표엔 없고 2025년 귀속 경비율 고시에만 있는 코드: 업종명만 안다 */
  newName?: string;
  /** 국세청 업종명(첫 연계 행의 국세청 세세분류명, 없으면 표준산업분류명) */
  title?: string;
  links: KsicLink[];
  funds: Record<FundId, FundResult>;
}

export interface BizCodeSearchHit {
  code: string;
  title: string;
  /** 업종명에 없고 적용 범위 설명에서 찾은 경우 그 설명 */
  detail?: string;
}

const RANK: Record<ExcludeLevel, number> = { none: 0, part: 1, all: 2 };
export const FUND_IDS: FundId[] = ["kosmes", "semas"];

/** 숫자만 남겨 6자리면 업종코드로 본다. */
export function normalizeBizCode(input: string | undefined): string | undefined {
  const d = (input ?? "").replace(/\D/g, "");
  return d.length === 6 && d === (input ?? "").replace(/[\s-]/g, "") ? d : undefined;
}

export interface BizCodeData {
  nts: { source: string; url: string; rows: string[][]; ksic10Names: Record<string, string> };
  k11: { source: string; url: string; same: string[]; diff: string[][] };
  kosmes: { source: string; url: string; rows: ExcludeRow[] };
  semas: { source: string; url: string; rows: ExcludeRow[] };
  ntsNew: { source: string; url: string; rows: string[][] };
}

/** 한 융자제외 표 행이 11차 코드에 내는 판정 */
export function rowLevel(row: ExcludeRow, code: string): ExcludeLevel | undefined {
  if (!row.codes.some((p) => code.startsWith(p))) return undefined;
  if (row.except?.some((p) => code.startsWith(p))) return "none";
  if (row.cond?.some((p) => code.startsWith(p))) return "part";
  return row.level;
}

/** 세 표를 받아 조회 함수를 만든다(사이트는 bizCode.ts, 점검 스크립트는 JSON을 직접 읽어 부른다). */
export function createBizCode(data: BizCodeData) {
  const KSIC10_NAMES = data.nts.ksic10Names;
  const TABLES: Record<FundId, ExcludeRow[]> = { kosmes: data.kosmes.rows, semas: data.semas.rows };

  /** 업종코드 → [KSIC10(+), 국세청명, 세부설명] */
  const NTS = new Map<string, [string, string, string][]>();
  for (const [b, m, k, y] of data.nts.rows as [string, string, string, string][]) {
    if (!b) continue;
    const list = NTS.get(b) ?? [];
    list.push([m, k, y]);
    NTS.set(b, list);
  }
  const NEW = new Map<string, string>(data.ntsNew.rows.map(([c, n]) => [c, n]));

  /** KSIC 10차 → 11차 [코드, 이름] 목록 */
  const K10_TO_11 = new Map<string, [string, string][]>();
  function addK11(old: string, code: string, name: string) {
    const list = K10_TO_11.get(old) ?? [];
    if (!list.some(([c]) => c === code)) list.push([code, name]);
    K10_TO_11.set(old, list);
  }
  for (const c of data.k11.same) addK11(c, c, KSIC10_NAMES[c] ?? "");
  for (const [code, name, old] of data.k11.diff as [string, string, string, string][]) addK11(old, code, name.trim());

  /** 11차 코드의 표별 융자제외 판정 */
  function judgeKsic11(code: string, fund: FundId): { level: ExcludeLevel; rows: RowHit[] } {
    const rows: RowHit[] = [];
    for (const row of TABLES[fund]) {
      const level = rowLevel(row, code);
      if (level) rows.push({ row, level });
    }
    const level = rows.reduce<ExcludeLevel>((a, r) => (RANK[r.level] > RANK[a] ? r.level : a), "none");
    return { level, rows };
  }

  function fundResult(hits: Ksic11Hit[], fund: FundId): FundResult {
    if (!hits.length) return { level: "unknown", mixed: false, broad: false };
    const levels = new Set(hits.map((h) => h.funds[fund].level));
    const mixed = levels.size > 1;
    // 연계된 11차 코드의 판정이 갈리면(예: 10차 63999 → 11차 63999 일부·63992 해당) 세부 업종을 봐야 하므로 '일부'로 본다.
    const level: ExcludeLevel = mixed ? "part" : [...levels][0];
    const live = hits.flatMap((h) => h.funds[fund].rows).filter((r) => r.level !== "none");
    const broad = level === "part" && !mixed && live.length > 0 && live.every((r) => r.row.level === "part" && r.row.codes.every((p) => p.length <= 3));
    return { level, mixed, broad };
  }

  function lookupBizCode(code: string): BizCodeResult {
    const entries = NTS.get(code);
    const empty: Record<FundId, FundResult> = {
      kosmes: { level: "unknown", mixed: false, broad: false },
      semas: { level: "unknown", mixed: false, broad: false },
    };
    if (!entries) {
      const newName = NEW.get(code);
      return { code, found: false, newName, title: newName, links: [], funds: empty };
    }
    const links: KsicLink[] = entries.map(([m, k, y]) => {
      const k10 = m.replace(/\+$/, "");
      const name = KSIC10_NAMES[m] ?? KSIC10_NAMES[k10] ?? "";
      const k11 = (K10_TO_11.get(k10) ?? []).map(([c, n]) => ({
        code: c,
        name: n,
        funds: { kosmes: judgeKsic11(c, "kosmes"), semas: judgeKsic11(c, "semas") },
      }));
      return { code: k10, name, ntsName: k || undefined, detail: y || undefined, k11 };
    });
    const hits = links.flatMap((l) => l.k11);
    const first = links[0];
    return {
      code,
      found: true,
      title: first?.ntsName ?? first?.name,
      links,
      funds: { kosmes: fundResult(hits, "kosmes"), semas: fundResult(hits, "semas") },
    };
  }

  /** 업종명 검색용 색인: 코드마다 업종명들과 적용 범위 설명 */
  const INDEX: { code: string; title: string; names: string; details: string[] }[] = [...NTS.entries()].map(([code, list]) => {
    const names = new Set<string>();
    const details: string[] = [];
    for (const [m, k, y] of list) {
      if (k) names.add(k);
      const n = KSIC10_NAMES[m] ?? KSIC10_NAMES[m.replace(/\+$/, "")];
      if (n && n !== "해당사항 없음") names.add(n);
      if (y) details.push(y);
    }
    const title = list[0][1] || KSIC10_NAMES[list[0][0]] || "";
    return { code, title, names: [...names].join(" "), details };
  });
  for (const [code, name] of NEW) INDEX.push({ code, title: name, names: name, details: [] });
  const squash = (s: string) => s.replace(/[\s·ㆍ,()/]/g, "").toLowerCase();

  /** 업종명(국세청·표준산업분류)과 적용 범위 설명에서 찾는다. 업종명에서 찾은 것을 먼저. */
  function searchBizCodes(query: string, limit = 12): { hits: BizCodeSearchHit[]; total: number } {
    const words = query.split(/\s+/).map(squash).filter(Boolean);
    if (!words.length) return { hits: [], total: 0 };
    const inName: BizCodeSearchHit[] = [];
    const inDetail: BizCodeSearchHit[] = [];
    for (const e of INDEX) {
      const n = squash(e.names + e.title);
      if (words.every((w) => n.includes(w))) {
        inName.push({ code: e.code, title: e.title });
        continue;
      }
      const d = e.details.find((x) => {
        const s = squash(x) + n;
        return words.every((w) => s.includes(w));
      });
      if (d) inDetail.push({ code: e.code, title: e.title, detail: d });
    }
    const all = [...inName, ...inDetail];
    return { hits: all.slice(0, limit), total: all.length };
  }

  return {
    lookupBizCode,
    searchBizCodes,
    judgeKsic11,
    allBizCodes: () => [...NTS.keys()],
    newBizCodes: () => [...NEW.keys()],
    ksic10To11: (code: string): [string, string][] => K10_TO_11.get(code) ?? [],
    sources: {
      nts: { label: data.nts.source, url: data.nts.url },
      k11: { label: data.k11.source, url: data.k11.url },
      kosmes: { label: data.kosmes.source, url: data.kosmes.url },
      semas: { label: data.semas.source, url: data.semas.url },
      ntsNew: { label: data.ntsNew.source, url: data.ntsNew.url },
    },
  };
}
