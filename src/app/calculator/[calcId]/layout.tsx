import type { Metadata } from "next";
import { calculatorCategories, readyCalculators } from "@/lib/menuData";

/**
 * 계산기 화면(page.tsx)은 브라우저에서 도는 화면이라 제목·검색 설정을 여기서 정한다.
 * 실제로 계산되는 계산기만 검색에 올리고, 준비 중이거나 없는 계산기 주소는 올리지 않는다.
 */
export async function generateMetadata({ params }: { params: Promise<{ calcId: string }> }): Promise<Metadata> {
  const { calcId } = await params;
  const calc = calculatorCategories.find((c) => c.id === calcId);
  if (!calc?.ready) return { title: calc ? `${calc.label} | 세무인` : "계산기 | 세무인", robots: { index: false } };
  return { title: `${calc.label} | 세무인`, description: calc.description };
}

/** 쓸 수 있는 계산기 화면은 빌드 때 만들어 두고 CDN에서 바로 보낸다(열 때마다 서버가 다시 만들지 않게) */
export function generateStaticParams() {
  return readyCalculators.map((c) => ({ calcId: c.id }));
}

export default function CalculatorDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
