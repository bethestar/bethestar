import { connection } from "next/server";
import TaxSectionView, { taxSectionMetadata } from "@/components/law/TaxSectionView";

type Params = Promise<{ lawId: string }>;
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// 판례 목록은 페이지 번호(?page=)에 따라 달라서 요청 때 만든다 (조회 결과는 lawGoKr 에서 캐시).
export async function generateMetadata({ params }: { params: Params }) {
  const { lawId } = await params;
  return taxSectionMetadata(lawId, "rulings");
}

export default async function TaxRulingsPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const { lawId } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Math.min(500, parseInt(String(Array.isArray(sp.page) ? sp.page[0] : sp.page ?? "1"), 10) || 1));
  return <TaxSectionView lawId={lawId} subSection="rulings" page={page} />;
}
