import { NextResponse, type NextRequest } from "next/server";
import { isPnu } from "@/lib/realty/pnu";
import { getAttachedLots, getBuildings, getRecap } from "@/lib/realty/buildingHub";

// 건물 정보(건축물대장 표제부)와 부수토지(부속지번). GET /api/realty/building?pnu=…&ld=법정동이름
// 공공데이터포털 키는 서버에만 둔다. 가격(브이월드)은 브라우저가 직접 부른다.
export async function GET(req: NextRequest) {
  const pnu = req.nextUrl.searchParams.get("pnu") ?? "";
  if (!isPnu(pnu)) return NextResponse.json({ error: "pnu" }, { status: 400 });
  const ld = (req.nextUrl.searchParams.get("ld") ?? "").slice(0, 60);
  const [lots, buildings, recap] = await Promise.all([getAttachedLots(pnu, ld), getBuildings(pnu), getRecap(pnu)]);
  return NextResponse.json(
    { lots, buildings, recap },
    { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}
