import ExcelJS from "exceljs";
import { FX_COMMON_BASIS, cleanNum, type FxUse } from "@/lib/calc/fx";

export interface FxExcelRow {
  memo: string;
  date: string;
  cur: string;
  amount: string;
  unit: number;
  rate: string;
  applied: string;
  manual: boolean;
  krw: bigint;
}

const HEAD = ["번호", "메모", "기준일", "통화", "외화 금액", "고시단위", "적용 환율", "환율 고시일", "원화 금액", "환율 출처"];
const WIDTH = [6, 18, 13, 8, 18, 9, 13, 13, 18, 30];
const FIRST = 6; // 자료 첫 줄

/** 여러 건 환산 결과 → 엑셀 통합문서. 원화 금액은 수식이라 엑셀에서 환율을 고치면 따라 바뀐다. */
export function buildFxWorkbook(use: FxUse, rows: FxExcelRow[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("외화 환산", { views: [{ state: "frozen", ySplit: FIRST - 1 }], pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.addRow(["외화 환산"]).font = { bold: true, size: 13 };
  ws.addRow([`용도: ${use.label} (기준일: ${use.dateLabel})`]);
  ws.addRow(["환율: 서울외국환중개 매매기준율(한국수출입은행 환율 API) · 세무인(www.semuin.co.kr)"]);
  ws.addRow([]);
  const head = ws.addRow(HEAD);
  head.font = { bold: true };
  head.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
    c.border = { bottom: { style: "thin" } };
  });
  rows.forEach((r, i) => {
    const n = FIRST + i;
    const amount = cleanNum(r.amount);
    const row = ws.addRow([
      i + 1,
      r.memo,
      r.date,
      r.cur,
      Number(amount),
      r.unit,
      Number(cleanNum(r.rate)),
      r.applied,
      // 먼저 소수 6자리로 맞춰 1457이 1456.999…로 버려지지 않게 한다
      { formula: `ROUNDDOWN(ROUND(E${n}*G${n}/F${n},6),0)`, result: Number(r.krw) },
      r.manual ? "직접 넣은 환율" : r.applied === r.date ? "서울외국환중개 매매기준율" : "직전 고시일 매매기준율",
    ]);
    row.getCell(5).numFmt = amount.includes(".") ? "#,##0.00####" : "#,##0";
    row.getCell(7).numFmt = "#,##0.00####";
    row.getCell(9).numFmt = "#,##0";
  });
  const last = FIRST + rows.length - 1;
  const sum = ws.addRow(["합계", "", "", "", "", "", "", "", { formula: `SUM(I${FIRST}:I${last})`, result: Number(rows.reduce((t, r) => t + r.krw, BigInt(0))) }]);
  sum.font = { bold: true };
  sum.getCell(9).numFmt = "#,##0";
  sum.eachCell((c) => (c.border = { top: { style: "thin" } }));
  ws.addRow([]);
  ws.addRow(["근거"]).font = { bold: true };
  for (const b of [...use.basis, ...FX_COMMON_BASIS]) ws.addRow([b.text]);
  ws.addRow(["원 미만은 버렸습니다. 기준일에 고시가 없으면 직전 고시일 환율을 썼습니다."]);
  WIDTH.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  return wb;
}

export async function saveFxExcel(use: FxUse, rows: FxExcelRow[]): Promise<void> {
  const buf = await buildFxWorkbook(use, rows).xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  const d = new Date();
  a.download = `외화환산_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
