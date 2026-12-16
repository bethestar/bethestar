import type { NextRequest } from "next/server";
import { findLawIdByName, getLawDocument, lawApiConfigured, TAX_LAW_IDS, type LawArticle } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { otherLawCategories } from "@/lib/menuData";
import { articleUnits, displayLineText, type LawArticleResponse } from "@/lib/lawDelegation";
import { getAdmRuleMap, getPageLinks, type LawFamily } from "@/lib/lawDelegationData";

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

type Level = "law" | "decree" | "rule";
type FamilyInfo = {
  level: Level;
  family: NonNullable<LawArticleResponse["nest"]>["family"];
  /** 위임 문구 연결에 쓰는 법령ID 묶음 (법률이 있을 때만) */
  ids?: LawFamily;
};
/** 메뉴에 있는 법령: 법령ID → 단계와 같은 법령 묶음 (펼친 상자 안에서 한 번 더 펼칠 때 씀) */
const FAMILIES = new Map<string, FamilyInfo>();
for (const [key, fam] of Object.entries(TAX_LAW_IDS)) {
  const family = Object.fromEntries(
    Object.entries(fam).map(([lv, d]) => [lv, { ...d, href: `/tax/${key}/${TAB_SECTION[lv as Level]}` }]),
  ) as FamilyInfo["family"];
  for (const [lv, d] of Object.entries(fam)) {
    FAMILIES.set(d.id, { level: lv as Level, family, ids: { law: fam.law.id, decree: fam.decree?.id, rule: fam.rule?.id } });
  }
}
for (const cat of otherLawCategories) {
  for (const law of cat.laws) {
    const docs = OTHER_LAW_DOCS[law.id] ?? [];
    const base = `/other-laws/${cat.id}/${law.id}`;
    const family = Object.fromEntries(docs.map((d) => [d.key, { id: d.id, name: d.name, href: `${base}?tab=${d.key}` }])) as FamilyInfo["family"];
    const main = docs[0];
    const ids =
      main?.key === "law"
        ? { law: main.id, decree: docs.find((d) => d.key === "decree")?.id, rule: docs.find((d) => d.key === "rule")?.id }
        : undefined;
    for (const d of docs) if (!FAMILIES.has(d.id)) FAMILIES.set(d.id, { level: d.key, family, ids });
  }
}

/** 메뉴 밖 법령은 이름으로 단계만 짐작한다 (같은 묶음 링크 없음). */
function levelByName(name: string): Level {
  if (/시행령$/.test(name)) return "decree";
  if (/(시행규칙|규칙)$/.test(name)) return "rule";
  return "law";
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
  } else if (!SITE_PATHS.has(id) && !/^\d{6}$/.test(id)) {
    // 메뉴 밖 법령도 펼친 상자 안에서 같은 법 조문을 다시 펼칠 수 있게 6자리 법령ID 는 받는다.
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
    // 펼친 상자 안에서 한 번 더 펼칠 수 있게 링크 정보를 함께 보낸다 (nest=1 일 때만).
    let nest: LawArticleResponse["nest"];
    let delegations: Awaited<ReturnType<typeof getPageLinks>>;
    if (sp.get("nest") === "1") {
      const fam = FAMILIES.get(id);
      const level = fam?.level ?? levelByName(doc.name);
      const family = fam?.family ?? {};
      nest = {
        level,
        self: { id: doc.id, name: doc.name },
        anchors: doc.items.filter((i): i is LawArticle => i.kind === "article").map((i) => i.anchor),
        family,
        hrefs: { decree: family.decree?.href, rule: family.rule?.href },
      };
      delegations = fam?.ids ? await getPageLinks(doc, level, fam.ids) : await getAdmRuleMap(doc);
    }
    const lineLinks = delegations?.[anchor];
    const minDepth = Math.min(...picked.flatMap((u) => u.lines.map(({ line }) => line.depth)));
    const body: LawArticleResponse = {
      docName: doc.name,
      label: art.label,
      title: art.title,
      part: part || undefined,
      deleted: art.deleted || undefined,
      sitePath: SITE_PATHS.get(id),
      units: picked.map((u) => ({ hang: u.hang, lines: u.lines.map(({ line, index }) => ({
          depth: line.depth - (Number.isFinite(minDepth) ? minDepth : 0),
          text: displayLineText(line, index),
          links: lineLinks?.[index]?.length ? lineLinks[index] : undefined,
          figs: line.figs,
        })),
      })),
      nest,
    };
    return Response.json(body, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "불러오지 못했어요" }, { status: 502 });
  }
}
