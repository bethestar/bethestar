import type { ReactNode } from "react";
import { boxCells, looksLikeTable, parseFormula, parseTableGrid, splitBoxTables, type BoxTableCell, type FormulaPart, type LawFig } from "@/lib/lawBox";

// 법령 본문에는 세율표 등이 ┌─┬─┐ │ ├─┼─┤ └─┴─┘ 선 문자로 그려진 표로 들어 있다.
// 그대로 두면 ─ 가 줄바꿈 없이 길게 이어져 폰 화면이 옆으로 넓어지고, 칸 맞춤용 공백도 사라져 읽기 어렵다.
// 그래서 선 문자 표를 HTML 표로 바꿔 보여 준다.
// 칸을 합친 표(rowSpan·colSpan)와 칸 안 계산식도 읽는다. 안쪽 세로줄이 없는 상자(계산식)는 항목·연산자·분수 카드로,
// 둘 다 못 읽으면 글자마다 1칸/2칸 폭을 지켜 원문 칸 맞춤 그대로 보여 준다. 읽는 규칙은 lib/lawBox.ts.

export { splitBoxTables };

export function BoxTable({ lines }: { lines: string[] }) {
  if (looksLikeTable(lines)) {
    const rows = parseTableGrid(lines);
    return rows ? <GridTable rows={rows} /> : <AlignedBox lines={lines} />;
  }
  const f = parseFormula(lines);
  return f ? <FormulaBox formula={f} lines={lines} /> : <AlignedBox lines={lines} />;
}

function GridTable({ rows }: { rows: BoxTableCell[][] }) {
  return (
    <div className="my-2 overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-[16rem] border-separate border-spacing-0 text-sm [word-break:keep-all]">
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => {
                const Tag = c.head ? "th" : "td";
                // 짧은 칸(금액·비율 등)은 줄을 바꾸지 않는다. 표가 넓으면 가로로 밀어 본다.
                const short = !c.formula && c.text.length <= 10;
                return (
                  <Tag
                    key={ci}
                    rowSpan={c.rowSpan > 1 ? c.rowSpan : undefined}
                    colSpan={c.colSpan > 1 ? c.colSpan : undefined}
                    className={`border-b border-r border-gray-200 px-2 py-1.5 align-top last:border-r-0 ${short ? "whitespace-nowrap" : "whitespace-pre-line"} ${c.head ? "bg-gray-50 text-left font-semibold text-gray-800" : ""}`}
                  >
                    {c.formula ? <FormulaLines formula={c.formula} compact /> : c.text}
                  </Tag>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const OP_LABEL: Record<string, string> = { "-": "−", "＋": "+", "－": "−", "＝": "=", x: "×", "（": "(", "）": ")" };
const PAREN = /^[(){}[\]（）]$/;

function Parts({ parts, compact }: { parts: FormulaPart[]; compact?: boolean }) {
  return (
    <>
      {parts.map((p, i) =>
        p.kind === "op" ? (
          PAREN.test(p.text) ? (
            <span key={i} className="text-xl font-light text-gray-500">
              {OP_LABEL[p.text] ?? p.text}
            </span>
          ) : (
            <span key={i} className="px-0.5 text-lg font-bold text-brand-600">
              {OP_LABEL[p.text] ?? p.text}
            </span>
          )
        ) : p.kind === "frac" ? (
          <span key={i} className={`inline-flex min-w-0 max-w-full flex-col items-stretch text-center ${compact ? "" : "rounded-md bg-white px-2.5 py-1.5 ring-1 ring-gray-200"}`}>
            <span className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 pb-1">
              <Parts parts={p.num} compact />
            </span>
            <span className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 border-t-2 border-gray-700 pt-1">
              <Parts parts={p.den} compact />
            </span>
          </span>
        ) : compact ? (
          <span key={i} className="min-w-0">
            {p.text}
          </span>
        ) : (
          <span key={i} className="min-w-0 max-w-full rounded-md bg-white px-2.5 py-1.5 ring-1 ring-gray-200">
            {p.text}
          </span>
        ),
      )}
    </>
  );
}

function FormulaLines({ formula, compact }: { formula: FormulaPart[][]; compact?: boolean }) {
  return (
    <div className="space-y-2.5">
      {formula.map((parts, i) => (
        <div key={i} className={`flex items-center gap-y-2 leading-snug [word-break:keep-all] ${compact ? "gap-x-1.5 whitespace-nowrap" : "flex-wrap gap-x-2.5"}`}>
          <Parts parts={parts} compact={compact} />
        </div>
      ))}
    </div>
  );
}

/**
 * 상자 없는 계산식. 항목이 긴 문장이라 PC 에서는 항목을 같은 폭으로 나란히(가운데 연산자), 폰에서는 위아래로 쌓는다.
 * 그냥 이어 놓으면 첫 항목이 한 줄을 다 차지해 연산자가 줄 끝에 매달린다.
 */
function EvenParts({ parts }: { parts: FormulaPart[] }) {
  return (
    <div className="flex flex-col items-stretch gap-2 leading-snug [word-break:keep-all] sm:flex-row sm:items-center sm:gap-3">
      {parts.map((p, i) =>
        p.kind === "op" ? (
          <span key={i} className="self-center px-0.5 text-lg font-bold text-brand-600">
            {OP_LABEL[p.text] ?? p.text}
          </span>
        ) : (
          <span key={i} className="min-w-0 rounded-md bg-white px-2.5 py-1.5 ring-1 ring-gray-200 sm:flex-1 sm:basis-0">
            {p.kind === "text" ? p.text : null}
          </span>
        ),
      )}
    </div>
  );
}

/** 계산식 상자 → 항목·연산자·분수를 가로로 늘어놓은 카드. 좁은 화면에서는 줄을 바꿔 쌓인다. plain: 상자 없는 원문(줄 그대로 보여 준다). */
function FormulaBox({ formula, lines, plain }: { formula: FormulaPart[][]; lines: string[]; plain?: boolean }) {
  return (
    <figure className="my-3 rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-3 sm:px-4">
      <figcaption className="mb-2 text-[11px] font-semibold tracking-wide text-brand-700">계산식</figcaption>
      <div className="text-[15px] text-gray-900">
        {plain ? <EvenParts parts={formula[0]} /> : <FormulaLines formula={formula} />}
      </div>
      <details className="mt-2 text-xs text-gray-500 print:hidden">
        <summary className="cursor-pointer select-none hover:text-gray-700">원문 모양 보기</summary>
        {plain ? (
          <div className="my-2 whitespace-pre-line rounded-lg border border-gray-200 bg-gray-50 p-3 text-[13px] leading-[1.5] text-gray-800">{lines.join("\n")}</div>
        ) : (
          <AlignedBox lines={lines} />
        )}
      </details>
    </figure>
  );
}

/**
 * 법제처 원본 산식 이미지. 이미지 속 글자는 분수선이 빠지고 순서가 바뀌어 오므로(법인세법 시행규칙 제45조 등) 글로 풀지 않고 이미지를 그대로 보여 준다.
 * API 는 http://www.law.go.kr/flDownload.do 를 주지만 https …/LSW/flDownload.do 가 리다이렉트 없이 바로 온다
 * (2026-12 노트북 확인: GIF, 다른 사이트에서 불러도 200, 차단 헤더 없음).
 */
function FigureImage({ seq, lines }: { seq: string; lines: string[] }) {
  const alt = lines.join(" ").trim() || "산식";
  return (
    <figure className="my-3 rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-3 sm:px-4">
      <figcaption className="mb-2 text-[11px] font-semibold tracking-wide text-brand-700">계산식</figcaption>
      <div className="overflow-x-auto rounded-md bg-white p-2 ring-1 ring-gray-200">
        {/* 법제처 원본 이미지 크기 그대로(작은 GIF)라 next/image 최적화가 필요 없다. 폰에서는 폭에 맞춰 줄인다. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`https://www.law.go.kr/LSW/flDownload.do?flSeq=${encodeURIComponent(seq)}`} alt={alt} loading="lazy" className="mx-auto h-auto max-w-full" />
      </div>
      <p className="mt-1.5 text-[11px] text-gray-400">국가법령정보센터 원문 이미지</p>
    </figure>
  );
}

/**
 * 원문 칸 맞춤 그대로. 원문은 한글·선 문자를 2칸, 숫자·공백을 1칸으로 맞춰져 있어서
 * 글자마다 1em / 0.5em 폭 상자에 넣어 어떤 글꼴에서도 세로줄이 맞게 한다.
 */
function AlignedBox({ lines }: { lines: string[] }) {
  return (
    <div className="my-2 overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 p-3 text-[13px] leading-[1.35] text-gray-800" role="img" aria-label={lines.join(" ")}>
      {lines.map((l, i) => (
        <div key={i} className="whitespace-pre" aria-hidden>
          {boxCells(l).map((c, j) => (
            <span key={j} className={`inline-block text-center ${c.wide ? "w-[1em]" : "w-[0.5em]"} ${/[─━═]/.test(c.ch) ? "scale-x-[1.2]" : ""}`}>
              {c.ch === " " ? "\u00a0" : c.ch}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * 법령 한 줄(항·호·목)을 보여 준다. 선 문자 표는 HTML 표로 바꾼다.
 * renderText 를 주면 일반 글 부분을 직접 그린다 (위임 문구 링크 등). offset 은 원래 줄에서의 위치.
 */
export default function LawLineText({
  text,
  className,
  renderText,
  figs,
}: {
  text: string;
  className: string;
  renderText?: (text: string, offset: number) => ReactNode;
  /** 법제처 산식 이미지 자리 (LawLine.figs) */
  figs?: LawFig[];
}) {
  const segs = splitBoxTables(text, figs);
  if (segs.length === 1 && segs[0].kind === "text") {
    return <p className={className}>{renderText ? renderText(text, 0) : text}</p>;
  }
  return (
    <div className={className}>
      {segs.map((s, i) =>
        s.kind === "text" ? (
          <p key={i}>{renderText ? renderText(s.text, s.offset) : s.text}</p>
        ) : s.kind === "formula" ? (
          <FormulaBox key={i} formula={[s.parts]} lines={s.lines} plain />
        ) : s.kind === "image" ? (
          <FigureImage key={i} seq={s.seq} lines={s.lines} />
        ) : (
          <BoxTable key={i} lines={s.lines} />
        ),
      )}
    </div>
  );
}
