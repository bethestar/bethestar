// 조문 인용(lawRefs.findArticleRefs 결과)이 어느 문서의 어느 조문을 가리키는지 정한다.
// 화면(DelegatedLine)과 링크 점검 스크립트(scripts/check-law-links.mts)가 같은 규칙을 쓰도록 따로 둔다. 런타임 의존성 없음.
import type { ArticleRef, RefLevel } from "./lawRefs.ts";

export interface RefDocInfo {
  id: string;
  name: string;
  href: string;
}

export interface RefContextInfo {
  level: RefLevel;
  self: { id: string; name: string };
  anchors: Set<string>;
  family: Partial<Record<RefLevel, RefDocInfo>>;
  nested?: boolean;
  selfHref?: string;
}

export type ResolvedRef = { docId?: string; name?: string; href?: string; anchor: string; hang?: number; ho?: string; mok?: string };

const NORM = (s: string) => s.replace(/\s+/g, "");

/** 인용이 가리키는 문서를 정한다. 지금 문서에 없는 조문이거나 문서를 모르면 undefined (링크 안 함). */
export function resolveRef(r: ArticleRef, ctx: RefContextInfo): ResolvedRef | undefined {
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
