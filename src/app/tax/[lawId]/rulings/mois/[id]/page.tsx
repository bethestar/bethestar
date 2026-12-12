import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import PrintButton, { PrintNote } from "@/components/PrintButton";
import { taxLaws } from "@/lib/menuData";
import { getMoisInterpretation, lawApiConfigured } from "@/lib/lawGoKr";

type Params = Promise<{ lawId: string; id: string }>;

export const metadata = { title: "행정안전부 법령해석 | 세무인" };

/** 행정안전부 법령해석(지방세 유권해석) 상세: /tax/local-tax/rulings/mois/[id] (target=moisCgmExpc) */
export default async function MoisInterpPage({ params }: { params: Params }) {
  const { lawId, id } = await params;
  const law = taxLaws.find((l) => l.id === lawId);
  if (!law || !/^\d{1,12}$/.test(id)) notFound();
  return (
    <div className="max-w-4xl mx-auto px-6 py-12 print:p-0">
      <nav className="flex flex-wrap items-center gap-2 text-sm text-gray-400 mb-8 print:hidden">
        <Link href="/tax" className="hover:text-brand-700">법령</Link>
        <span>/</span>
        <Link href={`/tax/${law.id}`} className="hover:text-brand-700">{law.label}</Link>
        <span>/</span>
        <Link href={`/tax/${law.id}/rulings?tab=interp`} className="hover:text-brand-700">예규·판례</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">행안부 해석</span>
      </nav>
      <Suspense fallback={<p className="text-gray-400">불러오는 중…</p>}>
        <MoisInterpView id={id} />
      </Suspense>
    </div>
  );
}

async function MoisInterpView({ id }: { id: string }) {
  await connection();
  if (!lawApiConfigured()) return <p className="text-gray-500">국가법령정보 API(LAW_GO_KR_OC)가 설정되지 않았어요.</p>;
  let d;
  try {
    d = await getMoisInterpretation(id);
  } catch (err) {
    return <p className="text-gray-500">{err instanceof Error ? err.message : String(err)}</p>;
  }
  if (!d) return <p className="text-gray-500">이 해석의 본문을 국가법령정보 API에서 받지 못했어요.</p>;
  const sections: [string, string][] = [
    ["질의요지", d.question],
    ["회답", d.answer],
    ["이유", d.reason],
  ];
  return (
    <article>
      <PrintNote source="국가법령정보센터(www.law.go.kr)" />
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-gray-500">
        <span className="font-medium text-gray-700">{d.agency || "행정안전부"}</span>
        {d.no && <span>{d.no}</span>}
        {d.date && <span>{d.date} 해석</span>}
      </div>
      <h1 className="mb-3 text-2xl font-bold text-gray-900">{d.name}</h1>
      <div className="mb-8 flex flex-wrap items-center gap-2 print:hidden">
        <PrintButton fileName={["행정안전부 해석", d.no || d.date].filter(Boolean).join(" ")} className="h-8" />
      </div>
      {sections
        .filter(([, text]) => text)
        .map(([title, text]) => (
          <section key={title} className="mb-8">
            <h2 className="mb-2 text-lg font-semibold text-gray-900">{title}</h2>
            <div className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700">{text}</div>
          </section>
        ))}
    </article>
  );
}
