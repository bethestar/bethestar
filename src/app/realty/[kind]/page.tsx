import { Suspense } from "react";
import { notFound } from "next/navigation";
import RealtyDetailView from "@/components/realty/RealtyDetailView";
import { KINDS, KIND_LABEL, type Kind } from "@/lib/realty/detail";

type Params = Promise<{ kind: string }>;

export function generateStaticParams() {
  return KINDS.map((kind) => ({ kind }));
}

export async function generateMetadata({ params }: { params: Params }) {
  const { kind } = await params;
  const label = KIND_LABEL[kind as Kind];
  return { title: `${label ?? "부동산 정보"} | 세무인`, robots: { index: false, follow: false } };
}

/**
 * /realty/{land|apt|house|commercial}?pnu=…&from=2015&to=2026&dong=101&ho=1203
 * 자료는 브라우저에서 불러온다(RealtyDetailView): 브이월드가 서버 접속을 받지 않기 때문이다.
 */
export default async function RealtyDetailPage({ params }: { params: Params }) {
  const { kind } = await params;
  if (!KINDS.includes(kind as Kind)) notFound();
  return (
    <Suspense>
      <RealtyDetailView kind={kind as Kind} />
    </Suspense>
  );
}
