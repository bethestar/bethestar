/**
 * 커뮤니티 알림(종 아이콘). 표 구조: supabase/migrations/0007_notifications.sql
 * 알림은 DB 가 만든다(내 글에 댓글, 내 댓글에 답글, 내 답변 채택 0025, 관심 말머리 새 글 0026). 여기서는 읽고 읽음 표시만 한다.
 */
import { createClient } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/community";
import { tagLabel } from "@/lib/communityShared";
import { communityCategories, HIDDEN_BOARD_IDS } from "@/lib/menuData";

export type NotificationKind = "comment" | "reply" | "accepted" | "tag";

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  actorName: string;
  postTitle: string;
  boardId: string;
  /** 관심 말머리 알림에 보이는 "세무·회계 Q&A · 양도" */
  tagName: string;
  commentBody: string;
  createdAt: string;
  read: boolean;
}

type One<T> = T | T[] | null;
function one<T>(v: One<T>): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/** 내 알림(최신순). 숨긴 게시판 글의 알림은 뺀다(종 숫자 NotificationBell 도 같다) */
export async function getNotifications(userId: string, limit = 50): Promise<NotificationItem[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, kind, read_at, created_at, actor:profiles!notifications_actor_id_fkey(nickname), post:posts!notifications_post_id_fkey(title, board_id, tag), comment:comments!notifications_comment_id_fkey(body)",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) console.error("[notifications] list failed:", error.code, error.message);
  if (error || !data) return [];
  type R = {
    id: number;
    kind: NotificationKind;
    read_at: string | null;
    created_at: string;
    actor: One<{ nickname: string }>;
    post: One<{ title: string; board_id: string; tag: string | null }>;
    comment: One<{ body: string }>;
  };
  return (data as unknown as R[]).map((r) => ({
    id: String(r.id),
    kind: r.kind,
    actorName: one(r.actor)?.nickname || "회원",
    postTitle: one(r.post)?.title ?? "",
    boardId: one(r.post)?.board_id ?? "",
    tagName: [communityCategories.find((c) => c.id === one(r.post)?.board_id)?.label, one(r.post)?.tag && tagLabel(one(r.post)!.tag!)].filter(Boolean).join(" · "),
    commentBody: one(r.comment)?.body ?? "",
    createdAt: timeAgo(r.created_at),
    read: Boolean(r.read_at),
  })).filter((r) => !HIDDEN_BOARD_IDS.includes(r.boardId));
}

/** 새로 바뀐 지켜보는 거래처 수(0019_biz_watch.sql). 표가 없거나 실패하면 0 */
export async function getBizWatchUnseen(userId: string): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { count, error } = await supabase.from("biz_watch").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("unseen", true);
  if (error) {
    console.error("[notifications] biz_watch count failed:", error.code, error.message);
    return 0;
  }
  return count ?? 0;
}
