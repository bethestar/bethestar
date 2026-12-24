import Link from "next/link";
import { ANSWER_LABEL, tagLabel, type Post } from "@/lib/communityShared";
import { communityCategories } from "@/lib/menuData";
import { AiBadge } from "@/components/community/AiMark";
import SemusaBadge from "@/components/community/SemusaBadge";

const BOARD_LABEL = Object.fromEntries(communityCategories.map((c) => [c.id, c.label]));

/** 게시판 글 목록(제목 한 줄씩). 글이 없으면 emptyText 를 보여 준다. */
export default function PostList({
  posts,
  emptyText,
  writeHref,
  ranked = false,
  compact = false,
  showBoard = false,
}: {
  posts: Post[];
  emptyText: string;
  writeHref?: string;
  ranked?: boolean;
  compact?: boolean;
  /** 여러 게시판 글이 섞인 목록(인기·전체)에서 글 앞에 게시판 이름을 붙인다 */
  showBoard?: boolean;
}) {
  if (posts.length === 0) {
    return (
      <div className={`flex flex-col items-center justify-center gap-3 text-center ${compact ? "py-8" : "py-16"}`}>
        <p className="text-sm text-gray-500">{emptyText}</p>
        {writeHref && (
          <Link
            href={writeHref}
            className="inline-flex h-10 items-center rounded-lg border border-brand-200 px-4 text-sm font-semibold text-brand-700 hover:border-brand-400"
          >
            첫 글 쓰기
          </Link>
        )}
      </div>
    );
  }

  return (
    <ol>
      {posts.map((p, i) => (
        <li key={p.id} className="border-b border-gray-100 last:border-0">
          <Link href={`/community/${p.boardId}/${p.id}`} className="flex gap-2 py-2.5 hover:text-brand-700">
            {ranked && <span className="w-4 shrink-0 font-extrabold text-brand-600">{i + 1}</span>}
            <span className="min-w-0 flex-1">
              <span className="text-[15px] text-gray-900">
                {showBoard && BOARD_LABEL[p.boardId] && (
                  <span className="mr-1.5 inline-block rounded bg-gray-100 px-1.5 py-px align-[1px] text-[11px] font-medium text-gray-500">
                    {BOARD_LABEL[p.boardId]}
                  </span>
                )}
                {p.tag && <span className="text-gray-400">[{tagLabel(p.tag)}] </span>}
                {p.title}
                {p.comments > 0 && <span className="ml-1 text-xs font-bold text-brand-600">[{p.comments}]</span>}
                {Boolean(p.images) && (
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="ml-1 inline-block h-3.5 w-3.5 align-[-2px] text-gray-400" role="img" aria-label="그림 있음">
                    <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
                    <path d="m3 14.5 4.2-3.8 3 2.6 3-3.3 4.3 4.2" />
                  </svg>
                )}
                {p.ai && <AiBadge />}
                {p.freshComment && (
                  <span className="ml-1.5 inline-block rounded bg-brand-50 px-1.5 py-px align-[1px] text-[11px] font-semibold text-brand-700">새 댓글</span>
                )}
              </span>
              {!compact && (
                <span className="mt-0.5 block text-xs text-gray-400">
                  {p.answer && <><span className={p.answer === "accepted" ? "font-semibold text-brand-700" : ""}>{ANSWER_LABEL[p.answer]}</span> · </>}
                  {p.authorName && <>{p.authorName}{p.authorSemusa && <SemusaBadge />} · </>}{p.authorRole && <>{p.authorRole} · </>}{p.createdAt} · 추천 {p.likes}{p.views !== undefined && <> · 조회 {p.views.toLocaleString()}</>}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
