import { NextResponse, type NextRequest } from "next/server";
import { isPnu } from "@/lib/realty/pnu";
import { getCommercialPrices } from "@/lib/realty/commercial";

// 상업용건물·오피스텔 기준시가(DB). GET /api/realty/commercial?pnu=…&latest=1  또는  &dong=&floor=&ho=
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const pnu = sp.get("pnu") ?? "";
  if (!isPnu(pnu)) return NextResponse.json({ error: "pnu" }, { status: 400 });
  const cut = (k: string) => (sp.has(k) ? (sp.get(k) ?? "").slice(0, 40) : undefined);
  const r = sp.get("latest") === "1" ? await getCommercialPrices(pnu, { latestOnly: true }) : await getCommercialPrices(pnu, { dong: cut("dong"), floor: cut("floor"), ho: cut("ho") });
  return NextResponse.json(r, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
