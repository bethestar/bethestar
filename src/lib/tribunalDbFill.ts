import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchTribunalDetail, fetchTribunalList, WAIT_FILL, type TribunalDetail, type TribunalSummary } from "@/lib/lawGoKr";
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
/** 이만큼 연달아 못 받으면 법제처나 DB 가 멈춘 것으로 보고 그날은 그만둔다. */
const MAX_MISSED = 3;
/** 다시 부르기 전에 쉬는 시간. 법제처는 잠깐 오류 응답을 주다가 돌아올 때가 있다. */
const PAUSES = [2_000, 6_000];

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
  /** 목록이나 DB 가 안 돼 건너뛴 쪽 수 */
  skipped: number;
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

/** 실패하면 잠깐 쉬었다가 다시 한다. 시간이 다 됐거나 끝내 안 되면 마지막 오류를 던진다. */
async function retry<T>(until: number, run: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await run();
    } catch (e) {
      if (i >= PAUSES.length || Date.now() + PAUSES[i] >= until) throw e;
      await new Promise((done) => setTimeout(done, PAUSES[i]));
    }
  }
}

export async function fillTribunalDb(db: SupabaseClient, budgetMs: number, limits = FILL_LIMITS): Promise<FillResult> {
  const until = Date.now() + budgetMs;
  let st = await status(db);
  let added = 0;
  let removed = 0;
  let failed = 0;
  let skipped = 0;
  let stopped = st.db_bytes >= limits.db;
  /** 맨 앞 쪽부터 빠짐없이 들어간 마지막 의결일 */
  let reached: string | null = null;
  let whole = true;
  let listEnd = false;

  // 본문 없이 들어간 결정은 없는 것으로 보고 다시 받는다.
  const bodyless = await bodylessTribunalIds(db);

  const isFull = () => st.live_bytes >= limits.live || st.table_bytes >= limits.table;

  /** 연달아 실패한 쪽 수 */
  let missed = 0;
  /** 법제처가 알려 준 목록 전체 건수 */
  let total = 0;

  for (let page = 1; !stopped && page <= MAX_PAGES && Date.now() < until; page++) {
    let items: TribunalSummary[];
    let full: boolean;
    try {
      const list = await retry(until, async () => {
        const l = await inLane("refresh", () => fetchTribunalList(LIST_WORD, page, PER_PAGE));
        // 목록이 남았는데 빈 쪽이 오면 끝이 아니라 잘못 온 응답이다.
        if (!l.items.length && total > (page - 1) * PER_PAGE) throw new Error("empty list page");
        return l;
      });
      total = Math.max(total, list.total);
      items = list.items.filter((it) => /^\d+$/.test(it.id) && /^\d{4}-\d\d-\d\d$/.test(it.decidedAt));
      if (!items.length) {
        listEnd = true;
        break;
      }
      const known = await retry(until, async () => {
        const k = await knownTribunalIds(items.map((it) => it.id));
        if (!k) throw new Error("tt_known failed");
        return k;
      });
      // 가득 찼으면 가진 것보다 새 결정만 받고, 아래에서 오래된 것을 그만큼 뺀다.
      full = isFull();
      const want = items.filter((it) => (!known.has(it.id) || bodyless.has(it.id)) && (!full || !st.oldest || it.decidedAt > st.oldest));

      const got = await fetchBodies(want, until);
      failed += got.failed;
      if (got.rows.length < want.length) whole = false;
      if (got.rows.length) {
        await retry(until, async () => {
          const { error } = await db.from("tt_decisions").upsert(got.rows);
          if (error) throw new Error(`insert: ${error.message}`);
        });
        added += got.rows.length;
        st = await retry(until, () => status(db));
        stopped = st.db_bytes >= limits.db;
      }
      missed = 0;
    } catch (e) {
      // 이 쪽은 다음 날 다시 받는다. 한 쪽 때문에 그날 수집을 멈추지 않되, 연달아 안 되면 그만둔다.
      console.error(`[tribunalDbFill] page ${page} skipped:`, e instanceof Error ? e.message : "error");
      skipped++;
      whole = false;
      if (++missed >= MAX_MISSED) break;
      continue;
    }
    const last = items[items.length - 1].decidedAt;
    const atEnd = full && st.oldest !== null && last <= st.oldest; // 가득 찬 뒤에는 가진 데까지만 훑는다
    if (whole) reached = atEnd ? st.oldest : last;
    if (atEnd) break;
    if (page * PER_PAGE >= total) {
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
    skipped,
    since: st.since,
    count: st.count,
    tableMB: Math.round(st.table_bytes / 1e6),
    dbMB: Math.round(st.db_bytes / 1e6),
    stopped: stopped || st.db_bytes >= limits.db,
    alertedAt: st.alerted_at,
  };
}

/**
 * 본문을 받아 표에 넣을 줄로 만든다. 원문은 저장소에도 둔다. 시간이 다 되면 받은 데까지만.
 * 못 받은 것은 나머지를 다 받은 뒤 한 번 더 받아 보고, 그래도 안 되면 다음 날 다시 받는다.
 */
async function fetchBodies(items: TribunalSummary[], until: number) {
  const rows: { id: number; name: string; claim_no: string; decided_at: string; kind: string; body: string }[] = [];
  const round = async (list: TribunalSummary[]) => {
    const missed: TribunalSummary[] = [];
    let next = 0;
    const worker = async () => {
      while (next < list.length && Date.now() < until) {
        const it = list[next++];
        let d: TribunalDetail | null;
        try {
          d = await inLane("refresh", () => fetchTribunalDetail(it.id, WAIT_FILL));
        } catch {
          missed.push(it);
          continue;
        }
        if (d) await writeStored(tribunalStoreKey(it.id), { ...d, claimNo: d.claimNo || it.claimNo });
        rows.push({ id: Number(it.id), name: it.name, claim_no: it.claimNo, decided_at: it.decidedAt, kind: it.kind, body: tribunalSearchText(it, d) });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return missed;
  };
  let missed = await round(items);
  if (missed.length && Date.now() + PAUSES[0] < until) {
    await new Promise((done) => setTimeout(done, PAUSES[0]));
    missed = await round(missed);
  }
  if (missed.length) console.error("[tribunalDbFill] bodies failed:", missed.slice(0, 10).map((it) => it.id).join(","));
  return { rows, failed: missed.length };
}
