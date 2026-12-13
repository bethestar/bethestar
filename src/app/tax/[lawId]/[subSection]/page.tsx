import { taxLaws } from "@/lib/menuData";
import { TAX_LAW_IDS } from "@/lib/lawGoKr";
import TaxSectionView, { sectionsOf, taxSectionMetadata } from "@/components/law/TaxSectionView";

type Params = Promise<{ lawId: string; subSection: string }>;

// 법령 본문·통칙·집행기준·별표·서식 페이지는 빌드 때 미리 만들어 두고(첫 방문자도 기다리지 않게),
// 하루마다 뒤에서 새로 만든다. 그동안 방문자는 이미 만들어진 페이지를 받는다.
// 판례(예규·판례 탭)는 페이지 번호(?page=)를 써서 ../rulings 에서 요청 때 만든다.
export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return taxLaws
    .filter((l) => TAX_LAW_IDS[l.id])
    .flatMap((l) => sectionsOf(l).filter((s) => s.id !== "rulings").map((s) => ({ lawId: l.id, subSection: s.id })));
}

export async function generateMetadata({ params }: { params: Params }) {
  const { lawId, subSection } = await params;
  return taxSectionMetadata(lawId, subSection);
}

export default async function TaxSubSectionPage({ params }: { params: Params }) {
  const { lawId, subSection } = await params;
  return <TaxSectionView lawId={lawId} subSection={subSection} />;
}
