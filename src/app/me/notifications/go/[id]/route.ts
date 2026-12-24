import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** 알림 하나를 읽음으로 바꾸고 그 댓글 위치로 보낸다(관심 말머리 새 글이면 글 맨 위로) */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = new URL("/me/notifications", request.url);
  if (!/^\d+$/.test(id)) return NextResponse.redirect(back);
  const supabase = await createClient();
  if (!supabase) return NextResponse.redirect(back);
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/login?next=/me/notifications", request.url));

  const { data } = await supabase
    .from("notifications")
    .select("comment_id, read_at, post:posts!notifications_post_id_fkey(id, board_id)")
    .eq("id", Number(id))
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!data) return NextResponse.redirect(back);
  if (!data.read_at) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", Number(id)).eq("user_id", auth.user.id);
  }
  const post = Array.isArray(data.post) ? data.post[0] : data.post;
  if (!post) return NextResponse.redirect(back);
  return NextResponse.redirect(new URL(`/community/${post.board_id}/${post.id}${data.comment_id ? `#c${data.comment_id}` : ""}`, request.url));
}
