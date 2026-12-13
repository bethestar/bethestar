import StickyChips from "@/components/StickyChips";
import { communityCategories } from "@/lib/menuData";

/**
 * 커뮤니티 게시판 칩 줄. 맨 앞 "인기"는 커뮤니티 첫 화면(이번 주 인기글), "전체"는 게시판 구분 없는 최신글.
 * current 가 없으면 "인기"가 선택된다. current="all" 이면 "전체".
 */
export default function BoardTabs({ current }: { current?: string }) {
  return (
    <StickyChips
      label="게시판"
      chips={[
        { href: "/community", label: "인기", flame: true, active: !current },
        { href: "/community/all", label: "전체", active: current === "all" },
        ...communityCategories.map((c) => ({ href: `/community/${c.id}`, label: c.label, active: current === c.id })),
      ]}
    />
  );
}
