import { NextResponse, type NextRequest } from "next/server";
import { searchStocks } from "@/lib/stockPrices";

// GET /api/stock/search?q=이름·코드&date=평가기준일 → 그때 상장돼 있던 종목 12개까지.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const r = await searchStocks(p.get("q") ?? "", p.get("date") ?? "");
  if (!r.ok) return NextResponse.json(r, { status: r.code === "input" ? 400 : r.code === "none" ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(r, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=21600" } });
}
