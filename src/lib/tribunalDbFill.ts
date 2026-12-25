import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchTribunalDetail, fetchTribunalList, type TribunalDetail, type TribunalSummary } from "@/lib/lawGoKr";
import { inLane } from "@/lib/drfQueue";
import { removeStored, writeStored } from "@/lib/lawStore";
import { bodylessTribunalIds, knownTribunalIds, tribunalSearchText, tribunalStoreKey } from "@/lib/tribunalDb";

// 최근 조세심판원 결정 채우기: 최신순 목록을 앞에서부터 훑어 없는 결정만 받는다.
// 하룻밤에 다 못 채우면 다음 날 이어 간다(이미 있는 것은 건너뛰므로 처음부터 훑어도 된다).

/** 무료 한도(500MB)를 회원·글과 나눠 쓰므로 정한 상한 (2026-12-24 사용자 결정: 표 200MB, 전체 350MB 에서 멈춤). */
export const FILL_LIMITS = { table: 200e6, live: 180e6, db: 350e6 };
/** 목록을 받는 낱말. 결정문마다 들어 있는 말이고, 낱말 없이 부르는 목록은 확인하지 못했다. */
const LIST_WORD = "청구";
const PER_PAGE = 100;
const MAX_PAGES = 200;

interface Status {
  count: number;
  oldest: string | null;
  since: string | null;
  alerted_at: string | null;
  live_bytes: number;
  table_bytes: number;
  db_bytes: number;
}

export interface FillResult {
  added: number;
  removed: number;
  failed: number;
  since: string | null;
  count: number;
  tableMB: number;
  dbMB: number;
  /** 전체 DB 상한에 닿아 추가를 멈췄다 */
  stopped: boolean;
  alertedAt: string | null;
}

const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

async function status(db: SupabaseClient): Promise<Status> {
  const { data, error } = await db.rpc("tt_status");
  if (error || !data) throw new Error(`tt_status: ${error?.message ?? "no data"}`);
  return data as Status;
}

export async function fillTribunalDb(db: SupabaseClient, budgetMs: number, limits = FILL_LIMITS): Promise<FillResult> {
  const until = Date.now() + budgetMs;
  let st = await status(db);
  let added = 0;
  let removed = 0;
  let failed = 0;
  let stopped = st.db_bytes >= limits.db;
  /** 맨 앞 쪽부터 빠짐없이 들어간 마지막 의결일 */
  let reached: string | null = null;
  let whole = true;
  let listEnd = false;

  // 본문 없이 들어간 결정은 없는 것으로 보고 다시 받는다.
  const bodyless = await bodylessTribunalIds(db);

  const isFull = () => st.live_bytes >= limits.live || st.table_bytes >= limits.table;

  for (let page = 1; !stopped && page <= MAX_PAGES && Date.now() < until; page++) {
    const list = await inLane("refresh", () => fetchTribunalList(LIST_WORD, page, PER_PAGE));
    const items = list.items.filter((it) => /^\d+$/.test(it.id) && /^\d{4}-\d\d-\d\d$/.test(it.decidedAt));
    if (!items.length) {
      listEnd = true;
      break;
    }
    const known = await knownTribunalIds(items.map((it) => it.id));
    if (!known) throw new Error("tt_known failed");
    // 가득 찼으면 가진 것보다 새 결정만 받고, 아래에서 오래된 것을 그만큼 뺀다.
    const full = isFull();
    const want = items.filter((it) => (!known.has(it.id) || bodyless.has(it.id)) && (!full || !st.oldest || it.decidedAt > st.oldest));

    const got = await fetchBodies(want, until);
    failed += got.failed;
    if (got.rows.length) {
      const { error } = await db.from("tt_decisions").upsert(got.rows);
      if (error) throw new Error(`insert: ${error.message}`);
      added += got.rows.length;
      st = await status(db);
      stopped = st.db_bytes >= limits.db;
    }
    if (got.rows.length < want.length) whole = false;
    const last = items[items.length - 1].decidedAt;
    const atEnd = full && st.oldest !== null && last <= st.oldest; // 가득 찬 뒤에는 가진 데까지만 훑는다
    if (whole) reached = atEnd ? st.oldest : last;
    if (atEnd) break;
    if (items.length < PER_PAGE) {
      listEnd = true;
      break;
    }
  }

  // 같은 날 결정이 다음 쪽으로 이어질 수 있어 마지막 날의 다음 날부터를 "빠짐없음"으로 본다.
  if (reached) {
    // 전에 더 옛날까지 채워 두었으면 그 날짜를 지킨다(시간이 다 돼 중간까지만 훑은 날).
    const seen = listEnd ? reached : nextDay(reached);
    const since = st.since && st.since < seen ? st.since : seen;
    const { error } = await db.from("tt_state").update({ since, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error(`state: ${error.message}`);
  }

  if (st.count && st.live_bytes > limits.live) {
    const n = Math.ceil((st.live_bytes - limits.live) / (st.live_bytes / st.count));
    const { data, error } = await db.rpc("tt_trim", { n });
    if (error) throw new Error(`tt_trim: ${error.message}`);
    const ids = (data as number[]).map(String);
    removed = ids.length;
    await removeStored(ids.map(tribunalStoreKey));
  }

  st = await status(db);
  return {
    added,
    removed,
    failed,
    since: st.since,
    count: st.count,
    tableMB: Math.round(st.table_bytes / 1e6),
    dbMB: Math.round(st.db_bytes / 1e6),
    stopped: stopped || st.db_bytes >= limits.db,
    alertedAt: st.alerted_at,
  };
}

/** 본문을 받아 표에 넣을 줄로 만든다. 원문은 저장소에도 둔다. 시간이 다 되면 받은 데까지만. */
async function fetchBodies(items: TribunalSummary[], until: number) {
  const rows: { id: number; name: string; claim_no: string; decided_at: string; kind: string; body: string }[] = [];
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < items.length && Date.now() < until) {
      const it = items[next++];
      let d: TribunalDetail | null;
      try {
        d = await inLane("refresh", () => fetchTribunalDetail(it.id));
      } catch {
        failed++; // 다음 날 다시 받는다
        continue;
      }
      if (d) await writeStored(tribunalStoreKey(it.id), { ...d, claimNo: d.claimNo || it.claimNo });
      rows.push({ id: Number(it.id), name: it.name, claim_no: it.claimNo, decided_at: it.decidedAt, kind: it.kind, body: tribunalSearchText(it, d) });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { rows, failed };
}
