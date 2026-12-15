import Link from "next/link";
import { WORK_TOOLS } from "@/lib/workTools";

export const metadata = {
  title: "실무 도구 | 세무인",
  description: "월 마감 기한, 거래처 사업자 상태 일괄조회, 계정과목·코드 사전 등 경리·기장 실무에 바로 쓰는 도구예요.",
};

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <h1 className="text-2xl font-extrabold text-gray-900">실무 도구</h1>
      <p className="mt-1 text-sm text-gray-500">경리·기장 업무에 바로 쓰는 도구를 모았어요. 세액 계산은 계산기 메뉴에 있어요.</p>
      <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WORK_TOOLS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="block h-full rounded-xl border border-gray-200 bg-white p-5 transition-colors hover:border-brand-300 hover:bg-brand-50">
              <span className="block text-lg font-bold text-gray-900">{t.label}</span>
              <span className="mt-1 block text-sm text-gray-500">{t.desc}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
