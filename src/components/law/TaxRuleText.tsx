import Link from "next/link";
import type { ReactNode } from "react";
import type { RuleBoxLine, RuleBracket, RuleGrid, RuleLine, RulePoly, RuleRect, RuleKind, RuleParagraph, TaxRule, TaxRuleDoc, TaxRuleHeading } from "@/lib/taxRules";
import AnchorSettle from "./AnchorSettle";
import MobileToc from "./MobileToc";
import PcToc from "./PcToc";
import FitSpans from "./FitSpans";
import { PrintPickBox, PrintPickProvider } from "./PrintPick";
import { QnaBox, QnaChip } from "./ArticleQna";

const HEADING_CLS = [
  "text-xl font-bold text-gray-900",
  "text-lg font-bold text-brand-900",
  "text-base font-semibold text-gray-800",
  "text-sm font-semibold text-gray-700",
];

const UNIT: Record<RuleKind, string> = { bsc: "통칙", exe: "집행기준", local: "운영예규", office: "조문" };

/** 통칙·집행기준·운영예규 본문: 왼쪽 목차, 오른쪽 항목. 항목마다 #앵커와 관련 법·시행령 조문 링크가 있다. */
export default function TaxRuleText({
  doc,
  lawPath,
  decreePath,
  titleSlot,
}: {
  doc: TaxRuleDoc;
  lawPath: string;
  decreePath?: string;
  /** 안내 상자의 제목 자리에 대신 넣을 것 (사무처리규정이 여럿인 법의 규정 고르기) */
  titleSlot?: ReactNode;
}) {
  const unit = UNIT[doc.kind ?? "bsc"];
  // 삭제된 통칙은 번호만 남아 있어 목록에서 뺀다.
  const items = doc.items.filter((i) => i.kind === "heading" || !i.deleted);
  const live = items.filter((i): i is TaxRule => i.kind === "rule" && i.no !== "부칙");
  const deletedCount = doc.items.filter((i) => i.kind === "rule" && i.deleted).length;
  // 세무·회계 Q&A 칩: 국세 통칙·집행기준만(글 속 번호 알아보기와 같은 범위). 지방세 운영예규·사무처리규정은 번호 체계가 달라 뺀다.
  const kind = doc.kind ?? "bsc";
  const qna = kind === "bsc" || kind === "exe" ? { kind, menu: doc.id } : undefined;

  return (
    <div className="lg:grid lg:grid-cols-[16rem_1fr] lg:gap-10">
      {/* 폰: 상단에 붙어 따라오는 현재 위치 줄 + 목록 팝업 */}
      <MobileToc
        unit={unit}
        count={live.length}
        entries={items.map((i) =>
          i.kind === "heading"
            ? { kind: "heading" as const, level: i.level, text: i.text }
            : { kind: "article" as const, anchor: i.anchor, label: i.no, title: i.title },
        )}
      />
      <aside className="hidden lg:block">
        <nav aria-label={`${unit} 목차`} className="hidden lg:block sticky top-[calc(var(--law-sticky-bottom,8rem)+1rem)] max-h-[calc(100vh-var(--law-sticky-bottom,8rem)-2rem)] overflow-y-auto pr-2">
          {/* 법령 본문과 같은 목차: 본문을 스크롤하면 지금 읽는 항목을 주황 음영으로 따라 표시 */}
          <PcToc
            caption={`목차 · ${live.length}개 ${unit}`}
            items={items.map((i, k) =>
              i.kind === "heading"
                ? { kind: "heading" as const, key: `h${k}`, level: i.level, text: i.text }
                : { kind: "article" as const, key: i.anchor, anchor: i.anchor, label: i.no, title: i.title },
            )}
          />
        </nav>
      </aside>

      {/* 항목 제목 앞 체크박스로 골라 그 항목만 인쇄·PDF·한글 저장 (법령 본문과 같은 방식) */}
      <PrintPickProvider docName={doc.title} labels={Object.fromEntries(live.map((r) => [r.anchor, r.no]))} unit="항목">
        <article className="min-w-0">
        <AnchorSettle />
        <div className="mb-8 rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
          {titleSlot ?? <span className="font-semibold text-gray-900">{doc.title}</span>}
          <span className="ml-3">
            현행 {live.length}개{deletedCount > 0 && ` (삭제된 ${unit} ${deletedCount}개는 숨김)`}
          </span>
          <p className="mt-1 text-xs text-gray-500">
            {doc.source}에서 {doc.fetchedAt ? `${doc.fetchedAt}에 ` : ""}받은 자료예요. 그 뒤의 개정은 반영되지 않았을 수 있으니, 실무 적용 전에{" "}
            <a href={doc.sourceUrl ?? "https://taxlaw.nts.go.kr"} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
              원문
            </a>
            에서 최신 내용을 확인하세요.
          </p>
        </div>
        {items.map((item, i) =>
          item.kind === "heading" ? (
            <Heading key={`h${i}`} item={item} />
          ) : (
            <Rule key={item.anchor} item={item} lawPath={lawPath} decreePath={decreePath} qna={qna} />
          ),
        )}
        </article>
      </PrintPickProvider>
    </div>
  );
}

function Heading({ item }: { item: TaxRuleHeading }) {
  return <h2 className={`${HEADING_CLS[item.level] ?? HEADING_CLS[1]} mt-10 mb-4 first:mt-0`}>{item.text}</h2>;
}

function Rule({
  item,
  lawPath,
  decreePath,
  qna,
}: {
  item: TaxRule;
  lawPath: string;
  decreePath?: string;
  qna?: { kind: "bsc" | "exe"; menu: string };
}) {
  const q =
    qna && item.no !== "부칙"
      ? {
          scope: `${qna.kind}:${qna.menu}`,
          anchor: item.anchor,
          noun: qna.kind === "bsc" ? "통칙" : "집행기준",
          askHref: `/community/qna/write?ask=${qna.kind}:${qna.menu}:${item.anchor}`,
        }
      : undefined;
  return (
    <section id={item.anchor} className="scroll-mt-[calc(var(--law-sticky-bottom,8rem)+3.5rem)] lg:scroll-mt-[calc(var(--law-sticky-bottom,8rem)+1rem)] border-b border-gray-100 py-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold text-gray-900">
          {item.no !== "부칙" && <PrintPickBox anchor={item.anchor} label={item.no} />}
          <a href={`#${item.anchor}`} className="hover:text-brand-700">
            <span className="mr-2 text-brand-700">{item.no}</span>
            {item.title}
          </a>
          {q && <QnaChip {...q} />}
        </h3>
        <span className="flex shrink-0 gap-3 text-xs text-gray-500">
          {/* 사무처리규정은 법 조문 번호가 없어 연결 링크를 두지 않는다 */}
          {!item.lawAnchor ? null : item.lawStale ? (
            <StaleRef label={`법 ${articleLabel(item.lawArticle)}`} why={item.lawStale} />
          ) : (
            <Link href={`${lawPath}#${item.lawAnchor}`} className="hover:text-brand-700">
              관련 법 {articleLabel(item.lawArticle)} &rarr;
            </Link>
          )}
          {item.decreeAnchor &&
            decreePath &&
            (item.decreeStale ? (
              <StaleRef label={`시행령 ${articleLabel(item.decreeArticle ?? "")}`} why={item.decreeStale} />
            ) : (
              <Link href={`${decreePath}#${item.decreeAnchor}`} className="hover:text-brand-700">
                시행령 {articleLabel(item.decreeArticle ?? "")} &rarr;
              </Link>
            ))}
        </span>
      </div>
      {q && <QnaBox {...q} />}
      <div className="space-y-1.5 text-[15px] leading-relaxed text-gray-700 [overflow-wrap:anywhere]">
        {item.paragraphs.map((p, i) => (
          <Paragraph key={i} p={p} />
        ))}
      </div>
    </section>
  );
}

/** 통칙·집행기준 한 항목의 본문 문단들 (법령 화면 "나란히 보기" 칸에서도 쓴다) */
export function RuleParagraphs({ paragraphs }: { paragraphs: RuleParagraph[] }) {
  return (
    <>
      {paragraphs.map((p, i) => (
        <Paragraph key={i} p={p} />
      ))}
    </>
  );
}

function Paragraph({ p }: { p: RuleParagraph }) {
  if (typeof p === "string") {
    return <p className={/^\d+(?:의\d+)?\.\s|^[가-힣]\.\s|^\(\d+\)/.test(p) ? "pl-5" : ""}>{renderParagraph(p)}</p>;
  }
  if ("sub" in p) return <p className="pt-2 font-semibold text-gray-900">{p.sub}</p>;
  if ("table" in p) return <TableBlock rows={p.table} />;
  if ("grid" in p) return <GridBlock grid={p.grid} />;
  if ((p.rules?.length || p.fills?.length || p.frames?.length || p.br?.length) && p.ys)
    return <DrawnBox lines={p.box} ys={p.ys} rules={p.rules ?? []} fills={p.fills} frames={p.frames} marks={p.marks} polys={p.polys} br={p.br} fs={p.fs} plain={p.plain === 1} />;
  return <BoxBlock lines={p.box} ys={p.ys} />;
}

/** 사무처리규정 원문의 표. 첫 줄은 머리글로 굵게, 폰에서는 옆으로 밀어 본다. */
function TableBlock({ rows }: { rows: string[][] }) {
  return (
    <div className="my-2 overflow-x-auto rounded-lg border border-gray-200">
      <table className="min-w-full border-collapse text-[13px] leading-6 text-gray-700">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={i === 0 ? "bg-gray-50 font-semibold text-gray-900" : "border-t border-gray-200"}>
              {row.map((cell, j) => (
                <td key={j} className="whitespace-pre-line border-l border-gray-200 px-3 py-1.5 align-top first:border-l-0">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 칸 안 문단 첫머리 표시(① 1) 가. • 등): 이어지는 줄을 그만큼 들여 쓴다 */
const CELL_MARK_RE = /^([①-⑳㉠-㉻㈀-㈎]|\d{1,2}\)|\d{1,2}\.(?!\d)|[가-하]\.|\(\d{1,2}\)|\([가-하]\)|[•▪∙·◦○●□■◎▶►※＊*]|-\s)/;

/**
 * 집행기준 표. PDF 의 테두리 선으로 나눈 칸을 그대로 옮기고, 칸 폭은 원문 비율(%)을 쓴다.
 * 칸 안 줄바꿈은 원문과 같게 두므로 표 폭을 원문 표(약 470pt)만큼 두고, 폰에서는 옆으로 밀어 보게 한다.
 */
function GridBlock({ grid, nested }: { grid: RuleGrid; nested?: boolean }) {
  return (
    <div
      className={nested ? "my-1.5" : "my-3 overflow-x-auto border-y-2 border-gray-300"}
      style={!nested && grid.w ? { width: `${grid.w}%`, minWidth: "min(100%, 22rem)", marginLeft: `max(0px, min(${grid.x ?? 0}%, calc(100% - 22rem)))` } : undefined}
    >
      {/* border-hidden: 바깥 왼쪽·오른쪽 테두리는 원문처럼 긋지 않는다 (칸 테두리 우선 규칙으로 가장자리만 숨김) */}
      <table
        className={`w-full border-collapse text-[13px] leading-6 text-gray-700 ${nested ? "border border-gray-300" : "border-hidden"}`}
        style={nested ? undefined : { minWidth: grid.w ? "auto" : "40rem" }}
      >
        <colgroup>
          {grid.cols.map((w, i) => (
            <col key={i} style={{ width: `${w}%` }} />
          ))}
        </colgroup>
        <tbody>
          {grid.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => {
                const Tag = cell.h ? "th" : "td";
                return (
                  <Tag
                    key={c}
                    colSpan={cell.cs}
                    rowSpan={cell.rs}
                    className={`border border-gray-300 px-2.5 py-1.5 align-top ${cell.h ? "bg-gray-100 text-center font-semibold text-gray-800" : "text-left font-normal"}`}
                  >
                    {cell.p.map((raw, k) => {
                      if (typeof raw !== "string")
                        return "grid" in raw ? (
                          <GridBlock key={k} grid={raw.grid} nested />
                        ) : (
                          <DrawnBox key={k} lines={raw.box} ys={raw.ys} rules={raw.rules} fills={raw.fills} frames={raw.frames} marks={raw.marks} polys={raw.polys} br={raw.br} fs={raw.fs} w={raw.w} bare />
                        );
                      const ind = raw.match(/^\{>(\d)\}/);
                      const para = ind ? raw.slice(ind[0].length) : raw;
                      return (
                        <p
                          key={k}
                          className={CELL_MARK_RE.test(para) && !cell.h ? "pl-[1.3em] -indent-[1.3em]" : ""}
                          style={ind ? { marginLeft: `${ind[1]}em` } : undefined}
                        >
                          {para.split("\n").map((line, j) => (
                            <span key={j}>
                              {j > 0 && <br />}
                              {withSup(line)}
                            </span>
                          ))}
                        </p>
                      );
                    })}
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

/** "{^1)^}" → 위첨자 */
function withSup(text: string) {
  if (!text.includes("{^")) return text;
  return text.split(/(\{\^[^{}]*\^\})/).map((part, i) =>
    part.startsWith("{^") && part.endsWith("^}") ? (
      <sup key={i} className="ml-px text-[10px] text-gray-500">
        {part.slice(2, -2)}
      </sup>
    ) : (
      part
    ),
  );
}

/**
 * 집행기준 표·사례 상자. PDF 의 칸 위치(x %)를 그대로 써서 표 모양을 살린다.
 * 폰에서는 칸이 겹치지 않게 최소 폭을 두고 옆으로 밀어 보게 한다.
 */
function BoxBlock({ lines, ys }: { lines: RuleBoxLine[]; ys?: number[] }) {
  // 몇 pt 간격으로 겹쳐 놓인 줄(산식의 큰 괄호 ⎡⎣, 두 줄 이름, 분수)은 한 덩어리로 묶어 원문 세로 위치대로 겹쳐 그린다
  const groups: { lines: RuleBoxLine[]; ys: number[] }[] = [];
  lines.forEach((line, i) => {
    const y = ys?.[i];
    const last = groups[groups.length - 1];
    const prevY = last?.ys[last.ys.length - 1];
    if (last && y !== undefined && prevY !== undefined && y - prevY < BOX_STACK_GAP) {
      last.lines.push(line);
      last.ys.push(y);
    } else groups.push({ lines: [line], ys: y === undefined ? [] : [y] });
  });
  return (
    <div className="my-2 overflow-x-auto rounded-lg border border-gray-200 bg-gray-50">
      <div className="min-w-[36rem] px-3 py-2 text-[13px] leading-6 text-gray-700">
        {groups.map((g, i) =>
          g.lines.length > 1 ? (
            <div key={i} className="relative" style={{ height: `calc(${(g.ys[g.ys.length - 1] - g.ys[0]) * BOX_PX_PER_PT}px + 1.5rem)` }}>
              {g.lines.map((line, k) => (
                <div key={k} className="absolute inset-x-0 h-6" style={{ top: `${(g.ys[k] - g.ys[0]) * BOX_PX_PER_PT}px` }}>
                  {line.map((c, j) => (
                    <span key={j} className="absolute whitespace-nowrap" style={{ left: `${c.x}%` }}>
                      {withSup(c.s)}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <BoxLine key={i} line={g.lines[0]} />
          ),
        )}
      </div>
    </div>
  );
}

/**
 * 선이 든 상자(시간 흐름 그림·흐름도·산식 테두리): 글자와 선을 모두 원문 위치(pt → px)에 그린다.
 * 글자 줄 y 는 원문 글자 밑줄(baseline) 위치라, 24px 줄 상자 안 글자 밑줄(약 17px)에 맞춰 선을 내린다.
 */
function DrawnBox({
  lines,
  ys,
  rules,
  fills = [],
  frames = [],
  marks = [],
  polys = [],
  br = [],
  fs = 10,
  w = BOX_BODY_PT,
  bare,
  plain,
}: {
  lines: RuleBoxLine[];
  ys: number[];
  rules: RuleLine[];
  fills?: RuleRect[];
  frames?: RuleRect[];
  marks?: number[][];
  polys?: RulePoly[];
  br?: RuleBracket[];
  fs?: number;
  /** 원문 폭(pt) */
  w?: number;
  /** 표 칸 안: 테두리·바탕 없이 */
  bare?: boolean;
  /** 본문 글자로 쓴 산식: 본문 글자 크기(15px)로, 테두리·바탕 없이 왼쪽부터 */
  plain?: boolean;
}) {
  // 원문 1pt → 화면 px: 원문 글자(fs pt)가 화면 13px 이 되게. 글자·선·줄 간격을 모두 같은 비율로 줄여야 선이 글자와 맞는다.
  const fontPx = plain ? 15 : 13;
  const k = fontPx / fs;
  // 글자 줄 높이 안에서 밑줄(baseline)이 줄 위치 + BOX_BASELINE_PX 에 오게 내리는 값
  const textTop = plain ? BOX_BASELINE_PX - 15.3 : BOX_BASELINE_PX - 12.5;
  const top = Math.min(0, ...rules.map((r) => r[1]), ...fills.map((r) => r[1]), ...frames.map((r) => r[1]), ...polys.flatMap((g) => g.p.filter((_, j) => j % 2 === 1)), ...br.map((b) => b[3])) - 4;
  const bottom = Math.max(ys[ys.length - 1] ?? 0, ...rules.map((r) => r[3]), ...fills.map((r) => r[3]), ...frames.map((r) => r[3]), ...polys.flatMap((g) => g.p.filter((_, j) => j % 2 === 1)), ...br.map((b) => b[4]));
  const py = (y: number) => (y - top) * k;
  const W = w * k;
  const polyPoints = (p: number[]) => p.reduce<string[]>((acc, v, j) => (j % 2 === 0 ? [...acc, `${(v / 100) * W}`] : [...acc.slice(0, -1), `${acc[acc.length - 1]},${py(v) + BOX_BASELINE_PX}`]), []).join(" ");
  return (
    <div className={bare ? "" : plain ? "my-1 overflow-x-auto" : "my-2 overflow-x-auto rounded-lg border border-gray-200 bg-gray-50"}>
      <div
        className={`${bare || plain ? "" : "mx-auto px-3 py-2"} ${plain ? "text-[15px] leading-5" : "text-[13px] leading-4"} text-gray-700`}
        style={{ width: `${Math.round(w * k) + (bare || plain ? 0 : 24)}px` }}
      >
        <FitSpans className="relative" style={{ height: `${py(bottom) + 22}px` }}>
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            {/* 진한 도형(꺾인 화살표 줄)은 칸보다 먼저, 옅은 도형(둥근 칸)은 칸과 함께 그린다 */}
            {polys.filter((g) => isDark(g.c)).map((g, i) => (
              <polygon key={`pd${i}`} points={polyPoints(g.p)} fill={g.c} />
            ))}
            {rules.map(([x0, y0, x1, y1, dotted], i) => (
              <line
                key={i}
                x1={`${x0}%`}
                y1={py(y0) + BOX_BASELINE_PX}
                x2={`${x1}%`}
                y2={py(y1) + BOX_BASELINE_PX}
                stroke="#6b7280"
                strokeWidth="1"
                strokeDasharray={dotted ? "2 3" : undefined}
              />
            ))}
            {marks.map((m, i) => (
              <polygon
                key={`m${i}`}
                points={m
                  .reduce<string[]>((acc, v, j) => (j % 2 === 0 ? [...acc, `${(v / 100) * w * k}`] : [...acc.slice(0, -1), `${acc[acc.length - 1]},${py(v) + BOX_BASELINE_PX}`]), [])
                  .join(" ")}
                fill="#6b7280"
              />
            ))}
            {br.map(([kind, x0, x1, y0, y1], i) => {
              // 큰 괄호: 원문 조각 글자 대신 한 줄로 그린다. x 는 % 라 px 로 바꿔 path 를 만든다.
              const W = w * k;
              const a = (x0 / 100) * W;
              const b = (x1 / 100) * W;
              const t = py(y0) + BOX_BASELINE_PX;
              const u = py(y1) + BOX_BASELINE_PX;
              const m = (a + b) / 2;
              const d =
                kind === "["
                  ? `M${m + (b - m) * 0.6} ${t} H${m} V${u} H${m + (b - m) * 0.6}`
                  : kind === "]"
                    ? `M${m - (m - a) * 0.6} ${t} H${m} V${u} H${m - (m - a) * 0.6}`
                    : kind === "("
                      ? `M${b - 1} ${t} Q${a - 1} ${(t + u) / 2} ${b - 1} ${u}`
                      : `M${a + 1} ${t} Q${b + 1} ${(t + u) / 2} ${a + 1} ${u}`;
              return <path key={`b${i}`} d={d} fill="none" stroke="#374151" strokeWidth="1" />;
            })}
            {/* 칸(색 채운 네모)은 선 위에 덮는다: 원문 화살표 줄은 칸 가장자리에서 끝난다 */}
            {fills.map(([x0, y0, x1, y1, c], i) => (
              <rect key={`f${i}`} x={`${x0}%`} y={py(y0) + BOX_BASELINE_PX} width={`${x1 - x0}%`} height={(y1 - y0) * k} rx={c ? 2 : 4} fill={c ? softGray(c) : "#e5e7eb"} />
            ))}
            {polys.filter((g) => !isDark(g.c)).map((g, i) => (
              <polygon key={`pl${i}`} points={polyPoints(g.p)} fill={softGray(g.c)} />
            ))}
            {/* 둥근 테두리는 칸 위에: 회색 칸 안에 놓인 테두리(원문은 흰 바탕 상자)는 흰색으로 채운다 */}
            {frames.map(([x0, y0, x1, y1], i) => {
              const onFill = fills.some((f) => f[0] <= x0 + 0.5 && f[1] <= y0 + 0.5 && f[2] >= x1 - 0.5 && f[3] >= y1 - 0.5);
              return <rect key={`r${i}`} x={`${x0}%`} y={py(y0) + BOX_BASELINE_PX} width={`${x1 - x0}%`} height={(y1 - y0) * k} rx="6" fill={onFill ? "#fff" : "none"} stroke="#6b7280" strokeWidth="1" />;
            })}
          </svg>
          {lines.map((line, j) =>
            line.map((c, i) => (
              <span
                key={`${j}-${i}`}
                data-fw={c.w ? Math.round(((c.w / 100) * W) * 10) / 10 : undefined}
                className="absolute whitespace-nowrap"
                style={
                  c.f
                    ? // 원문에서 글자 크기가 다른 조각(그림 안 작은 표 등): 같은 비율로 줄이고, 밑줄 위치를 맞춘다
                      { left: `${c.x}%`, top: `${py(ys[j]) + textTop + 12.5 - c.f * k * 0.96}px`, fontSize: `${c.f * k}px`, lineHeight: 1.23 }
                    : { left: `${c.x}%`, top: `${py(ys[j]) + textTop}px` }
                }
              >
                {withSup(c.s)}
              </span>
            )),
          )}
        </FitSpans>
      </div>
    </div>
  );
}

/** 원문 채움 색(#rrggbb)이 진한지(선·화살표로 쓰인 도형) */
function isDark(c: string) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  return !!m && (parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16)) / 3 < 160;
}

/** 원문 회색 칸 색을 화면 바탕(회색 상자)에 맞게: 원문 밝기를 살리되 너무 진하지 않게 */
function softGray(c: string) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (!m) return "#e5e7eb";
  const l = (parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16)) / 3;
  if (l < 160) return "#6b7280";
  // 원문 0.80~0.95 회색 → 화면 #d1d5db~#e5e7eb 사이
  return l < 215 ? "#d1d5db" : "#e5e7eb";
}

/** 집행기준 PDF 본문 폭(pt): 상자 x(%)의 기준 (scripts/lib/execPdf.mjs LEFT~RIGHT) */
const BOX_BODY_PT = 484;

/** 24px 줄 상자 안에서 13px 글자의 밑줄(baseline) 위치(px) */
const BOX_BASELINE_PX = 17;

/** 상자 줄 사이가 이보다 좁으면(pt) 겹쳐 놓인 줄로 본다. 보통 줄 간격은 13~16pt */
const BOX_STACK_GAP = 11;
/** 겹쳐 그릴 때 원문 1pt 를 몇 px 로: 원문 두 줄 간격(약 14.7pt)이 화면 한 줄(24px)이 되게 */
const BOX_PX_PER_PT = 1.6;

function BoxLine({ line }: { line: RuleBoxLine }) {
  return line.length === 1 && line[0].x < 12 ? (
    // 왼쪽에서 시작하는 줄은 글 흐름대로 (길게 이어지는 설명 줄)
    <div style={{ paddingLeft: `${line[0].x}%` }}>{withSup(line[0].s)}</div>
  ) : (
    <div className="relative h-6">
      {line.map((c, j) => (
        <span key={j} className="absolute whitespace-nowrap" style={{ left: `${c.x}%` }}>
          {withSup(c.s)}
        </span>
      ))}
    </div>
  );
}

/** "<개정 2024.03.15.>" 같은 개정 이력은 작게 표시한다. */
function renderParagraph(text: string) {
  const parts = text.split(/(<[^<>]*\d{4}[^<>]*>)/);
  return parts.map((part, i) =>
    /^<[^<>]*\d{4}[^<>]*>$/.test(part) ? (
      <span key={i} className="text-xs text-gray-400">
        {part}
      </span>
    ) : part.includes("{^") ? (
      <span key={i}>{withSup(part)}</span>
    ) : (
      part
    ),
  );
}

/** "12의2" → "제12조의2" */
function articleLabel(article: string) {
  const [n, b] = article.split("의");
  return `제${n}조${b ? `의${b}` : ""}`;
}

/** 국세청·행정안전부 자료에 이 법의 통칙·집행기준이 없을 때 */
export function NoRulesNotice({ what, lawName }: { what: string; lawName: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-8">
      <h2 className="mb-2 text-lg font-semibold text-gray-900">
        {lawName}은 {what}이 없어요
      </h2>
      <p className="mb-5 text-sm text-gray-600">
        국세청 국세법령정보시스템의 {what} 목록에 {lawName}이 없어요 (2026년 12월 확인). 관련 해석은 국세법령정보시스템의 세법해석례에서 찾아 주세요.
      </p>
      <a
        href="https://taxlaw.nts.go.kr"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
      >
        국세법령정보시스템 열기 &rarr;
      </a>
    </div>
  );
}

/** 통칙 번호가 개정 전 조문 번호일 수 있어 현행 조문에 연결하지 않을 때 */
function StaleRef({ label, why }: { label: string; why: string }) {
  return (
    <span title={why} className="text-gray-400">
      {label}(통칙 번호 기준 · 현행 조문과 다를 수 있음)
    </span>
  );
}
