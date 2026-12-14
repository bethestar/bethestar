import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MAX_PER_REQUEST } from "@/lib/bizStatus";
import { BizStatusError, bizStatusConfigured, lookupBizStatus } from "@/lib/bizStatusServer";

// 사업자 상태 일괄조회. POST /api/biz-status  본문 { b_no: ["1234567890", …] }  (로그인 회원만, 한 번에 1,000개까지)
// 조회한 번호와 결과는 저장하지 않는다.
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) return NextResponse.json({ error: "login" }, { status: 401, headers: NO_STORE });
  if (!bizStatusConfigured) return NextResponse.json({ error: "조회 서비스가 아직 설정되지 않았어요." }, { status: 503, headers: NO_STORE });

  const raw = await req.text();
  if (raw.length > 50_000) return NextResponse.json({ error: "too large" }, { status: 413, headers: NO_STORE });
  let list: unknown;
  try {
    list = (JSON.parse(raw) as { b_no?: unknown }).b_no;
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400, headers: NO_STORE });
  }
  if (!Array.isArray(list)) return NextResponse.json({ error: "b_no" }, { status: 400, headers: NO_STORE });
  const bNos = [...new Set(list.filter((v): v is string => typeof v === "string" && /^\d{10}$/.test(v)))];
  if (bNos.length === 0) return NextResponse.json({ error: "번호가 없어요." }, { status: 400, headers: NO_STORE });
  if (bNos.length > MAX_PER_REQUEST) return NextResponse.json({ error: `한 번에 ${MAX_PER_REQUEST.toLocaleString()}개까지 조회할 수 있어요.` }, { status: 400, headers: NO_STORE });

  try {
    const data = await lookupBizStatus(bNos);
    return NextResponse.json({ data }, { headers: NO_STORE });
  } catch (e) {
    const msg = e instanceof BizStatusError ? e.message : "조회 중 오류가 났어요.";
    return NextResponse.json({ error: msg }, { status: 502, headers: NO_STORE });
  }
}
