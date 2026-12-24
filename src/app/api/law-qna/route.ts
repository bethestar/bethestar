import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/community";
import type { AnswerState } from "@/lib/communityShared";

// 법령·통칙·집행기준·판례 화면의 "Q&A n" 칩.
// GET /api/law-qna?scope=<범위>          → { counts: { <항목>: n, … } }  그 항목을 근거로 단 세무·회계 Q&A 글 수(글 단위)
// GET /api/law-qna?scope=<범위>&a=<항목> → { posts: [...] }            그 항목을 근거로 단 글 (답변 채택 → 답변 있음 → 답변 대기, 같으면 최근 순, 20개)
// 범위: doc:<법령ID>(항목=조문 앵커 a154) · bsc:<메뉴 id>(통칙 앵커 r89-154-1) · exe:<메뉴 id>(집행기준 앵커) · case(항목=사건번호, a 필수)
// 옛 주소 ?doc=<법령ID> 도 받는다. 근거는 글·댓글을 저장할 때 적힌다(post_refs, DB 0013·0014). 읽기 규칙은 posts 를 따른다.

export interface LawQnaPost {
  id: string;
  title: string;
  answer?: AnswerState;
  comments: number;
  createdAt: string;
}

const NO_STORE = { "Cache-Control": "private, no-store" };
const bad = () => Response.json({ error: "잘못된 요청입니다." }, { status: 400 });

type Scope = { kind: "doc"; id: string } | { kind: "bsc" | "exe"; menu: string } | { kind: "case" };

function parseScope(sp: URLSearchParams): Scope | null {
  const doc = sp.get("doc");
  if (doc) return /^\d{1,12}$/.test(doc) ? { kind: "doc", id: doc } : null;
  const s = sp.get("scope") ?? "";
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^doc:(\d{1,12})$/))) return { kind: "doc", id: m[1] };
  if ((m = s.match(/^(bsc|exe):([a-z-]{2,40})$/))) return { kind: m[1] as "bsc" | "exe", menu: m[2] };
  if (s === "case") return { kind: "case" };
  return null;
}

function itemOk(scope: Scope, a: string): boolean {
  if (scope.kind === "doc") return /^a\d{1,4}(-\d{1,3})?$/.test(a);
  if (scope.kind === "case") return /^[0-9가-힣]{4,30}$/.test(a);
  return /^[re][0-9_-]{3,30}$/.test(a);
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const scope = parseScope(sp);
  const a = sp.get("a");
  if (!scope || (a !== null && !itemOk(scope, a)) || (scope.kind === "case" && a === null)) return bad();
  const supabase = await createClient();
  // 회원 기능 설정 전이면 칩을 그리지 않게 알린다
  if (!supabase) return Response.json({ off: true }, { headers: NO_STORE });

  const prefix = scope.kind === "bsc" || scope.kind === "exe" ? `${scope.kind}:${scope.menu}:` : "case:";

  if (a === null) {
    let rows: { post_id: number; item: string }[] = [];
    if (scope.kind === "doc") {
      const { data, error } = await supabase.from("post_refs").select("post_id, anchor").eq("doc_id", scope.id).limit(5000);
      // 표가 아직 없으면(0013 실행 전) 칩을 그리지 않는다
      if (error) return Response.json({ off: true }, { headers: NO_STORE });
      rows = (data ?? []).map((r) => ({ post_id: r.post_id, item: r.anchor as string }));
    } else {
      const { data, error } = await supabase.from("post_refs").select("post_id, ref_key").like("ref_key", `${prefix}%`).limit(5000);
      // 칸이 아직 없으면(0014 실행 전) 칩을 그리지 않는다
      if (error) return Response.json({ off: true }, { headers: NO_STORE });
      rows = (data ?? []).map((r) => ({ post_id: r.post_id, item: String(r.ref_key).slice(prefix.length) }));
    }
    const seen = new Map<string, Set<number>>();
    for (const r of rows) (seen.get(r.item) ?? seen.set(r.item, new Set()).get(r.item)!).add(r.post_id);
    const counts = Object.fromEntries([...seen].map(([k, s]) => [k, s.size]));
    return Response.json({ counts }, { headers: NO_STORE });
  }

  const q = supabase.from("post_refs").select("post_id");
  const { data: refs, error } = await (scope.kind === "doc" ? q.eq("doc_id", scope.id).eq("anchor", a) : q.eq("ref_key", `${prefix}${a}`)).limit(500);
  if (error) {
    // case 범위는 칩이 하나라 목록 조회로 칩을 그릴지 정한다: 칸이 없으면 끈다
    if (scope.kind === "case") return Response.json({ off: true }, { headers: NO_STORE });
    return Response.json({ error: "불러오지 못했어요." }, { status: 500, headers: NO_STORE });
  }
  const ids = [...new Set((refs ?? []).map((r) => r.post_id))];
  if (!ids.length) return Response.json({ posts: [] }, { headers: NO_STORE });
  const { data: posts } = await supabase
    .from("posts")
    .select("id, title, answer_state, comment_count, created_at")
    .in("id", ids)
    .eq("board_id", "qna")
    .is("hidden_at", null)
    // accepted < answered < waiting: 글자 순서가 곧 채택된 질문 먼저다
    .order("answer_state", { ascending: true })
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
