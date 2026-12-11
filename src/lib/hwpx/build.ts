import { strToU8, zipSync, type Zippable } from "fflate";
import { HEADER_XML, PRV_IMAGE_BASE64, SECTION_OPEN, SEC_PR, STATIC_FILES } from "./template";

/**
 * 문단·표 목록으로 한글(.hwpx) 파일을 만든다.
 *
 * 구조는 한컴오피스 한글이 저장한 파일(template.ts 의 틀)을 따른다:
 * 첫 문단의 첫 run 에 구역 설정(secPr)·단 설정·머리말·꼬리말을 두고, 본문 문단(hp:p)·표(hp:tbl)를 이어 쓴다.
 */

export type HwpxStyle = "title" | "heading" | "bold" | "body";

export interface HwpxPara {
  type: "p";
  text: string;
  style?: HwpxStyle;
  /** 왼쪽 들여쓰기 단계 0~8 (한 단계 약 2.8mm) */
  indent?: number;
  /** 이 문단부터 새 쪽 */
  pageBreak?: boolean;
}
export interface HwpxCell {
  text: string;
  colSpan?: number;
  rowSpan?: number;
  bold?: boolean;
}
export interface HwpxTable {
  type: "table";
  rows: HwpxCell[][];
}
export type HwpxBlock = HwpxPara | HwpxTable;

/** A4 폭 59528 - 왼쪽·오른쪽 여백 5669×2 (HWPUNIT, 1/7200 인치) */
const TEXT_WIDTH = 48190;

const CHAR: Record<HwpxStyle, number> = { title: 7, heading: 8, bold: 10, body: 0 };
const CHAR_HEADER = 9;
const PARA_CENTER = 20;
/** 들여쓰기 n단계 = 문단 모양 20+n (template.ts) */
const PARA_INDENT = 20;
/** 위 간격 있는 문단 (template.ts) */
const PARA_SPACE_BEFORE = 29;

export function buildHwpx(blocks: HwpxBlock[], opts: { header: string; title?: string }): Uint8Array {
  let pid = 1;
  const nextId = () => String(pid++);

  const para = (inner: string, paraPr = 0, pageBreak = false) =>
    `<hp:p id="${nextId()}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="${pageBreak ? 1 : 0}" columnBreak="0" merged="0">${inner}</hp:p>`;
  const run = (text: string, charPr = 0) => `<hp:run charPrIDRef="${charPr}">${text ? `<hp:t>${esc(text)}</hp:t>` : "<hp:t/>"}</hp:run>`;

  const headerCtrl =
    `<hp:ctrl><hp:header id="${nextId()}" applyPageType="BOTH">` +
    `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="TOP" linkListIDRef="0" linkListNextIDRef="0" textWidth="${TEXT_WIDTH}" textHeight="2835" hasTextRef="0" hasNumRef="0">` +
    para(run(opts.header, CHAR_HEADER)) +
    `</hp:subList></hp:header></hp:ctrl>`;
  const footerCtrl =
    `<hp:ctrl><hp:footer id="${nextId()}" applyPageType="BOTH">` +
    `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="BOTTOM" linkListIDRef="0" linkListNextIDRef="0" textWidth="${TEXT_WIDTH}" textHeight="2835" hasTextRef="0" hasNumRef="0">` +
    para(
      `<hp:run charPrIDRef="${CHAR_HEADER}"><hp:ctrl><hp:autoNum num="1" numType="PAGE"><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar="" supscript="0"/></hp:autoNum></hp:ctrl></hp:run>`,
      PARA_CENTER,
    ) +
    `</hp:subList></hp:footer></hp:ctrl>`;
  const setupRun =
    `<hp:run charPrIDRef="0">${SEC_PR}` +
    `<hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl>` +
    headerCtrl +
    footerCtrl +
    `</hp:run>`;

  const table = (t: HwpxTable) => {
    const grid = layoutGrid(t.rows);
    const colCnt = Math.max(1, grid.colCnt);
    const base = Math.floor(TEXT_WIDTH / colCnt);
    const colW = (c: number, span: number) => (c + span >= colCnt ? TEXT_WIDTH - base * c : base * span);
    const rowH = 282;
    const trs = t.rows
      .map((row, r) => {
        const tcs = row
          .map((cell, i) => {
            const { col } = grid.addr[r][i];
            const cs = Math.max(1, cell.colSpan ?? 1);
            const rs = Math.max(1, cell.rowSpan ?? 1);
            const lines = splitLines(cell.text);
            const ps = (lines.length ? lines : [""]).map((l) => para(run(l, cell.bold ? CHAR.bold : 0))).join("");
            return (
              `<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="1" borderFillIDRef="3">` +
              `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${ps}</hp:subList>` +
              `<hp:cellAddr colAddr="${col}" rowAddr="${r}"/><hp:cellSpan colSpan="${cs}" rowSpan="${rs}"/>` +
              `<hp:cellSz width="${colW(col, cs)}" height="${rowH * rs}"/><hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>`
            );
          })
          .join("");
        return `<hp:tr>${tcs}</hp:tr>`;
      })
      .join("");
    const tbl =
      `<hp:tbl id="${nextId()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${t.rows.length}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">` +
      `<hp:sz width="${TEXT_WIDTH}" widthRelTo="ABSOLUTE" height="${rowH * t.rows.length}" heightRelTo="ABSOLUTE" protect="0"/>` +
      `<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>` +
      `<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>` +
      trs +
      `</hp:tbl>`;
    return para(`<hp:run charPrIDRef="0">${tbl}</hp:run>`);
  };

  // 본문: 한 줄 = 한 문단
  const body: string[] = [];
  let first = true;
  for (const b of blocks) {
    if (b.type === "table") {
      if (b.rows.length === 0) continue;
      if (first) {
        body.push(para(setupRun + run("")));
        first = false;
      }
      body.push(table(b));
      continue;
    }
    const cp = CHAR[b.style ?? "body"];
    const lv = Math.max(0, Math.min(8, Math.round(b.indent ?? 0)));
    // 제목·소제목은 위에 간격을 둔다(맨 앞 제외)
    const pp = lv ? PARA_INDENT + lv : (b.style === "title" || b.style === "heading") && !first ? PARA_SPACE_BEFORE : 0;
    splitLines(b.text).forEach((line, i) => {
      if (first) {
        body.push(para(setupRun + run(line, cp), pp));
        first = false;
      } else body.push(para(run(line, cp), pp, i === 0 && Boolean(b.pageBreak)));
    });
  }
  if (first) body.push(para(setupRun + run("")));

  const section = `${SECTION_OPEN}${body.join("")}</hs:sec>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const hpf = contentHpf(opts.title ?? "", now);
  const preview = previewText(blocks);

  const files: Zippable = {
    // mimetype 은 맨 앞, 압축하지 않고 넣어야 한다 (OCF 규칙)
    mimetype: [strToU8("application/hwp+zip"), { level: 0 }],
    "version.xml": strToU8(STATIC_FILES["version.xml"]),
    "Contents/header.xml": strToU8(HEADER_XML),
    "Contents/section0.xml": strToU8(section),
    "Preview/PrvText.txt": strToU8(preview),
    "settings.xml": strToU8(SETTINGS_XML),
    "Preview/PrvImage.png": [base64ToU8(PRV_IMAGE_BASE64), { level: 0 }],
    "META-INF/container.rdf": strToU8(STATIC_FILES["META-INF/container.rdf"]),
    "Contents/content.hpf": strToU8(hpf),
    "META-INF/container.xml": strToU8(STATIC_FILES["META-INF/container.xml"]),
    "META-INF/manifest.xml": strToU8(STATIC_FILES["META-INF/manifest.xml"]),
  };
  return zipSync(files, { level: 6 });
}

/** 셀마다 실제 열 위치(병합 고려)를 계산한다 */
function layoutGrid(rows: HwpxCell[][]) {
  const taken: boolean[][] = [];
  const addr: { col: number }[][] = [];
  let colCnt = 0;
  rows.forEach((row, r) => {
    taken[r] ??= [];
    addr[r] = [];
    let c = 0;
    row.forEach((cell) => {
      while (taken[r][c]) c++;
      const cs = Math.max(1, cell.colSpan ?? 1);
      const rs = Math.max(1, cell.rowSpan ?? 1);
      for (let dr = 0; dr < rs; dr++) {
        taken[r + dr] ??= [];
        for (let dc = 0; dc < cs; dc++) taken[r + dr][c + dc] = true;
      }
      addr[r].push({ col: c });
      c += cs;
      colCnt = Math.max(colCnt, c);
    });
  });
  return { addr, colCnt };
}

const SETTINGS_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><ha:HWPApplicationSetting xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"><ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/></ha:HWPApplicationSetting>';

function contentHpf(title: string, now: string) {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><opf:package xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0" version="" unique-identifier="" id="">' +
    `<opf:metadata>${title ? `<opf:title>${esc(title)}</opf:title>` : "<opf:title/>"}<opf:language>ko</opf:language>` +
    '<opf:meta name="creator" content="text">세무인</opf:meta><opf:meta name="subject" content="text"/><opf:meta name="description" content="text">세무인(www.semuin.co.kr)에서 저장</opf:meta><opf:meta name="lastsaveby" content="text">세무인</opf:meta>' +
    `<opf:meta name="CreatedDate" content="text">${now}</opf:meta><opf:meta name="ModifiedDate" content="text">${now}</opf:meta><opf:meta name="date" content="text"/><opf:meta name="keyword" content="text"/></opf:metadata>` +
    '<opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest>' +
    '<opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>'
  );
}

function previewText(blocks: HwpxBlock[]) {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.type === "p") out.push(b.text);
    else out.push(b.rows.map((r) => r.map((c) => `<${c.text.replace(/\s+/g, " ")}>`).join("")).join("\r\n"));
    if (out.join("\r\n").length > 1000) break;
  }
  return out.join("\r\n").slice(0, 1000);
}

function splitLines(s: string) {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .split("\n");
}

/** XML 에 넣을 수 없는 제어 문자는 지우고 특수 문자는 바꾼다 */
function esc(s: string) {
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function base64ToU8(b64: string) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
