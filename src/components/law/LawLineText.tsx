import type { ReactNode } from "react";
import { boxCells, parseFormulaBox, type FormulaPart } from "@/lib/lawFormulaBox";

// 법령 본문에는 세율표 등이 ┌─┬─┐ │ ├─┼─┤ └─┴─┘ 선 문자로 그려진 표로 들어 있다.
// 그대로 두면 ─ 가 줄바꿈 없이 길게 이어져 폰 화면이 옆으로 넓어지고, 칸 맞춤용 공백도 사라져 읽기 어렵다.
// 그래서 선 문자 표를 HTML 표로 바꿔 보여 준다.
// 안쪽 세로줄이 없는 상자(계산식)는 lib/lawFormulaBox 로 항목·연산자·분수를 읽어 카드로 보여 주고,
// 그것도 못 읽으면 글자마다 1칸/2칸 폭을 지켜 원문 칸 맞춤 그대로 보여 준다.

const BOX_LINE = /^[┌┬┐├┼┤└┴┘│─━┃┏┓┗┛┣┫┳┻╋\s]*[┌├└│┃┏┣┗]/;
const BORDER_ONLY = /^[┌┬┐├┼┤└┴┘─━┏┓┗┛┣┫┳┻╋\s]+$/;

type Segment = { kind: "text"; text: string; offset: number } | { kind: "table"; lines: string[] };

/** 줄 단위로 나눠 선 문자 표 덩어리와 일반 글을 가른다. offset 은 원래 문자열에서의 시작 위치. */
export function splitBoxTables(text: string): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  let buf: { start: number; lines: string[] } | null = null;
  let table: string[] | null = null;
  const flushText = () => {
    if (buf && buf.lines.length) out.push({ kind: "text", text: buf.lines.join("\n"), offset: buf.start });
    buf = null;
  };
  const flushTable = () => {
    if (table && table.length) out.push({ kind: "table", lines: table });
    table = null;
  };
  for (const line of text.split("\n")) {
    if (BOX_LINE.test(line)) {
      flushText();
      (table ??= []).push(line);
    } else {
      flushTable();
      (buf ??= { start: pos, lines: [] }).lines.push(line);
    }
    pos += line.length + 1;
  }
  flushText();
  flushTable();
  return out;
}

/** 선 문자 표 → 행·칸. 행마다 칸 수가 다르면 null. */
function parseBoxTable(lines: string[]): string[][] | null {
  const rows: string[][] = [];
  let cur: string[][] | null = null; // 한 행 안의 여러 줄
  const close = () => {
    if (cur && cur.length) {
      const n = cur[0].length;
      rows.push(Array.from({ length: n }, (_, i) => cur!.map((l) => l[i] ?? "").filter(Boolean).join(" ").replace(/\s+/g, " ").trim()));
    }
    cur = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (BORDER_ONLY.test(line)) {
      close();
      continue;
    }
    const cells = line.replace(/^[│┃]/, "").replace(/[│┃]\s*$/, "").split(/[│┃]/).map((c) => c.trim());
    if (cur && cur[0].length !== cells.length) return null;
    (cur ??= []).push(cells);
  }
  close();
  if (!rows.length) return null;
  const n = rows[0].length;
  if (n < 2 || rows.some((r) => r.length !== n)) return null;
  return rows;
}

export function BoxTable({ lines }: { lines: string[] }) {
  const rows = parseBoxTable(lines);
  if (!rows) {
    const parts = parseFormulaBox(lines);
    return parts ? <FormulaBox parts={parts} lines={lines} /> : <AlignedBox lines={lines} />;
  }
  const [head, ...body] = rows;
  return (
    <div className="my-2 overflow-x-auto rounded-lg border border-gray-200">
      <table className="w-full min-w-[16rem] border-separate border-spacing-0 text-sm [word-break:keep-all] [&_tbody_tr:last-child_td]:border-b-0">
        <thead>
          <tr>
            {head.map((c, i) => (
              <th key={i} className="border-b border-r border-gray-200 bg-gray-50 px-2 py-1.5 text-left font-semibold text-gray-800 last:border-r-0">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => (
                <td key={ci} className="border-b border-r border-gray-200 px-2 py-1.5 align-top last:border-r-0">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const OP_LABEL: Record<string, string> = { "-": "−", "＋": "+", "－": "−", "＝": "=" };

function Operand({ text }: { text: string }) {
  return <span className="min-w-0 max-w-full rounded-md bg-white px-2.5 py-1.5 ring-1 ring-gray-200">{text}</span>;
}

/** 계산식 상자 → 항목·연산자·분수를 가로로 늘어놓은 카드. 좁은 화면에서는 줄을 바꿔 쌓인다. */
function FormulaBox({ parts, lines }: { parts: FormulaPart[]; lines: string[] }) {
  return (
    <figure className="my-3 rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-3 sm:px-4">
      <figcaption className="mb-2 text-[11px] font-semibold tracking-wide text-brand-700">계산식</figcaption>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[15px] leading-snug text-gray-900 [word-break:keep-all]">
        {parts.map((p, i) =>
          p.kind === "op" ? (
            <span key={i} className="px-0.5 text-lg font-bold text-brand-600" aria-label={p.text}>
              {OP_LABEL[p.text] ?? p.text}
            </span>
          ) : p.kind === "frac" ? (
            <span key={i} className="inline-flex min-w-0 max-w-full flex-col items-stretch rounded-md bg-white px-2.5 py-1.5 text-center ring-1 ring-gray-200">
              <span className="pb-1">{p.num}</span>
              <span className="border-t-2 border-gray-700 pt-1">{p.den}</span>
            </span>
          ) : (
            <Operand key={i} text={p.text} />
          ),
        )}
      </div>
      <details className="mt-2 text-xs text-gray-500">
        <summary className="cursor-pointer select-none hover:text-gray-700">원문 모양 보기</summary>
        <AlignedBox lines={lines} />
      </details>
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
            <span key={j} className={`inline-block text-center ${c.wide ? "w-[1em]" : "w-[0.5em]"} ${/[─━]/.test(c.ch) ? "scale-x-[1.2]" : ""}`}>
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
}: {
  text: string;
  className: string;
  renderText?: (text: string, offset: number) => ReactNode;
}) {
  const segs = splitBoxTables(text);
  if (segs.length === 1 && segs[0].kind === "text") {
    return <p className={className}>{renderText ? renderText(text, 0) : text}</p>;
  }
  return (
    <div className={className}>
      {segs.map((s, i) =>
        s.kind === "text" ? (
          <p key={i}>{renderText ? renderText(s.text, s.offset) : s.text}</p>
        ) : (
          <BoxTable key={i} lines={s.lines} />
        ),
      )}
    </div>
  );
}
