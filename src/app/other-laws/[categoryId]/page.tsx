import { notFound } from "next/navigation";
import { otherLawCategories } from "@/lib/menuData";
import LawHub from "@/components/law/LawHub";

export function generateStaticParams() {
  return otherLawCategories.map((cat) => ({ categoryId: cat.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ categoryId: string }> }) {
  const { categoryId } = await params;
  const category = otherLawCategories.find((c) => c.id === categoryId);
  return category ? { title: `${category.label} | 세무인` } : {};
}

export default async function OtherLawCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ categoryId: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams; // 미리보기 전용(카드 A/B안 비교)
  const { categoryId } = await params;
  if (!otherLawCategories.some((c) => c.id === categoryId)) notFound();
  return <LawHub current={categoryId} view={view === "a" || view === "b" ? view : "list"} />;
}
