/**
 * 국세청 업종코드 → 표준산업분류(KSIC) → 중진공 정책자금 융자제외 업종 여부.
 *
 * 1) 국세청 업종코드(6자리) → KSIC 10차 세세분류: 국세청 연계표(2021.9.23)
 * 2) KSIC 10차 → 11차: 국가데이터처 산업직업분류 연계표(2026.4.30)
 *    중진공 융자제외 표(20260101판)는 11차 코드(예: 63992 가상자산 매매 및 중개업)를 쓰므로 거쳐 간다.
 * 3) 11차 코드 → 융자제외 표의 '산업분류코드' 칸과 앞자리 대조
 *
 * 공고 목록을 업종으로 거르지 않는다(출처 API에 업종 칸이 없다). 참고 표시만 한다.
 */
/** 숫자만 남겨 6자리면 업종코드로 본다. */
export function normalizeBizCode(input: string | undefined): string | undefined {
  const d = (input ?? "").replace(/\D/g, "");
  return d.length === 6 ? d : undefined;
}

export interface BizCodeData {
  nts: { source: string; url: string; rows: string[][]; ksic10Names: Record<string, string> };
  k11: { source: string; url: string; same: string[]; diff: string[][] };
  kosmes: { source: string; url: string; rows: KosmesRow[] };
}

export type ExcludeLevel = "all" | "part" | "none";

export interface KosmesRow {
  cat: string;
  code: string;
  text: string;
  codes: string[];
  level: "all" | "part";
  except?: string[];
}

export interface Ksic11Hit {
  code: string;
  name: string;
  /** 이 11차 코드의 융자제외 판정 */
  level: ExcludeLevel;
  /** 걸린 융자제외 표 행(예외로 빠진 행 포함) */
  rows: { row: KosmesRow; excepted: boolean }[];
}

export interface KsicLink {
  /** KSIC 10차 세세분류 코드(연계표의 '+' 표시는 plus로 따로 둔다) */
  code: string;
  plus: boolean;
  name: string;
  /** 국세청 세세분류명이 표준산업분류명과 다를 때만 */
  ntsName?: string;
  detail?: string;
  k11: Ksic11Hit[];
}

export interface BizCodeResult {
  code: string;
  found: boolean;
  /** 국세청 업종명(첫 연계 행의 국세청 세세분류명, 없으면 표준산업분류명) */
  title?: string;
  links: KsicLink[];
  /** 연계된 11차 코드 판정이 모두 같으면 그 값, 갈리면 part(세부 업종 확인), 이을 11차 코드가 없으면 unknown */
  level: ExcludeLevel | "unknown";
  /** 11차 코드마다 판정이 달라 하나로 정할 수 없는 경우 */
  mixed: boolean;
}

/** 세 표를 받아 조회 함수를 만든다(사이트는 bizCode.ts, 점검 스크립트는 JSON을 직접 읽어 부른다). */
export function createBizCode(data: BizCodeData) {
  const ntsData = data.nts;
  const k11Data = data.k11;
  const KSIC10_NAMES: Record<string, string> = ntsData.ksic10Names;
  const KOSMES_ROWS = data.kosmes.rows;

  /** 업종코드 → [KSIC10(+), 국세청명, 세부설명] */
  const NTS = new Map<string, [string, string, string][]>();
  for (const [b, m, k, y] of ntsData.rows as [string, string, string, string][]) {
    if (!b) continue;
    const list = NTS.get(b) ?? [];
    list.push([m, k, y]);
    NTS.set(b, list);
  }

  /** KSIC 10차 → 11차 [코드, 이름] 목록 */
  const K10_TO_11 = new Map<string, [string, string][]>();
  function addK11(old: string, code: string, name: string) {
    const list = K10_TO_11.get(old) ?? [];
    if (!list.some(([c]) => c === code)) list.push([code, name]);
    K10_TO_11.set(old, list);
  }
  for (const c of k11Data.same) addK11(c, c, KSIC10_NAMES[c] ?? "");
  for (const [code, name, old] of k11Data.diff as [string, string, string, string][]) addK11(old, code, name.trim());

  /** 11차 코드의 융자제외 판정 */
  function judgeKsic11(code: string): { level: ExcludeLevel; rows: { row: KosmesRow; excepted: boolean }[] } {
    const rows: { row: KosmesRow; excepted: boolean }[] = [];
    for (const row of KOSMES_ROWS) {
      if (!row.codes.some((p) => code.startsWith(p))) continue;
      const excepted = Boolean(row.except?.some((p) => code.startsWith(p)));
      rows.push({ row, excepted });
    }
    const live = rows.filter((r) => !r.excepted);
    const level: ExcludeLevel = live.some((r) => r.row.level === "all") ? "all" : live.length ? "part" : "none";
    return { level, rows };
  }

  function lookupBizCode(code: string): BizCodeResult {
    const entries = NTS.get(code);
    if (!entries) return { code, found: false, links: [], level: "unknown", mixed: false };
    const links: KsicLink[] = entries.map(([m, k, y]) => {
      const plus = m.endsWith("+");
      const k10 = plus ? m.slice(0, -1) : m;
      const name = KSIC10_NAMES[m] ?? KSIC10_NAMES[k10] ?? "";
      const k11 = (K10_TO_11.get(k10) ?? []).map(([c, n]) => ({ code: c, name: n, ...judgeKsic11(c) }));
      return { code: k10, plus, name, ntsName: k || undefined, detail: y || undefined, k11 };
    });
    const hits = links.flatMap((l) => l.k11);
    const levels = new Set(hits.map((h) => h.level));
    const mixed = levels.size > 1;
    // 연계된 11차 코드의 판정이 갈리면(예: 10차 63999 → 11차 63999 일부·63992 해당) 어느 쪽인지 세부 업종을 봐야 하므로 '일부'로 본다.
    const level: BizCodeResult["level"] = !hits.length ? "unknown" : mixed ? "part" : [...levels][0];
    const first = links[0];
    return { code, found: true, title: first?.ntsName ?? first?.name, links, level, mixed };
  }

  return {
    lookupBizCode,
    judgeKsic11,
    allBizCodes: () => [...NTS.keys()],
    ksic10To11: (code: string): [string, string][] => K10_TO_11.get(code) ?? [],
    sources: {
      nts: { label: ntsData.source, url: ntsData.url },
      k11: { label: k11Data.source, url: k11Data.url },
      kosmes: { label: data.kosmes.source, url: data.kosmes.url },
    },
  };
}
