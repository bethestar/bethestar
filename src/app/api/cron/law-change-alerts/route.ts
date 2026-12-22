import { NextResponse, type NextRequest } from "next/server";
import { adminClient, koreaToday, sendMail } from "@/lib/closeAlerts";
import { lawApiConfigured } from "@/lib/lawGoKr";
import { getAllChangedArticles } from "@/lib/lawChanges";
import { composeLawMail, newItemsFor, nextNotified, type LawAlertSub } from "@/lib/lawChangeAlerts";

// 주 1회 Vercel Cron 이 부른다(vercel.json crons, 월요일 한국 시간 오전 8시 무렵).
// Authorization: Bearer <CRON_SECRET> 가 맞을 때만 보낸다. CRON_SECRET 이 없으면 아무도 부를 수 없다.
// 시행예정 개정 목록을 처음 만드는 판은 오래 걸려(법령 전체를 받아 견줌) 넉넉히 기다리고, 못 끝낸 판은 다음 주에 보낸다.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = adminClient();
  if (!db || !process.env.RESEND_API_KEY || !lawApiConfigured()) {
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }

  const today = koreaToday();
  const todayYmd = today.replace(/-/g, "");
  const { data, error } = await db
    .from("law_change_alert_subs")
    .select("user_id, email, unsub_token, notified, last_sent_on")
    .or(`last_sent_on.is.null,last_sent_on.lt.${today}`);
  if (error) {
    console.error("[cron law-change-alerts] read failed:", error.message);
    return NextResponse.json({ error: "read" }, { status: 500 });
  }
  const subs = (data ?? []) as LawAlertSub[];
  if (subs.length === 0) return NextResponse.json({ today, subs: 0 });

  const { items, pending } = await getAllChangedArticles(240_000);
  const { data: marks, error: bmErr } = await db
    .from("bookmarks")
    .select("user_id, ref_key")
    .eq("kind", "article")
    .in(
      "user_id",
      subs.map((s) => s.user_id),
    );
  if (bmErr) {
    console.error("[cron law-change-alerts] bookmarks read failed:", bmErr.message);
    return NextResponse.json({ error: "read" }, { status: 500 });
  }
  const byUser = new Map<string, Set<string>>();
  for (const m of (marks ?? []) as { user_id: string; ref_key: string }[]) {
    byUser.set(m.user_id, (byUser.get(m.user_id) ?? new Set()).add(m.ref_key));
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const sub of subs) {
    const fresh = newItemsFor(sub, byUser.get(sub.user_id) ?? new Set(), items);
    if (fresh.length === 0) {
      skipped++;
      continue;
    }
    const ok = await sendMail(sub.email, composeLawMail(sub, fresh));
    if (ok) {
      sent++;
      await db
        .from("law_change_alert_subs")
        .update({ last_sent_on: today, notified: nextNotified(sub.notified ?? [], fresh, todayYmd) })
        .eq("user_id", sub.user_id);
    } else failed++;
  }
  console.log(`[cron law-change-alerts] ${today} items=${items.length} pending=${pending} sent=${sent} skipped=${skipped} failed=${failed}`);
  return NextResponse.json({ today, items: items.length, pending, sent, skipped, failed });
}
