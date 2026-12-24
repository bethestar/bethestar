import type { NextRequest } from "next/server";
import { lawApiConfigured } from "@/lib/lawGoKr";
import { koreaYmd } from "@/lib/lawChanges";
import { getArticleAt, getArticleHistory, joCode } from "@/lib/lawHistory";

// 조문 연혁 (조문 제목 옆 "연혁" 칩을 눌렀을 때만 부른다).
// GET /api/law-history?id=<법령ID>&a=<앵커 a89>               → 그 조문이 바뀐 판 목록
// GET /api/law-history?id=<법령ID>&a=a89&m=<법령일련번호>&e=<조문 시행일>&f=<판 시행일> → 그 판의 조문 본문
// 지난 판 본문은 바뀌지 않으므로 CDN 에 오래 두고, 목록과 시행 전 판 본문은 하루마다 새로 확인한다.
// 어떤 법령의 연혁을 처음 여는 때는 시행 전 공포본의 부칙까지 받아 맞추므로 넉넉히 기다린다.
export const maxDuration = 60;

const DAILY = "public, s-maxage=86400, stale-while-revalidate=604800";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const id = sp.get("id") ?? "";
  const jo = joCode(sp.get("a") ?? "");
  const mst = sp.get("m");
  const efYd = sp.get("e");
  const fallback = sp.get("f") ?? undefined;
  if (!/^\d{1,10}$/.test(id) || !jo) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  if ((mst || efYd) && !(/^\d{1,10}$/.test(mst ?? "") && /^\d{8}$/.test(efYd ?? ""))) {
    return Response.json({ error: "잘못된 요청" }, { status: 400 });
  }
  if (fallback !== undefined && !/^\d{8}$/.test(fallback)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  if (!lawApiConfigured()) return Response.json({ error: "법령 API 설정이 필요해요" }, { status: 503 });
  try {
    if (mst && efYd) {
      const article = await getArticleAt(mst, efYd, jo, fallback);
      if (!article) return Response.json({ error: "그 판에서 조문을 찾지 못했어요" }, { status: 404 });
      return Response.json(
        { article },
        { headers: { "Cache-Control": efYd > koreaYmd() ? DAILY : "public, max-age=86400, s-maxage=31536000, immutable" } },
      );
    }
    const hist = await getArticleHistory(id, jo);
    return Response.json(hist, { headers: { "Cache-Control": hist.unchecked ? "public, s-maxage=60" : DAILY } });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "불러오지 못했어요" }, { status: 502 });
  }
}
