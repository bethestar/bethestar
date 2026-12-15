import Link from "next/link";
import StickyChips from "@/components/StickyChips";
import { communityCategories } from "@/lib/menuData";
import { isMembersOnlyBoard, SEMUSA_BOARD } from "@/lib/communityShared";

/**
 * 커뮤니티 게시판 칩 줄. 맨 앞 "인기"는 커뮤니티 첫 화면(이번 주 인기글), "전체"는 게시판 구분 없는 최신글.
 * current 가 없으면 "인기"가 선택된다. current="all" 이면 "전체".
 * PC(lg 이상)에서는 칩 줄 오른쪽 끝에 글쓰기 버튼(지금 게시판으로, 인기·전체면 자유). 폰은 각 화면의 떠 있는 연필 버튼(WriteFab).
 */
export default function BoardTabs({ current }: { current?: string }) {
  return (
    <StickyChips
      label="게시판"
      action={
        <Link
          href={`/community/${!current || current === "all" ? "free" : current}/write`}
          className="inline-flex h-8 items-center rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600"
        >
          {current === "qna" ? "질문하기" : "글쓰기"}
        </Link>
      }
      chips={[
        { href: "/community", label: "인기", flame: true, active: !current },
        { href: "/community/all", label: "전체", active: current === "all" },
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
