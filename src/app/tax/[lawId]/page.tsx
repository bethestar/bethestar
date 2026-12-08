import { notFound, redirect } from "next/navigation";
import { taxLaws } from "@/lib/menuData";

export function generateStaticParams() {
  return taxLaws.map((law) => ({ lawId: law.id }));
}

/** 세법 이름만 고른 주소는 바로 본문(법)으로 보낸다. 메뉴는 본문 화면 칩에서 고른다. */
export default async function TaxLawPage({ params }: { params: Promise<{ lawId: string }> }) {
  const { lawId } = await params;
  if (!taxLaws.some((l) => l.id === lawId)) notFound();
  redirect(`/tax/${lawId}/law`);
}
