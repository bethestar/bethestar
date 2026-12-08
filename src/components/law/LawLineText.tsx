import type { ReactNode } from "react";

// 법령 본문에는 세율표 등이 ┌─┬─┐ │ ├─┼─┤ └─┴─┘ 선 문자로 그려진 표로 들어 있다.
// 그대로 두면 ─ 가 줄바꿈 없이 길게 이어져 폰 화면이 옆으로 넓어지고, 칸 맞춤용 공백도 사라져 읽기 어렵다.
// 그래서 선 문자 표를 HTML 표로 바꿔 보여 준다. 칸이 일정하지 않은 표는 가로로 밀어 볼 수 있는 상자에 원문 그대로 둔다.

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
    return (
      <pre className="my-2 overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs leading-snug">{lines.join("\n")}</pre>
    );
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
