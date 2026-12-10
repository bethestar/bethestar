import type { NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { isPnu } from "@/lib/realty/pnu";
import { KINDS, KIND_LABEL, KIND_SOURCE, loadDetail, readDetailParams, type Kind } from "@/lib/realty/detail";
import { todayKst } from "@/lib/realty/regions";

// 상세 화면 표를 엑셀로. GET /api/realty/excel?kind=land&pnu=...&from=&to=&dong=&ho=
// 화면과 같은 loadDetail 을 써서 값이 화면과 같다.
export async function GET(req: NextRequest) {
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const kind = sp.kind as Kind;
  if (!KINDS.includes(kind)) return new Response("kind", { status: 400 });
  const { pnu, from, to, unit } = readDetailParams(sp, kind);
  if (!isPnu(pnu)) return new Response("pnu", { status: 400 });
  const d = await loadDetail(kind, pnu, { from, to, unit });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(KIND_LABEL[kind]);
  ws.addRow([KIND_LABEL[kind]]).font = { bold: true, size: 13 };
  ws.addRow(["소재지", d.address]);
  if (d.subtitle) ws.addRow(["대상", d.subtitle]);
  ws.addRow(["연도 범위", from || to ? `${from ?? "처음"} ~ ${to ?? "최근"}` : "전체"]);
  ws.addRow(["출처", `${KIND_SOURCE[kind]} · 세무인(www.semuin.co.kr) ${todayKst()} 조회`]);
  if (d.source !== "live") ws.addRow(["주의", d.source === "demo" ? "예시 자료입니다(실제 공시가격 아님)." : `조회 오류: ${d.message}`]);
  ws.addRow([]);
  const head = ws.addRow(d.columns.map((c) => c.label));
  head.font = { bold: true };
  head.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
    c.border = { bottom: { style: "thin" } };
  });
  for (const r of d.rows) {
    const row = ws.addRow(d.columns.map((c) => r[c.key] ?? ""));
    d.columns.forEach((c, i) => {
      if (c.fmt === "int") row.getCell(i + 1).numFmt = "#,##0";
      if (c.fmt === "area") row.getCell(i + 1).numFmt = "#,##0.##";
    });
  }
  if (!d.rows.length) ws.addRow(["등록된 가격이 없습니다."]);
  d.columns.forEach((c, i) => (ws.getColumn(i + 1).width = Math.max(12, c.label.length * 2 + 4)));
  ws.getColumn(2).width = Math.max(ws.getColumn(2).width ?? 12, 24);

  if (kind !== "land") {
    const bs = wb.addWorksheet("건물정보");
    bs.addRow(["건물 정보 (건축물대장 표제부)"]).font = { bold: true };
    bs.addRow(["건물명", "동", "주·부속", "주용도", "구조", "연면적(㎡)", "건축면적(㎡)", "대지면적(㎡)", "지상 층수", "지하 층수", "사용승인일"]).font = { bold: true };
    for (const b of d.buildings) bs.addRow([b.name, b.dong, b.mainOrSub, b.purpose, b.structure, b.totalArea ?? "", b.archArea ?? "", b.platArea ?? "", b.floorsUp ?? "", b.floorsDown ?? "", b.approvalDate]);
    if (!d.buildings.length) bs.addRow([d.buildingsMessage || "건축물대장에 등록된 건물이 없습니다."]);
    else if (d.buildingsMessage) bs.addRow([d.buildingsMessage]);
    for (let i = 1; i <= 11; i++) bs.getColumn(i).width = 14;
    for (const i of [6, 7, 8]) bs.getColumn(i).numFmt = "#,##0.##";

    const ls = wb.addWorksheet("부수토지");
    ls.addRow(["부수토지 지번 (건축물대장 부속지번)"]).font = { bold: true };
    ls.addRow(["대표 지번", d.address]);
    for (const l of d.lots) ls.addRow(["부속 지번", l.jibun]);
    if (!d.lots.length) ls.addRow([d.lotsMessage || "부속지번이 없습니다."]);
    ls.getColumn(1).width = 14;
    ls.getColumn(2).width = 44;
  }

  const buf = await wb.xlsx.writeBuffer();
  const name = encodeURIComponent(`${KIND_LABEL[kind]}_${d.address}_${todayKst().replace(/-/g, "")}.xlsx`.replace(/\s+/g, "_"));
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="realty.xlsx"; filename*=UTF-8''${name}`,
      "Cache-Control": "no-store",
    },
  });
}
