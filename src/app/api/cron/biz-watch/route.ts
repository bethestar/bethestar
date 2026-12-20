import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/closeAlerts";
import { bizStatusConfigured, lookupBizStatus } from "@/lib/bizStatusServer";
import { diffNote, isMissing, snapshotOf, type WatchSnapshot } from "@/lib/bizWatch";

// 거래처 지켜보기: 하루 1번 Vercel Cron 이 부른다(vercel.json crons, 한국 시간 오전 7시대).
// Authorization: Bearer <CRON_SECRET> 가 맞을 때만 돈다. 지켜보는 번호를 모두 모아(같은 번호는 한 번) 100개씩 국세청에 다시 묻고,
// 상태·과세유형·폐업일이 바뀐 줄만 changed_at·change_note·unseen 을 고친다. 국세청 조회가 실패한 묶음은 바뀜으로 치지 않는다.
// 메일은 보내지 않는다(상단 종 알림 숫자로만 알림). 번호는 로그에 남기지 않는다.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Row = WatchSnapshot & { id: number; b_no: string };
const PAGE = 1000;
const LOOKUP_BATCH = 1000; // lookupBizStatus 가 안에서 100개씩 나눠 부른다

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = adminClient();
  if (!db || !bizStatusConfigured) return NextResponse.json({ error: "not configured" }, { status: 503 });

  // 1) 지켜보는 줄 모두 읽기(1,000줄씩)
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("biz_watch")
      .select("id, b_no, stt_cd, tax_type_cd, tax_type, end_dt")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) {
      console.error("[cron biz-watch] read failed:", error.message);
      return NextResponse.json({ error: "read" }, { status: 500 });
    }
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) break;
  }
  if (rows.length === 0) return NextResponse.json({ rows: 0 });

  // 2) 번호별로 한 번만 조회
  const numbers = [...new Set(rows.map((r) => r.b_no))];
  const result = new Map<string, ReturnType<typeof snapshotOf>>();
  let failedBatches = 0;
  for (let i = 0; i < numbers.length; i += LOOKUP_BATCH) {
    try {
      for (const r of await lookupBizStatus(numbers.slice(i, i + LOOKUP_BATCH))) {
        if (!isMissing(r)) result.set(r.bNo, snapshotOf(r));
      }
    } catch (e) {
      failedBatches++;
      console.error("[cron biz-watch] lookup failed:", e instanceof Error ? e.message : "error");
    }
  }

  // 3) 바뀐 줄은 하나씩, 그대로인 줄은 checked_at 만 한꺼번에
  const now = new Date().toISOString();
  const same: number[] = [];
  let changed = 0;
  let writeErrors = 0;
  for (const r of rows) {
    const next = result.get(r.b_no);
    if (!next) continue;
    const note = diffNote(r, next);
    if (!note) {
      same.push(r.id);
      continue;
    }
    const { error } = await db
      .from("biz_watch")
      .update({ ...next, checked_at: now, changed_at: now, change_note: note, unseen: true })
      .eq("id", r.id);
    if (error) writeErrors++;
    else changed++;
  }
  for (let i = 0; i < same.length; i += 500) {
    const { error } = await db.from("biz_watch").update({ checked_at: now }).in("id", same.slice(i, i + 500));
    if (error) writeErrors++;
  }

  const summary = { rows: rows.length, numbers: numbers.length, looked: result.size, changed, failedBatches, writeErrors };
  console.log("[cron biz-watch]", JSON.stringify(summary));
  return NextResponse.json(summary, { status: failedBatches || writeErrors ? 207 : 200 });
}
