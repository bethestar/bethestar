import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SIDO } from "@/lib/npsWorkplace";
import { NpsError, npsConfigured, searchNps } from "@/lib/npsWorkplaceServer";

// 국민연금 가입 사업장 찾기. GET /api/nps?name=사업장명&bno=사업자번호(앞 6자리만 씀)&sido=서울  (로그인 회원만)
// 찾은 결과는 저장하지 않는다.
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) return NextResponse.json({ error: "login" }, { status: 401, headers: NO_STORE });
  if (!npsConfigured) return NextResponse.json({ error: "조회 서비스가 아직 설정되지 않았어요." }, { status: 503, headers: NO_STORE });
  const p = req.nextUrl.searchParams;
  const name = (p.get("name") ?? "").trim().slice(0, 50);
  const bNo6 = (p.get("bno") ?? "").replace(/\D/g, "").slice(0, 6);
  const sidoRaw = p.get("sido") ?? "";
  const sido = (SIDO as readonly string[]).includes(sidoRaw) ? sidoRaw : "";
  if (name.length < 2) return NextResponse.json({ error: "사업장명을 두 글자 이상 넣어 주세요." }, { status: 400, headers: NO_STORE });
  if (bNo6 && bNo6.length < 6) return NextResponse.json({ error: "사업자등록번호는 앞 6자리 이상 넣어 주세요." }, { status: 400, headers: NO_STORE });
  try {
    return NextResponse.json(await searchNps(name, bNo6, sido), { headers: NO_STORE });
  } catch (e) {
    return NextResponse.json({ error: e instanceof NpsError ? e.message : "조회 중 오류가 났어요." }, { status: 502, headers: NO_STORE });
  }
}
