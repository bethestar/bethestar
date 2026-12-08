import type { NextRequest } from "next/server";
import { findLawIdByName, getLawDocument, lawApiConfigured, TAX_LAW_IDS, type LawArticle } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { otherLawCategories } from "@/lib/menuData";
import { articleUnits, displayLineText, type LawArticleResponse } from "@/lib/lawDelegation";

// 위임 문구·조문 인용을 눌렀을 때 펼쳐 보일 조문.
// GET /api/law-article?id=<법령ID>&a=<앵커 a38>&u=<항 순번 0,2>  — 이 사이트 메뉴에 있는 법령
// GET /api/law-article?name=<법령명>&a=a52&h=<항 번호>          — 본문에 「법령명」으로 인용된 법령 (현행 법령 검색에서 이름이 정확히 같은 것)
// u·h 를 빼면 조문 전체.

const TAB_SECTION = { law: "law", decree: "enforcement-decree", rule: "enforcement-rules" } as const;

/** 메뉴에 있는 법령: 법령ID → 이 사이트 주소 */
const SITE_PATHS = new Map<string, string>();
/** 메뉴에 있는 법령: 이름(공백 제거) → 법령ID */
const KNOWN_NAMES = new Map<string, string>();
for (const [key, fam] of Object.entries(TAX_LAW_IDS)) {
  for (const [lv, d] of Object.entries(fam)) {
    SITE_PATHS.set(d.id, `/tax/${key}/${TAB_SECTION[lv as keyof typeof TAB_SECTION]}`);
    KNOWN_NAMES.set(d.name.replace(/\s+/g, ""), d.id);
  }
}
for (const cat of otherLawCategories) {
  for (const law of cat.laws) {
    for (const d of OTHER_LAW_DOCS[law.id] ?? []) {
      if (!SITE_PATHS.has(d.id)) SITE_PATHS.set(d.id, `/other-laws/${cat.id}/${law.id}?tab=${d.key}`);
      if (!KNOWN_NAMES.has(d.name.replace(/\s+/g, ""))) KNOWN_NAMES.set(d.name.replace(/\s+/g, ""), d.id);
    }
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const name = (sp.get("name") ?? "").trim();
  const anchor = sp.get("a") ?? "";
  const want = (sp.get("u") ?? "")
    .split(",")
    .filter(Boolean)
    .map((s) => parseInt(s, 10))
    .filter((n) => Number.isInteger(n) && n >= 0);
  const hang = sp.get("h") ? parseInt(sp.get("h")!, 10) : undefined;
  const ho = /^\d+(?:-\d+)?$/.test(sp.get("ho") ?? "") ? sp.get("ho")! : undefined;
  const mok = /^[가-하]$/.test(sp.get("mok") ?? "") ? sp.get("mok")! : undefined;
  let id = sp.get("id") ?? "";
  if (!/^a\d+(?:-\d+)?$/.test(anchor)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  if (name) {
    if (name.length > 60 || !/^[가-힣A-Za-z0-9·ㆍ\s.,()]+$/.test(name)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  } else if (!SITE_PATHS.has(id)) {
    return Response.json({ error: "잘못된 요청" }, { status: 400 });
  }
  if (!lawApiConfigured()) return Response.json({ error: "법령 API 설정이 필요해요" }, { status: 503 });

  try {
    if (name) {
      id = KNOWN_NAMES.get(name.replace(/\s+/g, "")) ?? (await findLawIdByName(name)) ?? "";
      if (!id) return Response.json({ error: `「${name}」을 현행 법령에서 찾지 못했어요` }, { status: 404 });
    }
    const doc = await getLawDocument(id);
    const art = doc.items.find((i): i is LawArticle => i.kind === "article" && i.anchor === anchor);
    if (!art) return Response.json({ error: `${doc.name}에서 조문을 찾지 못했어요` }, { status: 404 });
    const all = articleUnits(art);
    let picked = want.length ? want.filter((n) => n < all.length).map((n) => all[n]) : all;
    let part = "";
    if (hang !== undefined) {
      const h = all.filter((u) => u.hang === hang);
      if (h.length) {
        picked = h;
        part = `제${hang}항`;
      }
    }
    // 호·목까지 인용했으면 그 호(목)만. 못 찾으면 위 단계(항·조) 그대로.
    if (ho) {
      const pick = (withMok: boolean) =>
        picked
          .map((u) => ({ ...u, lines: u.lines.filter(({ line }) => line.loc?.ho === ho && (!withMok || line.loc?.mok === mok)) }))
          .filter((u) => u.lines.length);
      const byMok = mok ? pick(true) : [];
      const byHo = byMok.length ? byMok : pick(false);
      if (byHo.length) {
        picked = byHo;
        const [n, b] = ho.split("-");
        part += `제${n}호${b ? `의${b}` : ""}${byMok.length ? `${mok}목` : ""}`;
      }
    }
    const minDepth = Math.min(...picked.flatMap((u) => u.lines.map(({ line }) => line.depth)));
    const body: LawArticleResponse = {
      docName: doc.name,
      label: art.label,
      title: art.title,
      part: part || undefined,
      deleted: art.deleted || undefined,
      sitePath: SITE_PATHS.get(id),
      units: picked.map((u) => ({ hang: u.hang, lines: u.lines.map(({ line, index }) => ({ depth: line.depth - (Number.isFinite(minDepth) ? minDepth : 0), text: displayLineText(line, index) })) })),
    };
    return Response.json(body, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "불러오지 못했어요" }, { status: 502 });
  }
}
