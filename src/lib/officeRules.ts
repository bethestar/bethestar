import "server-only";
import index from "@/data/office-rules/index.json";
import type { TaxRuleDoc } from "@/lib/taxRules";

// 국세청 사무처리규정(훈령) 데이터
// 원자료: scripts/fetch-nts-office-rules.mjs (국세청 국세법령정보시스템 훈령) → data/nts/office
// 변환:   scripts/build-nts-office-rules.mjs → src/data/office-rules/<번호>.json, index.json
// 어느 법에 어느 규정을 붙이는지는 scripts/lib/officeRules.mjs 에 근거와 함께 적혀 있다.

export interface OfficeRuleRef {
  /** 주소에 쓰는 번호 (국세청 훈령 기본 id 끝자리, 예: 21037) */
  slug: string;
  name: string;
  /** 국세청훈령 번호 */
  no: string | null;
  /** 최신 공포일 YYYYMMDD */
  date: string | null;
}

type Index = {
  sites: Record<string, string[]>;
  rules: Record<string, { name: string; no: string | null; date: string | null }>;
};
const IDX = index as Index;

/** 메뉴 법령 id → 그 법에 붙인 사무처리규정 목록 (없으면 빈 배열) */
export function getOfficeRuleRefs(lawId: string): OfficeRuleRef[] {
  return (IDX.sites[lawId] ?? []).map((slug) => ({ slug, ...IDX.rules[slug] }));
}

export function hasOfficeRules(lawId: string): boolean {
  return (IDX.sites[lawId]?.length ?? 0) > 0;
}

/** 그 법에 붙은 규정만 연다 (다른 법 주소로 엉뚱한 규정을 열지 않게). slug 가 없으면 첫 규정. */
export async function getOfficeRule(lawId: string, slug?: string): Promise<TaxRuleDoc | null> {
  const list = IDX.sites[lawId] ?? [];
  const id = slug ?? list[0];
  if (!id || !list.includes(id)) return null;
  const mod = (await import(`@/data/office-rules/${id}.json`)) as { default: TaxRuleDoc };
  return mod.default;
}
