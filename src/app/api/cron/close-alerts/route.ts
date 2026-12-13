import { NextResponse, type NextRequest } from "next/server";
import { adminClient, composeMail, itemsFor, koreaToday, sendMail, type AlertSub } from "@/lib/closeAlerts";

// 매일 한 번 Vercel Cron 이 부른다(vercel.json crons, 한국 시간 오전 8시 무렵).
// Authorization: Bearer <CRON_SECRET> 가 맞을 때만 보낸다. CRON_SECRET 이 없으면 아무도 부를 수 없다.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = adminClient();
  if (!db || !process.env.RESEND_API_KEY) {
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }

  const today = koreaToday();
  const { data, error } = await db
    .from("close_alert_subs")
    .select("user_id, email, who, days_before, unsub_token, last_sent_on")
    .or(`last_sent_on.is.null,last_sent_on.lt.${today}`);
  if (error) {
    console.error("[cron close-alerts] read failed:", error.message);
    return NextResponse.json({ error: "read" }, { status: 500 });
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const sub of (data ?? []) as AlertSub[]) {
    const { due, items } = itemsFor(sub, today);
    if (items.length === 0) {
      skipped++;
      continue;
    }
    const ok = await sendMail(sub.email, composeMail(sub, due, items));
    if (ok) {
      sent++;
      await db.from("close_alert_subs").update({ last_sent_on: today }).eq("user_id", sub.user_id);
    } else failed++;
  }
  console.log(`[cron close-alerts] ${today} sent=${sent} skipped=${skipped} failed=${failed}`);
  return NextResponse.json({ today, sent, skipped, failed });
}
