import { NextResponse, type NextRequest } from "next/server";
import { lookupFx } from "@/lib/fxRates";
import { addDays } from "@/lib/calc/fx";
import { todayKst } from "@/lib/realty/regions";

// 기준일 환율. GET /api/fx?date=2026-12-18 → 그날(고시가 없으면 직전 고시일)의 모든 통화 환율.
// 외화 금액은 받지 않는다(환산은 브라우저에서 한다). 지난 날짜는 바뀌지 않으므로 CDN 에 오래 둔다.
export async function GET(req: NextRequest) {
  const r = await lookupFx(req.nextUrl.searchParams.get("date") ?? "");
  if (!r.ok) {
    const status = r.code === "date" ? 400 : r.code === "future" || r.code === "pending" || r.code === "none" ? 200 : 503;
    return NextResponse.json(r, { status, headers: { "Cache-Control": "no-store" } });
  }
  // 한국은행 통화가 빠진 답(partial)은 오래 두지 않는다
  const settled = !r.gap && !r.partial && r.date < addDays(todayKst(), -7);
  return NextResponse.json(r, { headers: { "Cache-Control": settled ? "public, max-age=86400, s-maxage=2592000" : "public, max-age=600, s-maxage=3600" } });
}
