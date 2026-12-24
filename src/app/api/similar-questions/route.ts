import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { AnswerState } from "@/lib/communityShared";
import { getBlockedIds } from "@/lib/moderation";
import { questionKeywords, similarScore } from "@/lib/similarQuestions";

// 질문을 쓰는 동안 비슷한 세무·회계 Q&A 질문을 보여 준다. GET /api/similar-questions?q=<제목> → { items: [...] } (3개까지)
// 제목 낱말이 많이 겹치는 순, 같으면 채택 → 답변 있음 → 대기, 최근 순. 읽기 규칙은 posts 를 따른다.

export interface SimilarQuestion {
  id: string;
  title: string;
  answer?: AnswerState;
}

const RANK: Record<string, number> = { accepted: 0, answered: 1, waiting: 2 };

export async function GET(req: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  const keywords = questionKeywords((req.nextUrl.searchParams.get("q") ?? "").slice(0, 100));
  const supabase = keywords.length ? await createClient() : null;
  if (!supabase) return Response.json({ items: [] }, { headers });
  const blocked = await getBlockedIds();
  // 낱말은 한글·영문·숫자뿐이라 or() 문법에 걸리는 글자가 없다
  let q = supabase
    .from("posts")
    .select("id, title, answer_state")
    .eq("board_id", "qna")
    .is("hidden_at", null)
    .or(keywords.map((k) => `title.ilike.*${k}*`).join(","));
  if (blocked.length) q = q.not("author_id", "in", `(${blocked.join(",")})`);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(200);
  if (error) console.error("[similar] failed:", error.code, error.message);
  const items: SimilarQuestion[] = ((data ?? []) as { id: number; title: string; answer_state: AnswerState | null }[])
    .map((r) => ({ r, score: similarScore(keywords, r.title) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (RANK[a.r.answer_state ?? ""] ?? 3) - (RANK[b.r.answer_state ?? ""] ?? 3))
    .slice(0, 3)
    .map(({ r }) => ({ id: String(r.id), title: r.title, answer: r.answer_state ?? undefined }));
  return Response.json({ items }, { headers });
}
