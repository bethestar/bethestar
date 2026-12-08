import type { NextRequest } from "next/server";
import { getArticlePrecs, type PrecLevel } from "@/lib/lawPrecs";

// 조문 옆 "판례 N" 을 눌렀을 때 펼칠 판례 목록.
// GET /api/law-precs?law=<세목 id income-tax>&level=<law|decree|rule>&a=<조문 앵커 a94>
// 색인 파일(src/data/law-precs)만 읽으므로 국가법령정보센터를 부르지 않는다.

const LEVELS = new Set<PrecLevel>(["law", "decree", "rule"]);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const law = sp.get("law") ?? "";
  const level = (sp.get("level") ?? "law") as PrecLevel;
  const anchor = sp.get("a") ?? "";
  if (!LEVELS.has(level) || !/^a\d+(-\d+)?$/.test(anchor)) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const data = await getArticlePrecs(law, level, anchor);
  if (!data) return Response.json({ error: "이 법령의 판례 색인이 없습니다." }, { status: 404 });
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
