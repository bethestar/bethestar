import type { NextRequest } from "next/server";
import { STD_FROM, STD_TO, purposeOf, structureOf, type StdPart } from "@/data/tax-tables/buildingStd2026";
import { buildStdForm } from "@/lib/realty/stdForm";
import { HIST_FROM_YEAR, histMaterial, histUse, loadHistYear } from "@/data/tax-tables/buildingStdHistory";

// 건물 기준시가 계산서(국세청 해설책자 ｢별지｣ 모양) 엑셀. POST /api/realty/std-form
// 화면의 입력값만 받아 서버에서 다시 계산한다(계산 결과 숫자는 받지 않는다).
const MAX_BODY = 100_000;
const n = (v: unknown, min = -Infinity, max = Infinity) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : undefined);
const s = (v: unknown, max = 120) => (typeof v === "string" ? v.slice(0, max) : "");
const opt = (v: unknown) => n(v, 0, 999);

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return new Response("too large", { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("json", { status: 400 });
  }
  const tax = body.tax === "gift" ? "gift" : body.tax === "transfer" ? "transfer" : null;
  const date = s(body.date, 10);
  if (!tax || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < `${HIST_FROM_YEAR}-01-01` || date > STD_TO) return new Response("tax/date", { status: 400 });
  // 2025년 이전은 그해 표로, 양도소득세만
  const hist = date < STD_FROM ? await loadHistYear(Number(date.slice(0, 4))) : null;
  if (date < STD_FROM && (!hist || tax !== "transfer")) return new Response("tax/date", { status: 400 });
  const okStructure = (no: number) => (hist ? !!histMaterial(hist, no) : !!structureOf(no));
  const okUse = (no: number) => (hist ? !!histUse(hist, no) : !!purposeOf(no));
  const b = (body.building ?? {}) as Record<string, unknown>;
  const landPricePerM2 = n(b.landPricePerM2, 0, 1e9);
  if (landPricePerM2 === undefined) return new Response("land", { status: 400 });
  const parts: StdPart[] = [];
  for (const p of (Array.isArray(body.parts) ? body.parts : []).slice(0, 60) as Record<string, unknown>[]) {
    const structureNo = n(p?.structureNo, 1, 999);
    const useNo = n(p?.useNo, 1, 999);
    const area = n(p?.area, 0.000001, 1e7);
    const builtYear = n(p?.builtYear, 1801, 2100);
    if (!structureNo || !okStructure(structureNo) || !useNo || !okUse(useNo) || !area || !builtYear) return new Response("part", { status: 400 });
    parts.push({ label: s(p.label, 40), structureNo, useNo, area, builtYear, remodelYear: n(p.remodelYear, 1801, 2100), positionNo: opt(p.positionNo), rebuildNo: opt(p.rebuildNo), aptPrivateArea: n(p.aptPrivateArea, 0, 1e7) });
  }
  if (!parts.length) return new Response("parts", { status: 400 });
  const lots = ((Array.isArray(body.lots) ? body.lots : []) as Record<string, unknown>[])
    .slice(0, 60)
    .map((l) => ({ label: s(l?.label, 80), area: n(l?.area, 0, 1e8) ?? NaN, pricePerM2: n(l?.pricePerM2, 0, 1e9) ?? NaN }))
    .filter((l) => Number.isFinite(l.area) && Number.isFinite(l.pricePerM2));

  const buf = await buildStdForm({
    tax,
    date,
    address: s(body.address, 120),
    lots,
    demo: body.demo === true,
    hist,
    parts,
    building: {
      tax,
      landPricePerM2,
      floorsUp: n(b.floorsUp, 0, 300) ?? 0,
      totalArea: n(b.totalArea, 0, 1e8) ?? parts.reduce((a, p) => a + p.area, 0),
      roofNo: opt(b.roofNo),
      smartNo: opt(b.smartNo),
      noWallNo: opt(b.noWallNo),
      damageNo: opt(b.damageNo),
    },
  });
  const name = encodeURIComponent(`건물기준시가계산서_${s(body.address, 120)}_${date.replace(/-/g, "")}.xlsx`.replace(/\s+/g, "_"));
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="building-std.xlsx"; filename*=UTF-8''${name}`,
      "Cache-Control": "no-store",
    },
  });
}
