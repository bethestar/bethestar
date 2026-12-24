import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient } from "@/lib/closeAlerts";
import type { TribunalDetail, TribunalSummary } from "@/lib/lawGoKr";

// 최근 조세심판원 결정 보관소 (supabase/migrations/0025_tribunal_db.sql).
// 여러 낱말 검색은 본문을 열어 봐야 해서 법제처만 쓰면 20~40초 걸린다. 최근 결정은 여기서 바로 찾는다.
// 표가 없거나 응답이 늦으면 null 을 돌려주고, 부르는 쪽은 법제처만 쓰는 방식으로 돌아간다.

const TIMEOUT = 6_000;

export interface TribunalDbHits {
  /** 이 날짜부터의 결정은 빠짐없이 들어 있다 (YYYY-MM-DD) */
  since: string;
  total: number;
  items: TribunalSummary[];
}

export const squashText = (s: string) => s.replace(/\s+/g, "");

/** 결정문 원문 저장 이름 (lawStore). 법제처가 멈췄을 때 상세 화면이 읽는다. */
export const tribunalStoreKey = (id: string) => `tt/${id}`;

/** 검색용 글. searchTribunalAllTerms 가 본문을 확인할 때 보는 칸과 같다. */
export function tribunalSearchText(it: TribunalSummary, d: TribunalDetail | null): string {
  const parts = [it.name, it.claimNo];
  if (d) parts.push(d.name, d.claimNo, d.summary, d.order, d.claim, d.reason, d.relatedLaws, d.refDecisions);
  return squashText(parts.join(" ")).replace(/\0/g, "");
}

type HitRow = { id: number; name: string; claim_no: string; decided_at: string; kind: string };

/** 낱말이 모두 든 최근 결정. 아직 채우지 않았거나 읽지 못하면 null. */
export async function searchTribunalDb(terms: string[]): Promise<TribunalDbHits | null> {
  const words = terms.map(squashText).filter(Boolean);
  const db = adminClient();
  if (!db || !words.length) return null;
  try {
    const { data, error } = await db.rpc("tt_search", { terms: words }).abortSignal(AbortSignal.timeout(TIMEOUT));
    if (error) throw new Error(error.message);
    const r = data as { since: string | null; total: number; items: HitRow[] } | null;
    if (!r?.since) return null;
    return {
      since: r.since,
      total: r.total,
      items: r.items.map((h) => ({ id: String(h.id), name: h.name, claimNo: h.claim_no, decidedAt: h.decided_at, kind: h.kind })),
    };
  } catch (err) {
    console.error("[tribunalDb] search failed:", err instanceof Error ? err.message : "error");
    return null;
  }
}

/** 본문 없이 들어간 결정 번호(다시 받을 것). 결정문에는 늘 "청구"가 있어(수집 목록을 받는 낱말) 없으면 본문을 못 받은 것이다. */
export async function bodylessTribunalIds(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from("tt_decisions").select("id").not("body", "like", "%청구%");
  if (error) {
    // 다시 받기만 미룬다. 새 결정 수집은 이어 간다.
    console.error("[tribunalDb] bodyless failed:", error.message);
    return new Set();
  }
  return new Set((data as { id: number }[]).map((r) => String(r.id)));
}

/** 주어진 결정 가운데 보관소에 있는 번호. 읽지 못하면 null. */
export async function knownTribunalIds(ids: string[]): Promise<Set<string> | null> {
  const db = adminClient();
  if (!db) return null;
  if (!ids.length) return new Set();
  try {
    const { data, error } = await db.rpc("tt_known", { ids: ids.map(Number) }).abortSignal(AbortSignal.timeout(TIMEOUT));
    if (error) throw new Error(error.message);
    return new Set((data as number[]).map(String));
  } catch (err) {
    console.error("[tribunalDb] known failed:", err instanceof Error ? err.message : "error");
    return null;
  }
}
