"use client";

import { useContext, useEffect, useMemo, useRef, useState } from "react";
import LawLineText, { splitBoxTables } from "./LawLineText";
import type { AdmRuleTarget, DelegateLevel, DelegationTarget, LawArticleResponse, PhraseLink } from "@/lib/lawDelegation";
import { findArticleRefs } from "@/lib/lawRefs";
import { resolveRef, type ResolvedRef } from "@/lib/lawRefResolve";
import { LAW_REF_SKIP } from "@/data/lawRefSkip";
import type { LawFig } from "@/lib/lawBox";
import { cachedLawArticle, loadLawArticle } from "@/lib/lawArticleCache";

const SKIP = { names: new Set(LAW_REF_SKIP.names), missing: new Set(LAW_REF_SKIP.missing) };
import { LawRefCtx, LawRefProvider } from "./LawRefContext";

const LINE_INDENT = ["", "pl-5", "pl-10"];
const LEVEL_NAME: Record<DelegateLevel, string> = { decree: "시행령", rule: "시행규칙" };

type Resolved = ResolvedRef;
type Item = { start: number; end: number } & ({ kind: "d"; link: PhraseLink } | { kind: "r"; ref: Resolved });

/** 후보 목록에서 본문까지 펼쳐 보이는 조문 수 (나머지는 제목 링크) */
const MAX_LIST = 6;
/** 몇 번까지 펼칠 수 있나: 본문 → 1단 상자 → … → 10단 상자 */
const MAX_DEPTH = 10;

/**
 * 법령 본문 한 줄. 위임 문구("대통령령으로 정하는")와 조문 인용("제20조", 「법인세법」 제52조)에 링크를 건다.
 * 누르면 줄 바로 아래에 그 조문 상자가 펼쳐지고, 다시 누르면 접힌다.
 */
export default function DelegatedLine({
  text,
  figs,
  className,
  links = [],
  hrefs,
  articleLabel,
  depth = 0,
  flush = false,
}: {
  /** 0 = 본문, 1 = 펼친 상자 안 */
  depth?: number;
  /** 이 줄이 바깥 상자의 맨 끝이면 true: 여기서 펼친 상자의 아래 테두리를 바깥 상자 테두리에 겹쳐 꼬리가 계단처럼 쌓이지 않게 한다. */
  flush?: boolean;
  text: string;
  /** 법제처 산식 이미지 자리 (LawLine.figs) */
  figs?: LawFig[];
  className: string;
  links?: PhraseLink[];
  /** 레벨별 하위 법령 탭 주소 (#a38 을 붙여 이동) */
  hrefs: Partial<Record<DelegateLevel, string>>;
  articleLabel: string;
}) {
  const ctx = useContext(LawRefCtx);
  const [open, setOpen] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // 상자는 그 줄(긴 항이면 문단 전체) 아래에 열린다. 폰에서는 화면 밖에 열려 "안 열린다"고 느끼기 쉬워서
  // 상자 머리가 화면 아래쪽(하단 탭바 근처)보다 밑이면 상자 머리가 화면 40% 높이에 오도록 내려 준다.
  useEffect(() => {
    if (open === null) return;
    const id = requestAnimationFrame(() => {
      const el = boxRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top > window.innerHeight - 140) window.scrollBy({ top: top - window.innerHeight * 0.4, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [open]);
  const items = useMemo(() => {
    const all: Item[] = links.map((l) => ({ start: l.start, end: l.end, kind: "d" as const, link: l }));
    if (ctx) {
      for (const r of findArticleRefs(text, ctx.level)) {
        const ref = resolveRef(r, ctx, SKIP);
        if (ref) all.push({ start: r.start, end: r.end, kind: "r", ref });
      }
    }
    all.sort((a, b) => a.start - b.start);
    // 겹치면 앞의 것만 둔다
    return all.filter((it, i) => i === 0 || all.slice(0, i).every((p) => p.end <= it.start));
  }, [links, ctx, text]);

  if (!items.length) return <LawLineText text={text} figs={figs} className={className} />;

  // 일반 글 조각(원래 줄의 offset 부터)에 들어 있는 링크만 버튼으로 바꾼다. 표 안의 글은 링크하지 않는다.
  const renderText = (seg: string, offset: number) => {
    const parts: React.ReactNode[] = [];
    let pos = 0;
    items.forEach((it, i) => {
      const s0 = it.start - offset;
      const e0 = it.end - offset;
      if (s0 < pos || e0 > seg.length) return;
      parts.push(seg.slice(pos, s0));
      const on = open === i;
      parts.push(
        <button
          key={i}
          type="button"
          aria-expanded={on}
          onClick={() => setOpen(on ? null : i)}
          className={
            it.kind === "d"
              ? `inline rounded-sm px-0.5 font-medium underline decoration-brand-300 decoration-2 underline-offset-4 transition-colors hover:bg-brand-50 hover:text-brand-800 ${
                  on ? "bg-brand-50 text-brand-800" : "text-brand-700"
                }`
              : `inline rounded-sm underline decoration-brand-200 underline-offset-4 transition-colors hover:bg-brand-50 hover:text-brand-800 ${
                  on ? "bg-brand-50 text-brand-800" : "text-brand-700"
                }`
          }
        >
          {seg.slice(s0, e0)}
        </button>,
      );
      pos = e0;
    });
    parts.push(seg.slice(pos));
    return parts;
  };

  const active = open !== null ? items[open] : undefined;
  // 상자는 항·호 들여쓰기와 상관없이 본문 폭 그대로 펼친다.
  const indent = "";
  // 상자는 항·호 끝이 아니라 링크가 든 문장이 끝나는 곳("…한다.") 바로 아래에 연다. 표가 섞인 줄은 줄 끝에 연다.
  const cut = active ? sentenceEnd(text, active.end, figs) : -1;
  // 문장 중간에서 열면 상자 뒤에 글이 이어지므로 바깥 상자와 아래 테두리를 같이 쓰지 않는다.
  const flushBox = flush && cut < 0;
  const box = active && (
    // 상자가 열렸을 때만 감싼다 (빈 div 가 줄 사이 간격(space-y)을 늘리지 않게)
    <div ref={boxRef}>
      {active.kind === "d" && active.link.level === "admrul" && (
        <AdmRuleBox rules={active.link.admrules ?? []} depth={depth + 1} flush={flushBox} onClose={() => setOpen(null)} />
      )}
      {active.kind === "d" && active.link.level !== "admrul" && (
        <DelegationBox link={active.link} hrefs={hrefs} articleLabel={articleLabel} indent={indent} depth={depth + 1} flush={flushBox} onClose={() => setOpen(null)} />
      )}
      {active.kind === "r" && <RefBox target={active.ref} indent={indent} depth={depth + 1} flush={flushBox} onClose={() => setOpen(null)} />}
    </div>
  );

  if (box && cut > 0) {
    const lead = text.slice(cut).match(/^\s*/)![0].length;
    return (
      <>
        <p className={className}>{renderText(text.slice(0, cut), 0)}</p>
        {box}
        <p className={className}>{renderText(text.slice(cut + lead), cut + lead)}</p>
      </>
    );
  }
  return (
    <>
      <LawLineText text={text} figs={figs} className={className} renderText={renderText} />
      {box}
    </>
  );
}

/**
 * 링크(끝 위치 from) 뒤에서 문장이 끝나는 위치. 법령 문장은 "…다." 로 끝난다.
 * 그 뒤에 붙은 <개정 …>·[본조신설 …] 같은 꼬리표는 문장에 붙인다. 줄 끝까지 더 쓸 글이 없거나 표가 섞인 줄이면 -1 (줄 끝에 연다).
 */
function sentenceEnd(text: string, from: number, figs?: LawFig[]): number {
  const segs = splitBoxTables(text, figs);
  if (segs.length !== 1 || segs[0].kind !== "text") return -1;
  const re = /다\.(?:\s*(?:<[^>]*>|\[[^\]]*\]))*/g;
  re.lastIndex = from;
  const m = re.exec(text);
  if (!m) return -1;
  const cut = m.index + m[0].length;
  return text.slice(cut).trim() ? cut : -1;
}

/**
 * 펼친 상자. 항·호 어디서 펼치든 폭은 본문 폭 그대로(들여쓰기 없음).
 * 2단부터는 바깥 상자 안쪽 여백만큼 넓혀 모두 같은 폭으로 보이게 하고,
 * 색은 연회색·흰색 두 가지만 번갈아 써서 몇 단을 펼쳐도 바로 위 상자와 구분되게 한다.
 */
function boxClass(depth: number, flush = false) {
  if (depth <= 1) return "relative my-2 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm";
  const tone = depth % 2 === 0 ? "border-gray-200 bg-white" : "border-gray-200 bg-gray-50";
  // flush: 바깥 상자 아래 여백(12px)+테두리(1px)만큼 내려 바깥 상자와 아래 테두리를 같이 쓴다.
  return `relative -mx-[17px] ${flush ? "mt-2 -mb-[13px]" : "my-2"} rounded-2xl border ${tone} px-4 py-3 text-[14px] leading-relaxed text-gray-700`;
}

/** 상자 오른쪽 위 접기 버튼. 아래쪽에 두면 여러 단을 펼쳤을 때 버튼이 계단처럼 쌓여서 위에 둔다. */
function CloseButton({ onClose }: { onClose?: () => void }) {
  if (!onClose) return null;
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="이 상자 접기"
      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-gray-400 hover:bg-black/5 hover:text-gray-600"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

/** 상자 안 조문 줄. 아직 더 펼칠 수 있으면 인용·위임 문구에 링크를 건다. */
function BoxLines({ data, depth, label, flush = false }: { data: LawArticleResponse; depth: number; label: string; flush?: boolean }) {
  const lastU = data.units.length - 1;
  const lines = data.units.flatMap((u, ui) =>
    u.lines.map((l, li) => {
      const cls = `whitespace-pre-line ${LINE_INDENT[l.depth] ?? ""}`;
      return depth < MAX_DEPTH && data.nest ? (
        <DelegatedLine
          key={`${ui}-${li}`}
          text={l.text}
          figs={l.figs}
          className={cls}
          links={l.links}
          hrefs={data.nest.hrefs}
          articleLabel={label}
          depth={depth}
          flush={flush && ui === lastU && li === u.lines.length - 1}
        />
      ) : (
        <LawLineText key={`${ui}-${li}`} text={l.text} figs={l.figs} className={cls} />
      );
    }),
  );
  if (depth >= MAX_DEPTH || !data.nest) return <div className="space-y-1">{lines}</div>;
  return (
    <LawRefProvider
      level={data.nest.level}
      self={data.nest.self}
      anchors={data.nest.anchors}
      family={data.nest.family}
      nested
      selfHref={data.sitePath}
    >
      <div className="space-y-1">{lines}</div>
    </LawRefProvider>
  );
}

/** 조문 인용 하나를 펼친 상자. 커뮤니티 글의 근거 링크(RefText)도 같은 상자를 쓴다. */
export function RefBox({
  target,
  indent,
  depth,
  flush,
  onClose,
}: {
  target: Resolved;
  indent: string;
  depth: number;
  flush?: boolean;
  onClose?: () => void;
}) {
  const qs = useMemo(() => {
    const q = new URLSearchParams({ a: target.anchor });
    if (target.docId) q.set("id", target.docId);
    else if (target.name) q.set("name", target.name);
    if (target.hangs?.length) q.set("h", target.hangs.join(","));
    else if (target.hang !== undefined) q.set("h", String(target.hang));
    if (target.hos?.length) q.set("ho", target.hos.join(","));
    else if (target.ho) q.set("ho", target.ho);
    if (target.mok) q.set("mok", target.mok);
    if (depth < MAX_DEPTH) q.set("nest", "1");
    return q.toString();
  }, [target.docId, target.name, target.anchor, target.hang, target.ho, target.mok, target.hangs, target.hos, depth]);
  const { data, error } = useLawArticle(qs);

  const base = target.href !== undefined ? target.href : data?.sitePath;
  const full = base !== undefined ? `${base}#${target.anchor}` : undefined;
  return (
    <div className={indent}>
      <div className={boxClass(depth, flush)}>
        <CloseButton onClose={onClose} />
        {error ? (
          <p className="text-sm text-red-700">{error}</p>
        ) : !data ? (
          <p className="text-sm text-gray-400">불러오는 중…</p>
        ) : (
          <section>
            <h4 className="mb-1 flex flex-wrap items-baseline gap-x-2 pr-7 font-semibold text-gray-900">
                            <span>
                {data.docName} {data.label}
                {data.part}
                {data.title && <span className="ml-1">({data.title})</span>}
              </span>
              {full && (
                <a href={full} className="text-xs font-normal text-brand-700 hover:underline">
                  {base === "" ? "이 조문으로 이동" : "전체 보기"} &rarr;
                </a>
              )}
            </h4>
            {data.deleted ? (
              <p className="text-sm text-gray-500">삭제된 조문이에요.</p>
            ) : (
              <BoxLines data={data} depth={depth} label={data.label} flush />
            )}
            {data.missing && !data.deleted && !target.self && (
              <p className="mt-2 text-xs text-amber-700">인용한 {data.missing} 부분은 현행 조문에 없어요. 개정으로 번호가 바뀌었을 수 있어요.</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function DelegationBox({
  link,
  hrefs,
  articleLabel,
  indent,
  depth,
  flush,
  onClose,
}: {
  flush?: boolean;
  onClose?: () => void;
  link: PhraseLink;
  hrefs: Partial<Record<DelegateLevel, string>>;
  articleLabel: string;
  indent: string;
  depth: number;
}) {
  const levelName = link.level === "admrul" ? "행정규칙" : LEVEL_NAME[link.level];
  return (
    <div className={indent}>
      <div className={boxClass(depth, flush)}>
        <CloseButton onClose={onClose} />
        {link.status === "matched" ? (
          <div className="space-y-4">
            {link.targets.map((t, i) => (
              <TargetArticle key={t.anchor} target={t} href={hrefs[t.level]} depth={depth} last={i === link.targets.length - 1} />
            ))}
          </div>
        ) : (
          <div>
            <p className="mb-3 mr-7 rounded-lg bg-white/70 px-3 py-2 text-xs leading-relaxed text-gray-500">
              {link.sibling
                ? `이 문구가 가리키는 ${levelName} 조문을 하나로 정하지 못했어요. 국가법령정보센터 3단비교에서 이 조문과 같은 법률 조문에 함께 묶인 ${levelName} 조문 ${link.targets.length}개를 모두 보여 드려요.`
                : `이 문구가 가리키는 ${levelName} 조문을 하나로 정하지 못했어요. 국가법령정보센터 3단비교에서 ${articleLabel}의 위임을 받은 ${levelName} 조문 ${link.targets.length}개를 모두 보여 드려요.`}
            </p>
            <div className="space-y-4">
              {link.targets.slice(0, MAX_LIST).map((t, i, shown) => (
                <TargetArticle
                  key={t.anchor}
                  target={t}
                  href={hrefs[t.level]}
                  depth={depth}
                  last={i === shown.length - 1 && link.targets.length <= MAX_LIST}
                />
              ))}
            </div>
            {link.targets.length > MAX_LIST && (
              <ul className="mt-3 space-y-1 border-t border-brand-100 pt-2">
                {link.targets.slice(MAX_LIST).map((t) => (
                  <li key={t.anchor}>
                    <a href={hrefs[t.level] ? `${hrefs[t.level]}#${t.anchor}` : undefined} className="text-brand-700 hover:underline">
                      {t.docName} {t.label}
                      {t.title && ` (${t.title})`}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 펼친 상자의 조문 본문. 한 번 받은 조문은 기억해 두어(lawArticleCache) 다시 펼치면 "불러오는 중" 없이 바로 그린다.
 * 상태에 주소(qs)를 함께 두어, 주소가 바뀌면 옛 결과를 보이지 않는다.
 */
function useLawArticle(qs: string): { data: LawArticleResponse | null; error: string } {
  const [got, setGot] = useState<{ qs: string; data?: LawArticleResponse; error?: string } | null>(null);
  // 받아 둔 조문이면 바로 쓴다 (기억은 늘기만 하고, 같은 주소의 응답은 바뀌지 않는다)
  const hit = cachedLawArticle(qs);
  useEffect(() => {
    if (cachedLawArticle(qs)) return;
    let alive = true;
    loadLawArticle(qs)
      .then((data) => alive && setGot({ qs, data }))
      .catch((e: unknown) => alive && setGot({ qs, error: e instanceof Error ? e.message : "불러오지 못했어요" }));
    return () => {
      alive = false;
    };
  }, [qs]);
  const cur = got?.qs === qs ? got : null;
  return { data: hit ?? cur?.data ?? null, error: hit ? "" : (cur?.error ?? "") };
}

/** "2026-01-01" → "2026. 1. 1." */
function dotDate(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : ymd;
}

/** 위임 행정규칙(훈령·고시·예규) 목록. 본문은 펼치지 않고 국가법령정보센터 원문으로 연결한다 (사용자 선택 2026-12-13, A안). */
function AdmRuleBox({ rules, depth, flush, onClose }: { rules: AdmRuleTarget[]; depth: number; flush?: boolean; onClose?: () => void }) {
  return (
    <div>
      <div className={boxClass(depth, flush)}>
        <CloseButton onClose={onClose} />
        <p className="mb-2 mr-7 text-xs text-gray-500">이 문구로 정하도록 맡긴 행정규칙 {rules.length}건</p>
        <ul className="divide-y divide-gray-200">
          {rules.map((r) => (
            <li key={r.serial} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
              <span className="mt-0.5 shrink-0 rounded-md bg-brand-100 px-1.5 text-xs font-semibold leading-6 text-brand-800">
                {(r.kind || "행정규칙").replace(/^.*?(훈령|예규|고시|지침|공고|규정)$/, "$1")}
              </span>
              <div className="min-w-0">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-gray-900 hover:text-brand-800 hover:underline">
                  {r.title}
                  <span className="ml-1.5 whitespace-nowrap text-xs font-medium text-brand-700">원문 ↗</span>
                </a>
                {(r.no || r.effectiveAt) && (
                  <p className="text-xs text-gray-400">
                    {r.no}
                    {r.no && r.effectiveAt && " · "}
                    {r.effectiveAt && `시행 ${dotDate(r.effectiveAt)}`}
                  </p>
                )}
                {r.status === "unverified" && (
                  <p className="mt-0.5 text-xs text-amber-700">현행본인지 확인하지 못했어요. 옛 판일 수 있으니 원문에서 확인하세요.</p>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-gray-400">국가법령정보센터 위임행정규칙 기준 · 원문은 새 창에서 열려요</p>
      </div>
    </div>
  );
}

function TargetArticle({ target, href, depth, last = false }: { target: DelegationTarget; href?: string; depth: number; last?: boolean }) {
  const qs = useMemo(() => {
    const q = new URLSearchParams({ id: target.docId, a: target.anchor, u: target.units.join(",") });
    if (depth < MAX_DEPTH) q.set("nest", "1");
    return q.toString();
  }, [target.docId, target.anchor, target.units, depth]);
  const { data, error } = useLawArticle(qs);

  return (
    <section>
      <h4 className="mb-1 flex flex-wrap items-baseline gap-x-2 pr-7 font-semibold text-gray-900">
                <span>
          {target.docName} {target.label}
          {target.title && <span className="ml-1">({target.title})</span>}
        </span>
        {href && (
          <a href={`${href}#${target.anchor}`} className="text-xs font-normal text-brand-700 hover:underline">
            전체 보기 &rarr;
          </a>
        )}
      </h4>
      {error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : !data ? (
        <p className="text-sm text-gray-400">불러오는 중…</p>
      ) : (
        <BoxLines data={data} depth={depth} label={target.label} flush={last && target.cites.length === 0} />
      )}
      {target.cites.length > 0 && (
        <p className="mt-1.5 text-xs text-gray-400">{target.cites.join(", ")} 인용 · 국가법령정보센터 3단비교 기준</p>
      )}
    </section>
  );
}
