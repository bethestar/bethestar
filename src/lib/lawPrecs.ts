import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// 조문별 판례 색인 (scripts/build-law-precs.mjs → src/data/law-precs/<세목 id>.json).
// 판례 본문의 "참조조문" 에 그 조문이 적힌 대법원 판례만 모은다. 파일이 없는 세목은 판례 칩을 띄우지 않는다.
// 서버에서 파일로 읽으므로 next.config.ts 의 outputFileTracingIncludes 에 이 폴더를 넣어 두었다.

export type PrecLevel = "law" | "decree" | "rule";

interface PrecCaseRaw {
  no: string;
  name: string;
  date: string;
  court: string;
  holdings: string;
  refs: string;
}

/** [판례일련번호, 항·호 ("제1항 제1호 · 제5항"), 옛 법만 인용했으면 1] */
type IndexEntry = [string, string, 0 | 1];

interface PrecFile {
  version: 1;
  menuId: string;
  names: Record<PrecLevel, string>;
  builtAt: string;
  index: Record<PrecLevel, Record<string, IndexEntry[]>>;
  cases: Record<string, PrecCaseRaw>;
}

/** 화면에 보내는 판례 한 건 */
export interface ArticlePrec {
  id: string;
  no: string;
  name: string;
  date: string;
  court: string;
  /** 이 조문 중 인용한 항·호 */
  detail: string;
  /** 옛 법(구 ○○법)만 인용 */
  old: boolean;
  holdings: string;
}

const MENU_ID = /^[a-z-]+$/;
const files = new Map<string, Promise<PrecFile | null>>();

function load(menuId: string): Promise<PrecFile | null> {
  if (!MENU_ID.test(menuId)) return Promise.resolve(null);
  let p = files.get(menuId);
  if (!p) {
    p = readFile(join(process.cwd(), "src", "data", "law-precs", `${menuId}.json`), "utf8")
      .then((t) => JSON.parse(t) as PrecFile)
      .catch(() => null);
    files.set(menuId, p);
  }
  return p;
}

/** 조문 앵커 → 판례 수. 색인이 없으면 undefined. */
export async function getPrecCounts(menuId: string, level: PrecLevel): Promise<Record<string, number> | undefined> {
  const f = await load(menuId);
  const idx = f?.index[level];
  if (!idx) return undefined;
  return Object.fromEntries(Object.entries(idx).map(([a, list]) => [a, list.length]));
}

/** 한 조문을 인용한 판례 (선고일 최신순) */
export async function getArticlePrecs(menuId: string, level: PrecLevel, anchor: string): Promise<{ items: ArticlePrec[]; builtAt: string } | null> {
  const f = await load(menuId);
  if (!f) return null;
  const list = f.index[level]?.[anchor] ?? [];
  return {
    builtAt: f.builtAt,
    items: list.flatMap(([id, detail, old]) => {
      const c = f.cases[id];
      return c ? [{ id, no: c.no, name: c.name, date: c.date, court: c.court, detail, old: old === 1, holdings: c.holdings }] : [];
    }),
  };
}
