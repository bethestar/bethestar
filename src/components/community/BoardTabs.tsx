import Link from "next/link";
import StickyChips from "@/components/StickyChips";
import { communityCategories } from "@/lib/menuData";
import { isMembersOnlyBoard, SEMUSA_BOARD, writeHref } from "@/lib/communityShared";

/**
 * 커뮤니티 게시판 칩 줄. 맨 앞 "홈"은 커뮤니티 첫 화면이고, 첫 화면에서 더 보기로 들어가는 전체 글 화면(current="all")도 "홈"이다.
 * tag 는 지금 거르고 있는 말머리: 글쓰기로 갈 때 미리 골라 둔다.
 * PC(lg 이상)에서는 칩 줄 오른쪽 끝에 글쓰기 버튼(지금 게시판으로, 홈이면 자유). 폰은 각 화면의 떠 있는 연필 버튼(WriteFab).
 */
export default function BoardTabs({ current, tag }: { current?: string; tag?: string }) {
  return (
    <StickyChips
      label="게시판"
      action={
        <Link
          href={writeHref(!current || current === "all" ? "free" : current, tag)}
          className="inline-flex h-8 items-center rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600"
        >
          {current === "qna" ? "질문하기" : "글쓰기"}
        </Link>
      }
      chips={[
        { href: "/community", label: "홈", active: !current || current === "all" },
        ...communityCategories.map((c) => ({
          href: `/community/${c.id}`,
          label: c.label,
          active: current === c.id,
          lock: c.id === SEMUSA_BOARD || isMembersOnlyBoard(c.id),
        })),
      ]}
    />
  );
}
