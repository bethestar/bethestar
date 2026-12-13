import LawHub from "@/components/law/LawHub";

export const metadata = {
  title: "법령 | 세무인",
  description: "세법(법인세·소득세·부가세 등)과 민사·상사·부동산 등 관련 법령을 한 화면에서 고르고 조회하세요.",
};

export default async function TaxPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams; // 미리보기 전용(카드 A/B안 비교)
  return <LawHub current="tax" view={view === "a" || view === "b" ? view : "list"} />;
}
