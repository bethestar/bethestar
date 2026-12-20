import { NextResponse, type NextRequest } from "next/server";
import { isPnu } from "@/lib/realty/pnu";
import { addMonths, aptTradesConfigured, getAptTrades } from "@/lib/realty/aptTrades";
import { todayKst } from "@/lib/realty/regions";

// 아파트 매매 실거래가. GET /api/realty/trades?pnu=…&name=단지명[&from=YYYY-MM-DD&to=YYYY-MM-DD] (기간 없으면 최근 12개월, 최대 24개월)
// 공공데이터포털 키는 서버에만 둔다.
export async function GET(req: NextRequest) {
  const pnu = req.nextUrl.searchParams.get("pnu") ?? "";
  if (!isPnu(pnu)) return NextResponse.json({ error: "pnu" }, { status: 400 });
  const name = (req.nextUrl.searchParams.get("name") ?? "").slice(0, 60);
  const today = todayKst();
  const ok = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const to = ok(req.nextUrl.searchParams.get("to")) || today;
  const end = to > today ? today : to;
  const from = ok(req.nextUrl.searchParams.get("from")) || `${addMonths(today, -11).slice(0, 8)}01`;
  // 키가 없으면(로컬 화면 확인용) 예시 자료
  if (!aptTradesConfigured)
    return NextResponse.json({
      source: "demo",
      data: ([
        { date: "2026-11-20", complex: "예시아파트", dong: "101", floor: "12", area: 84.9, amount: 1_650_000_000 },
        { date: "2026-10-03", complex: "예시아파트", dong: "", floor: "5", area: 84.97, amount: 1_590_000_000 },
        { date: "2026-08-14", complex: "예시아파트", dong: "102", floor: "20", area: 114.5, amount: 2_100_000_000 },
        { date: "2025-12-02", complex: "예시아파트", dong: "", floor: "8", area: 84.9, amount: 1_480_000_000 },
      ]).filter((t) => t.date >= from && t.date <= end),
    });
  try {
    const data = await getAptTrades(pnu, from, end, name);
    return NextResponse.json({ data, source: "live" }, { headers: { "Cache-Control": "public, s-maxage=43200, stale-while-revalidate=86400" } });
  } catch (e) {
    return NextResponse.json({ data: [], source: "error", message: e instanceof Error ? e.message : "조회 실패" });
  }
}
