import ExcelJS from "exceljs";
import { CURRENCIES, FX_COMMON_BASIS, MAX_ROWS, cellText, cleanNum, type FxUse } from "@/lib/calc/fx";

export interface FxExcelRow {
  memo: string;
  date: string;
  cur: string;
  amount: string;
  unit: number;
  rate: string;
  applied: string;
  manual: boolean;
  /** 한국은행 ECOS에서 받은 환율 */
  bok: boolean;
  krw: bigint;
}

const HEAD = ["번호", "메모", "기준일", "통화", "외화 금액", "고시단위", "적용 환율", "환율 고시일", "원화 금액", "환율 출처"];
const WIDTH = [6, 18, 13, 8, 18, 9, 13, 13, 18, 38];
const FIRST = 6; // 자료 첫 줄

/** 여러 건 환산 결과 → 엑셀 통합문서. 원화 금액은 수식이라 엑셀에서 환율을 고치면 따라 바뀐다. */
export function buildFxWorkbook(use: FxUse, rows: FxExcelRow[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("외화 환산", { views: [{ state: "frozen", ySplit: FIRST - 1 }], pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.addRow(["외화 환산"]).font = { bold: true, size: 13 };
  ws.addRow([`용도: ${use.label} (기준일: ${use.dateLabel})`]);
  ws.addRow([`환율: 서울외국환중개 매매기준율(한국수출입은행 환율 API${rows.some((r) => r.bok) ? ", 한국은행 경제통계시스템 ECOS" : ""}) · 세무인(www.semuin.co.kr)`]);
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
      r.manual ? "직접 넣은 환율" : `${r.applied === r.date ? "서울외국환중개 매매기준율" : "직전 고시일 매매기준율"}${r.bok ? "(한국은행 ECOS)" : ""}`,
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

/** 빈 서식. 첫 시트를 채워 그대로 올리거나 복사해 붙여 넣는다(열 순서는 parsePaste 와 같다). */
export function buildFxTemplate(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("입력", { views: [{ state: "frozen", ySplit: 1 }] });
  const head = ws.addRow(["날짜", "통화", "외화 금액", "메모(선택)"]);
  head.font = { bold: true };
  head.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
    c.border = { bottom: { style: "thin" } };
  });
  [14, 10, 20, 28].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  for (let n = 2; n <= MAX_ROWS + 1; n++) {
    ws.getCell(n, 1).numFmt = "yyyy-mm-dd";
    ws.getCell(n, 3).numFmt = "#,##0.00####";
  }
  // 칸마다 넣으면 exceljs가 겹치는 범위로 저장해 한 범위로 넣는다(형식 정의에는 없는 속성)
  (ws as unknown as { dataValidations: { add(range: string, v: ExcelJS.DataValidation): void } }).dataValidations.add(`B2:B${MAX_ROWS + 1}`, {
    type: "list",
    allowBlank: true,
    formulae: [`'통화 목록'!$A$2:$A$${CURRENCIES.length + 1}`],
    showErrorMessage: true,
    errorTitle: "통화",
    error: "통화 목록 시트에 있는 코드를 골라 주세요.",
  });
  const guide = wb.addWorksheet("작성 방법");
  guide.addRow(["작성 방법"]).font = { bold: true, size: 13 };
  for (const t of [
    `"입력" 시트에 한 줄에 한 건씩 적습니다(${MAX_ROWS}줄까지).`,
    "날짜: 환율 기준일. 용도별 기준일은 세무인 외화 환산 화면에서 용도를 고르면 나옵니다.",
    "통화: 칸을 누르면 목록에서 고를 수 있습니다.",
    "저장한 뒤 외화 환산 화면의 여러 건·엑셀 탭에서 파일을 올리면 환율과 원화 금액이 계산됩니다.",
  ])
    guide.addRow([t]);
  guide.addRow([]);
  guide.addRow(["예시"]).font = { bold: true };
  guide.addRow(["날짜", "통화", "외화 금액", "메모(선택)"]).font = { bold: true };
  guide.addRow(["2026-12-21", "USD", 12500, "취득"]);
  guide.addRow(["2026-12-21", "JPY", 1000000, "경비"]);
  [16, 10, 16, 16].forEach((w, i) => (guide.getColumn(i + 1).width = w));
  const cur = wb.addWorksheet("통화 목록");
  cur.addRow(["통화", "이름"]).font = { bold: true };
  for (const c of CURRENCIES) cur.addRow([c.code, c.name]);
  cur.getColumn(2).width = 24;
  return wb;
}

/** 채운 서식의 첫 시트 → 붙여넣기 글자(A~D열). 줄 번호가 엑셀과 같게 빈 줄도 남긴다. */
export async function readFxExcel(data: ArrayBuffer): Promise<string> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const lines: string[] = [];
  wb.worksheets[0]?.eachRow({ includeEmpty: true }, (row) => {
    lines.push([1, 2, 3, 4].map((c) => cellText(row.getCell(c).value)).join("\t"));
  });
  return lines.join("\n");
}

async function saveWorkbook(wb: ExcelJS.Workbook, name: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const saveFxTemplate = () => saveWorkbook(buildFxTemplate(), "외화환산_기본서식.xlsx");

export function saveFxExcel(use: FxUse, rows: FxExcelRow[]): Promise<void> {
  const d = new Date();
  return saveWorkbook(buildFxWorkbook(use, rows), `외화환산_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.xlsx`);
}
