import type { NextRequest } from "next/server";
import { getLawDocument, lawApiConfigured, TAX_LAW_IDS, type LawArticle } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { articleUnits, displayLineText, type LawArticleResponse } from "@/lib/lawDelegation";

// 위임 문구를 눌렀을 때 펼쳐 보일 하위 법령 조문(항 단위).
// GET /api/law-article?id=<법령ID>&a=<앵커 a38>&u=<항 순번 0,2> — u 를 빼면 조문 전체.
// 이 사이트 메뉴에 있는 법령만 조회한다.

const ALLOWED = new Set<string>([
  ...Object.values(TAX_LAW_IDS).flatMap((f) => Object.values(f).map((d) => d.id)),
  ...Object.values(OTHER_LAW_DOCS).flatMap((ds) => ds.map((d) => d.id)),
]);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const id = sp.get("id") ?? "";
  const anchor = sp.get("a") ?? "";
  const want = (sp.get("u") ?? "")
    .split(",")
    .filter(Boolean)
    .map((s) => parseInt(s, 10))
    .filter((n) => Number.isInteger(n) && n >= 0);
  if (!ALLOWED.has(id) || !/^a\d+(?:-\d+)?$/.test(anchor)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  if (!lawApiConfigured()) return Response.json({ error: "법령 API 설정이 필요해요" }, { status: 503 });

  try {
    const doc = await getLawDocument(id);
    const art = doc.items.find((i): i is LawArticle => i.kind === "article" && i.anchor === anchor);
    if (!art) return Response.json({ error: "조문을 찾지 못했어요" }, { status: 404 });
    const all = articleUnits(art);
    const picked = want.length ? want.filter((n) => n < all.length).map((n) => all[n]) : all;
    const body: LawArticleResponse = {
      docName: doc.name,
      label: art.label,
      title: art.title,
      units: picked.map((u) => ({ hang: u.hang, lines: u.lines.map(({ line, index }) => ({ depth: line.depth, text: displayLineText(line, index) })) })),
    };
    return Response.json(body, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "불러오지 못했어요" }, { status: 502 });
  }
}
