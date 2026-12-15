import "server-only";
import { TAX_LAW_IDS } from "@/lib/lawGoKr";
import { OTHER_LAW_DOCS } from "@/lib/otherLawIds";
import { otherLawCategories } from "@/lib/menuData";
import { makeRefFinder, type CatalogDoc, type RefFinder } from "@/lib/communityRefs";

// 커뮤니티 근거 링크에 쓰는 법령 목록: 이 사이트 메뉴에 있는 세법(법·시행령·시행규칙)과 기타법.
// 주소 규칙은 /api/law-article 의 SITE_PATHS 와 같다.

const TAB_SECTION = { law: "law", decree: "enforcement-decree", rule: "enforcement-rules" } as const;

function build(): CatalogDoc[] {
  const out: CatalogDoc[] = [];
  const seen = new Set<string>();
  for (const [key, fam] of Object.entries(TAX_LAW_IDS)) {
    const group = fam.law.name;
    for (const [lv, d] of Object.entries(fam) as [keyof typeof TAB_SECTION, { id: string; name: string }][]) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      out.push({ id: d.id, name: d.name, href: `/tax/${key}/${TAB_SECTION[lv]}`, level: lv, group });
    }
  }
  for (const cat of otherLawCategories) {
    for (const law of cat.laws) {
      const docs = OTHER_LAW_DOCS[law.id] ?? [];
      const group = docs[0]?.name ?? law.label;
      for (const d of docs) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        out.push({ id: d.id, name: d.name, href: `/other-laws/${cat.id}/${law.id}?tab=${d.key}`, level: d.key, group });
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
