"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import LawLineText from "./LawLineText";
import type { DelegateLevel, DelegationTarget, LawArticleResponse, PhraseLink } from "@/lib/lawDelegation";
import { findArticleRefs, type ArticleRef, type RefLevel } from "@/lib/lawRefs";
import { LawRefCtx, LawRefProvider, type LawRefInfo } from "./LawRefContext";

const LINE_INDENT = ["", "pl-5", "pl-10"];
const LEVEL_NAME: Record<DelegateLevel, string> = { decree: "시행령", rule: "시행규칙" };

type Resolved = { docId?: string; name?: string; href?: string; anchor: string; hang?: number; ho?: string; mok?: string };
type Item = { start: number; end: number } & ({ kind: "d"; link: PhraseLink } | { kind: "r"; ref: Resolved });

/** 후보 목록에서 본문까지 펼쳐 보이는 조문 수 (나머지는 제목 링크) */
const MAX_LIST = 6;
/** 몇 번까지 펼칠 수 있나: 본문 → 1단 상자 → 2단 상자 (법·영·규칙 3단을 한 화면에서) */
const MAX_DEPTH = 2;

const NORM = (s: string) => s.replace(/\s+/g, "");

/** 인용이 가리키는 문서를 정한다. 지금 문서에 없는 조문이거나 문서를 모르면 undefined (링크 안 함). */
function resolveRef(r: ArticleRef, ctx: LawRefInfo): Resolved | undefined {
  const anchor = `a${r.jo}`;
  const pos = { hang: r.hang, ho: r.ho, mok: r.mok };
  let t = r.target;
  if (t.kind === "named") {
    const n = NORM(t.name);
    if (n === NORM(ctx.self.name)) t = { kind: "self" };
    else {
      const lv = (Object.keys(ctx.family) as RefLevel[]).find((k) => NORM(ctx.family[k]!.name) === n);
      if (lv) t = { kind: "family", level: lv };
    }
  }
  // 본문에서 같은 문서면 이 페이지 안 이동(""), 펼친 상자 안이면 그 문서 주소
  const selfHref = ctx.nested ? ctx.selfHref : "";
  if (t.kind === "self") return ctx.anchors.has(anchor) ? { docId: ctx.self.id, href: selfHref, anchor, ...pos } : undefined;
  if (t.kind === "family") {
    const d = ctx.family[t.level];
    if (!d) return undefined;
    if (d.id === ctx.self.id) return ctx.anchors.has(anchor) ? { docId: d.id, href: selfHref, anchor, ...pos } : undefined;
    return { docId: d.id, href: d.href, anchor, ...pos };
  }
  return { name: t.name, anchor, ...pos };
}

/**
 * 법령 본문 한 줄. 위임 문구("대통령령으로 정하는")와 조문 인용("제20조", 「법인세법」 제52조)에 링크를 건다.
 * 누르면 줄 바로 아래에 그 조문 상자가 펼쳐지고, 다시 누르면 접힌다.
 */
export default function DelegatedLine({
  text,
  className,
  links = [],
  hrefs,
  articleLabel,
  depth = 0,
}: {
  /** 0 = 본문, 1 = 펼친 상자 안 */
  depth?: number;
  text: string;
  className: string;
  links?: PhraseLink[];
  /** 레벨별 하위 법령 탭 주소 (#a38 을 붙여 이동) */
  hrefs: Partial<Record<DelegateLevel, string>>;
  articleLabel: string;
}) {
  const ctx = useContext(LawRefCtx);
  const [open, setOpen] = useState<number | null>(null);
  const items = useMemo(() => {
    const all: Item[] = links.map((l) => ({ start: l.start, end: l.end, kind: "d" as const, link: l }));
    if (ctx) {
      for (const r of findArticleRefs(text, ctx.level)) {
        const ref = resolveRef(r, ctx);
        if (ref) all.push({ start: r.start, end: r.end, kind: "r", ref });
      }
    }
    all.sort((a, b) => a.start - b.start);
    // 겹치면 앞의 것만 둔다
    return all.filter((it, i) => i === 0 || all.slice(0, i).every((p) => p.end <= it.start));
  }, [links, ctx, text]);

  if (!items.length) return <LawLineText text={text} className={className} />;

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
  const indent = className.match(/pl-\d+/)?.[0] ?? "";
  return (
    <>
      <LawLineText text={text} className={className} renderText={renderText} />
      {active?.kind === "d" && (
        <DelegationBox link={active.link} hrefs={hrefs} articleLabel={articleLabel} indent={indent} depth={depth + 1} />
      )}
      {active?.kind === "r" && <RefBox target={active.ref} indent={indent} depth={depth + 1} />}
    </>
  );
}

/** 1단 상자는 둥근 카드, 2단 상자는 왼쪽 주황 줄로 구분한다 (폰에서 상자 속 상자가 좁아지지 않게). */
function boxClass(depth: number, tone: "gray" | "brand") {
  if (depth >= 2) return "my-2 rounded-r-xl border-l-[3px] border-brand-500 bg-white px-3 py-2.5 text-[14px] leading-relaxed text-gray-700";
  return tone === "brand"
    ? "my-2 rounded-2xl border border-brand-200 bg-brand-50/50 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm"
    : "my-2 rounded-2xl border border-gray-200 bg-gray-50/70 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm";
}

/** 상자 안 조문 줄. 아직 더 펼칠 수 있으면 인용·위임 문구에 링크를 건다. */
function BoxLines({ data, depth, label }: { data: LawArticleResponse; depth: number; label: string }) {
  const lines = data.units.flatMap((u, ui) =>
    u.lines.map((l, li) => {
      const cls = `whitespace-pre-line ${LINE_INDENT[l.depth] ?? ""}`;
      return depth < MAX_DEPTH && data.nest ? (
        <DelegatedLine key={`${ui}-${li}`} text={l.text} className={cls} links={l.links} hrefs={data.nest.hrefs} articleLabel={label} depth={depth} />
      ) : (
        <LawLineText key={`${ui}-${li}`} text={l.text} className={cls} />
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

function RefBox({ target, indent, depth }: { target: Resolved; indent: string; depth: number }) {
  const [data, setData] = useState<LawArticleResponse | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const ac = new AbortController();
    const qs = new URLSearchParams({ a: target.anchor });
    if (target.docId) qs.set("id", target.docId);
    else if (target.name) qs.set("name", target.name);
    if (target.hang !== undefined) qs.set("h", String(target.hang));
    if (target.ho) qs.set("ho", target.ho);
    if (target.mok) qs.set("mok", target.mok);
    if (depth < MAX_DEPTH) qs.set("nest", "1");
    fetch(`/api/law-article?${qs}`, { signal: ac.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "불러오지 못했어요");
        setData(j as LawArticleResponse);
      })
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setError(e instanceof Error ? e.message : "불러오지 못했어요");
      });
    return () => ac.abort();
  }, [target.docId, target.name, target.anchor, target.hang, target.ho, target.mok, depth]);

  const base = target.href !== undefined ? target.href : data?.sitePath;
  const full = base !== undefined ? `${base}#${target.anchor}` : undefined;
  return (
    <div className={indent}>
      <div className={boxClass(depth, "gray")}>
        {error ? (
          <p className="text-sm text-red-700">{error}</p>
        ) : !data ? (
          <p className="text-sm text-gray-400">불러오는 중…</p>
        ) : (
          <section>
            <h4 className="mb-1 flex flex-wrap items-baseline gap-x-2 font-semibold text-gray-900">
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
              <BoxLines data={data} depth={depth} label={data.label} />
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
}: {
  link: PhraseLink;
  hrefs: Partial<Record<DelegateLevel, string>>;
  articleLabel: string;
  indent: string;
  depth: number;
}) {
  const levelName = LEVEL_NAME[link.level];
  return (
    <div className={indent}>
      <div className={boxClass(depth, "brand")}>
        {link.status === "matched" ? (
          <div className="space-y-4">
            {link.targets.map((t) => (
              <TargetArticle key={t.anchor} target={t} href={hrefs[t.level]} depth={depth} />
            ))}
          </div>
        ) : (
          <div>
            <p className="mb-3 rounded-lg bg-white/70 px-3 py-2 text-xs leading-relaxed text-gray-500">
              {link.sibling
                ? `이 문구가 가리키는 ${levelName} 조문을 하나로 정하지 못했어요. 국가법령정보센터 3단비교에서 이 조문과 같은 법률 조문에 함께 묶인 ${levelName} 조문 ${link.targets.length}개를 모두 보여 드려요.`
                : `이 문구가 가리키는 ${levelName} 조문을 하나로 정하지 못했어요. 국가법령정보센터 3단비교에서 ${articleLabel}의 위임을 받은 ${levelName} 조문 ${link.targets.length}개를 모두 보여 드려요.`}
            </p>
            <div className="space-y-4">
              {link.targets.slice(0, MAX_LIST).map((t) => (
                <TargetArticle key={t.anchor} target={t} href={hrefs[t.level]} depth={depth} />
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

function TargetArticle({ target, href, depth }: { target: DelegationTarget; href?: string; depth: number }) {
  const [data, setData] = useState<LawArticleResponse | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const ac = new AbortController();
    const qs = new URLSearchParams({ id: target.docId, a: target.anchor, u: target.units.join(",") });
    if (depth < MAX_DEPTH) qs.set("nest", "1");
    fetch(`/api/law-article?${qs}`, { signal: ac.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "불러오지 못했어요");
        setData(j as LawArticleResponse);
      })
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setError(e instanceof Error ? e.message : "불러오지 못했어요");
      });
    return () => ac.abort();
  }, [target.docId, target.anchor, target.units, depth]);

  return (
    <section>
      <h4 className="mb-1 flex flex-wrap items-baseline gap-x-2 font-semibold text-gray-900">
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
        <BoxLines data={data} depth={depth} label={target.label} />
      )}
      {target.cites.length > 0 && (
        <p className="mt-1.5 text-xs text-gray-400">{target.cites.join(", ")} 인용 · 국가법령정보센터 3단비교 기준</p>
      )}
    </section>
  );
}
