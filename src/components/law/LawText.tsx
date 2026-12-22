import Link from "next/link";
import type { LawArticle, LawDocument, LawHeading } from "@/lib/lawGoKr";
import type { ArticleRelated, RuleRef } from "@/lib/taxRules";
import MobileToc from "./MobileToc";
import PcToc from "./PcToc";
import LawFind from "./LawFind";
import { displayLineText, type DelegateLevel, type DelegationMap, type PhraseLink } from "@/lib/lawDelegation";
import DelegatedLine from "./DelegatedLine";
import { LawRefProvider, type LawRefDoc } from "./LawRefContext";
import type { RefLevel } from "@/lib/lawRefs";
import { ArticlePrecProvider, PrecBox, PrecChip, type PrecTarget } from "./ArticlePrecs";
import { BookmarkScope, BookmarkStar } from "@/components/bookmark/Bookmarks";
import { PrintPickBox, PrintPickProvider } from "./PrintPick";
import { HistoryBox, HistoryChip } from "./ArticleHistory";
import { QnaBox, QnaChip } from "./ArticleQna";
import UpcomingChip from "./changes/UpcomingChip";
import { HideWhenSide, SideLayout, SideTocButton, SideViewToggle } from "./SideView";
import { MemoBox, MemoChip, MemoGate, MemoOnlyToggle, MemoScope } from "@/components/memo/ArticleMemos";
import LawAddenda, { ADDENDA_ANCHOR } from "./LawAddenda";
import AnchorSettle from "./AnchorSettle";

const HEADING_CLS = [
  "text-xl font-bold text-gray-900", // 편
  "text-lg font-bold text-brand-900", // 장
  "text-base font-semibold text-gray-800", // 절
  "text-sm font-semibold text-gray-700", // 관
];

const LINE_INDENT = ["", "pl-5", "pl-10", "pl-14"];

/** 법령 본문: 왼쪽 목차(장·조), 오른쪽 조문. 조문마다 #a{번호} 앵커가 있다. */
export default function LawText({
  doc,
  related,
  delegations,
  delegationHrefs = {},
  refs,
  precs,
}: {
  doc: LawDocument;
  /** 조문별 판례 (색인이 있는 세법만): 조문 앵커 → 판례 수 */
  precs?: { target: PrecTarget; counts: Record<string, number> };
  /** 조문 인용 링크: 지금 문서의 단계와 같은 법령 묶음(법률·시행령·시행규칙) */
  refs?: { level: RefLevel; family: Partial<Record<RefLevel, LawRefDoc>> };
  /** 위임 문구 링크 (조문 앵커 → 줄 번호 → 링크) */
  delegations?: DelegationMap;
  /** 시행령·시행규칙 탭 주소 */
  delegationHrefs?: Partial<Record<DelegateLevel, string>>;
  /** 조문 앵커 → 관련 통칙·집행기준 (법률·시행령 화면), 각 목록 화면 주소와 이름 */
  related?: { byArticle: Record<string, ArticleRelated>; rulesPath?: string; execPath?: string; rulesLabel?: string; menuId?: string };
}) {
  const articles = doc.items.filter((i): i is LawArticle => i.kind === "article");
  const live = articles.filter((a) => !a.deleted);
  // 목차 맨 아래 "부칙" 묶음 (본문 끝 부칙으로 간다)
  const addendaCount = doc.addenda?.length ?? 0;
  const tocTail = addendaCount
    ? [
        { kind: "heading" as const, key: "addenda-h", level: 0, text: "부칙" },
        { kind: "article" as const, key: ADDENDA_ANCHOR, anchor: ADDENDA_ANCHOR, label: "전체", title: `${addendaCount}건` },
      ]
    : [];
  return (
    <SideLayout
      menuId={related?.menuId}
      tocCount={articles.length}
      byArticle={related?.byArticle}
      labels={Object.fromEntries(live.map((a) => [a.anchor, `${a.label}${a.title ? `(${a.title})` : ""}`]))}
      rulesLabel={related?.rulesLabel ?? "기본통칙"}
      rulesPath={related?.rulesPath}
      execPath={related?.execPath}
      mobileToc={
      <MobileToc
        count={live.length}
        entries={[
          ...doc.items
            .filter((i) => i.kind === "heading" || !i.deleted)
            .map((i) =>
              i.kind === "heading"
                ? { kind: "heading" as const, level: i.level, text: i.text }
                : { kind: "article" as const, anchor: i.anchor, label: i.label, title: i.title },
            ),
          ...tocTail,
        ]}
      />
      }
      pcToc={
      <aside className="hidden lg:block">
        <div className="sticky top-[calc(var(--law-sticky-bottom,8rem)+1rem)] flex max-h-[calc(100vh-var(--law-sticky-bottom,8rem)-2rem)] flex-col rounded-xl border border-gray-200 bg-white p-3">
        <LawFind media="pc" anchors={articles.filter((a) => !a.deleted).map((a) => a.anchor)} />
        <nav aria-label="조문 목차" className="thin-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <PcToc
            caption={`목차 · ${articles.length}개 조문`}
            items={[
              ...doc.items
                .filter((i) => i.kind === "heading" || !i.deleted)
                .map((i) =>
                  i.kind === "heading"
                    ? { kind: "heading" as const, key: i.key, level: i.level, text: stripAmendNote(i.text) }
                    : { kind: "article" as const, key: i.key, anchor: i.anchor, label: i.label, title: i.title },
                ),
              ...tocTail,
            ]}
          />
        </nav>
        </div>
      </aside>

      }
    >
      <article className="min-w-0">
        <AnchorSettle />
        <LawFind media="mobile" anchors={articles.filter((a) => !a.deleted).map((a) => a.anchor)} />
        <LawRefProvider
          level={refs?.level ?? "law"}
          self={{ id: doc.id, name: doc.name }}
          anchors={articles.map((a) => a.anchor)}
          family={refs?.family ?? {}}
        >
        <PrintPickProvider
          docName={doc.name}
          labels={Object.fromEntries(articles.filter((a) => !a.deleted).map((a) => [a.anchor, a.label]))}
        >
        <BookmarkScope kind="article" match={{ prefix: `${doc.id}:` }}>
        <MemoScope prefix={`${doc.id}:`}>
        {/* 도구 줄: PC에서는 스크롤해도 위에 붙어 있어 어디서든 나란히 보기를 켜고 끄거나 목차를 열 수 있다 */}
        <div className="mb-2 flex justify-end gap-2 empty:hidden print:hidden lg:sticky lg:top-[var(--law-sticky-bottom,8rem)] lg:z-20 lg:bg-white lg:py-1.5">
          <SideTocButton />
          <SideViewToggle />
          <MemoOnlyToggle />
        </div>
        {doc.items.map((item, idx) =>
          item.kind === "heading" ? (
            // 장·절·관 제목은 조문키가 서로 같을 수 있어(다음 조문 키를 함께 씀) 순번을 붙인다
            <MemoGate key={`${item.key}#${idx}`}>
              <Heading item={item} />
            </MemoGate>
          ) : (
            <MemoGate key={item.key} refKey={`${doc.id}:${item.anchor}`}>
            <Article
              item={item}
              doc={doc}
              related={related?.byArticle[item.anchor]}
              relatedPaths={related}
              links={delegations?.[item.anchor]}
              hrefs={delegationHrefs}
              precs={precs && precs.counts[item.anchor] ? { target: precs.target, count: precs.counts[item.anchor] } : undefined}
            />
            </MemoGate>
          ),
        )}
        <MemoGate>
          <LawAddenda doc={doc} />
        </MemoGate>
        </MemoScope>
        </BookmarkScope>
        </PrintPickProvider>
        </LawRefProvider>
      </article>
    </SideLayout>
  );
}

/**
 * 법령ID(숫자)일 때만 조문 연혁·시행 예정·Q&A 칩을 단다. 행정규칙(고시)은 "admrul-…" id 라
 * 법령 연혁 API 로 조회할 수 없고, Q&A 근거(/api/law-qna)도 법령 조문만 받는다 (회계 메뉴의 중소기업회계기준 등).
 */
function isLawId(id: string): boolean {
  return /^\d+$/.test(id);
}

function Heading({ item }: { item: LawHeading }) {
  return <h2 className={`${HEADING_CLS[item.level] ?? HEADING_CLS[1]} mt-10 mb-4 first:mt-0`}>{item.text}</h2>;
}

function Article({
  item,
  doc,
  related,
  relatedPaths,
  links,
  hrefs,
  precs,
}: {
  item: LawArticle;
  doc: Pick<LawDocument, "id" | "name">;
  precs?: { target: PrecTarget; count: number };
  related?: ArticleRelated;
  relatedPaths?: { rulesPath?: string; execPath?: string; rulesLabel?: string };
  links?: Record<number, PhraseLink[]>;
  hrefs: Partial<Record<DelegateLevel, string>>;
}) {
  if (item.deleted) {
    return (
      <section id={item.anchor} className="scroll-mt-[calc(var(--law-sticky-bottom,8rem)+3.5rem)] lg:scroll-mt-[calc(var(--law-sticky-bottom,8rem)+1rem)] py-2 text-sm text-gray-400">
        {item.lines[0]?.text ?? `${item.label} 삭제`}
      </section>
    );
  }
  const section = (
    <section id={item.anchor} className="law-article scroll-mt-[calc(var(--law-sticky-bottom,8rem)+3.5rem)] lg:scroll-mt-[calc(var(--law-sticky-bottom,8rem)+1rem)] border-b border-gray-100 py-5">
      <h3 className="mb-2 font-semibold text-gray-900">
        <PrintPickBox anchor={item.anchor} label={item.label} />
        <a href={`#${item.anchor}`} className="hover:text-brand-700">
          {item.label}
          {item.title && <span className="ml-1">({item.title})</span>}
        </a>
        {isLawId(doc.id) && <UpcomingChip lawId={doc.id} anchor={item.anchor} />}
        <BookmarkStar
          item={{
            kind: "article",
            refKey: `${doc.id}:${item.anchor}`,
            title: `${doc.name} ${item.label}${item.title ? `(${item.title})` : ""}`,
            hash: item.anchor,
          }}
        />
        <MemoChip refKey={`${doc.id}:${item.anchor}`} label={item.label} />
        {precs && <PrecChip />}
        {isLawId(doc.id) && <HistoryChip lawId={doc.id} anchor={item.anchor} />}
        {isLawId(doc.id) && <QnaChip docId={doc.id} anchor={item.anchor} />}
      </h3>
      <MemoBox
        refKey={`${doc.id}:${item.anchor}`}
        title={`${doc.name} ${item.label}${item.title ? `(${item.title})` : ""}`}
        hash={item.anchor}
      />
      {isLawId(doc.id) && <HistoryBox lawId={doc.id} anchor={item.anchor} label={item.label} />}
      {isLawId(doc.id) && <QnaBox docId={doc.id} anchor={item.anchor} />}
      {/* 칩 바로 아래에 펼쳐 긴 조문에서도 누른 자리에서 바로 보이게 한다 */}
      {precs && <PrecBox target={precs.target} anchor={item.anchor} articleLabel={item.label} />}
      <div className="space-y-1.5 text-[15px] leading-relaxed text-gray-700 [overflow-wrap:anywhere]">
        {item.lines.map((line, i) => {
          // 첫 줄의 "제n조(제목)" 머리말은 위 제목과 겹치므로 뺀다
          const text = displayLineText(line, i);
          // 머리말만 있던 첫 줄(①로 시작하는 조문)은 빈 문단이 되어 ① 위에 줄 간격만 더하므로 찍지 않는다. links[i] 짝을 지키려고 index는 그대로 둔다.
          if (!text.trim() && !line.figs?.length) return null;
          const cls = `whitespace-pre-line ${LINE_INDENT[line.depth] ?? ""}`;
          return <DelegatedLine key={i} text={text} figs={line.figs} className={cls} links={links?.[i]} hrefs={hrefs} articleLabel={item.label} />;
        })}
      </div>
      {item.note && <p className="mt-2 text-xs text-gray-400">{item.note}</p>}
      {/* 나란히 보기를 켜면 오른쪽 칸이 같은 내용을 보여 주므로 접힘 줄은 숨긴다 */}
      <HideWhenSide>
        {related?.rules && relatedPaths?.rulesPath && (
          <RelatedBox label={`관련 ${relatedPaths.rulesLabel ?? "기본통칙"}`} items={related.rules} path={relatedPaths.rulesPath} />
        )}
        {related?.exec && relatedPaths?.execPath && <RelatedBox label="관련 집행기준" items={related.exec} path={relatedPaths.execPath} />}
      </HideWhenSide>
    </section>
  );
  return precs ? (
    <ArticlePrecProvider count={precs.count} anchor={item.anchor}>
      {section}
    </ArticlePrecProvider>
  ) : (
    section
  );
}

function RelatedBox({ label, items, path }: { label: string; items: RuleRef[]; path: string }) {
  return (
    <details className="mt-3 rounded-lg bg-brand-50/60 px-3 py-2 text-sm print:hidden">
      <summary className="cursor-pointer text-brand-800">
        {label} {items.length}개
      </summary>
      <ul className="mt-2 space-y-1">
        {items.map((r) => (
          <li key={r.anchor}>
            <Link href={`${path}#${r.anchor}`} className="text-gray-700 hover:text-brand-700">
              <span className="mr-2 text-brand-700">{r.no}</span>
              {r.title}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

function stripAmendNote(text: string): string {
  return text.replace(/\s*<[^>]*>\s*$/, "");
}
