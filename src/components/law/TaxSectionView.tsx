import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { taxLaws } from "@/lib/menuData";
import {
  getLawDocument,
  lawApiConfigured,
  CASE_QUERY,
  TAX_LAW_IDS,
  type LawDocument,
  type LawLevel,
} from "@/lib/lawGoKr";
import LawText from "@/components/law/LawText";
import LawPageHeader from "@/components/law/LawPageHeader";
import TaxRuleText, { NoRulesNotice } from "@/components/law/TaxRuleText";
import { getExecStandards, getRelatedByArticle, getTaxRules, type ArticleRelated } from "@/lib/taxRules";
import AppendixList from "@/components/law/AppendixList";
import { RulingTabs, RulingsList, type RulingsState } from "@/components/law/RulingsView";
import { getPageLinks } from "@/lib/lawDelegationData";
import type { DelegationMap } from "@/lib/lawDelegation";
import { getPrecCounts } from "@/lib/lawPrecs";
import LawBodyFallbackNotice from "@/components/law/LawBodyFallbackNotice";
import OfficeRulesView from "@/components/law/OfficeRulesView";
import { getOfficeRule, getOfficeRuleRefs, hasOfficeRules } from "@/lib/officeRules";


const LEVEL_BY_SECTION: Record<string, LawLevel> = {
  law: "law",
  "enforcement-decree": "decree",
  "enforcement-rules": "rule",
};

/** 그 법에 보이는 탭 (사무처리규정은 규정이 붙은 법만) */
export function sectionsOf(law: (typeof taxLaws)[number]) {
  return law.sections.filter((s) => s.id !== "office-rules" || hasOfficeRules(law.id));
}

function resolve(lawId: string, subSection: string) {
  const law = taxLaws.find((l) => l.id === lawId);
  const section = law && sectionsOf(law).find((s) => s.id === subSection);
  const ids = TAX_LAW_IDS[lawId];
  if (!law || !section || !ids) notFound();
  return { law, section, ids };
}

export function taxSectionMetadata(lawId: string, subSection: string) {
  const law = taxLaws.find((l) => l.id === lawId);
  const section = law?.sections.find((s) => s.id === subSection);
  if (!law || !section) return {};
  return { title: `${law.label} ${section.label} | 세무인` };
}

/** 인쇄·PDF 버튼: 법·시행령·시행규칙·통칙·집행기준 탭만 (판례 목록·별표·서식은 목록이라 두지 않는다). */
function printInfo(lawLabel: string, sectionLabel: string, subSection: string, ids: (typeof TAX_LAW_IDS)[string]) {
  const level = LEVEL_BY_SECTION[subSection];
  if (level) return { fileName: ids[level].name, source: "국가법령정보센터(www.law.go.kr)" };
  if (subSection === "general-rules" || subSection === "execution-standards" || subSection === "office-rules") return { fileName: `${lawLabel} ${sectionLabel}` };
  return undefined;
}

const DEFAULT_RULINGS: RulingsState = { tab: "supreme", sort: "new", size: 20, q: "" };

/** 세목별 법령 화면 (법·시행령·시행규칙·통칙·판례·집행기준·별표·서식 탭). */
export default async function TaxSectionView({
  lawId,
  subSection,
  page = 1,
  rulings,
  officeSlug,
}: {
  lawId: string;
  subSection: string;
  page?: number;
  /** 사무처리규정 탭에서 고른 규정 번호 (없으면 첫 규정) */
  officeSlug?: string;
  /** 예규·판례 탭의 분류·정렬 */
  rulings?: RulingsState;
}) {
  const { law, section, ids } = resolve(lawId, subSection);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <LawPageHeader
        crumbs={[
          { href: "/tax", label: "법령" },
          law.id === "local-tax" ? { href: "/other-laws/local-tax", label: "지방세" } : { href: "/tax", label: "국세" },
        ]}
        title={law.label}
        sub={subSection === "law" ? undefined : section.label}
        chips={sectionsOf(law).map((s) => ({ href: `/tax/${law.id}/${s.id}`, label: s.label, active: s.id === subSection }))}
        print={printInfo(law.label, section.label, subSection, ids)}
      />

      {subSection === "rulings" ? (
        <>
          <RulingTabs lawId={law.id} state={rulings ?? DEFAULT_RULINGS} />
          {lawApiConfigured() ? (
            <Suspense key={`rulings-${JSON.stringify(rulings)}-${page}`} fallback={<LoadingText />}>
              <RulingsList lawId={law.id} query={CASE_QUERY[law.id] ?? ids.law.name} state={rulings ?? DEFAULT_RULINGS} page={page} />
            </Suspense>
          ) : (
            <SetupNotice />
          )}
        </>
      ) : (
        <Suspense key={`${subSection}-${page}-${officeSlug ?? ""}`} fallback={<LoadingText />}>
          <SectionContent lawId={law.id} subSection={subSection} ids={ids} officeSlug={officeSlug} />
        </Suspense>
      )}
    </div>
  );
}

async function SectionContent({
  lawId,
  subSection,
  ids,
  officeSlug,
}: {
  lawId: string;
  subSection: string;
  ids: (typeof TAX_LAW_IDS)[string];
  officeSlug?: string;
}) {
  if (subSection === "office-rules") {
    // 국세청 사무처리규정 (미리 만든 데이터, 법령 API 불필요)
    const doc = await getOfficeRule(lawId, officeSlug);
    if (!doc) notFound();
    return <OfficeRulesView refs={getOfficeRuleRefs(lawId)} doc={doc} hrefOf={(slug) => `/tax/${lawId}/office-rules/${slug}`} />;
  }
  if (subSection === "general-rules" || subSection === "execution-standards") {
    // 통칙·집행기준은 국세청 자료로 미리 만든 데이터가 있으면 바로 보여 준다 (법령 API 불필요).
    const rules = subSection === "general-rules" ? await getTaxRules(lawId) : await getExecStandards(lawId);
    if (rules) return <TaxRuleText doc={rules} lawPath={`/tax/${lawId}/law`} decreePath={`/tax/${lawId}/enforcement-decree`} />;
    return <NtsNotice lawId={lawId} what={subSection === "general-rules" ? "기본통칙" : "집행기준"} lawName={ids.law.name} />;
  }

  if (!lawApiConfigured()) {
    // OC 가 없는 빌드에서 안내문이 하루 동안 굳지 않게, 이 경우는 요청 때 다시 확인한다.
    await connection();
    return <SetupNotice />;
  }

  // 데이터만 try 안에서 가져오고, 렌더링은 try 밖에서 한다.
  type Loaded =
    | {
        kind: "law";
        doc: LawDocument;
        related?: Record<string, ArticleRelated>;
        delegations?: DelegationMap;
        precCounts?: Record<string, number>;
      }
    | { kind: "appendix"; type: "별표" | "서식"; docs: LawDocument[] };
  let loaded: Loaded;
  try {
    const level = LEVEL_BY_SECTION[subSection];
    if (level) {
      // 법·시행령 조문에는 관련 통칙·집행기준을 함께 표시한다.
      const related = level === "rule" ? undefined : await getRelatedByArticle(lawId, level);
      const doc = await getLawDocument(ids[level].id);
      // 위임 문구 → 시행령·시행규칙 조문(법률·시행령 화면), 위임 행정규칙(모든 화면). 실패해도 본문은 보인다.
      const delegations = await getPageLinks(doc, level, { law: ids.law.id, decree: ids.decree.id, rule: ids.rule.id });
      // 조문별 판례 색인 (src/data/law-precs, 없으면 칩을 띄우지 않음)
      const precCounts = await getPrecCounts(lawId, level);
      loaded = { kind: "law", doc, related, delegations, precCounts };
    } else if (subSection === "appendix" || subSection === "forms") {
      const docs = await Promise.all((["law", "decree", "rule"] as LawLevel[]).map((l) => getLawDocument(ids[l].id)));
      loaded = { kind: "appendix", type: subSection === "appendix" ? "별표" : "서식", docs };
    } else {
      notFound();
    }
  } catch (err) {
    // 오류 화면이 미리 만든 페이지로 굳지 않게 요청 때 렌더링으로 넘긴다.
    // (빌드 중이면 이 페이지만 요청 시 렌더링이 되고, 하루 갱신 중이면 갱신이 취소되어 이전 페이지가 계속 보인다.)
    await connection();
    return <ErrorNotice message={err instanceof Error ? err.message : String(err)} lawName={ids.law.name} />;
  }

  if (loaded.kind === "law") {
    return (
      <>
        <LawMeta doc={loaded.doc} />
        <LawText
          doc={loaded.doc}
          related={
            loaded.related && {
              byArticle: loaded.related,
              rulesPath: `/tax/${lawId}/general-rules`,
              execPath: `/tax/${lawId}/execution-standards`,
              rulesLabel: lawId === "local-tax" ? "운영예규" : "기본통칙",
              menuId: lawId,
            }
          }
          delegations={loaded.delegations}
          precs={loaded.precCounts ? { target: { menuId: lawId, level: LEVEL_BY_SECTION[subSection] }, counts: loaded.precCounts } : undefined}
          delegationHrefs={{ decree: `/tax/${lawId}/enforcement-decree`, rule: `/tax/${lawId}/enforcement-rules` }}
          refs={{
            level: LEVEL_BY_SECTION[subSection],
            family: {
              law: { ...ids.law, href: `/tax/${lawId}/law` },
              decree: { ...ids.decree, href: `/tax/${lawId}/enforcement-decree` },
              rule: { ...ids.rule, href: `/tax/${lawId}/enforcement-rules` },
            },
          }}
        />
      </>
    );
  }
  if (loaded.kind === "appendix") {
    const type = loaded.type;
    return (
      <AppendixList
        groups={loaded.docs.map((d) => ({ source: d.name, items: d.appendices.filter((a) => a.type === type) }))}
        emptyText={`${ids.law.name}과 하위 법령에 ${type}이 없어요.`}
      />
    );
  }
  notFound();
}

function LawMeta({ doc }: { doc: LawDocument }) {
  return (
    <>
      <LawBodyFallbackNotice doc={doc} />
      <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
        <span className="font-semibold text-gray-900">{doc.name}</span>
        <span>
          {doc.kind} 제{doc.promulgationNo}호 · {doc.promulgatedAt} {doc.amendType}
        </span>
        <span>시행 {doc.effectiveAt}</span>
        {doc.ministry && <span>{doc.ministry}</span>}
        <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-auto text-brand-700 hover:underline print:hidden">
          국가법령정보센터 원문 &rarr;
        </a>
      </div>
    </>
  );
}

function NtsNotice({ what, lawName }: { lawId: string; what: string; lawName: string }) {
  return <NoRulesNotice what={what} lawName={lawName} />;
}

function SetupNotice() {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
      <p className="mb-1 font-semibold">국가법령정보 API 설정이 필요해요</p>
      <p>
        서버 환경변수 <code className="rounded bg-white px-1">LAW_GO_KR_OC</code>에 국가법령정보 공동활용(open.law.go.kr)에서 신청한 OC 값을 넣어 주세요.
      </p>
    </div>
  );
}

function ErrorNotice({ message, lawName }: { message: string; lawName: string }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
      <p className="mb-1 font-semibold">법령 정보를 불러오지 못했어요</p>
      <p className="mb-3">{message}</p>
      <a
        href={`https://www.law.go.kr/법령/${encodeURIComponent(lawName)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-brand-700 underline"
      >
        국가법령정보센터에서 직접 보기
      </a>
    </div>
  );
}

function LoadingText() {
  return (
    <div aria-busy="true" aria-label="불러오는 중" className="space-y-4 animate-pulse">
      <div className="h-10 rounded-lg bg-gray-100" />
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="space-y-2 border-b border-gray-100 pb-4">
          <div className="h-4 w-48 rounded bg-gray-200" />
          <div className="h-3 w-full rounded bg-gray-100" />
          <div className="h-3 w-5/6 rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}
