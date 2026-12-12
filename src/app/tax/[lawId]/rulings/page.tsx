import { connection } from "next/server";
import TaxSectionView, { taxSectionMetadata } from "@/components/law/TaxSectionView";
import { parseKeyword, parseListSort, parsePageSize, parseRulingTab } from "@/components/law/RulingsView";

type Params = Promise<{ lawId: string }>;
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// 예규·판례 목록은 분류(?tab=)·결과 내 검색(?q=)·정렬(?sort=)·한 쪽 건수(?size=)·페이지 번호(?page=)에 따라 달라서 요청 때 만든다 (조회 결과는 lawGoKr 에서 캐시).
export async function generateMetadata({ params }: { params: Params }) {
  const { lawId } = await params;
  return taxSectionMetadata(lawId, "rulings");
}

export default async function TaxRulingsPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const { lawId } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Math.min(10000, parseInt(String(Array.isArray(sp.page) ? sp.page[0] : sp.page ?? "1"), 10) || 1));
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return (
    <TaxSectionView
      lawId={lawId}
      subSection="rulings"
      page={page}
      rulings={{
        tab: parseRulingTab(one(sp.tab)),
        sort: parseListSort(one(sp.sort)),
        size: parsePageSize(one(sp.size)),
        q: parseKeyword(one(sp.q)),
      }}
    />
  );
}
