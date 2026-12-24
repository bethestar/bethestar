import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { BOARD_TAGS, canSeeBoard, getMyTagFollows, getSemusaAccess } from "@/lib/community";
import { communityCategories } from "@/lib/menuData";
import { TagFollowChip } from "@/components/community/TagFollow";

export const metadata = { title: "관심 말머리 | 세무인", robots: { index: false } };
export const dynamic = "force-dynamic";

/** 새 글 알림을 받을 말머리 고르기. 누르면 바로 저장된다 */
export default async function TagsPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/me/tags");
  const [follows, semusa] = await Promise.all([getMyTagFollows(), getSemusaAccess(true)]);
  const boards = communityCategories.filter((c) => canSeeBoard(c.id, semusa.ok));
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10">
      <Link href="/me" className="text-sm text-gray-500 hover:text-gray-800">‹ 내 정보</Link>
      <h1 className="mt-2 text-2xl font-extrabold text-gray-900">관심 말머리</h1>
      <p className="mt-1 text-sm text-gray-500">고른 말머리에 새 글이 올라오면 사이트 알림(종)으로 알려 드려요. 누르면 바로 저장돼요.</p>
      {follows === null ? (
        <p className="py-16 text-center text-sm text-gray-500">고른 말머리를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
      ) : (
        <div className="mt-6 space-y-6">
          {boards.map((b) => (
            <section key={b.id} aria-labelledby={`tags-${b.id}`}>
              <h2 id={`tags-${b.id}`} className="text-[15px] font-bold text-gray-900">{b.label}</h2>
              <div className="mt-2 space-y-2">
                {(BOARD_TAGS[b.id] ?? []).map((g, i) => (
                  <div key={g.label ?? i} className="flex items-start gap-2">
                    {g.label && <span className="w-8 shrink-0 pt-2 text-[13px] text-gray-500">{g.label}</span>}
                    <div className="flex flex-wrap gap-1.5">
                      {g.tags.map((t) => (
                        <TagFollowChip key={t} boardId={b.id} tag={t} on={follows.includes(`${b.id}:${t}`)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
