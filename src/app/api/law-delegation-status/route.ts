import type { NextRequest } from "next/server";
import { getLawDocument, lawApiConfigured, parseThreeTier, TAX_LAW_IDS } from "@/lib/lawGoKr";
import { getDelegationMap } from "@/lib/lawDelegationData";

// 위임 문구 연결 상태 점검용 (세목 id 하나). 법령 본문이나 인증값은 내보내지 않고 개수·이름·오류만 보여 준다.
// GET /api/law-delegation-status?law=income-tax
export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("law") ?? "income-tax";
  const ids = TAX_LAW_IDS[key];
  if (!ids) return Response.json({ error: "unknown law" }, { status: 400 });
  if (!lawApiConfigured()) return Response.json({ error: "no OC" }, { status: 503 });
  const out: Record<string, unknown> = { law: ids.law.name };
  try {
    const oc = process.env.LAW_GO_KR_OC!.trim();
    const qs = new URLSearchParams({ OC: oc, type: "JSON", target: "thdCmp", ID: ids.law.id, knd: "2" });
    const res = await fetch(`https://www.law.go.kr/DRF/lawService.do?${qs}`, { cache: "no-store" });
    const text = await res.text();
    out.thdStatus = res.status;
    out.thdBytes = text.length;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      out.thdNotJson = text.slice(0, 200).replace(new RegExp(oc, "g"), "***");
    }
    if (json) {
      out.thdTopKeys = Object.keys(json as object);
      const svc = (json as Record<string, Record<string, unknown>>)[Object.keys(json as object)[0]];
      out.thdSvcKeys = svc && typeof svc === "object" ? Object.keys(svc) : null;
      const basic = svc?.["기본정보"];
      out.thdBasic = basic;
      const cmp = svc?.["위임조문삼단비교"] as Record<string, unknown> | undefined;
      out.thdCmpKeys = cmp ? Object.keys(cmp) : null;
      const rows = cmp?.["법률조문"];
      const list = Array.isArray(rows) ? rows : rows ? [rows] : [];
      const first = list.find((r) => (r as Record<string, unknown>)["시행령조문"]) ?? list[0];
      out.thdBaseList = JSON.stringify(svc?.["기준법령목록"] ?? null).slice(0, 600);
      out.thdFirstRow = first ? JSON.stringify(first).slice(0, 1500) : null;
      try {
        const parsed = parseThreeTier(json);
        out.parsedRows = parsed.rows.length;
        out.parsedSample = parsed.rows.slice(0, 5);
        out.parsedNames = [parsed.lawName, parsed.decreeName, parsed.ruleName];
      } catch (e) {
        out.parseError = e instanceof Error ? e.message : String(e);
      }
    }
  } catch (e) {
    out.fetchError = e instanceof Error ? e.message : String(e);
  }
  try {
    const doc = await getLawDocument(ids.law.id);
    const map = await getDelegationMap(doc, "law", { law: ids.law.id, decree: ids.decree.id, rule: ids.rule.id });
    out.mapArticles = map ? Object.keys(map).length : "undefined";
    out.mapLinks = map ? Object.values(map).reduce((n, lines) => n + Object.values(lines).reduce((m, ls) => m + ls.length, 0), 0) : 0;
  } catch (e) {
    out.mapError = e instanceof Error ? e.message : String(e);
  }
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
