import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { otherLawCategories } from "@/lib/menuData";
import { OTHER_LAW_DOCS, type OtherLawDoc } from "@/lib/otherLawIds";
import { getLawDocument, lawApiConfigured, type LawDocument } from "@/lib/lawGoKr";
import LawText from "@/components/law/LawText";
import AppendixList from "@/components/law/AppendixList";
import { getDelegationMap } from "@/lib/lawDelegationData";
import type { DelegationMap } from "@/lib/lawDelegation";

type Params = Promise<{ categoryId: string; lawId: string }>;
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const APPENDIX_TAB = { key: "appendix", label: "별표·서식" } as const;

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
  if (!category || !law) notFound();
  return { category, law, docs: OTHER_LAW_DOCS[lawId] ?? [] };
}

export async function generateMetadata({ params }: { params: Params }) {
  const { categoryId, lawId } = await params;
  const law = otherLawCategories.find((c) => c.id === categoryId)?.laws.find((l) => l.id === lawId);
  if (!law) return {};
  return { title: `${law.label} | 세무인` };
}

export default async function OtherLawDetailPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { categoryId, lawId } = await params;
  const { category, law, docs } = resolve(categoryId, lawId);
  const sp = await searchParams;
  const requested = String(Array.isArray(sp.tab) ? sp.tab[0] : sp.tab ?? "law");
  const tabs: { key: string; label: string }[] = docs.length > 0 ? [...docs, APPENDIX_TAB] : [];
  const tab = tabs.some((t) => t.key === requested) ? requested : "law";
  const otherLaws = category.laws.filter((l) => l.id !== lawId);
  const basePath = `/other-laws/${category.id}/${law.id}`;
  const current = tabs.find((t) => t.key === tab);

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <nav className="flex items-center gap-2 text-sm text-gray-400 mb-6">
        <Link href="/other-laws" className="hover:text-brand-700">
          기타법
        </Link>
        <span>/</span>
        <Link href={`/other-laws/${category.id}`} className="hover:text-brand-700">
          {category.label}
        </Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">{law.label}</span>
      </nav>

      <h1 className="text-3xl font-bold text-gray-900 mb-5">
        {law.label}
        {current && current.key !== "law" && <span className="text-brand-700"> {current.label}</span>}
      </h1>

      {tabs.length > 0 && (
        <div className="mb-8 -mx-1 flex gap-1 overflow-x-auto border-b border-gray-200 px-1">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={t.key === "law" ? basePath : `${basePath}?tab=${t.key}`}
              aria-current={t.key === tab ? "page" : undefined}
              className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                t.key === tab ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
      )}

      {docs.length === 0 ? (
        <NoSingleLawNotice label={law.label} />
      ) : (
        <Suspense key={tab} fallback={<LoadingText />}>
          <TabContent tab={tab} docs={docs} basePath={basePath} />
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

async function TabContent({ tab, docs, basePath }: { tab: string; docs: OtherLawDoc[]; basePath: string }) {
  // 빌드 시점이 아니라 요청 시점에 조회한다 (OC 는 런타임 환경변수).
  await connection();
  if (!lawApiConfigured()) return <SetupNotice />;

  const main = docs[0];
  // 데이터만 try 안에서 가져오고, 렌더링은 try 밖에서 한다.
  let loaded: { kind: "law"; doc: LawDocument; level: OtherLawDoc["key"]; delegations?: DelegationMap } | { kind: "appendix"; docs: LawDocument[] };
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
        main.key === "law" && (target.key === "law" || target.key === "decree")
          ? await getDelegationMap(doc, target.key, { law: main.id, decree: decree?.id, rule: rule?.id })
          : undefined;
      loaded = { kind: "law", doc, level: target.key, delegations };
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
    <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
      <span className="font-semibold text-gray-900">{doc.name}</span>
      <span>
        {doc.kind} 제{doc.promulgationNo}호 · {doc.promulgatedAt} {doc.amendType}
      </span>
      <span>시행 {doc.effectiveAt}</span>
      {doc.ministry && <span>{doc.ministry}</span>}
      <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-auto text-brand-700 hover:underline">
        국가법령정보센터 원문 &rarr;
      </a>
    </div>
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
