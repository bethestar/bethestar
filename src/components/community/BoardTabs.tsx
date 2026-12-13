import StickyChips from "@/components/StickyChips";
import { communityCategories } from "@/lib/menuData";
import { SEMUSA_BOARD } from "@/lib/communityShared";

/**
 * 커뮤니티 게시판 칩 줄. 맨 앞 "인기"는 커뮤니티 첫 화면(오늘의 인기글·최신글).
 * current 가 없으면 "인기"가 선택된다.
 */
export default function BoardTabs({ current }: { current?: string }) {
  return (
    <StickyChips
      label="게시판"
      chips={[
        { href: "/community", label: "인기", flame: true, active: !current },
        ...communityCategories.map((c) => ({
          href: `/community/${c.id}`,
          label: c.label,
          active: current === c.id,
          lock: c.id === SEMUSA_BOARD,
        })),
      ]}
    />
  );
}
