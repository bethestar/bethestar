import type { NextRequest } from "next/server";
import { searchAddress } from "@/lib/realty/vworld";

// 주소 입력 중 후보 목록. GET /api/realty/address?q=대치동 316
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  const r = await searchAddress(q);
  return Response.json(
    { items: r.data.slice(0, 10), source: r.source, message: r.message ?? "" },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
