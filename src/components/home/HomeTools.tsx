import Link from "next/link";
import { WORK_TOOLS } from "@/lib/workTools";

/**
 * 폰 홈 맨 위 실무 도구 바로가기(2026-12-15 사용자 선택: 하단 탭 5칸은 그대로 두고 홈에 바로가기).
 * PC는 상단 메뉴 "실무 도구"가 있어 숨긴다.
 */
export default function HomeTools() {
  return (
    <nav aria-label="실무 도구 바로가기" className="mb-4 lg:hidden">
      <ul className="grid grid-cols-3 gap-2">
        {WORK_TOOLS.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              className="flex h-full items-center justify-center rounded-xl border border-gray-200 bg-white px-2 py-2.5 text-center text-[13px] font-semibold leading-tight text-gray-800 hover:border-brand-300 hover:bg-brand-50"
            >
              {t.short}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
