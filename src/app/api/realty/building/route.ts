import { NextResponse, type NextRequest } from "next/server";
import { isPnu } from "@/lib/realty/pnu";
import { getAttachedLots, getBuildings, getFloors, getRecap } from "@/lib/realty/buildingHub";

// 건물 정보(건축물대장 표제부)와 부수토지(부속지번). GET /api/realty/building?pnu=…&ld=법정동이름[&floors=1]
// 공공데이터포털 키는 서버에만 둔다. 가격(브이월드)은 브라우저가 직접 부른다.
const CACHE = "public, s-maxage=86400, stale-while-revalidate=604800";

export async function GET(req: NextRequest) {
  const pnu = req.nextUrl.searchParams.get("pnu") ?? "";
  if (!isPnu(pnu)) return NextResponse.json({ error: "pnu" }, { status: 400 });
  // only=floors 면 층별개요만 (건물 정보 표의 층별 펼치기)
  if (req.nextUrl.searchParams.get("only") === "floors") {
    const floors = await getFloors(pnu);
    return NextResponse.json({ floors }, { headers: { "Cache-Control": floors.source === "error" ? "no-store" : CACHE } });
  }
  const ld = (req.nextUrl.searchParams.get("ld") ?? "").slice(0, 60);
  // floors=1 이면 층별개요도 (건물 기준시가 계산기만 쓴다)
  const withFloors = req.nextUrl.searchParams.get("floors") === "1";
  const [lots, buildings, recap, floors] = await Promise.all([getAttachedLots(pnu, ld), getBuildings(pnu), getRecap(pnu), withFloors ? getFloors(pnu) : Promise.resolve(undefined)]);
  return NextResponse.json(
    { lots, buildings, recap, ...(floors ? { floors } : {}) },
    // 한 가지라도 조회 실패면 캐시하지 않는다(실패가 하루 동안 다른 이용자에게도 남지 않게)
    { headers: { "Cache-Control": [lots, buildings, recap, floors].some((f) => f?.source === "error") ? "no-store" : CACHE } },
  );
}
