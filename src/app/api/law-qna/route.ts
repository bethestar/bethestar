import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/community";
import type { AnswerState } from "@/lib/communityShared";

// 법령 화면 조문 옆 "Q&A n" 칩.
// GET /api/law-qna?doc=<법령ID>            → { counts: { a154: 3, … } }  이 조문을 근거로 단 세무 Q&A 글 수(글 단위)
// GET /api/law-qna?doc=<법령ID>&a=<앵커>    → { posts: [...] }            그 조문을 근거로 단 글 (최근 순, 20개)
// 근거는 글·댓글을 저장할 때 적힌다(post_refs, DB 0013). 읽기 규칙은 posts 를 따른다.

export interface LawQnaPost {
  id: string;
  title: string;
  answer?: AnswerState;
  comments: number;
  createdAt: string;
}

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const doc = sp.get("doc") ?? "";
  const anchor = sp.get("a");
  if (!/^\d{1,12}$/.test(doc) || (anchor !== null && !/^a\d{1,4}(-\d{1,3})?$/.test(anchor))) {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const supabase = await createClient();
  // 회원 기능 설정 전이면 칩을 그리지 않게 알린다
  if (!supabase) return Response.json({ off: true }, { headers: NO_STORE });

  if (anchor === null) {
    const { data, error } = await supabase.from("post_refs").select("post_id, anchor").eq("doc_id", doc).limit(5000);
    // 표가 아직 없으면(0013 실행 전) 칩을 그리지 않는다
    if (error) return Response.json({ off: true }, { headers: NO_STORE });
    const seen = new Map<string, Set<number>>();
    for (const r of data ?? []) (seen.get(r.anchor) ?? seen.set(r.anchor, new Set()).get(r.anchor)!).add(r.post_id);
    const counts = Object.fromEntries([...seen].map(([a, s]) => [a, s.size]));
    return Response.json({ counts }, { headers: NO_STORE });
  }

  const { data: refs, error } = await supabase.from("post_refs").select("post_id").eq("doc_id", doc).eq("anchor", anchor).limit(500);
  if (error) return Response.json({ error: "불러오지 못했어요." }, { status: 500, headers: NO_STORE });
  const ids = [...new Set((refs ?? []).map((r) => r.post_id))];
  if (!ids.length) return Response.json({ posts: [] }, { headers: NO_STORE });
  const { data: posts } = await supabase
    .from("posts")
    .select("id, title, answer_state, comment_count, created_at")
    .in("id", ids)
    .eq("board_id", "qna")
    .order("created_at", { ascending: false })
    .limit(20);
  const out: LawQnaPost[] = (posts ?? []).map((p) => ({
    id: String(p.id),
    title: p.title,
    answer: (p.answer_state ?? undefined) as AnswerState | undefined,
    comments: p.comment_count ?? 0,
    createdAt: timeAgo(p.created_at),
  }));
  return Response.json({ posts: out }, { headers: NO_STORE });
}
