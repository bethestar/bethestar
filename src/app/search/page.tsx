import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  type LawHitList,
  lawApiConfigured,
  lawPublicUrl,
  NO_TRIBUNAL_NAME,
  searchCasesByCourt,
  searchInterpretations,
  searchLaws,
  searchTribunal,
  searchTribunalAllTerms,
  searchTribunalKept,
  searchTribunalTitleTerms,
  type CaseList,
  type InterpList,
  type LawHit,
  type TribunalList,
  type TribunalMultiList,
} from "@/lib/lawGoKr";
import { iGa } from "@/lib/josa";
import {
  CASE_COURTS,
  INTERP_AGENCIES,
  SEARCH_TYPES,
  cleanQuery,
  queryTerms,
  searchPosts,
  searchArticles,
  searchOtherLaws,
  siteLawHref,
  sortLawsForSite,
  strictCaseQuery,
  caseQueryGroups,
  tribunalClaimQuery,
  type ArticleHit,
  type CaseCourtTab,
  type InterpAgencyTab,
  type SearchType,
} from "@/lib/siteSearch";
import PostList from "@/components/community/PostList";
import Highlight from "@/components/search/Highlight";
import CaseSnippet from "@/components/search/CaseSnippet";
import { SnippetSkeleton } from "@/components/search/SnippetText";
import { SNIPPET_SIZES } from "@/lib/caseSnippet";
import { readyCalculators } from "@/lib/menuData";
import { WORK_TOOLS } from "@/lib/workTools";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export const metadata = { title: "검색 | 세무인", robots: { index: false, follow: false } };

const PREVIEW = 5; // 통합검색에서 분야별로 보여 줄 개수
const PER_PAGE = 20;
const TITLE_TOP = 3; // 판례 첫 쪽 맨 위에 보일 제목(사건명) 일치 개수
const TITLE_FETCH = 10; // 제목 일치를 고르려고 받아 보는 개수
/** 판례 결과 아래 발췌 분량 (검색어 앞뒤 글자 수·줄 수). */
const SNIPPET = SNIPPET_SIZES.two;

function one(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function href(q: string, type: SearchType, extra: Record<string, string | number> = {}): string {
  const sp = new URLSearchParams({ q });
  if (type !== "all") sp.set("type", type);
  for (const [k, v] of Object.entries(extra)) sp.set(k, String(v));
  return `/search?${sp}`;
}

/** 판례 목록이 받는 출처: 판례 탭의 법원 칩 + 조세심판원 탭. */
type CaseSource = CaseCourtTab | "tribunal";
const SOURCE_LABEL: Record<CaseSource, string> = { supreme: "대법원", lower: "하급심", tribunal: "조세심판원" };

/** /search?q=검색어&type=all|law|case|tribunal|interp|post&court=supreme|lower&agency=nts|moef|mois&page=1
 *  (예전 주소 type=case&court=tribunal 은 조세심판원 탭으로 본다) */
export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const q = cleanQuery(one(sp.q));
  const typeRaw = one(sp.type);
  const courtRaw = one(sp.court);
  const type: SearchType =
    typeRaw === "case" && courtRaw === "tribunal"
      ? "tribunal"
      : SEARCH_TYPES.some((t) => t.id === typeRaw)
        ? (typeRaw as SearchType)
        : "all";
  const court: CaseCourtTab = CASE_COURTS.some((c) => c.id === courtRaw) ? (courtRaw as CaseCourtTab) : "supreme";
  const agencyRaw = one(sp.agency);
  const agency: InterpAgencyTab = INTERP_AGENCIES.some((a) => a.id === agencyRaw) ? (agencyRaw as InterpAgencyTab) : "nts";
  const page = Math.max(1, Math.min(200, parseInt(one(sp.page) || "1", 10) || 1));
  const terms = queryTerms(q);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 pt-6 sm:px-6 sm:pt-8">
      {q ? (
        <h1 className="mb-3 text-xl sm:text-2xl font-bold text-gray-900">
          <span className="text-brand-700">&ldquo;{q}&rdquo;</span> 검색 결과
        </h1>
      ) : (
        <h1 className="mb-3 text-xl sm:text-2xl font-bold text-gray-900">검색</h1>
      )}

      {/* 분야 탭 */}
      <nav aria-label="검색 분야" className="-mx-4 sm:mx-0 mb-6 overflow-x-auto border-b border-gray-200 px-4 sm:px-0">
        <ul className="flex gap-1 whitespace-nowrap">
          {SEARCH_TYPES.map((t) => (
            <li key={t.id}>
              <Link
                href={href(q, t.id)}
                aria-current={t.id === type ? "page" : undefined}
                className={`inline-flex h-11 items-center border-b-2 px-4 text-[15px] font-semibold ${
                  t.id === type ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                {t.id === "all" ? "통합검색" : t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {!q ? (
        <SearchHelp />
      ) : type === "all" ? (
        <div className="space-y-10">
          <ToolMatches q={q} terms={terms} />
          <Section title="법령" more={href(q, "law")}>
            <Suspense fallback={<Loading />}>
              <LawPreview q={q} terms={terms} />
            </Suspense>
          </Section>
          <Section title="판례" more={href(q, "case")}>
            <SubHead title="대법원" more={href(q, "case")} />
            <Suspense fallback={<Loading />}>
              <CaseResults q={q} terms={terms} court="supreme" page={1} perPage={PREVIEW} />
            </Suspense>
            <SubHead title="하급심" more={href(q, "case", { court: "lower" })} />
            <Suspense fallback={<Loading />}>
              <CaseResults q={q} terms={terms} court="lower" page={1} perPage={PREVIEW} />
            </Suspense>
          </Section>
          <Section title="조세심판원" more={href(q, "tribunal")}>
            <Suspense fallback={<Loading />}>
              <CaseResults q={q} terms={terms} court="tribunal" page={1} perPage={PREVIEW} />
            </Suspense>
          </Section>
          <Section title="해석" more={href(q, "interp")}>
            <SubHead title="국세청" more={href(q, "interp")} />
            <Suspense fallback={<Loading />}>
              <InterpResults q={q} terms={terms} agency="nts" page={1} perPage={PREVIEW} />
            </Suspense>
            <SubHead title="기획재정부" more={href(q, "interp", { agency: "moef" })} />
            <Suspense fallback={<Loading />}>
              <InterpResults q={q} terms={terms} agency="moef" page={1} perPage={PREVIEW} />
            </Suspense>
            <SubHead title="행정안전부(지방세)" more={href(q, "interp", { agency: "mois" })} />
            <Suspense fallback={<Loading />}>
              <InterpResults q={q} terms={terms} agency="mois" page={1} perPage={PREVIEW} />
            </Suspense>
          </Section>
          <Section title="커뮤니티 글" more={href(q, "post")}>
            <Suspense fallback={<Loading />}>
              <PostResults q={q} page={1} perPage={PREVIEW} />
            </Suspense>
          </Section>
          <SearchTip />
        </div>
      ) : type === "law" ? (
        <Suspense key={`law-${q}-${page}`} fallback={<Loading />}>
          <LawFull q={q} terms={terms} page={page} />
        </Suspense>
      ) : type === "case" ? (
        <>
          <Chips
            items={CASE_COURTS.map((c) => ({ label: c.label, href: href(q, "case", c.id === "supreme" ? {} : { court: c.id }), on: c.id === court }))}
          />
          <Suspense key={`case-${court}-${q}-${page}`} fallback={<Loading />}>
            <CaseResults q={q} terms={terms} court={court} page={page} perPage={PER_PAGE} paged />
          </Suspense>
        </>
      ) : type === "tribunal" ? (
        <Suspense key={`tribunal-${q}-${page}`} fallback={<Loading />}>
          <CaseResults q={q} terms={terms} court="tribunal" page={page} perPage={PER_PAGE} paged />
        </Suspense>
      ) : type === "interp" ? (
        <>
          <Chips
            items={INTERP_AGENCIES.map((a) => ({ label: a.label, href: href(q, "interp", a.id === "nts" ? {} : { agency: a.id }), on: a.id === agency }))}
          />
          <Suspense key={`interp-${agency}-${q}-${page}`} fallback={<Loading />}>
            <InterpResults q={q} terms={terms} agency={agency} page={page} perPage={PER_PAGE} paged />
          </Suspense>
        </>
      ) : (
        <Suspense key={`post-${q}-${page}`} fallback={<Loading />}>
          <PostResults q={q} page={page} perPage={PER_PAGE} paged />
        </Suspense>
      )}
    </div>
  );
}

// ───────────── 공통 ─────────────

/** 검색어와 이름이 맞는 계산기·실무 도구를 통합검색 맨 위 한 줄로 보여 준다 (예: "업무용승용차" → 업무용승용차 비용 계산기). */
const TOOL_ITEMS: { label: string; href: string; alias?: string }[] = [
  ...readyCalculators.map((c) => ({ label: c.label, href: `/calculator/${c.id}`, alias: c.alias })),
  ...WORK_TOOLS.map((t) => ({ label: t.label, href: t.href })),
];
const squash = (s: string) => s.replace(/\s/g, "").toLowerCase();
/** 이름에서 "계산기·판정" 같은 꼬리를 뗀 핵심 말 (검색어 안에 들어 있으면 맞는 것으로 본다) */
const toolStem = (label: string) => squash(label.replace(/\s*(비용\s*)?(계산기|판정|일괄조회|도우미|사전)$/, ""));

const GENERIC = new Set(["계산기", "계산법", "판정", "일괄조회", "실무도구"]);

function ToolMatches({ q, terms }: { q: string; terms: string[] }) {
  const nq = squash(q);
  const words = terms.map(squash).filter((t) => t.length >= 3 && !GENERIC.has(t));
  const hits = TOOL_ITEMS.filter((t) => {
    return [t.label, ...(t.alias ? [t.alias] : [])].some((name) => {
      const label = squash(name);
      const stem = toolStem(name);
      return label.includes(nq) || (stem.length >= 3 && nq.includes(stem)) || words.some((w) => label.includes(w));
    });
  }).slice(0, 4);
  if (hits.length === 0) return null;
  return (
    <div className="-mt-2 flex flex-wrap items-center gap-2 text-sm">
      <span className="text-gray-500">바로 쓰는 도구</span>
      {hits.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 font-medium text-brand-700 hover:bg-brand-100"
        >
          {t.label} <span aria-hidden="true">&rarr;</span>
        </Link>
      ))}
    </div>
  );
}

function Section({ title, more, children }: { title: string; more: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between border-b-2 border-gray-900 pb-2">
        <h2 className="text-lg font-bold text-gray-900">{title}</h2>
        <Link href={more} className="text-sm font-semibold text-brand-700 hover:underline">
          모두보기 &rarr;
        </Link>
      </div>
      {children}
    </section>
  );
}

/** 통합검색 한 분야 안의 작은 제목(예: 판례 › 대법원). */
function SubHead({ title, more }: { title: string; more: string }) {
  return (
    <div className="mt-4 flex items-center justify-between first:mt-2">
      <h3 className="text-sm font-bold text-gray-700">{title}</h3>
      <Link href={more} className="text-xs font-semibold text-gray-500 hover:text-brand-700">
        더보기
      </Link>
    </div>
  );
}

function Chips({ items }: { items: { label: string; href: string; on: boolean }[] }) {
  return (
    <ul className="mb-5 flex flex-wrap gap-2">
      {items.map((c) => (
        <li key={c.label}>
          <Link
            href={c.href}
            aria-current={c.on ? "true" : undefined}
            className={`inline-flex h-9 items-center rounded-full border px-4 text-sm font-semibold ${
              c.on ? "border-brand-600 bg-brand-600 text-white" : "border-gray-300 text-gray-600 hover:border-brand-400 hover:text-brand-700"
            }`}
          >
            {c.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Loading() {
  return <p className="py-6 text-sm text-gray-400">찾는 중…</p>;
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="py-6 text-sm text-gray-500">{children}</p>;
}

function Count({ n }: { n: number }) {
  return <span className="text-sm font-normal text-gray-500">{n.toLocaleString("ko-KR")}건</span>;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "검색하지 못했어요.";
}

function Pager({ q, type, page, total, perPage, extra = {} }: {
  q: string;
  type: SearchType;
  page: number;
  total: number;
  perPage: number;
  extra?: Record<string, string>;
}) {
  const last = Math.min(200, Math.max(1, Math.ceil(total / perPage)));
  if (last <= 1) return null;
  const start = Math.max(1, Math.min(page - 2, last - 4));
  const pages = Array.from({ length: Math.min(5, last) }, (_, i) => start + i);
  const cls = "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-3 text-sm";
  return (
    <nav aria-label="페이지" className="mt-6 flex flex-wrap items-center justify-center gap-1">
      {page > 1 && (
        <Link href={href(q, type, { ...extra, page: page - 1 })} className={`${cls} text-gray-600 hover:bg-gray-100`}>
          이전
        </Link>
      )}
      {pages.map((p) => (
        <Link
          key={p}
          href={href(q, type, { ...extra, page: p })}
          aria-current={p === page ? "page" : undefined}
          className={`${cls} ${p === page ? "bg-brand-600 font-bold text-white" : "text-gray-600 hover:bg-gray-100"}`}
        >
          {p}
        </Link>
      ))}
      {page < last && (
        <Link href={href(q, type, { ...extra, page: page + 1 })} className={`${cls} text-gray-600 hover:bg-gray-100`}>
          다음
        </Link>
      )}
    </nav>
  );
}

function SearchHelp() {
  return (
    <div className="rounded-xl bg-gray-50 p-6 text-[15px] leading-relaxed text-gray-700">
      <p className="mb-2 font-semibold text-gray-900">검색어를 입력해 주세요.</p>
      <SearchTipText />
    </div>
  );
}

function SearchTip() {
  return (
    <div className="rounded-xl bg-gray-50 p-5 text-sm leading-relaxed text-gray-600">
      <SearchTipText />
    </div>
  );
}

function SearchTipText() {
  return (
    <ul className="list-disc space-y-1 pl-5">
      <li>
        띄어 쓴 단어는 <b>모두 들어간 결과</b>만 찾아요. 예) <code>양도소득세 비과세</code>
      </li>
      <li>
        큰따옴표로 묶으면 <b>그 문구 그대로</b> 찾아요. 예) <code>&quot;1세대 1주택&quot;</code>
      </li>
      <li>
        법령·판례·조세심판원 결정·해석은 국가법령정보센터에서, 커뮤니티 글은 세무인 게시판에서 찾아요. 판례·결정·해석은 최신순이에요.
      </li>
      <li>해석은 국세청·기획재정부·행정안전부 해석의 제목과 본문에서 찾아요. 국세청 해석 본문은 국세법령정보시스템에서 열려요.</li>
    </ul>
  );
}

// ───────────── 법령 ─────────────

const LAW_SORT_WINDOW = 100; // 앞 100건은 한꺼번에 받아 세무인 메뉴 법령을 위로 올린다(API 최대 display).

/** 법령 검색 한 쪽. 앞 100건 안의 쪽은 세무인 메뉴 법령을 먼저 오도록 다시 정렬해 잘라 쓴다. */
async function lawPage(q: string, scope: "name" | "body", page: number, perPage: number): Promise<LawHitList> {
  if (page * perPage <= LAW_SORT_WINDOW) {
    const all = await searchLaws(q, scope, 1, LAW_SORT_WINDOW);
    const sorted = sortLawsForSite(all.items);
    return { total: all.total, page, perPage, items: sorted.slice((page - 1) * perPage, page * perPage) };
  }
  return searchLaws(q, scope, page, perPage);
}

function LawRow({ hit, terms, matched }: { hit: LawHit; terms: string[]; matched: "name" | "body" }) {
  const inSite = siteLawHref(hit.id);
  const link = inSite ?? lawPublicUrl(hit.name);
  return (
    <li className="border-b border-gray-100 py-3 last:border-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {inSite ? (
          <Link href={link} className="text-[15px] font-semibold text-gray-900 hover:text-brand-700">
            <Highlight text={hit.name} terms={terms} />
          </Link>
        ) : (
          <a href={link} target="_blank" rel="noopener noreferrer" className="text-[15px] font-semibold text-gray-900 hover:text-brand-700">
            <Highlight text={hit.name} terms={terms} />
            <span className="ml-1 text-xs font-normal text-gray-400">국가법령정보센터 ↗</span>
          </a>
        )}
        <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${matched === "name" ? "bg-brand-50 text-brand-700" : "bg-gray-100 text-gray-600"}`}>
          {matched === "name" ? "법령명" : "조문 내용"}
        </span>
      </div>
      <p className="mt-1 text-xs text-gray-500">
        {[hit.kind, hit.ministry, hit.effectiveAt && `${hit.effectiveAt} 시행`].filter(Boolean).join(" · ")}
      </p>
    </li>
  );
}

function ArticleRow({ hit, terms }: { hit: ArticleHit; terms: string[] }) {
  return (
    <li className="border-b border-gray-100 py-3 last:border-0">
      <Link href={hit.href} className="group block">
        <p className="text-[15px] font-semibold text-gray-900 group-hover:text-brand-700">
          <span className="text-gray-500">{hit.lawName}</span> {hit.label}
          {hit.title && (
            <>
              {"("}
              <Highlight text={hit.title} terms={terms} />
              {")"}
            </>
          )}
        </p>
        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-gray-600">
          <Highlight text={hit.snippet} terms={terms} />
        </p>
      </Link>
    </li>
  );
}

/** 통합검색: 검색어가 들어간 조문 5건. 법령 이름이 검색어와 같으면 그 법령도 맨 위에. */
async function LawPreview({ q, terms }: { q: string; terms: string[] }) {
  if (!lawApiConfigured()) return <Notice>국가법령정보 API가 설정되지 않았어요.</Notice>;
  let byName, articles;
  try {
    [byName, articles] = await Promise.all([lawPage(q, "name", 1, 3), searchArticles(q)]);
  } catch (err) {
    return <Notice>{errorText(err)}</Notice>;
  }
  if (!byName.items.length && !articles.hits.length) return <Notice>검색어가 들어간 조문이 없어요.</Notice>;
  return (
    <>
      <p className="pt-2 text-sm text-gray-500">
        조문 {articles.hits.length.toLocaleString("ko-KR")}건{articles.hits.length >= 300 ? " 이상" : ""} · 세무인 세법·기타법 기준
      </p>
      <ul>
        {byName.items.map((h) => (
          <LawRow key={`name-${h.id}`} hit={h} terms={terms} matched="name" />
        ))}
        {articles.hits.slice(0, PREVIEW).map((h) => (
          <ArticleRow key={h.href} hit={h} terms={terms} />
        ))}
      </ul>
    </>
  );
}

/** 법령 모두보기: 법령명 일치(1쪽에만) + 조문 단위 결과(쪽 나눔) + 세무인에 없는 법령(1쪽에만). */
async function LawFull({ q, terms, page }: { q: string; terms: string[]; page: number }) {
  if (!lawApiConfigured()) return <Notice>국가법령정보 API가 설정되지 않았어요.</Notice>;
  let byName, articles;
  try {
    [byName, articles] = await Promise.all([
      page === 1 ? lawPage(q, "name", 1, PER_PAGE) : Promise.resolve(null),
      searchArticles(q),
    ]);
  } catch (err) {
    return <Notice>{errorText(err)}</Notice>;
  }
  const pageHits = articles.hits.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  return (
    <div className="space-y-10">
      {byName && byName.items.length > 0 && (
        <section>
          <h2 className="mb-1 flex items-baseline gap-2 border-b-2 border-gray-900 pb-2 text-lg font-bold text-gray-900">
            법령명에 들어간 법령 <Count n={byName.total} />
          </h2>
          <ul>
            {byName.items.map((h) => (
              <LawRow key={h.id} hit={h} terms={terms} matched="name" />
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="mb-1 flex items-baseline gap-2 border-b-2 border-gray-900 pb-2 text-lg font-bold text-gray-900">
          검색어가 들어간 조문 <Count n={articles.hits.length} />
        </h2>
        <p className="pt-2 text-xs text-gray-500">
          세무인 세법·기타법 메뉴의 법령에서 찾았어요. 조문 제목에 검색어가 있는 조문, 검색어가 많이 나오는 조문 순이에요.
        </p>
        {pageHits.length ? (
          <ul>
            {pageHits.map((h) => (
              <ArticleRow key={h.href} hit={h} terms={terms} />
            ))}
          </ul>
        ) : (
          <Notice>검색어가 모두 들어간 조문이 없어요.</Notice>
        )}
        <Pager q={q} type="law" page={page} total={articles.hits.length} perPage={PER_PAGE} />
      </section>
      {page === 1 && (
        <Suspense fallback={null}>
          <OtherLaws q={q} terms={terms} />
        </Suspense>
      )}
    </div>
  );
}

/** 세무인에 없는 법령: 법제처 본문검색. 조문 결과를 먼저 보여 주고 이 부분은 따로 늦게 뜬다. */
async function OtherLaws({ q, terms }: { q: string; terms: string[] }) {
  let laws;
  try {
    laws = await searchOtherLaws(q);
  } catch {
    return null;
  }
  if (!laws.length) return null;
  return (
    <section>
      <h2 className="mb-1 flex items-baseline gap-2 border-b-2 border-gray-900 pb-2 text-lg font-bold text-gray-900">
        세무인에 없는 법령 <Count n={laws.length} />
      </h2>
      <p className="pt-2 text-xs text-gray-500">조문 내용에 검색어가 들어간 법령이에요. 국가법령정보센터에서 열려요.</p>
      <ul>
        {laws.map((h) => (
          <LawRow key={h.id} hit={h} terms={terms} matched="body" />
        ))}
      </ul>
    </section>
  );
}

// ───────────── 판례·심판례 ─────────────

async function CaseResults({ q, terms, court, page, perPage, paged = false }: {
  q: string;
  terms: string[];
  court: CaseSource;
  page: number;
  perPage: number;
  paged?: boolean;
}) {
  if (!lawApiConfigured()) return <Notice>국가법령정보 API가 설정되지 않았어요.</Notice>;
  // 낱말이 모두 그대로 들어간 결과만 (strictCaseQuery 설명 참조)
  const apiQ = strictCaseQuery(q) || q;
  const claimQ = court === "tribunal" ? tribunalClaimQuery(q) : "";
  // 심판원 검색은 여러 낱말을 한 문구로 찾아서(searchTribunalAllTerms 설명) 낱말이 둘 이상이면 따로 찾는다
  const groups = court === "tribunal" && !claimQ ? caseQueryGroups(q) : [];
  if (groups.length > 1) {
    // 본문까지 확인하면 최대 200건을 열어 20~40초 걸린다(2026-12-20 운영 실측).
    // 제목·청구번호로 바로 찾은 결정을 먼저 보여 주고, 본문 확인이 끝나면 전체 결과로 바꾼다.
    let quick: TribunalMultiList;
    try {
      quick = await searchTribunalTitleTerms(groups, page, perPage);
    } catch (err) {
      return <Notice>{errorText(err)}</Notice>;
    }
    const body = { court, q, terms, page, perPage, paged };
    return (
      <Suspense fallback={<CaseListBody {...body} data={quick} pending />}>
        <TribunalAllTerms {...body} groups={groups} />
      </Suspense>
    );
  }
  let data: CaseList | TribunalList;
  // 사건명이 맞는 판례 (첫 쪽 맨 위). 본문검색은 사건명을 찾지 못해 따로 찾는다.
  let titleHits: CaseList | undefined;
  try {
    if (court !== "tribunal" && page === 1) {
      // 가운뎃점이 든 사건명("건물인도·손해배상(기)")은 그대로 보내면 0건이고 빈칸으로 바꾸면 찾는다 (2026-12-22 실호출).
      const words = caseQueryGroups(q.replace(/[·ㆍ]/g, " "));
      const [body, title] = await Promise.all([
        searchCasesByCourt(apiQ, court, page, perPage),
        // 제목 검색만 실패하면 본문 결과는 그대로 보인다.
        searchCasesByCourt(words.join(" ") || q, court, 1, TITLE_FETCH, "title").catch(() => undefined),
      ]);
      data = body;
      // 판례명 검색은 사건번호가 맞은 판례·낱말이 일부만 맞은 판례도 돌려준다. 사건명에 낱말이 모두 든 것만 "제목 일치"로 둔다.
      const flat = (t: string) => t.replace(/[\s·ㆍ]/g, "");
      const keys = words.map(flat).filter(Boolean);
      const hits = title && keys.length ? title.items.filter((c) => keys.every((k) => flat(c.name).includes(k))) : [];
      if (title && hits.length) {
        // 법제처가 준 건수에는 사건명에 낱말이 다 들지 않은 판례도 섞인다("부당행위계산" 하급심 428건 중 앞 100건에 3건, 2026-12-22 실호출).
        // 받은 것을 모두 확인했고 걸러 낸 것이 없을 때만 건수를 적는다 (아니면 total 0).
        const exact = hits.length === title.items.length && title.total <= title.items.length;
        titleHits = { ...title, items: hits.slice(0, TITLE_TOP), total: exact ? title.total : 0 };
      }
    } else if (court !== "tribunal") {
      data = await searchCasesByCourt(apiQ, court, page, perPage);
    } else {
      const asked = claimQ ? searchTribunal(claimQ, page, perPage, { titleOnly: true }) : searchTribunal(apiQ, page, perPage);
      data = await asked.catch(async (err) => {
        // 법제처에 연결하지 못하면 보관해 둔 최근 결정에서 찾는다.
        const kept = await searchTribunalKept(claimQ ? [claimQ] : groups, page, perPage);
        if (!kept) throw err;
        return kept;
      });
    }
  } catch (err) {
    return <Notice>{errorText(err)}</Notice>;
  }
  return (
    <CaseListBody court={court} q={q} terms={terms} page={page} perPage={perPage} paged={paged} data={data} titleHits={titleHits} />
  );
}

async function TribunalAllTerms(props: Omit<CaseBodyProps, "data" | "pending"> & { groups: string[] }) {
  const { groups, ...body } = props;
  let data: TribunalMultiList;
  try {
    data = await searchTribunalAllTerms(groups, body.page, body.perPage);
  } catch (err) {
    return <Notice>{errorText(err)}</Notice>;
  }
  return <CaseListBody {...body} data={data} />;
}

interface CaseBodyProps {
  court: CaseSource;
  q: string;
  terms: string[];
  page: number;
  perPage: number;
  paged?: boolean;
  data: CaseList | TribunalList | TribunalMultiList;
  /** 본문 확인 전 제목 일치 결과(심판원 여러 낱말) */
  pending?: boolean;
  /** 사건명이 맞는 판례 (판례 첫 쪽 맨 위) */
  titleHits?: CaseList;
}

function CaseListBody({ court, q, terms, page, perPage, paged = false, data, pending = false, titleHits }: CaseBodyProps) {
  const label = SOURCE_LABEL[court];
  const multi = "pivot" in data ? (data as TribunalMultiList) : null;
  const since = multi?.since;
  const onlySince = "onlySince" in data ? data.onlySince : undefined;
  const searching = (
    <p className="pt-1 text-xs text-gray-400" role="status">
      <span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-brand-400 align-middle" aria-hidden />
      {since
        ? `${since} 이후 결정을 먼저 보여 드려요. 그 전 결정도 찾는 중이에요.`
        : `본문까지 찾는 중이에요${data.items.length ? ". 제목에서 찾은 결정을 먼저 보여 드려요." : "."}`}
    </p>
  );
  const top = titleHits?.items ?? [];
  const topIds = new Set(top.map((c) => c.id));
  // 제목 일치로 이미 보인 판례는 본문 결과에서 뺀다. 통합검색(쪽 없음)은 합쳐서 perPage 줄을 넘지 않게 하되 본문 결과를 2줄은 남긴다.
  let bodyCases = court === "tribunal" ? [] : (data as CaseList).items.filter((c) => !topIds.has(c.id));
  if (!paged && top.length) bodyCases = bodyCases.slice(0, Math.max(perPage - top.length, 2));
  const caseRows = [...top, ...bodyCases];
  if (!data.items.length && !top.length) {
    if (pending) return searching;
    return <Notice>{onlySince ? `국가법령정보센터에 연결되지 않아 ${onlySince} 이후 결정에서만 찾았고, 결과가 없어요.` : `${label} 결과가 없어요.`}</Notice>;
  }
  return (
    <>
      <p className="pt-2 text-sm text-gray-500">
        {label} {pending && !since ? "제목 일치 " : ""}
        {top.length ? (
          <>
            제목 일치 {titleHits!.total ? `${titleHits!.total.toLocaleString("ko-KR")}건` : `최신 ${top.length}건`}
            {titleHits!.total > top.length ? `(최신 ${top.length}건 표시)` : ""} · 본문 {data.total.toLocaleString("ko-KR")}건
          </>
        ) : (
          <>{data.total.toLocaleString("ko-KR")}건</>
        )}{" "}
        · 최신순
      </p>
      {pending && searching}
      {!pending && multi && multi.checked < multi.candidates && (
        <p className="pt-1 text-xs text-gray-400">
          {since ? `${since} 이후 결정은 모두 찾았고, 그 전은 ` : ""}‘{multi.pivot}’{iGa(multi.pivot)} 들어간 결정 {multi.candidates.toLocaleString("ko-KR")}건 중 최신 {multi.checked.toLocaleString("ko-KR")}건에서 찾았어요.
        </p>
      )}
      {onlySince && (
        <p className="pt-1 text-xs text-gray-400">국가법령정보센터에 연결되지 않아 {onlySince} 이후 결정에서만 찾았어요.</p>
      )}
      <ul>
        {court === "tribunal"
          ? (data as TribunalList).items.map((d) => (
              <li key={d.id} className="border-b border-gray-100 py-3 last:border-0">
                <Link href={`/search/tribunal/${d.id}${d.claimNo ? `?no=${encodeURIComponent(d.claimNo)}` : ""}`} className="text-[15px] font-semibold text-gray-900 hover:text-brand-700">
                  <Highlight text={d.name || NO_TRIBUNAL_NAME} terms={terms} />
                </Link>
                <p className="mt-1 text-xs text-gray-500">
                  {["조세심판원", d.claimNo, d.decidedAt && `${d.decidedAt} 의결`, d.kind].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))
          : caseRows.map((c) => (
              <li key={c.id} className="border-b border-gray-100 py-3 last:border-0" data-hit={topIds.has(c.id) ? "title" : "body"}>
                {c.hasDetail ? (
                  <Link href={`/search/case/${c.id}`} className="text-[15px] font-semibold text-gray-900 hover:text-brand-700">
                    <Highlight text={c.name} terms={terms} />
                  </Link>
                ) : (
                  <a href={c.publicUrl} target="_blank" rel="noopener noreferrer" className="text-[15px] font-semibold text-gray-900 hover:text-brand-700">
                    <Highlight text={c.name} terms={terms} />
                    <span className="ml-1 text-xs font-normal text-gray-400">국가법령정보센터 ↗</span>
                  </a>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  {[c.court, c.caseNo, c.date && `${c.date} 선고`, c.kind].filter(Boolean).join(" · ")}
                </p>
                {c.hasDetail && (
                  <Suspense fallback={<SnippetSkeleton lines={SNIPPET.lines} />}>
                    <CaseSnippet id={c.id} terms={terms} size={SNIPPET} />
                  </Suspense>
                )}
              </li>
            ))}
      </ul>
      {paged &&
        !pending &&
        (court === "tribunal" ? (
          <Pager q={q} type="tribunal" page={page} total={data.total} perPage={perPage} />
        ) : (
          <Pager q={q} type="case" page={page} total={data.total} perPage={perPage} extra={court === "supreme" ? {} : { court }} />
        ))}
    </>
  );
}

// ───────────── 해석 (국세청·기획재정부·행정안전부) ─────────────

async function InterpResults({ q, terms, agency, page, perPage, paged = false }: {
  q: string;
  terms: string[];
  agency: InterpAgencyTab;
  page: number;
  perPage: number;
  paged?: boolean;
}) {
  if (!lawApiConfigured()) return <Notice>국가법령정보 API가 설정되지 않았어요.</Notice>;
  const label = INTERP_AGENCIES.find((a) => a.id === agency)?.label ?? "";
  let data: InterpList;
  try {
    data = await searchInterpretations(agency, q, "new", page, perPage, true);
  } catch (err) {
    return <Notice>{errorText(err)}</Notice>;
  }
  if (!data.items.length) return <Notice>{label} 해석 결과가 없어요.</Notice>;
  return (
    <>
      <p className="pt-2 text-sm text-gray-500">
        {label} {data.total.toLocaleString("ko-KR")}건 · 제목·본문 · 최신순
      </p>
      <ul>
        {data.items.map((d) => {
          const meta = (
            <p className="mt-1 text-xs text-gray-500">
              {[d.agency || label, d.no, d.date && `${d.date} 해석`].filter(Boolean).join(" · ")}
            </p>
          );
          const title = <Highlight text={d.name} terms={terms} />;
          return (
            <li key={`${agency}-${d.id || d.no}`} className="border-b border-gray-100 py-3 last:border-0">
              {d.externalUrl ? (
                <a href={d.externalUrl} target="_blank" rel="noopener noreferrer" className="text-[15px] font-semibold text-gray-900 hover:text-brand-700">
                  {title}
                  <span className="ml-1 text-xs font-normal text-gray-400">{d.externalUrl.includes("moef.go.kr") ? "기획재정부" : "국세법령정보시스템"} ↗</span>
                </a>
              ) : agency === "mois" && /^\d{1,12}$/.test(d.id) ? (
                <Link href={`/tax/local-tax/rulings/mois/${d.id}`} className="text-[15px] font-semibold text-gray-900 hover:text-brand-700">
                  {title}
                </Link>
              ) : (
                <span className="text-[15px] font-semibold text-gray-900">{title}</span>
              )}
              {meta}
            </li>
          );
        })}
      </ul>
      {paged && <Pager q={q} type="interp" page={page} total={data.total} perPage={perPage} extra={agency === "nts" ? {} : { agency }} />}
    </>
  );
}

// ───────────── 커뮤니티 ─────────────

async function PostResults({ q, page, perPage, paged = false }: { q: string; page: number; perPage: number; paged?: boolean }) {
  const data = await searchPosts(q, page, perPage);
  return (
    <>
      {data.total > 0 && <p className="pt-2 text-sm text-gray-500">{data.total.toLocaleString("ko-KR")}건 · 최신순</p>}
      {data.titleOnly && <p className="pt-1 text-xs text-gray-400">로그인하지 않아 글 제목에서만 찾았어요. 로그인하면 본문까지 찾습니다.</p>}
      <PostList posts={data.items} emptyText="이 검색어가 들어간 글이 없어요." compact={!paged} />
      {paged && <Pager q={q} type="post" page={page} total={data.total} perPage={perPage} />}
    </>
  );
}
