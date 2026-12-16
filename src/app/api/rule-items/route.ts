import type { NextRequest } from "next/server";
import { getExecStandards, getTaxRules, type TaxRule } from "@/lib/taxRules";

// 법령 화면 "나란히 보기"(PC) 오른쪽 칸에 띄울 통칙·집행기준 본문.
// GET /api/rule-items?menu=<메뉴 id>&kind=bsc|exe&ids=<앵커>,<앵커>…  → { items: [{ no, title, anchor, paragraphs }] }
// 자료는 사이트에 들어 있는 통칙·집행기준 데이터(src/data/tax-rules·exec-standards)라 배포마다만 바뀐다.

// 한 조문에 딸린 통칙·집행기준은 지금 데이터에서 최대 86개(소득세법 제104조의3 집행기준). 넉넉히 150개까지 받고,
// 넘으면 거절하지 않고 앞 150개만 돌려준다.
const MAX_IDS = 150;
const bad = () => Response.json({ error: "잘못된 요청입니다." }, { status: 400 });

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const menu = sp.get("menu") ?? "";
  const kind = sp.get("kind") ?? "";
  const ids = (sp.get("ids") ?? "").split(",").filter(Boolean).slice(0, MAX_IDS);
  if (!/^[a-z-]{2,40}$/.test(menu) || (kind !== "bsc" && kind !== "exe")) return bad();
  // 앵커에 영문이 섞인 항목도 있다(예: e75_to_75_9-0-1, r24-21-3-d2)
  if (ids.length === 0 || ids.some((a) => !/^[re][0-9a-z_-]{1,40}$/.test(a))) return bad();

  const doc = kind === "bsc" ? await getTaxRules(menu) : await getExecStandards(menu);
  if (!doc) return Response.json({ items: [] }, { status: 404 });
  const want = new Set(ids);
  const items = doc.items
    .filter((i): i is TaxRule => i.kind === "rule" && !i.deleted && want.has(i.anchor))
    .map((i) => ({ no: i.no, title: i.title, anchor: i.anchor, paragraphs: i.paragraphs }));
  return Response.json(
    { items },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}
