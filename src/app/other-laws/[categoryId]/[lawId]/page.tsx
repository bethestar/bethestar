import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { otherLawCategories } from "@/lib/menuData";
import { OTHER_LAW_DOCS, type OtherLawDoc } from "@/lib/otherLawIds";
import { getLawDocument, lawApiConfigured, type LawDocument } from "@/lib/lawGoKr";
import LawText from "@/components/law/LawText";
import LawPageHeader from "@/components/law/LawPageHeader";
import AppendixList from "@/components/law/AppendixList";
import { getAdmRuleMap, getPageLinks } from "@/lib/lawDelegationData";
import type { DelegationMap } from "@/lib/lawDelegation";
import TaxRuleText from "@/components/law/TaxRuleText";
import {
  getExecStandards,
  getRelatedByArticle,
  getTaxRules,
  hasExecStandards,
  hasTaxRules,
  type ArticleRelated,
} from "@/lib/taxRules";
import LawBodyFallbackNotice from "@/components/law/LawBodyFallbackNotice";
import OfficeRulesView from "@/components/law/OfficeRulesView";
import { getOfficeRule, getOfficeRuleRefs, hasOfficeRules } from "@/lib/officeRules";

type Params = Promise<{ categoryId: string; lawId: string }>;
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const APPENDIX_TAB = { key: "appendix", label: "별표·서식" } as const;
const RULES_TAB = "rules";
const EXEC_TAB = "exec";
/** 국세청 사무처리규정 (?tab=office&r=<규정 번호>) */
const OFFICE_TAB = "office";
/** 지방세 칩의 법은 통칙 대신 행정안전부 「지방세관계법 운영 예규」 */
const rulesLabel = (categoryId: string) => (categoryId === "local-tax" ? "운영예규" : "통칙");

export function generateStaticParams() {
  return otherLawCategories.flatMap((cat) =>
    cat.laws.map((law) => ({
      categoryId: cat.id,
      lawId: law.id,
    }))
  );
}

function resolve(categoryId: string, lawId: string) {
  const category = otherLawCategories.find((c) => c.id === categoryId);
  const law = category?.laws.find((l) => l.id === lawId);
  if (!category || !law) {
    // 분야를 옮긴 법령의 예전 주소는 새 분야로 보낸다.
    const moved = otherLawCategories.find((c) => c.laws.some((l) => l.id === lawId));
    if (moved) redirect(`/other-laws/${moved.id}/${lawId}`);
    notFound();
  }
  return { category, law, docs: OTHER_LAW_DOCS[lawId] ?? [] };
}

/** 이 법령 화면에 있는 탭 (본문이 없는 법령은 탭이 없다). */
function tabsOf(categoryId: string, lawId: string, docs: OtherLawDoc[]): { key: string; label: string }[] {
  if (docs.length === 0) return [];
  return [
    ...docs,
    ...(hasTaxRules(lawId) ? [{ key: RULES_TAB, label: rulesLabel(categoryId) }] : []),
    ...(hasExecStandards(lawId) ? [{ key: EXEC_TAB, label: "집행기준" }] : []),
    ...(hasOfficeRules(lawId) ? [{ key: OFFICE_TAB, label: "사무처리규정" }] : []),
    APPENDIX_TAB,
  ];
}

const firstParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { categoryId, lawId } = await params;
  const law = otherLawCategories.find((c) => c.id === categoryId)?.laws.find((l) => l.id === lawId);
  if (!law) return {};
  // 탭(?tab=)마다 내용이 다르므로 대표 주소에 탭을 넣는다. 법 탭(기본)과 없는 탭은 ? 없이 낸다.
  const tab = firstParam((await searchParams).tab);
  const tabs = tabsOf(categoryId, lawId, OTHER_LAW_DOCS[lawId] ?? []);
  const path = `/other-laws/${categoryId}/${lawId}`;
  const canonical = tab && tab !== "law" && tabs.some((t) => t.key === tab) ? `${path}?tab=${tab}` : path;
  return { title: `${law.label} | 세무인`, alternates: { canonical } };
}

export default async function OtherLawDetailPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { categoryId, lawId } = await params;
  const { category, law, docs } = resolve(categoryId, lawId);
  const sp = await searchParams;
  const requested = String(Array.isArray(sp.tab) ? sp.tab[0] : sp.tab ?? "law");
  const tabs = tabsOf(categoryId, lawId, docs);
  const tab = tabs.some((t) => t.key === requested) ? requested : "law";
  const officeSlug = typeof sp.r === "string" ? sp.r : undefined;
  const otherLaws = category.laws.filter((l) => l.id !== lawId);
  const basePath = `/other-laws/${category.id}/${law.id}`;
  const current = tabs.find((t) => t.key === tab);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <LawPageHeader
        crumbs={[
          { href: "/tax", label: "법령" },
          { href: `/other-laws/${category.id}`, label: category.label },
        ]}
        title={law.label}
        sub={current && current.key !== "law" ? current.label : undefined}
        chips={tabs.map((t) => ({ href: t.key === "law" ? basePath : `${basePath}?tab=${t.key}`, label: t.label, active: t.key === tab }))}
        print={
          current && tab !== APPENDIX_TAB.key
            ? {
                fileName: docs.find((d) => d.key === tab)?.name ?? `${law.label} ${current.label}`,
                source: docs.some((d) => d.key === tab) ? "국가법령정보센터(www.law.go.kr)" : undefined,
              }
            : undefined
        }
      />

      {docs.length === 0 ? (
        <NoSingleLawNotice label={law.label} />
      ) : (
        <Suspense key={`${tab}-${officeSlug ?? ""}`} fallback={<LoadingText />}>
          <TabContent tab={tab} docs={docs} basePath={basePath} lawId={law.id} categoryId={category.id} officeSlug={officeSlug} />
        </Suspense>
      )}

      {otherLaws.length > 0 && (
        <div className="mt-16 border-t border-gray-100 pt-8">
          <h2 className="text-lg font-bold text-gray-900 mb-4">{category.label}의 다른 법령</h2>
          <div className="flex flex-wrap gap-2">
            {otherLaws.map((l) => (
              <Link
                key={l.id}
                href={`/other-laws/${category.id}/${l.id}`}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg text-gray-600 hover:border-brand-300 hover:text-brand-700 transition-colors"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

async function TabContent({
  tab,
  docs,
  basePath,
  lawId,
  categoryId,
  officeSlug,
}: {
  tab: string;
  docs: OtherLawDoc[];
  basePath: string;
  lawId: string;
  categoryId: string;
  officeSlug?: string;
}) {
  if (tab === OFFICE_TAB) {
    // 국세청 사무처리규정 (미리 만든 데이터). 이 법에 없는 번호면 첫 규정을 보여 준다.
    const doc = (await getOfficeRule(lawId, officeSlug)) ?? (await getOfficeRule(lawId));
    if (doc) return <OfficeRulesView refs={getOfficeRuleRefs(lawId)} doc={doc} hrefOf={(slug) => `${basePath}?tab=${OFFICE_TAB}&r=${slug}`} />;
  }
  // 통칙·집행기준은 미리 만든 데이터라 법령 API 없이 보여 준다.
  const hasDecree = docs.some((d) => d.key === "decree");
  if (tab === RULES_TAB || tab === EXEC_TAB) {
    const ruleDoc = tab === RULES_TAB ? await getTaxRules(lawId) : await getExecStandards(lawId);
    if (ruleDoc) return <TaxRuleText doc={ruleDoc} lawPath={basePath} decreePath={hasDecree ? `${basePath}?tab=decree` : undefined} />;
  }
  // 빌드 시점이 아니라 요청 시점에 조회한다 (OC 는 런타임 환경변수).
  await connection();
  if (!lawApiConfigured()) return <SetupNotice />;

  const main = docs[0];
  // 데이터만 try 안에서 가져오고, 렌더링은 try 밖에서 한다.
  let loaded:
    | { kind: "law"; doc: LawDocument; level: OtherLawDoc["key"]; delegations?: DelegationMap; related?: Record<string, ArticleRelated> }
    | { kind: "appendix"; docs: LawDocument[] };
  const decree = docs.find((d) => d.key === "decree");
  const rule = docs.find((d) => d.key === "rule");
  try {
    if (tab === APPENDIX_TAB.key) {
      loaded = { kind: "appendix", docs: await Promise.all(docs.map((d) => getLawDocument(d.id))) };
    } else {
      const target = docs.find((d) => d.key === tab) ?? main;
      const doc = await getLawDocument(target.id);
      // 법률·시행령의 위임 문구 → 시행령·시행규칙 조문 (3단비교 기준, 실패해도 본문은 보인다)
      const delegations =
        main.key === "law"
          ? await getPageLinks(doc, target.key, { law: main.id, decree: decree?.id, rule: rule?.id })
          : await getAdmRuleMap(doc);
      // 법·시행령 조문에 관련 통칙·집행기준 (데이터가 있는 법만)
      const related =
        main.key === "law" && (target.key === "law" || target.key === "decree") && (hasTaxRules(lawId) || hasExecStandards(lawId))
          ? await getRelatedByArticle(lawId, target.key)
          : undefined;
      loaded = { kind: "law", doc, level: target.key, delegations, related };
    }
  } catch (err) {
    return <ErrorNotice message={err instanceof Error ? err.message : String(err)} lawName={main.name} />;
  }

  if (loaded.kind === "law") {
    return (
      <>
        <LawMeta doc={loaded.doc} />
        <LawText
          doc={loaded.doc}
          delegations={loaded.delegations}
          related={
            loaded.related && {
              byArticle: loaded.related,
              rulesPath: `${basePath}?tab=${RULES_TAB}`,
              execPath: `${basePath}?tab=${EXEC_TAB}`,
              rulesLabel: categoryId === "local-tax" ? "운영예규" : "기본통칙",
              menuId: lawId,
            }
          }
          delegationHrefs={{ decree: `${basePath}?tab=decree`, rule: `${basePath}?tab=rule` }}
          refs={{
            level: loaded.level,
            family: Object.fromEntries(docs.map((d) => [d.key, { id: d.id, name: d.name, href: `${basePath}?tab=${d.key}` }])),
          }}
        />
      </>
    );
  }
  return (
    <AppendixList
      groups={loaded.docs.flatMap((d) => [
        { source: `${d.name} 별표`, items: d.appendices.filter((a) => a.type === "별표") },
        { source: `${d.name} 서식`, items: d.appendices.filter((a) => a.type === "서식") },
      ])}
      emptyText={`${main.name}과 하위 법령에 별표·서식이 없어요.`}
    />
  );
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

/** 「비영리법인의 설립 및 감독에 관한 규칙」처럼 하나의 법령이 아니라 부처별로 따로 있는 경우. */
function NoSingleLawNotice({ label }: { label: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-8">
      <h2 className="mb-2 text-lg font-semibold text-gray-900">{label}은 부처마다 따로 있어요</h2>
      <p className="mb-5 text-sm text-gray-600">
        &lsquo;○○부 소관 {label}&rsquo;처럼 주무관청별로 나뉘어 있어서 한 가지 법령으로 보여 드릴 수 없어요. 국가법령정보센터에서 해당 부처의 규칙을 골라 주세요.
      </p>
      <a
        href={`https://www.law.go.kr/lsSc.do?query=${encodeURIComponent(label)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
      >
        국가법령정보센터에서 찾기 &rarr;
      </a>
    </div>
  );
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
  return <p className="py-16 text-center text-gray-400">국가법령정보센터에서 불러오는 중이에요…</p>;
}
