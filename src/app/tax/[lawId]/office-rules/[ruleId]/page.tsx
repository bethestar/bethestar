import { notFound } from "next/navigation";
import { taxLaws } from "@/lib/menuData";
import { TAX_LAW_IDS } from "@/lib/lawGoKr";
import TaxSectionView from "@/components/law/TaxSectionView";
import { getOfficeRuleRefs } from "@/lib/officeRules";

type Params = Promise<{ lawId: string; ruleId: string }>;

// 한 법에 사무처리규정이 여럿일 때 두 번째 이후 규정 화면 (첫 규정은 /tax/[lawId]/office-rules).
// 데이터가 미리 만든 파일이라 빌드 때 모두 만든다.
export const dynamicParams = false;

export function generateStaticParams() {
  return taxLaws
    .filter((l) => TAX_LAW_IDS[l.id])
    .flatMap((l) => getOfficeRuleRefs(l.id).map((r) => ({ lawId: l.id, ruleId: r.slug })));
}

export async function generateMetadata({ params }: { params: Params }) {
  const { lawId, ruleId } = await params;
  const law = taxLaws.find((l) => l.id === lawId);
  const ref = getOfficeRuleRefs(lawId).find((r) => r.slug === ruleId);
  if (!law || !ref) return {};
  return { title: `${ref.name} | ${law.label} | 세무인` };
}

export default async function OfficeRulePage({ params }: { params: Params }) {
  const { lawId, ruleId } = await params;
  if (!getOfficeRuleRefs(lawId).some((r) => r.slug === ruleId)) notFound();
  return <TaxSectionView lawId={lawId} subSection="office-rules" officeSlug={ruleId} />;
}
