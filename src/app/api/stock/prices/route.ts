import { NextResponse, type NextRequest } from "next/server";
import { addDays } from "@/lib/calc/fx";
import { SETTLE_DAYS, fullWindow } from "@/lib/calc/listedStock";
import { todayKst } from "@/lib/realty/regions";
import { lookupPrices } from "@/lib/stockPrices";

// GET /api/stock/prices?code=005930&date=2026-03-13 → 평가기준일 앞뒤 2개월의 일별 종가.
// 주식 수와 평가액은 받지 않는다(계산은 브라우저에서 한다). 기간이 다 지난 답은 바뀌지 않으므로 CDN에 오래 둔다.
export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? "";
  const r = await lookupPrices(req.nextUrl.searchParams.get("code") ?? "", date);
  if (!r.ok) return NextResponse.json(r, { status: r.code === "input" ? 400 : r.code === "quota" || r.code === "unavailable" ? 503 : 200, headers: { "Cache-Control": "no-store" } });
  const settled = fullWindow(date).to < addDays(todayKst(), -SETTLE_DAYS);
  return NextResponse.json(r, { headers: { "Cache-Control": settled ? "public, max-age=86400, s-maxage=2592000" : "public, max-age=600, s-maxage=1800" } });
}
