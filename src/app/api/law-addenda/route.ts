import type { NextRequest } from "next/server";
import { getLawDocument, lawApiConfigured, TAX_LAW_IDS } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";

// 지난 부칙 본문 (법령 본문 끝 부칙 목록에서 한 줄을 눌렀을 때만 부른다).
// GET /api/law-addenda?id=<법령ID>&k=<부칙 키 20251223-21221>
// 이 사이트 메뉴에 있는 법령만 받는다.

const KNOWN = new Set<string>([
  ...Object.values(TAX_LAW_IDS).flatMap((fam) => Object.values(fam).map((d) => d.id)),
  ...Object.values(OTHER_LAW_DOCS).flatMap((docs) => docs.map((d) => d.id)),
]);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const id = sp.get("id") ?? "";
  const key = sp.get("k") ?? "";
  if (!KNOWN.has(id) || !/^\d{8}-\d+(-\d+)?$/.test(key)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  if (!lawApiConfigured()) return Response.json({ error: "법령 API 설정이 필요해요" }, { status: 503 });
  try {
    const doc = await getLawDocument(id);
    const found = doc.addenda?.find((a) => a.key === key);
    if (!found) return Response.json({ error: "부칙을 찾지 못했어요" }, { status: 404 });
    return Response.json(
      { lines: found.lines },
      { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
    );
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "불러오지 못했어요" }, { status: 502 });
  }
}
