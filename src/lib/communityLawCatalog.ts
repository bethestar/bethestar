import "server-only";
import { TAX_LAW_IDS } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { otherLawCategories } from "@/lib/menuData";
import { getExecStandards, getTaxRules, hasExecStandards, hasTaxRules } from "@/lib/taxRules";
import { makeRefFinder, type CatalogDoc, type CommunityRef, type RefFinder } from "@/lib/communityRefs";

// 커뮤니티 근거 링크에 쓰는 법령 목록: 이 사이트 메뉴에 있는 세법(법·시행령·시행규칙)과 기타법.
// 주소 규칙은 /api/law-article 의 SITE_PATHS 와 같다. 통칙·집행기준 주소는 TaxSectionView·기타법 화면과 같다.

/** 지방세 운영예규는 번호 체계(법146…시행령138-3)가 국세 통칙과 달라 글 속 번호 알아보기에서 뺀다 */
const isLocal = (menu: string) => menu.startsWith("local-tax");
function ruleInfo(menu: string, bscHref: string, exeHref: string): CatalogDoc["rules"] {
  const bsc = hasTaxRules(menu) && !isLocal(menu) ? bscHref : undefined;
  const exe = hasExecStandards(menu) ? exeHref : undefined;
  return bsc || exe ? { menu, bsc, exe } : undefined;
}

const TAB_SECTION = { law: "law", decree: "enforcement-decree", rule: "enforcement-rules" } as const;

function build(): CatalogDoc[] {
  const out: CatalogDoc[] = [];
  const seen = new Set<string>();
  for (const [key, fam] of Object.entries(TAX_LAW_IDS)) {
    const group = fam.law.name;
    for (const [lv, d] of Object.entries(fam) as [keyof typeof TAB_SECTION, { id: string; name: string }][]) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      out.push({
        id: d.id,
        name: d.name,
        href: `/tax/${key}/${TAB_SECTION[lv]}`,
        level: lv,
        group,
        rules: lv === "law" ? ruleInfo(key, `/tax/${key}/general-rules`, `/tax/${key}/execution-standards`) : undefined,
      });
    }
  }
  for (const cat of otherLawCategories) {
    for (const law of cat.laws) {
      const docs = OTHER_LAW_DOCS[law.id] ?? [];
      const group = docs[0]?.name ?? law.label;
      for (const d of docs) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        const base = `/other-laws/${cat.id}/${law.id}`;
        out.push({
          id: d.id,
          name: d.name,
          href: `${base}?tab=${d.key}`,
          level: d.key,
          group,
          rules: d.key === "law" ? ruleInfo(law.id, `${base}?tab=rules`, `${base}?tab=exec`) : undefined,
        });
      }
    }
  }
  return out;
}

let catalog: CatalogDoc[] | undefined;
let finder: RefFinder | undefined;

export function getLawCatalog(): CatalogDoc[] {
  return (catalog ??= build());
}

export function getRefFinder(): RefFinder {
  return (finder ??= makeRefFinder(getLawCatalog()));
}

/**
 * 글에서 찾은 근거 중 통칙·집행기준 번호가 실제로 있는 항목인지 데이터로 확인해 없는 것은 뺀다(잘못 친 번호에 링크하지 않게).
 */
export async function checkRuleRefs(refs: CommunityRef[]): Promise<CommunityRef[]> {
  if (!refs.some((r) => r.kind === "rule")) return refs;
  const anchors = new Map<string, Set<string> | null>();
  for (const r of refs) {
    if (r.kind !== "rule") continue;
    const k = `${r.ruleKind}:${r.menu}`;
    if (anchors.has(k)) continue;
    const doc = r.ruleKind === "bsc" ? await getTaxRules(r.menu) : await getExecStandards(r.menu);
    anchors.set(k, doc ? new Set(doc.items.flatMap((i) => (i.kind === "rule" && !i.deleted ? [i.anchor] : []))) : null);
  }
  return refs.filter((r) => r.kind !== "rule" || anchors.get(`${r.ruleKind}:${r.menu}`)?.has(r.anchor));
}
