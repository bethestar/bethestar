// 조문 인용(lawRefs.findArticleRefs 결과)이 어느 문서의 어느 조문을 가리키는지 정한다.
// 화면(DelegatedLine)과 링크 점검 스크립트(scripts/check-law-links.mts)가 같은 규칙을 쓰도록 따로 둔다. 런타임 의존성 없음.
import type { ArticleRef, RefLevel } from "./lawRefs.ts";

export interface RefDocInfo {
  id: string;
  name: string;
  /** 그 법령 탭 주소. 사이트에 화면이 없는 법령이면 비워 두고, 펼친 상자는 /api/law-article 이 알려 주는 주소를 쓴다. */
  href?: string;
}

export interface RefContextInfo {
  level: RefLevel;
  self: { id: string; name: string };
  anchors: Set<string>;
  family: Partial<Record<RefLevel, RefDocInfo>>;
  nested?: boolean;
  selfHref?: string;
}

/** 링크 점검에서 열리지 않는 것으로 나온 인용 (src/data/lawRefSkip.ts) */
export interface RefSkip {
  names: string[];
  missing: string[];
}

/** /api/law-article 이 받는 법령명 (이 밖의 글자가 섞이면 400) */
const NAME_OK = /^[가-힣A-Za-z0-9·ㆍ\s.,()]+$/;

export type ResolvedRef = {
  docId?: string;
  name?: string;
  href?: string;
  anchor: string;
  hang?: number;
  ho?: string;
  mok?: string;
  /** 이어진 항들 ("제2항 및 제3항") */
  hangs?: number[];
  /** 이어진 호들 ("제1호 및 제2호") */
  hos?: string[];
  /**
   * 같은 문서 안 인용("제n조")으로 읽은 것. 상위법을 가리키는데 자기 문서로 읽힌 경우가 있어
   * (근로기준법 시행령의 "제52조제1항" 등) 없는 항·호 안내는 하지 않는다.
   */
  self?: boolean;
};

const NORM = (s: string) => s.replace(/\s+/g, "");

/**
 * 인용이 가리키는 문서를 정한다. 지금 문서에 없는 조문이거나 문서를 모르면 undefined (링크 안 함).
 * skip 을 주면 링크 점검에서 열리지 않는 것으로 나온 법령명·조문도 링크하지 않는다 (점검 스크립트는 주지 않는다).
 */
export function resolveRef(r: ArticleRef, ctx: RefContextInfo, skip?: { names: Set<string>; missing: Set<string> }): ResolvedRef | undefined {
  const out = resolveRaw(r, ctx);
  if (!out || !skip) return out;
  const name = out.name ?? (out.docId === ctx.self.id ? ctx.self.name : Object.values(ctx.family).find((d) => d?.id === out.docId)?.name);
  if (!name) return out;
  const n = NORM(name);
  if (skip.names.has(n) || skip.missing.has(`${n}|${out.anchor}`)) return undefined;
  return out;
}

function resolveRaw(r: ArticleRef, ctx: RefContextInfo): ResolvedRef | undefined {
  const anchor = `a${r.jo}`;
  const pos = { hang: r.hang, ho: r.ho, mok: r.mok, ...(r.hangs ? { hangs: r.hangs } : {}), ...(r.hos ? { hos: r.hos } : {}) };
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
  if (t.kind === "self") return ctx.anchors.has(anchor) ? { docId: ctx.self.id, href: selfHref, anchor, ...pos, self: true } : undefined;
  if (t.kind === "family") {
    const d = ctx.family[t.level];
    if (!d) return undefined;
    if (d.id === ctx.self.id) return ctx.anchors.has(anchor) ? { docId: d.id, href: selfHref, anchor, ...pos } : undefined;
    return { docId: d.id, href: d.href, anchor, ...pos };
  }
  // 표 안 글자(│)가 섞였거나 법령명이 아닌 긴 이름은 API 가 받지 않으므로 링크하지 않는다.
  if (t.name.length > 60 || !NAME_OK.test(t.name)) return undefined;
  return { name: t.name, anchor, ...pos };
}
