import Link from "next/link";
import { communityCategories } from "@/lib/menuData";

/** 게시판 이동 탭. current 가 없으면 "전체"가 선택된다. */
export default function BoardTabs({ current }: { current?: string }) {
  const tabs = [{ id: "", label: "전체" }, ...communityCategories];
  return (
    <nav aria-label="게시판" className="-mx-4 overflow-x-auto border-b border-gray-200 px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex gap-5 whitespace-nowrap">
        {tabs.map((t) => {
          const active = (current ?? "") === t.id;
          return (
            <li key={t.id || "all"}>
              <Link
                href={t.id ? `/community/${t.id}` : "/community"}
                aria-current={active ? "page" : undefined}
                className={`inline-block border-b-2 pb-2.5 pt-1 text-[15px] font-bold ${
                  active ? "border-brand-600 text-brand-600" : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
