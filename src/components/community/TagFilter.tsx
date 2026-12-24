import Link from "next/link";
import { BOARD_TAGS, boardHref, QNA_STATUS, tagLabel } from "@/lib/communityShared";

/**
 * 게시판 목록 위 거르기 줄. 맨 앞 "전체", 세무·회계 Q&A는 인기·답변 대기·채택된 답이 더 붙고, 뒤에 그 게시판의 말머리.
 * 세무·회계 Q&A는 답변 상태와 말머리를 함께 걸 수 있다(채택된 답 + 양도). 켜진 것을 다시 누르면 그것만 풀린다.
 * 폰에서는 묶음마다 한 줄로 옆으로 밀고, PC에서는 줄을 바꿔 다 보인다.
 */
export default function TagFilter({ boardId, status = "", tag = "" }: { boardId: string; status?: string; tag?: string }) {
  const all = { id: "all", label: "전체", href: boardHref(boardId), active: !status && !tag };
  const tags = (list: readonly string[]) =>
    list.map((t) => ({ id: t, label: tagLabel(t), href: boardHref(boardId, status, t === tag ? "" : t), active: t === tag }));
  const groups = BOARD_TAGS[boardId] ?? [];
  const rows =
    boardId === "qna"
      ? [
          { label: "답변 상태", items: [all, ...QNA_STATUS.map((s) => ({ ...s, href: boardHref(boardId, s.id === status ? "" : s.id, tag), active: s.id === status }))] },
          ...groups.map((g) => ({ label: g.label, items: tags(g.tags) })),
        ]
      : groups.map((g, i) => ({ label: g.label, items: [...(i === 0 ? [all] : []), ...tags(g.tags)] }));
  return (
    <nav className="mt-2 space-y-0.5" aria-label="말머리로 거르기">
      {rows.map((r, i) => (
        <ul
          key={r.label ?? i}
          aria-label={r.label}
          className="-mx-4 flex gap-0.5 overflow-x-auto whitespace-nowrap px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {r.items.map((c) => (
            <li key={c.id} className="shrink-0">
              <Link
                href={c.href}
                aria-current={c.active ? "true" : undefined}
                className={`inline-flex h-8 items-center rounded-md px-2.5 text-[13px] ${
                  c.active ? "bg-gray-100 font-semibold text-gray-900" : "text-gray-500 hover:text-gray-900"
                }`}
              >
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </nav>
  );
}
