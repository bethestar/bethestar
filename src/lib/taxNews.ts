import { unstable_cache } from "next/cache";
import { lawSearch, TAX_LAW_IDS } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { otherLawCategories, taxLaws } from "@/lib/menuData";
import { NTS_PRESS_LIST_URL, parseNtsPressList, type PressItem } from "./ntsPress";

// 홈 화면 "세무 소식"의 자료.
// - 국세청 보도자료: 국세청 누리집 보도자료 게시판 목록에서 제목·담당부서·날짜·글 번호만 읽고, 본문은 국세청 글로 링크한다.
//   (정책브리핑 RSS는 2026.7.1 제공 중단, 국세청 게시판에는 RSS가 없다 — 2026-12-10 확인)
// - 세법 개정·시행: 국가법령정보센터 Open API 현행법령(시행일) 목록(target=eflaw)을 법령ID(LID)별로 조회한다.

export { NTS_PRESS_LIST_URL, type PressItem } from "./ntsPress";

export const getNtsPress = unstable_cache(
  async (): Promise<PressItem[]> => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 15_000);
    try {
      const res = await fetch(NTS_PRESS_LIST_URL, {
        cache: "no-store",
        signal: ac.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; semuin-news/1.0)", "Accept-Language": "ko" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = parseNtsPressList(await res.text());
      if (items.length === 0) throw new Error("목록을 읽지 못함");
      return items;
    } finally {
      clearTimeout(timer);
    }
  },
  ["tax-news", "nts-press", "v1"],
  { revalidate: 3600 },
);

// ───────────────────────── 세법 개정·시행 ─────────────────────────

export interface LawChange {
  lawId: string;
  name: string;
  kind: string; // 일부개정·타법개정·전부개정·제정…
  promulgatedAt: string; // YYYY-MM-DD
  promulgationNo: string;
  effectiveAt: string[]; // 이 공포본의 시행일(여럿일 수 있음), 오름차순
  href: string; // 사이트 안 본문 주소
}

interface Target {
  id: string;
  name: string;
  href: string;
}

const TAX_SECTION: Record<string, string> = { law: "law", decree: "enforcement-decree", rule: "enforcement-rules" };
const TAX_RELATED_CATEGORIES = ["local-tax", "other-tax-related", "tax-procedure-law"];

/** 세법 메뉴(9개 세법의 법·시행령·시행규칙) + 지방세·기타 국세·조세절차 분야 법령. */
export function newsTargets(): Target[] {
  const out: Target[] = [];
  for (const law of taxLaws) {
    const ids = TAX_LAW_IDS[law.id];
    if (!ids) continue;
    for (const lv of ["law", "decree", "rule"] as const) {
      out.push({ id: ids[lv].id, name: ids[lv].name, href: `/tax/${law.id}/${TAX_SECTION[lv]}` });
    }
  }
  for (const cat of otherLawCategories.filter((c) => TAX_RELATED_CATEGORIES.includes(c.id))) {
    for (const law of cat.laws) {
      for (const doc of OTHER_LAW_DOCS[law.id] ?? []) {
        out.push({ id: doc.id, name: doc.name, href: `/other-laws/${cat.id}/${law.id}?tab=${doc.key}` });
      }
    }
  }
  const seen = new Set<string>();
  return out.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}

type Raw = Record<string, unknown>;
const ymd = (v: unknown) => {
  const s = String(v ?? "");
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : "";
};

/**
 * eflaw 목록(공포본×시행일 한 줄씩)을 조건으로 받아 대상 법령만 남기고, 같은 공포본(법령일련번호)은 하나로 묶는다.
 * 한 번에 100줄씩, 최대 MAX_PAGES쪽까지.
 */
const MAX_PAGES = 10;
async function searchChanges(params: Record<string, string>, targets: Map<string, Target>): Promise<LawChange[]> {
  const byMst = new Map<string, LawChange>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const json = (await lawSearch({ target: "eflaw", display: 100, page, ...params })) as Raw;
    const box = (json?.["LawSearch"] ?? {}) as Raw;
    const list = (box["law"] ?? []) as Raw | Raw[];
    const rows = Array.isArray(list) ? list : [list];
    for (const r of rows) {
      const t = targets.get(String(r["법령ID"] ?? ""));
      if (!t) continue;
      const mst = String(r["법령일련번호"] ?? "");
      const promulgatedAt = ymd(r["공포일자"]);
      const eff = ymd(r["시행일자"]);
      if (!mst || !promulgatedAt) continue;
      const cur = byMst.get(mst) ?? {
        lawId: t.id,
        name: String(r["법령명한글"] ?? "").trim() || t.name,
        kind: String(r["제개정구분명"] ?? "").trim(),
        promulgatedAt,
        promulgationNo: String(r["공포번호"] ?? "").trim(),
        effectiveAt: [],
        href: t.href,
      };
      if (eff && !cur.effectiveAt.includes(eff)) cur.effectiveAt.push(eff);
      byMst.set(mst, cur);
    }
    const total = Number(box["totalCnt"] ?? 0);
    if (rows.length < 100 || page * 100 >= total) break;
  }
  // 타법개정·타법폐지(다른 법이 바뀌면서 문구만 따라 고친 것)는 뺀다 — 사용자 결정 2026-12-10.
  return [...byMst.values()]
    .filter((c) => !c.kind.startsWith("타법"))
    .map((c) => ({ ...c, effectiveAt: c.effectiveAt.sort() }));
}

const compact = (d: string) => d.replace(/-/g, "");

/** today 기준: 최근 recentDays일 안에 공포된 개정 + 앞으로 upcomingDays일 안에 시행되는 개정. */
export const getLawChanges = unstable_cache(
  async (today: string, recentDays: number, upcomingDays: number): Promise<{ recent: LawChange[]; upcoming: LawChange[] }> => {
    const targets = new Map(newsTargets().map((t) => [t.id, t]));
    const [recent, upcoming] = await Promise.all([
      searchChanges({ ancYd: `${compact(shiftDays(today, -recentDays))}~${compact(today)}`, sort: "ddes" }, targets),
      searchChanges({ efYd: `${compact(shiftDays(today, 1))}~${compact(shiftDays(today, upcomingDays))}`, sort: "efasc" }, targets),
    ]);
    return { recent, upcoming };
  },
  ["tax-news", "law-changes", "v1"],
  { revalidate: 21600 },
);

/** 최근 공포(공포일 최근 N일, 최신순). */
export function recentlyPromulgated(all: LawChange[], today: string, days: number): LawChange[] {
  const from = shiftDays(today, -days);
  return all
    .filter((c) => c.promulgatedAt >= from && c.promulgatedAt <= today)
    .sort((a, b) => b.promulgatedAt.localeCompare(a.promulgatedAt) || a.name.localeCompare(b.name, "ko"));
}

export interface UpcomingGroup {
  date: string; // 시행일
  laws: { name: string; href: string; count: number }[];
}

/** 곧 시행(오늘 뒤 N일 안의 시행일). 시행일별로, 그 안에서 법령별 개정 건수로 묶는다. */
export function upcomingEffective(all: LawChange[], today: string, days: number): UpcomingGroup[] {
  const to = shiftDays(today, days);
  const byDate = new Map<string, Map<string, { name: string; href: string; count: number }>>();
  for (const c of all) {
    for (const d of c.effectiveAt) {
      if (d <= today || d > to) continue;
      const laws = byDate.get(d) ?? new Map();
      const cur = laws.get(c.lawId) ?? { name: c.name, href: c.href, count: 0 };
      cur.count++;
      laws.set(c.lawId, cur);
      byDate.set(d, laws);
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, laws]) => ({ date, laws: [...laws.values()] }));
}

export function shiftDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
