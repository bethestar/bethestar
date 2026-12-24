import ExcelJS from "exceljs";
import { MAX_STOCKS, type StockItem, type StockResult } from "@/lib/calc/listedStock";
import { cellText } from "@/lib/calc/fx";
import { STOCK_BASIS, marketName } from "./stockParts";

export interface StockExcelLine {
  item: StockItem;
  r: StockResult;
}
const FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
const heading = (row: ExcelJS.Row) => {
  row.font = { bold: true };
  row.eachCell((c) => {
    c.fill = FILL;
    c.border = { bottom: { style: "thin" } };
  });
};
/** 시트 이름에 못 쓰는 글자를 빼고 겹치지 않게 코드를 붙인다(31자까지) */
const sheetName = (it: StockItem, i: number) => `${i + 1}_${it.name.replace(/[\\/?*[\]:']/g, "").slice(0, 18)}_${it.code}`;

/** 평가 명세 + 종목별 일별 종가. 평균과 평가액은 수식이라 종가를 고치면 따라 바뀐다. */
export function buildStockWorkbook(date: string, lines: StockExcelLine[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("평가 명세", { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.addRow(["상장주식 평가"]).font = { bold: true, size: 13 };
  ws.addRow([`평가기준일: ${date}`]);
  ws.addRow(["종가: 금융위원회 주식시세정보(공공데이터포털) · 세무인(www.semuin.co.kr)"]);
  ws.addRow([]);
  heading(ws.addRow(["번호", "종목", "코드", "시장", "평가기간 시작", "평가기간 끝", "거래일", "1주당 평균", "할증률", "1주당 가액", "주식 수", "평가액", "비고"]));
  const first = 6;
  lines.forEach(({ item, r }, i) => {
    const name = sheetName(item, i);
    const day = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    heading(day.addRow(["날짜", "종가", "구분"]));
    for (const p of r.used) day.addRow([p[0], p[1], p[0] === r.day.base ? "기준일" : p[0] < r.day.base ? "이전" : "이후"]).getCell(2).numFmt = "#,##0";
    const end = r.used.length + 1;
    [14, 14, 10].forEach((w, k) => (day.getColumn(k + 1).width = w));
    const n = first + i;
    const mean = r.avg.sum / r.avg.n;
    const unit = Number(r.avg.unit);
    const row = ws.addRow([
      i + 1,
      item.name,
      item.code,
      marketName(item.market),
      r.avg.from,
      r.avg.to,
      { formula: `COUNT('${name}'!B2:B${end})`, result: r.avg.n },
      { formula: `AVERAGE('${name}'!B2:B${end})`, result: mean },
      r.premium / 100,
      // 홈택스와 같이 1주당 평균의 원 미만을 먼저 버린다. 할증 뒤에는 소수 6자리로 맞춰 딱 떨어지는 금액이 1원 적게 버려지지 않게 한다
      { formula: `ROUNDDOWN(ROUND(ROUNDDOWN(H${n},0)*(1+I${n}),6),0)`, result: unit },
      Number(item.qty),
      { formula: `J${n}*K${n}`, result: Number(r.avg.value ?? 0) },
      [
        r.day.moved ? `${r.day.base} 기준(증시가 쉰 날)` : "",
        r.period.before || r.period.after ? "증자·합병 등으로 기간 줄임" : "",
        r.until ? `잠정(${r.until}까지)` : "",
        item.halt === "yes" ? "참고 값(거래정지·관리종목)" : "",
        r.jumps.length ? `기준가 바뀐 날 있음(${r.jumps.join(", ")})` : "",
        r.idle.length && item.halt === "no" ? `거래 없는 날 ${r.idle.length}일` : "",
        r.alts.some((a) => a.why !== "jump") ? "다른 셈법 있음(사이트 화면에 금액)" : "",
        r.low ? "2028년 이후 순자산가치 80% 규정(상증법 제63조④)" : "",
      ]
        .filter(Boolean)
        .join(", "),
    ]);
    row.getCell(8).numFmt = "#,##0.00";
    row.getCell(10).numFmt = "#,##0";
    row.getCell(9).numFmt = "0%";
    row.getCell(11).numFmt = row.getCell(12).numFmt = "#,##0";
  });
  const last = first + lines.length - 1;
  const sum = ws.addRow(["합계", "", "", "", "", "", "", "", "", "", "", { formula: `SUM(L${first}:L${last})`, result: Number(lines.reduce((t, l) => t + (l.r.avg.value ?? BigInt(0)), BigInt(0))) }]);
  sum.font = { bold: true };
  sum.getCell(12).numFmt = "#,##0";
  sum.eachCell((c) => (c.border = { top: { style: "thin" } }));
  ws.addRow([]);
  ws.addRow(["근거"]).font = { bold: true };
  for (const b of STOCK_BASIS) ws.addRow([b.text]);
  ws.addRow(["1주당 가액은 종가 평균의 원 미만을 버린 금액입니다(홈택스 평가 화면과 같은 방식). 할증이 있으면 그 금액에 20%를 더하고 다시 원 미만을 버렸습니다."]);
  [6, 20, 10, 10, 13, 13, 8, 14, 8, 14, 13, 18, 40].forEach((w, k) => (ws.getColumn(k + 1).width = w));
  return wb;
}

const HEAD = ["종목명 또는 코드", "주식 수", "최대주주등(예/아니오)"];
export function buildStockTemplate(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("입력", { views: [{ state: "frozen", ySplit: 1 }] });
  heading(ws.addRow(HEAD));
  [24, 16, 24].forEach((w, k) => (ws.getColumn(k + 1).width = w));
  for (let n = 2; n <= MAX_STOCKS + 1; n++) {
    ws.getCell(n, 1).numFmt = "@"; // 005930의 앞 0이 지워지지 않게
    ws.getCell(n, 2).numFmt = "#,##0";
  }
  (ws as unknown as { dataValidations: { add(range: string, v: ExcelJS.DataValidation): void } }).dataValidations.add(`C2:C${MAX_STOCKS + 1}`, { type: "list", allowBlank: true, formulae: ['"예,아니오"'] });
  const guide = wb.addWorksheet("작성 방법");
  guide.addRow(["작성 방법"]).font = { bold: true, size: 13 };
  for (const t of [
    `"입력" 시트에 한 줄에 한 종목씩 적습니다(${MAX_STOCKS}종목까지).`,
    "종목은 상장된 정식 이름이나 6자리 종목코드로 적습니다.",
    "평가기준일은 화면에서 먼저 넣습니다. 그날 상장돼 있던 종목에서 찾습니다.",
    "증자·합병·분할, 거래정지, 할증 제외 사유는 올린 뒤 화면의 '조건·과정'에서 넣습니다.",
  ])
    guide.addRow([t]);
  return wb;
}

/** 채운 서식의 첫 시트 → 붙여넣기 글자(A~C열) */
export async function readStockExcel(data: ArrayBuffer): Promise<string> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const lines: string[] = [];
  wb.worksheets[0]?.eachRow({ includeEmpty: true }, (row) => {
    lines.push([1, 2, 3].map((c) => cellText(row.getCell(c).value)).join("\t"));
  });
  return lines.join("\n");
}

async function save(wb: ExcelJS.Workbook, name: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const saveStockTemplate = () => save(buildStockTemplate(), "상장주식평가_기본서식.xlsx");
export const saveStockExcel = (date: string, lines: StockExcelLine[]) => save(buildStockWorkbook(date, lines), `상장주식평가_${date.replaceAll("-", "")}.xlsx`);
