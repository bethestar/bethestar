import Link from "next/link";
import { BOARD_TAGS, tagLabel } from "@/lib/communityShared";

/**
 * 게시판 목록 위 거르기 줄. 맨 앞 "전체", 세무 Q&A는 "인기"·"답변 대기"가 더 붙고, 뒤에 그 게시판의 말머리.
 * 폰에서는 묶음마다 한 줄로 옆으로 밀고, PC에서는 줄을 바꿔 다 보인다.
 */
export default function TagFilter({ boardId, current }: { boardId: string; current: string }) {
  const groups = BOARD_TAGS[boardId] ?? [];
  const first = [{ id: "", label: "전체" }, ...(boardId === "qna" ? [{ id: "popular", label: "인기" }, { id: "waiting", label: "답변 대기" }] : [])];
  const rows = groups.map((g, i) => ({
    label: g.label,
    items: [...(i === 0 ? first : []), ...g.tags.map((t) => ({ id: t, label: tagLabel(t) }))],
  }));
  return (
    <nav className="mt-2 space-y-0.5" aria-label="말머리로 거르기">
      {rows.map((r, i) => (
        <ul
          key={r.label ?? i}
          aria-label={r.label}
          className="-mx-4 flex gap-0.5 overflow-x-auto whitespace-nowrap px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {r.items.map((c) => {
            const active = current === c.id;
            return (
              <li key={c.id || "all"} className="shrink-0">
                <Link
                  href={c.id ? `/community/${boardId}?f=${encodeURIComponent(c.id)}` : `/community/${boardId}`}
                  aria-current={active ? "true" : undefined}
                  className={`inline-flex h-8 items-center rounded-md px-2.5 text-[13px] ${
                    active ? "bg-gray-100 font-semibold text-gray-900" : "text-gray-500 hover:text-gray-900"
                  }`}
                >
                  {c.label}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}
