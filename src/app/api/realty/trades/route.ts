import { NextResponse, type NextRequest } from "next/server";
import { isPnu } from "@/lib/realty/pnu";
import { aptTradesConfigured, getAptTrades } from "@/lib/realty/aptTrades";

// 아파트 매매 실거래가(최근 12개월). GET /api/realty/trades?pnu=…&name=단지명
// 공공데이터포털 키는 서버에만 둔다.
export async function GET(req: NextRequest) {
  const pnu = req.nextUrl.searchParams.get("pnu") ?? "";
  if (!isPnu(pnu)) return NextResponse.json({ error: "pnu" }, { status: 400 });
  const name = (req.nextUrl.searchParams.get("name") ?? "").slice(0, 60);
  // 키가 없으면(로컬 화면 확인용) 예시 자료
  if (!aptTradesConfigured)
    return NextResponse.json({
      source: "demo",
      data: [
        { date: "2026-11-20", complex: "예시아파트", dong: "101", floor: "12", area: 84.9, amount: 1_650_000_000 },
        { date: "2026-10-03", complex: "예시아파트", dong: "", floor: "5", area: 84.97, amount: 1_590_000_000 },
        { date: "2026-08-14", complex: "예시아파트", dong: "102", floor: "20", area: 114.5, amount: 2_100_000_000 },
      ],
    });
  try {
    const data = await getAptTrades(pnu, 12, name);
    return NextResponse.json({ data, source: "live" }, { headers: { "Cache-Control": "public, s-maxage=43200, stale-while-revalidate=86400" } });
  } catch (e) {
    return NextResponse.json({ data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" });
  }
}
