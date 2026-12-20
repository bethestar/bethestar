import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ACCOUNTING_DOCS, findAccountingDoc, type AccountingDoc } from "@/lib/accountingDocs";
import { getAdmRuleDocument, getLawDocument, lawApiConfigured, type AdmRuleDocument, type LawDocument } from "@/lib/lawGoKr";
import { getAdmRuleMap } from "@/lib/lawDelegationData";
import type { DelegationMap } from "@/lib/lawDelegation";
import LawText from "@/components/law/LawText";
import LawPageHeader from "@/components/law/LawPageHeader";
import AppendixList from "@/components/law/AppendixList";
import LawBodyFallbackNotice from "@/components/law/LawBodyFallbackNotice";

type Params = Promise<{ docId: string }>;
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const TABS = [
  { key: "text", label: "본문" },
  { key: "appendix", label: "별표·서식" },
] as const;

export function generateStaticParams() {
  return ACCOUNTING_DOCS.map((d) => ({ docId: d.slug }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const { docId } = await params;
  const doc = findAccountingDoc(docId);
  if (!doc) return {};
  return { title: `${doc.short} | 세무인`, description: `${doc.name} 원문 (${doc.basis}). ${doc.who}가 따르는 회계 기준이에요.` };
}

export default async function AccountingDocPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { docId } = await params;
  const doc = findAccountingDoc(docId);
  if (!doc) notFound();
  const sp = await searchParams;
  const requested = String(Array.isArray(sp.tab) ? sp.tab[0] : sp.tab ?? "text");
  const tab = TABS.some((t) => t.key === requested) ? requested : "text";
  const basePath = `/accounting/${doc.slug}`;
  const others = ACCOUNTING_DOCS.filter((d) => d.slug !== doc.slug);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <LawPageHeader
        crumbs={[{ href: "/accounting", label: "회계" }]}
        title={doc.short}
        sub={tab === "appendix" ? "별표·서식" : undefined}
        chips={TABS.map((t) => ({ href: t.key === "text" ? basePath : `${basePath}?tab=${t.key}`, label: t.label, active: t.key === tab }))}
        print={tab === "text" ? { fileName: doc.name, source: "국가법령정보센터(www.law.go.kr)" } : undefined}
      />

      <Suspense key={tab} fallback={<p className="py-16 text-center text-gray-400">국가법령정보센터에서 불러오는 중이에요…</p>}>
        <TabContent doc={doc} tab={tab} />
      </Suspense>

      <div className="mt-16 border-t border-gray-100 pt-8 print:hidden">
        <h2 className="mb-4 text-lg font-bold text-gray-900">다른 회계 기준</h2>
        <div className="flex flex-wrap gap-2">
          {others.map((d) => (
            <Link
              key={d.slug}
              href={`/accounting/${d.slug}`}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 transition-colors hover:border-brand-300 hover:text-brand-700"
            >
              {d.short}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

async function TabContent({ doc, tab }: { doc: AccountingDoc; tab: string }) {
  // 빌드 시점이 아니라 요청 시점에 조회한다 (OC 는 런타임 환경변수).
  await connection();
  if (!lawApiConfigured()) return <SetupNotice />;

  let law: LawDocument;
  let delegations: DelegationMap | undefined;
  try {
    law = doc.kind === "admrul" ? await getAdmRuleDocument(doc.id) : await getLawDocument(doc.id);
    // 부령의 "○○장관이 정하는" → 위임 행정규칙(고시) 펼침. 법령조회 화면과 같은 lsDelegated 연결이고, 실패하면 링크 없이 본문만 보인다.
    // 고시(행정규칙)는 이 API 대상이 아니다.
    if (tab === "text" && doc.kind === "law") delegations = await getAdmRuleMap(law);
  } catch (err) {
    return <ErrorNotice message={err instanceof Error ? err.message : String(err)} name={doc.name} />;
  }

  if (tab === "appendix") {
    const files = "attachments" in law ? (law as AdmRuleDocument).attachments : [];
    return (
      <div className="space-y-10">
        <AppendixList
          groups={[
            { source: `${law.name} 별표`, items: law.appendices.filter((a) => a.type === "별표") },
            { source: `${law.name} 서식`, items: law.appendices.filter((a) => a.type === "서식") },
          ]}
          emptyText={`${law.name}에는 별표·서식이 없어요.`}
        />
        {files.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-bold text-gray-900">
              고시 원본 파일 <span className="text-sm font-normal text-gray-400">{files.length}건</span>
            </h2>
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
              {files.map((f) => (
                <li key={f.url}>
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 hover:text-brand-700 [overflow-wrap:anywhere]"
                  >
                    <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium uppercase text-gray-500">
                      {f.name.split(".").pop()}
                    </span>
                    <span className="min-w-0 flex-1">{f.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }
  return (
    <>
      <Meta law={law} doc={doc} />
      <LawText
        doc={law}
        delegations={delegations}
        // 상위 법령을 아는 문서는 "법 제n조"·"영 제n조"를 그 법령 조문으로 잇는다 (단계를 "rule"로 둬야 lawRefs 가 법·영을 상위 법령으로 본다).
        refs={
          doc.parent
            ? { level: "rule", family: { law: doc.parent.law, ...(doc.parent.decree ? { decree: doc.parent.decree } : {}) } }
            : { level: "law", family: {} }
        }
      />
    </>
  );
}

function Meta({ law, doc }: { law: LawDocument; doc: AccountingDoc }) {
  const no = law.promulgationNo;
  return (
    <>
      <LawBodyFallbackNotice doc={law} />
      <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
        <span className="font-semibold text-gray-900">{law.name}</span>
        <span>
          {doc.kind === "admrul" ? no || law.kind : `${law.kind} 제${no}호`} · {law.promulgatedAt} {law.amendType}
        </span>
        {law.effectiveAt && <span>시행 {law.effectiveAt}</span>}
        {law.ministry && <span>{law.ministry}</span>}
        <span className="text-gray-500">근거 {doc.basis}</span>
        <a href={law.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-auto text-brand-700 hover:underline print:hidden">
          국가법령정보센터 원문 &rarr;
        </a>
      </div>
    </>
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

function ErrorNotice({ message, name }: { message: string; name: string }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
      <p className="mb-1 font-semibold">원문을 불러오지 못했어요</p>
      <p className="mb-3">{message}</p>
      <a href={`https://www.law.go.kr/lsSc.do?query=${encodeURIComponent(name)}`} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">
        국가법령정보센터에서 직접 보기
      </a>
    </div>
  );
}
