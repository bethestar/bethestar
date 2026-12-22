import type { NextRequest } from "next/server";
import { lawApiConfigured } from "@/lib/lawGoKr";
import { getChangeDetail, getChangeIndex, getUpcomingChips } from "@/lib/lawChanges";
import { TRACKED_LAW_IDS, type ChangeGroup } from "@/lib/lawChangeTargets";

// 연도별 세법 개정 (화면을 연 뒤에만 부른다: 첫 화면 HTML 에는 넣지 않는다).
// GET /api/law-changes?g=tax|realty              → 탭 하나의 시행일별 바뀐 조문 목록
// GET /api/law-changes?id=<법령ID>                → 법령 화면 조문 칩 (조문 앵커 → 시행일, 시행 전은 가장 가까운 날·모두 지났으면 가장 최근 날)
// GET /api/law-changes?id=<법령ID>&d=<시행일>&a=<앵커> → 조문 하나의 개정 전·후 비교와 근거 부칙
// 처음 견주는 판은 오래 걸려(법령 전체를 받음) 시간 안에 못 끝낸 판은 pending 으로 돌려주고 CDN 에 짧게만 둔다.

export const maxDuration = 60;

const FULL = "public, s-maxage=21600, stale-while-revalidate=604800";
const SHORT = "public, s-maxage=30";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const g = sp.get("g");
  const id = sp.get("id") ?? "";
  const d = sp.get("d");
  const a = sp.get("a");
  if (!lawApiConfigured()) return Response.json({ error: "법령 API 설정이 필요해요" }, { status: 503 });
  try {
    if (g) {
      if (g !== "tax" && g !== "realty") return Response.json({ error: "잘못된 요청" }, { status: 400 });
      const idx = await getChangeIndex(g as ChangeGroup, 45_000);
      return Response.json(idx, { headers: { "Cache-Control": idx.pending ? SHORT : FULL } });
    }
    if (!TRACKED_LAW_IDS.has(id)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
    if (d || a) {
      if (!/^\d{8}$/.test(d ?? "") || !/^a\d{1,4}(-\d{1,2})?$/.test(a ?? "")) return Response.json({ error: "잘못된 요청" }, { status: 400 });
      const detail = await getChangeDetail(id, d!, a!, 45_000);
      if (!detail) return Response.json({ error: "그 시행일에 바뀌는 조문을 찾지 못했어요" }, { status: 404 });
      return Response.json(detail, { headers: { "Cache-Control": FULL } });
    }
    const chips = await getUpcomingChips(id, 20_000);
    return Response.json(chips, { headers: { "Cache-Control": chips.pending ? SHORT : FULL } });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "불러오지 못했어요" }, { status: 502 });
  }
}
