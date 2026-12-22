import type { DiffBlock, DiffLine } from "@/lib/textDiff";
import FigureImage from "./FigureImage";
import { BoxTable, FormulaBox } from "./LawLineText";

// 조문 두 판 비교 결과를 그린다 (연혁 상자·개정 법령 시행 일정 비교가 함께 쓴다).
// 글은 지운 글 빨강 취소선·넣은 글 초록, 표·계산식·산식 이미지는 법령 본문과 같은 부품으로 통째로 그린다.

const INDENT = ["", "pl-5", "pl-10"];
// 표·계산식은 폰에서 들여 쓰지 않는다. 연혁 상자 안은 본문보다 좁아 들여 쓰면 표 오른쪽이 잘린다.
const BLOCK_INDENT = ["", "sm:pl-5", "sm:pl-10"];

function Block({ b }: { b: DiffBlock }) {
  if (b.kind === "table") return <BoxTable lines={b.lines} />;
  if (b.kind === "formula") return <FormulaBox formula={[b.parts]} lines={b.lines} plain />;
  return <FigureImage seq={b.seq} alt={b.lines.join(" ").trim() || "산식"} />;
}

export default function DiffLines({ lines }: { lines: DiffLine[] }) {
  return (
    <div className="space-y-1.5 [overflow-wrap:anywhere]">
      {lines.map((l, i) => {
        const indent = INDENT[l.depth] ?? "";
        if (l.block) {
          const bIndent = BLOCK_INDENT[l.depth] ?? "";
          if (l.kind === "same") return <div key={i} className={bIndent}><Block b={l.block} /></div>;
          const del = l.kind === "del";
          return (
            <div key={i} className={bIndent}>
              <div className={`rounded-lg border-l-2 pl-1.5 sm:border-l-4 sm:pl-2 ${del ? "border-rose-300 opacity-70" : "border-emerald-400"}`}>
                <p className={`text-[11px] font-semibold ${del ? "text-rose-600" : "text-emerald-700"}`}>{del ? "개정 전 (삭제)" : "개정 후 (추가)"}</p>
                <Block b={l.block} />
              </div>
            </div>
          );
        }
        return (
          <p
            key={i}
            className={`whitespace-pre-line ${indent} ${l.kind === "add" ? "rounded bg-emerald-50" : l.kind === "del" ? "rounded bg-rose-50" : ""}`}
          >
            {l.parts.map((p, k) =>
              p.t === "same" ? (
                <span key={k}>{p.s}</span>
              ) : p.t === "add" ? (
                <ins key={k} className="rounded bg-emerald-100 px-0.5 text-emerald-900 no-underline">
                  {p.s}
                </ins>
              ) : (
                <del key={k} className="rounded bg-rose-100 px-0.5 text-rose-700 decoration-rose-400">
                  {p.s}
                </del>
              ),
            )}
          </p>
        );
      })}
    </div>
  );
}
