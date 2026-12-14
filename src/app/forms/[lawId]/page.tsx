import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { taxLaws } from "@/lib/menuData";
import { getLawDocument, lawApiConfigured, TAX_LAW_IDS, type LawAppendix } from "@/lib/lawGoKr";
import FormsBrowser, { type FormItem } from "@/components/forms/FormsBrowser";
import { NTS_FREQUENT_FORMS, NTS_FREQUENT_SOURCE } from "@/data/ntsFrequentForms";

// 세법 서식 탭(/tax/[세목]/forms)과 같은 자료: 국가법령정보센터의 법·시행령·시행규칙 별지 서식.
// 파일은 저장하지 않고 법제처 원문 파일(PDF·HWP) 주소로 연결한다.
// 빌드 때 미리 만들고 하루마다 새로 만든다.
export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return taxLaws.filter((l) => TAX_LAW_IDS[l.id]).map((law) => ({ lawId: law.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ lawId: string }> }) {
  const { lawId } = await params;
  const law = taxLaws.find((l) => l.id === lawId);
  return law ? { title: `${law.label} 양식 | 세무인` } : {};
}

export default async function FormsDetailPage({ params }: { params: Promise<{ lawId: string }> }) {
  const { lawId } = await params;
  const law = taxLaws.find((l) => l.id === lawId);
  const ids = TAX_LAW_IDS[lawId];
  if (!law || !ids) notFound();

  const otherLaws = taxLaws.filter((l) => l.id !== lawId && TAX_LAW_IDS[l.id]);

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <nav className="flex items-center gap-2 text-sm text-gray-400 mb-8">
        <Link href="/forms" className="hover:text-brand-700">
          양식
        </Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">{law.label}</span>
      </nav>

      <div className="mb-10">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">{law.label} 양식</h1>
        <p className="text-gray-500">
          {law.label}·시행령·시행규칙 별지 서식을 국가법령정보센터 원문 파일(PDF·HWP)로 받아요.
        </p>
      </div>

      <div className="mb-12">
        <Suspense fallback={<p className="py-10 text-center text-sm text-gray-400">서식 목록을 불러오는 중…</p>}>
          <FormsList lawName={ids.law.name} docIds={[ids.law.id, ids.decree.id, ids.rule.id]} />
        </Suspense>
      </div>

      <div className="border-t border-gray-100 pt-8">
        <h2 className="text-lg font-bold text-gray-900 mb-4">다른 세법 양식</h2>
        <div className="flex flex-wrap gap-2">
          {otherLaws.map((l) => (
            <Link
              key={l.id}
              href={`/forms/${l.id}`}
              className="px-4 py-2 text-sm border border-gray-200 rounded-lg text-gray-600 hover:border-brand-300 hover:text-brand-700 transition-colors"
            >
              {l.shortLabel || l.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

async function FormsList({ lawName, docIds }: { lawName: string; docIds: string[] }) {
  if (!lawApiConfigured()) {
    // 법령 API 키가 없는 빌드에서 안내문이 하루 동안 굳지 않게 요청 때 다시 확인한다.
    await connection();
    return <Notice text="서식 목록을 불러올 수 없어요. 잠시 뒤 다시 열어 주세요." />;
  }
  let groups: { source: string; items: FormItem[] }[];
  try {
    const docs = await Promise.all(docIds.map((id) => getLawDocument(id)));
    groups = docs.map((d) => ({
      source: d.name,
      // 삭제된 서식("삭제 <2010.4.30>")·옮긴 서식("[별지 제74호서식] 으로 이동")은 빼고 보여 준다.
      items: d.appendices.filter((a: LawAppendix) => a.type === "서식" && !/^삭제/.test(a.title) && !/으로 이동/.test(a.title)),
    }));
  } catch {
    // 오류 화면이 미리 만든 페이지로 굳지 않게 요청 때 렌더링으로 넘긴다.
    await connection();
    return <Notice text="국가법령정보센터에서 서식 목록을 받지 못했어요. 잠시 뒤 다시 열어 주세요." />;
  }
  if (groups.every((g) => g.items.length === 0)) return <Notice text={`${lawName}과 하위 법령에 서식이 없어요.`} />;

  // 국세청 자주찾는서식 가운데 이 세목 법령에 있는 서식 (국세청 목록 순서)
  const byKey = new Map(groups.flatMap((g) => g.items.map((f) => [`${f.source}|${f.label}`, f] as const)));
  const seen = new Set<string>();
  const frequent = NTS_FREQUENT_FORMS.map((f) => byKey.get(`${f.law}|${f.label}`)).filter((f): f is FormItem => {
    if (!f || seen.has(f.key)) return false;
    seen.add(f.key);
    return true;
  });

  return <FormsBrowser groups={groups} frequent={frequent} frequentSource={NTS_FREQUENT_SOURCE} />;
}

function Notice({ text }: { text: string }) {
  return <p className="rounded-xl border border-gray-200 bg-gray-50 p-10 text-center text-sm text-gray-500">{text}</p>;
}
