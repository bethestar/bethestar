"use client";

import { useEffect, useState } from "react";
import LawLineText from "./LawLineText";
import type { DelegateLevel, DelegationTarget, LawArticleResponse, PhraseLink } from "@/lib/lawDelegation";

const LINE_INDENT = ["", "pl-5", "pl-10"];
const LEVEL_NAME: Record<DelegateLevel, string> = { decree: "시행령", rule: "시행규칙" };

/** 위임 문구에 링크를 건 한 줄. 문구를 누르면 줄 바로 아래에 하위 법령 조문 상자가 펼쳐지고, 다시 누르면 접힌다. */
export default function DelegatedLine({
  text,
  className,
  links,
  hrefs,
  articleLabel,
}: {
  text: string;
  className: string;
  links: PhraseLink[];
  /** 레벨별 하위 법령 탭 주소 (#a38 을 붙여 이동) */
  hrefs: Partial<Record<DelegateLevel, string>>;
  articleLabel: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const sorted = [...links].sort((a, b) => a.start - b.start);
  // 일반 글 조각(원래 줄의 offset 부터)에 들어 있는 위임 문구만 버튼으로 바꾼다. 표 안의 문구는 링크하지 않는다.
  const renderText = (seg: string, offset: number) => {
    const parts: React.ReactNode[] = [];
    let pos = 0;
    sorted.forEach((l, i) => {
      const s0 = l.start - offset;
      const e0 = l.end - offset;
      if (s0 < pos || e0 > seg.length) return;
      parts.push(seg.slice(pos, s0));
      parts.push(
        <button
          key={i}
          type="button"
          aria-expanded={open === i}
          onClick={() => setOpen(open === i ? null : i)}
          className={`inline rounded-sm px-0.5 font-medium underline decoration-brand-300 decoration-2 underline-offset-4 transition-colors hover:bg-brand-50 hover:text-brand-800 ${
            open === i ? "bg-brand-50 text-brand-800" : "text-brand-700"
          }`}
        >
          {seg.slice(s0, e0)}
        </button>,
      );
      pos = e0;
    });
    parts.push(seg.slice(pos));
    return parts;
  };

  const active = open !== null ? sorted[open] : undefined;
  return (
    <>
      <LawLineText text={text} className={className} renderText={renderText} />
      {active && <DelegationBox link={active} hrefs={hrefs} articleLabel={articleLabel} indent={className.match(/pl-\d+/)?.[0] ?? ""} />}
    </>
  );
}

function DelegationBox({
  link,
  hrefs,
  articleLabel,
  indent,
}: {
  link: PhraseLink;
  hrefs: Partial<Record<DelegateLevel, string>>;
  articleLabel: string;
  indent: string;
}) {
  const levelName = LEVEL_NAME[link.level];
  return (
    <div className={indent}>
      <div className="my-2 rounded-2xl border border-brand-200 bg-brand-50/50 px-4 py-3 text-[14px] leading-relaxed text-gray-700 shadow-sm">
        {link.status === "matched" ? (
          <div className="space-y-4">
            {link.targets.map((t) => (
              <TargetArticle key={t.anchor} target={t} href={hrefs[t.level]} />
            ))}
          </div>
        ) : (
          <div>
            <p className="mb-2 text-gray-600">
              이 문구가 가리키는 {levelName} 조문을 하나로 정하지 못했어요. 국가법령정보센터 3단비교에서 {articleLabel}의 위임을 받은 {levelName} 조문이에요.
            </p>
            <ul className="space-y-1">
              {link.targets.map((t) => (
                <li key={t.anchor}>
                  <a href={hrefs[t.level] ? `${hrefs[t.level]}#${t.anchor}` : undefined} className="text-brand-700 hover:underline">
                    {t.docName} {t.label}
                    {t.title && ` (${t.title})`}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function TargetArticle({ target, href }: { target: DelegationTarget; href?: string }) {
  const [data, setData] = useState<LawArticleResponse | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const ac = new AbortController();
    const qs = new URLSearchParams({ id: target.docId, a: target.anchor, u: target.units.join(",") });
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
  }, [target.docId, target.anchor, target.units]);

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
        <div className="space-y-1">
          {data.units.flatMap((u, ui) =>
            u.lines.map((l, li) => (
              <LawLineText key={`${ui}-${li}`} text={l.text} className={`whitespace-pre-line ${LINE_INDENT[l.depth] ?? ""}`} />
            )),
          )}
        </div>
      )}
      {target.cites.length > 0 && (
        <p className="mt-1.5 text-xs text-gray-400">{target.cites.join(", ")} 인용 · 국가법령정보센터 3단비교 기준</p>
      )}
    </section>
  );
}
