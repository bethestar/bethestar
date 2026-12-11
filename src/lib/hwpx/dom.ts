import type { HwpxBlock, HwpxCell, HwpxStyle } from "./build";

/**
 * 화면의 본문(인쇄할 때 보이는 부분)을 한글 파일용 문단·표 목록으로 바꾼다.
 *
 * 인쇄에서 빠지는 것(print:hidden, 체크박스·버튼 등)은 빼고, 표는 표로, 나머지 글은 줄 단위 문단으로 옮긴다.
 * skip(el) 이 true 면 그 요소는 통째로 뺀다 (조문 골라 저장할 때 고르지 않은 조문 등).
 */
export function domToBlocks(root: HTMLElement, skip?: (el: HTMLElement) => boolean): HwpxBlock[] {
  const out: HwpxBlock[] = [];
  walk(root, out, skip);
  // 앞뒤 빈 줄·연속 빈 줄 정리
  const clean: HwpxBlock[] = [];
  for (const b of out) {
    if (b.type === "p" && !b.text.trim()) {
      const prev = clean[clean.length - 1];
      if (!prev || (prev.type === "p" && !prev.text.trim())) continue;
    }
    clean.push(b);
  }
  while (clean.length && clean[clean.length - 1].type === "p" && !(clean[clean.length - 1] as { text: string }).text.trim()) clean.pop();
  return clean;
}

// 목차(aside)·경로(nav)는 종이 인쇄에서도 화면 폭 때문에 빠지므로 뺀다.
// 버튼은 본문 속 조문 인용 링크가 버튼이라 남긴다(인쇄에서 빠지는 버튼은 print:hidden 으로 걸러진다).
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "ASIDE", "NAV", "INPUT", "SELECT", "TEXTAREA", "SVG", "IMG", "VIDEO", "IFRAME", "CANVAS", "DIALOG"]);

function excluded(el: HTMLElement, skip?: (el: HTMLElement) => boolean) {
  if (SKIP_TAGS.has(el.tagName.toUpperCase())) return true;
  const cls = typeof el.className === "string" ? el.className : "";
  if (/(^|\s)print:hidden(\s|$)/.test(cls) || cls.includes("print-head-flow") || cls.includes("sr-only")) return true;
  if (el.getAttribute("aria-hidden") === "true" || el.hidden) return true;
  if (el.tagName === "DETAILS" && !(el as HTMLDetailsElement).open) return true;
  if (skip?.(el)) return true;
  // 화면에선 숨기고 인쇄에서만 보이는 것(hidden print:block)은 넣는다
  if (/(^|\s)print:(block|flex|grid|inline|table)(\s|$)/.test(cls)) return false;
  return getComputedStyle(el).display === "none";
}

const RANK: Record<HwpxStyle, number> = { body: 0, bold: 1, heading: 2, title: 3 };

const BLOCK_SEL = "p, div, table, ul, ol, li, h1, h2, h3, h4, h5, h6, section, article, blockquote, pre, figure, dl";

function isBlock(el: HTMLElement) {
  const d = getComputedStyle(el).display;
  return !(d === "inline" || d === "inline-block" || d === "contents" || d === "inline-flex");
}

function styleOf(el: HTMLElement): HwpxStyle {
  const tag = el.tagName;
  if (tag === "H1") return "title";
  if (tag === "H2" || tag === "H3") return "heading";
  const w = Number(getComputedStyle(el).fontWeight);
  if (w >= 600) return "bold";
  return "body";
}

function walk(el: HTMLElement, out: HwpxBlock[], skip?: (el: HTMLElement) => boolean) {
  if (excluded(el, skip)) return;
  // 인쇄에서 새 쪽으로 넘기는 묶음(즐겨찾기 모음의 판례 등)은 한글에서도 새 쪽으로
  const cls0 = typeof el.className === "string" ? el.className : "";
  if (cls0.includes("break-before-page") && out.length) {
    const start = out.length;
    walkInner(el, out, skip);
    const firstP = out.slice(start).find((b) => b.type === "p");
    if (firstP && firstP.type === "p") firstP.pageBreak = true;
    return;
  }
  walkInner(el, out, skip);
}

function walkInner(el: HTMLElement, out: HwpxBlock[], skip?: (el: HTMLElement) => boolean) {
  if (el.tagName === "TABLE") {
    out.push(tableBlock(el as HTMLTableElement, skip));
    return;
  }
  // 가로로 늘어선 짧은 항목(법원·선고일·사건번호 칩 등)은 화면처럼 한 줄로
  const cs = getComputedStyle(el);
  if ((cs.display === "flex" || cs.display === "inline-flex") && !cs.flexDirection.startsWith("column")) {
    const parts: string[] = [];
    let simple = true;
    let style = styleOf(el);
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) {
        if (n.textContent?.trim()) parts.push(n.textContent.trim());
      } else if (n instanceof HTMLElement && !excluded(n, skip)) {
        if (n.tagName === "TABLE" || Array.from(n.querySelectorAll<HTMLElement>(BLOCK_SEL)).some((d) => !excluded(d, skip))) {
          simple = false;
          break;
        }
        const t = textOf(n, skip).replace(/\s+/g, " ").trim();
        if (t) {
          parts.push(t);
          // 한 줄에 법 이름(h1) 같은 제목이 있으면 그 줄은 제목 모양으로
          const inner = n.matches("h1, h2, h3") ? n : n.querySelector<HTMLElement>("h1, h2, h3");
          if (inner && RANK[styleOf(inner)] > RANK[style]) style = styleOf(inner);
        }
      }
    }
    if (simple) {
      if (parts.length) out.push({ type: "p", text: parts.join(" "), style, indent: indentOf(el) });
      return;
    }
  }
  // 안에 블록(문단·표)이 있으면 더 들어가고, 없으면 이 요소가 한 문단이다
  const hasBlockChild = Array.from(el.children).some((c) => c instanceof HTMLElement && !excluded(c, skip) && (isBlock(c) || c.querySelector("table")));
  if (!hasBlockChild) {
    const text = textOf(el, skip);
    if (text.trim() || el.tagName === "BR") out.push({ type: "p", text: trimEnd(text), style: styleOf(el), indent: indentOf(el) });
    return;
  }
  // 블록과 글자가 섞여 있으면 글자 묶음을 따로 문단으로
  let inline = "";
  const flush = () => {
    if (inline.trim()) out.push({ type: "p", text: trimEnd(inline), style: styleOf(el), indent: indentOf(el) });
    inline = "";
  };
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === Node.TEXT_NODE) inline += n.textContent ?? "";
    else if (n instanceof HTMLElement) {
      if (excluded(n, skip)) continue;
      if (isBlock(n) || n.querySelector("table")) {
        flush();
        walk(n, out, skip);
      } else inline += textOf(n, skip);
    }
  }
  flush();
}

/** 화면에 보이는 줄바꿈을 살려 글자를 뽑는다 (빼야 할 요소는 건너뜀) */
function textOf(el: HTMLElement, skip?: (el: HTMLElement) => boolean): string {
  if (el.tagName === "BR") return "\n";
  const hasSkipped = Array.from(el.querySelectorAll<HTMLElement>("*")).some((c) => excluded(c, skip));
  if (!hasSkipped) return el.innerText;
  let s = "";
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === Node.TEXT_NODE) s += (n.textContent ?? "").replace(/\s+/g, " ");
    else if (n instanceof HTMLElement && !excluded(n, skip)) s += textOf(n, skip);
  }
  return s;
}

function tableBlock(t: HTMLTableElement, skip?: (el: HTMLElement) => boolean): HwpxBlock {
  const rows: HwpxCell[][] = [];
  for (const tr of Array.from(t.rows)) {
    if (excluded(tr, skip)) continue;
    const row: HwpxCell[] = [];
    for (const td of Array.from(tr.cells)) {
      row.push({
        text: trimEnd(textOf(td, skip)).trim(),
        colSpan: td.colSpan > 1 ? td.colSpan : undefined,
        rowSpan: td.rowSpan > 1 ? td.rowSpan : undefined,
        bold: td.tagName === "TH" || Number(getComputedStyle(td).fontWeight) >= 600,
      });
    }
    if (row.length) rows.push(row);
  }
  return { type: "table", rows };
}

/** 화면에서 글이 시작하는 위치가 단락(section·article) 왼쪽보다 얼마나 들어갔는지 → 단계(약 12px 한 단계) */
function indentOf(el: HTMLElement) {
  const base = el.parentElement?.closest("section, article") ?? null;
  if (!base) return 0;
  const cs = getComputedStyle(el);
  const px = el.getBoundingClientRect().left + parseFloat(cs.paddingLeft || "0") - (base.getBoundingClientRect().left + parseFloat(getComputedStyle(base).paddingLeft || "0"));
  return Math.max(0, Math.min(8, Math.round(px / 12)));
}

function trimEnd(s: string) {
  return s.replace(/\s+$/, "");
}
