import ExcelJS from "exceljs";
import {
  BASE_PRICE as BASE_PRICE26,
  LIFE as LIFE26,
  calcBuildingStd,
  purposeOf as purposeOf26,
  structureOf as structureOf26,
  type StdBuilding,
  type StdPart,
  type Tax,
} from "@/data/tax-tables/buildingStd2026";
import { calcHistStd, histMaterial, histUse, type HistYear } from "@/data/tax-tables/buildingStdHistory";

/**
 * 국세청 「건물 기준시가 계산서」(2026 건물 기준시가 계산방법 해설 82~84쪽 ｢별지｣) 모양의 엑셀.
 * 화면 값으로 서버에서 다시 계산해 채운다(값을 그대로 믿지 않는다).
 * Ⅳ·Ⅴ(부속시설 안분)는 쓰지 않는다: 작성요령 Ⅳ-3에 따라 부속 층도 화면에서 주용도를 정해 Ⅲ에 넣는다.
 */
export interface StdFormInput {
  tax: Tax;
  date: string;
  address: string;
  lots: { label: string; area: number; pricePerM2: number }[];
  building: StdBuilding;
  parts: StdPart[];
  demo: boolean;
  /** 2025년 이전 날짜면 그해 표(양도소득세만) */
  hist?: HistYear | null;
}

const COLS = 11;
const thin = { style: "thin" as const, color: { argb: "FF9CA3AF" } };
const box = { top: thin, left: thin, bottom: thin, right: thin };
const headFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFF3F4F6" } };
const pct = (v: number) => Math.round(v * 10000) / 100;

export async function buildStdForm(x: StdFormInput): Promise<ArrayBuffer> {
  const h = x.hist ?? null;
  const res = h ? calcHistStd(h, x.building.landPricePerM2, x.parts) : calcBuildingStd(x.building, x.parts);
  const structureOf = (no: number) => {
    if (!h) return structureOf26(no);
    const m = histMaterial(h, no);
    return m ? { no: m.id, label: m.name, index: m.index, group: m.group } : undefined;
  };
  const purposeOf = (no: number) => (h ? histUse(h, no) : purposeOf26(no));
  const BASE_PRICE = h ? h.base : BASE_PRICE26;
  const LIFE = h ? h.life : LIFE26;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("건물 기준시가 계산서", {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
  });
  [9, 13, 13, 28, 9, 9, 9, 28, 12, 11, 15].forEach((w, i) => (ws.getColumn(i + 1).width = w));

  let r = 1;
  /** 한 줄에 [시작열, 끝열, 값] 칸들을 놓고 테두리를 친다 */
  const line = (cells: [number, number, ExcelJS.CellValue, string?][], opt: { head?: boolean; height?: number } = {}) => {
    for (const [a, b, v, fmt] of cells) {
      if (b > a) ws.mergeCells(r, a, r, b);
      const c = ws.getCell(r, a);
      c.value = v ?? "";
      if (fmt) c.numFmt = fmt;
      c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      for (let k = a; k <= b; k++) {
        const cc = ws.getCell(r, k);
        cc.border = box;
        if (opt.head) cc.fill = headFill;
      }
      if (opt.head) c.font = { bold: true, size: 9 };
      else c.font = { size: 10 };
    }
    if (opt.height) ws.getRow(r).height = opt.height;
    r++;
  };
  const title = (t: string) => {
    ws.mergeCells(r, 1, r, COLS);
    const c = ws.getCell(r, 1);
    c.value = t;
    c.font = { bold: true, size: 10 };
    c.alignment = { vertical: "middle" };
    r++;
  };

  ws.mergeCells(r, 1, r, COLS);
  ws.getCell(r, 1).value = "건물 기준시가 계산서";
  ws.getCell(r, 1).font = { bold: true, size: 16 };
  ws.getCell(r, 1).alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(r).height = 30;
  r++;

  // Ⅰ. 구분
  const gift = x.tax === "gift";
  title("Ⅰ. 구분：작성구분 해당란에 (○)표시하고, 일자에는 양도(취득) 또는 상속·증여일자 기재");
  line([[1, 1, "세목별"], [2, 7, "양도소득세"], [8, 9, "상속세"], [10, 11, "증여세"]], { head: true });
  line([[1, 1, "구분"], [2, 3, "양도당시"], [4, 5, "취득당시\n2001.1.1. 이후 취득"], [6, 7, "취득당시\n2000.12.31. 이전 취득"], [8, 9, ""], [10, 11, ""]], { head: true, height: 30 });
  // 2025년 이전 날짜는 주로 취득 당시 기준시가라 "취득당시(2001.1.1. 이후 취득)"에 표시한다(양도 당시면 옮겨 적는다)
  const acq = !!h;
  line([[1, 1, "작성구분"], [2, 3, gift || acq ? "" : "○"], [4, 5, acq ? "○" : ""], [6, 7, ""], [8, 9, ""], [10, 11, ""]]);
  const d = x.date.replace(/-/g, ".");
  line([[1, 1, "일자"], [2, 3, gift || acq ? "" : d], [4, 5, acq ? d : ""], [6, 7, ""], [8, 9, gift ? d : ""], [10, 11, gift ? d : ""]]);
  if (acq) {
    ws.mergeCells(r, 1, r, COLS);
    ws.getCell(r, 1).value = "※ 취득 당시로 표시했습니다. 양도 당시 기준시가면 ○와 일자를 \"양도당시\" 칸으로 옮기세요.";
    ws.getCell(r, 1).font = { size: 9, color: { argb: "FF6B7280" } };
    r++;
  }
  if (gift) {
    ws.mergeCells(r, 1, r, COLS);
    ws.getCell(r, 1).value = "※ 상속세·증여세 중 해당 세목에 ○ 표시하고, 아닌 쪽 일자는 지우세요.";
    ws.getCell(r, 1).font = { size: 9, color: { argb: "FF6B7280" } };
    r++;
  }

  // Ⅱ. 건물 기본현황 — 구조·용도는 면적 합이 가장 큰 것을 대표로(작성요령 Ⅱ-4 "대표적인 건물용도")
  const top = (key: (p: StdPart) => number) => {
    const sum = new Map<number, number>();
    for (const p of res.parts) sum.set(key(p.part), (sum.get(key(p.part)) ?? 0) + p.part.area);
    return [...sum].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const st = structureOf(top((p) => p.structureNo) ?? 0);
  const use = purposeOf(top((p) => p.useNo) ?? 0);
  const main = res.parts.find((p) => p.part.structureNo === st?.no) ?? res.parts[0];
  title("Ⅱ. 건물 기본현황：등기부등본 및 건축물대장을 기준으로 기재");
  line([[1, 3, "건물 및 토지 소재지"], [4, 4, "건물구조"], [5, 5, "구조지수\n①"], [6, 7, "건물용도"], [8, 8, "용도지수\n②"], [9, 9, "토지면적\n③"], [10, 11, "공시지가\n④"]], { head: true, height: 30 });
  const lots = x.lots.length ? x.lots : [{ label: "", area: NaN, pricePerM2: NaN }];
  const lotStart = r;
  lots.forEach((l, i) => {
    const lotCells: [number, number, ExcelJS.CellValue, string?][] = [
      [9, 9, Number.isFinite(l.area) ? l.area : "", '#,##0.00"㎡"'],
      [10, 11, Number.isFinite(l.pricePerM2) ? l.pricePerM2 : "", '#,##0"원"'],
    ];
    if (i === 0) line([[1, 3, x.address], [4, 4, st?.label ?? ""], [5, 5, st?.index ?? ""], [6, 7, use?.label ?? ""], [8, 8, use?.index ?? ""], ...lotCells]);
    else line(lotCells);
    ws.getRow(r - 1).height = 36;
  });
  // 소재지·구조·용도 칸은 필지 줄 전체를 하나로 합친다
  if (lots.length > 1) {
    for (const [a, b] of [[1, 3], [4, 4], [5, 5], [6, 7], [8, 8]] as const) {
      if (b > a) ws.unMergeCells(lotStart, a, lotStart, b);
      ws.mergeCells(lotStart, a, r - 1, b);
      ws.getCell(lotStart, a).alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      for (let k = lotStart; k < r; k++) for (let c = a; c <= b; c++) ws.getCell(k, c).border = box;
    }
  }
  const landValue = x.lots.reduce((s, l) => s + Math.round(l.area * l.pricePerM2), 0);
  const landArea = x.lots.reduce((s, l) => s + l.area, 0);
  line([[1, 2, "토지가액\n⑤＝③×④"], [3, 3, "평균지가\n⑤÷③"], [4, 4, "위치지수\n⑥"], [5, 6, "건물전체\n연면적"], [7, 7, "건물전체\n층수"], [8, 8, "내용연수\n(그룹별)"], [9, 9, "건물\n신축연도"], [10, 11, "잔가율\n⑦"]], { head: true, height: 30 });
  const rr = main?.factors.find((f) => f.label === "잔가율")?.value;
  line([
    [1, 2, x.lots.length ? landValue : "", "#,##0\"원\""],
    [3, 3, x.building.landPricePerM2, "#,##0\"원\""],
    [4, 4, res.location.index],
    [5, 6, x.building.totalArea, "#,##0.00\"㎡\""],
    [7, 7, x.building.floorsUp ? `${x.building.floorsUp}층` : ""],
    [8, 8, st ? `${LIFE[st.group]}년 (${st.group})` : ""],
    [9, 9, main ? `${main.part.builtYear}년` : ""],
    [10, 11, rr ?? "", "0.0000"],
  ], { height: 24 });
  if (x.lots.length && Math.abs(landValue / landArea - x.building.landPricePerM2) >= 1) {
    ws.mergeCells(r, 1, r, COLS);
    ws.getCell(r, 1).value = "※ 평균지가는 계산에 쓴 값(직접 고친 값)입니다. 필지별 공시지가로 구한 값과 다릅니다.";
    ws.getCell(r, 1).font = { size: 9, color: { argb: "FF6B7280" } };
    r++;
  }

  // Ⅲ. 건물의 평가
  title(`Ⅲ. 건물의 평가　＊ ⑧＝ⓐ×①×②×⑥×⑦${gift ? "×조정률" : ""} (천원미만 절사)　⑩＝⑧×⑨`);
  line([[1, 1, "층별"], [2, 2, "기준금액\nⓐ"], [3, 3, "구조지수\n①"], [4, 4, "용도"], [5, 5, "용도지수\n②"], [6, 6, "위치지수\n⑥"], [7, 7, "잔가율\n⑦"], [8, 8, "조정률\n(번호)"], [9, 9, "㎡당 금액\n⑧"], [10, 10, "건물면적\n⑨"], [11, 11, "기준시가\n⑩"]], { head: true, height: 30 });
  res.parts.forEach((p, i) => {
    const s = structureOf(p.part.structureNo);
    const u = purposeOf(p.part.useNo);
    const adj = gift ? (p.adjustBasis.length ? `${pct(p.adjust)}\n${p.adjustBasis.join("\n")}` : "100") : "-";
    line(
      [
        [1, 1, p.part.label || (res.parts.length > 1 ? `부분 ${i + 1}` : "건물 전체")],
        [2, 2, BASE_PRICE, "#,##0"],
        [3, 3, s?.index ?? ""],
        [4, 4, u?.label ?? ""],
        [5, 5, u?.index ?? ""],
        [6, 6, res.location.index],
        [7, 7, p.factors.find((f) => f.label === "잔가율")?.value ?? "", "0.0000"],
        [8, 8, adj],
        [9, 9, p.perM2, "#,##0"],
        [10, 10, p.part.area, "#,##0.00\"㎡\""],
        [11, 11, p.amount, "#,##0"],
      ],
      { height: Math.max(30, gift && p.adjustBasis.length ? 16 * (p.adjustBasis.length + 1) : 0) },
    );
  });
  const areaSum = res.parts.reduce((s, p) => s + p.part.area, 0);
  line([[1, 9, "합계"], [10, 10, areaSum, "#,##0.00\"㎡\""], [11, 11, res.total, "#,##0"]], { head: true });

  // Ⅵ. 합계
  r++;
  title("Ⅵ. 평가대상 건물 기준시가 및 부속토지 평가액 합계");
  line([[1, 4, "건물 기준시가 ⑪"], [5, 8, "토지가액 ⑤"], [9, 11, "총 합 계 ⑪＋⑤"]], { head: true });
  line([[1, 4, res.total, "#,##0\"원\""], [5, 8, x.lots.length ? landValue : "", "#,##0\"원\""], [9, 11, x.lots.length ? res.total + landValue : "", "#,##0\"원\""]], { height: 22 });

  r++;
  const notes = [
    `근거: 「소득세법」 제99조 제1항 제1호 나목, 「상속세 및 증여세법」 제61조 제1항 제2호, 국세청 건물 기준시가 계산방법 고시(${h ? h.year : 2026}.1.1. 시행)${h ? " — 국세청 「2026 건물 기준시가 계산방법 해설」 부록 연도별 표" : ""}`,
    "서식: 국세청 「2026 건물 기준시가 계산방법 해설」 ｢별지｣ 건물 기준시가 계산서(Ⅳ·Ⅴ 부속시설 안분 항목은 생략, 부속 층은 Ⅲ에 주용도로 기재)",
    "토지가액은 부속토지 면적×㎡당 개별공시지가(원 미만 반올림)입니다. 신고 전 홈택스 건물 기준시가 조회 결과와 대조하세요.",
    `세무인(www.semuin.co.kr) 건물 기준시가 계산기로 작성${x.demo ? " — 예시 자료(실제 공시자료 아님)" : ""}`,
  ];
  for (const n of notes) {
    ws.mergeCells(r, 1, r, COLS);
    ws.getCell(r, 1).value = n;
    ws.getCell(r, 1).font = { size: 9, color: { argb: "FF6B7280" } };
    r++;
  }

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
