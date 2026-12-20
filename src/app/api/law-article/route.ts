import type { NextRequest } from "next/server";
import { findLawIdByName, getAdmRuleDocument, getLawDocument, lawApiConfigured, TAX_LAW_IDS, type LawArticle } from "@/lib/lawGoKr";
import { ACCOUNTING_DOCS } from "@/lib/accountingDocs";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { otherLawCategories } from "@/lib/menuData";
import { articleUnits, displayLineText, type LawArticleResponse } from "@/lib/lawDelegation";
import { getAdmRuleMap, getPageLinks, type LawFamily } from "@/lib/lawDelegationData";

// 위임 문구·조문 인용을 눌렀을 때 펼쳐 보일 조문.
// GET /api/law-article?id=<법령ID>&a=<앵커 a38>&u=<항 순번 0,2>  — 이 사이트 메뉴에 있는 법령
// GET /api/law-article?id=admrul-<행정규칙ID>&a=a6&h=2  — 회계 메뉴 고시(행정규칙) 안의 같은 문서 조문 인용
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

/** 회계 메뉴 문서: 고시는 "admrul-<행정규칙ID>", 부령은 법령ID → /accounting/<slug> */
const ACCOUNTING_IDS = new Map(ACCOUNTING_DOCS.map((d) => [d.kind === "admrul" ? `admrul-${d.id}` : d.id, d]));
for (const [id, d] of ACCOUNTING_IDS) if (!SITE_PATHS.has(id)) SITE_PATHS.set(id, `/accounting/${d.slug}`);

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

// 회계 메뉴 문서: 화면(/accounting/[docId])과 같이 상위 법령을 아는 문서는 단계 "rule" + 상위 법령 묶음
for (const [id, d] of ACCOUNTING_IDS) {
  if (FAMILIES.has(id)) continue;
  const family = (d.parent ? { law: d.parent.law, ...(d.parent.decree ? { decree: d.parent.decree } : {}) } : {}) as FamilyInfo["family"];
  FAMILIES.set(id, { level: d.parent ? "rule" : "law", family });
}

/** ["2","3"] → "제2항·제3항", ["2","3","4"] → "제2항부터 제4항까지", 가지번호 "2-2" → "제2호의2" */
function joinNos(nos: string[], unit: "항" | "호"): string {
  const one = (n: string) => {
    const [a, b] = n.split("-");
    return `제${a}${unit}${b ? `의${b}` : ""}`;
  };
  const plain = nos.every((n) => /^\d+$/.test(n));
  const consecutive = plain && nos.every((n, i) => i === 0 || Number(n) === Number(nos[i - 1]) + 1);
  if (nos.length > 2 && consecutive) return `${one(nos[0])}부터 ${one(nos[nos.length - 1])}까지`;
  return nos.map(one).join("·");
}

/**
 * 호가 표 안에 들어 있는 조문(인지세법 제3조제1항 등)은 호를 줄로 나누지 못한다.
 * 그때 "없는 호"라고 안내하면 틀리므로, 표(선 문자)나 그림이 있는 범위에서는 호 안내를 하지 않는다.
 */
function hasTable(units: ReturnType<typeof articleUnits>): boolean {
  return units.some((u) => u.lines.some(({ line }) => /[┌┬┐├┼┤└┴┘│─]/.test(line.text) || (line.figs?.length ?? 0) > 0));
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
  // h·ho 는 "2,3"처럼 여러 개일 수 있다 ("제2항 및 제3항"을 한 링크로 묶어 같이 펼침)
  const hangs = /^\d+(?:,\d+){0,30}$/.test(sp.get("h") ?? "") ? sp.get("h")!.split(",").map(Number) : [];
  const hos = /^\d+(?:-\d+)?(?:,\d+(?:-\d+)?){0,30}$/.test(sp.get("ho") ?? "") ? sp.get("ho")!.split(",") : [];
  const ho = hos.length === 1 ? hos[0] : undefined;
  const mok = /^[가-하]$/.test(sp.get("mok") ?? "") ? sp.get("mok")! : undefined;
  let id = sp.get("id") ?? "";
  if (!/^a\d+(?:-\d+)?$/.test(anchor)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  if (name) {
    if (name.length > 60 || !/^[가-힣A-Za-z0-9·ㆍ\s.,()]+$/.test(name)) return Response.json({ error: "잘못된 요청" }, { status: 400 });
  } else if (!SITE_PATHS.has(id) && !/^\d{6}$/.test(id) && !/^admrul-\d+$/.test(id)) {
    // 메뉴 밖 법령도 펼친 상자 안에서 같은 법 조문을 다시 펼칠 수 있게 6자리 법령ID 는 받는다.
    return Response.json({ error: "잘못된 요청" }, { status: 400 });
  }
  if (!lawApiConfigured()) return Response.json({ error: "법령 API 설정이 필요해요" }, { status: 503 });

  try {
    if (name) {
      id = KNOWN_NAMES.get(name.replace(/\s+/g, "")) ?? (await findLawIdByName(name)) ?? "";
      if (!id) return Response.json({ error: `「${name}」을 현행 법령에서 찾지 못했어요` }, { status: 404 });
    }
    // 행정규칙(고시)은 법령 API 가 아니라 admrul API 로 읽는다 (회계 메뉴 고시의 같은 문서 인용)
    const adm = id.match(/^admrul-(\d+)$/)?.[1];
    const doc = adm ? await getAdmRuleDocument(adm) : await getLawDocument(id);
    const art = doc.items.find((i): i is LawArticle => i.kind === "article" && i.anchor === anchor);
    if (!art) return Response.json({ error: `${doc.name}에서 조문을 찾지 못했어요` }, { status: 404 });
    const all = articleUnits(art);
    let picked = want.length ? want.filter((n) => n < all.length).map((n) => all[n]) : all;
    let part = "";
    // 인용했지만 현행 조문에 없는 항·호 (개정으로 번호가 바뀐 경우 등). 화면에 안내한다.
    const missing: string[] = [];
    if (hangs.length) {
      const h = all.filter((u) => u.hang !== undefined && hangs.includes(u.hang));
      const lost = hangs.filter((n) => !h.some((u) => u.hang === n)).map(String);
      if (lost.length) missing.push(joinNos(lost, "항"));
      if (h.length) {
        picked = h;
        // 원문에 있는 항만 제목에 쓴다 (인용한 항이 삭제·이동된 경우)
        part = joinNos(hangs.filter((n) => h.some((u) => u.hang === n)).map(String), "항");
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
      if (!byHo.length && !hasTable(picked)) missing.push(joinNos([ho], "호"));
      if (byHo.length) {
        picked = byHo;
        const [n, b] = ho.split("-");
        part += `제${n}호${b ? `의${b}` : ""}${byMok.length ? `${mok}목` : ""}`;
      }
    }
    if (hos.length > 1) {
      const byHo = picked
        .map((u) => ({ ...u, lines: u.lines.filter(({ line }) => line.loc?.ho !== undefined && hos.includes(line.loc.ho)) }))
        .filter((u) => u.lines.length);
      const lost = hos.filter((n) => !byHo.some((u) => u.lines.some(({ line }) => line.loc?.ho === n)));
      if (lost.length && !hasTable(picked)) missing.push(joinNos(lost, "호"));
      if (byHo.length) {
        picked = byHo;
        part += joinNos(hos.filter((n) => byHo.some((u) => u.lines.some(({ line }) => line.loc?.ho === n))), "호");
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
      // 위임 행정규칙 연결(lsDelegated)은 법령에만 있다. 고시는 건너뛴다.
      delegations = adm ? undefined : fam?.ids ? await getPageLinks(doc, level, fam.ids) : await getAdmRuleMap(doc);
    }
    const lineLinks = delegations?.[anchor];
    const minDepth = Math.min(...picked.flatMap((u) => u.lines.map(({ line }) => line.depth)));
    const body: LawArticleResponse = {
      docName: doc.name,
      label: art.label,
      title: art.title,
      part: part || undefined,
      missing: missing.length ? missing.join(", ") : undefined,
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
