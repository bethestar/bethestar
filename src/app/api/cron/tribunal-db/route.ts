import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/closeAlerts";
import { lawApiConfigured } from "@/lib/lawGoKr";
import { lawStoreConfigured } from "@/lib/lawStore";
import { sendAdminMail } from "@/lib/moderationMail";
import { FILL_LIMITS, fillTribunalDb } from "@/lib/tribunalDbFill";

// 최근 조세심판원 결정 채우기: 하루 1번 Vercel Cron 이 부른다(vercel.json crons, 한국 시간 새벽 3시대).
// Authorization: Bearer <CRON_SECRET> 가 맞을 때만 돈다. 전체 DB 가 상한에 닿으면 더 넣지 않고 운영자에게 메일로 알린다(7일에 한 번).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BUDGET = 220_000;
const ALERT_EVERY = 7 * 24 * 60 * 60 * 1000;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = adminClient();
  if (!db || !lawApiConfigured() || !lawStoreConfigured()) return NextResponse.json({ error: "not configured" }, { status: 503 });
  try {
    const r = await fillTribunalDb(db, BUDGET);
    if (r.stopped && (!r.alertedAt || Date.now() - Date.parse(r.alertedAt) > ALERT_EVERY)) {
      const sent = await sendAdminMail(
        `[세무인] DB 용량이 ${r.dbMB}MB예요. 심판원 자료 추가를 멈췄어요`,
        `전체 DB가 ${r.dbMB}MB로, 정해 둔 ${Math.round(FILL_LIMITS.db / 1e6)}MB에 닿았어요(무료 한도 500MB).\n심판원 자료는 ${r.tableMB}MB이고 새 결정 추가를 멈췄어요. 회원·글에는 영향이 없어요.`,
      );
      if (sent) await db.from("tt_state").update({ alerted_at: new Date().toISOString() }).eq("id", 1);
    }
    console.log("[cron tribunal-db]", JSON.stringify(r));
    return NextResponse.json(r);
  } catch (e) {
    console.error("[cron tribunal-db] failed:", e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
