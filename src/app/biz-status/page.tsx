import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import BizTabs from "@/components/biz/BizTabs";
import { getMe } from "@/lib/supabase/server";

export const metadata = {
  title: "사업자 상태 일괄조회 | 세무인",
  description: "거래처 사업자등록번호를 붙여 넣으면 계속·휴업·폐업 상태와 과세유형을 한 번에 확인하고, 지켜보는 거래처가 바뀌면 알려 드려요.",
};

export default function BizStatusPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div>
        <h1 className="text-2xl font-extrabold text-gray-900">사업자 상태 일괄조회</h1>
        <p className="mt-1 text-sm text-gray-500">거래처 사업자등록번호를 붙여 넣으면 계속·휴업·폐업 여부와 과세유형을 한 번에 보여 드려요.</p>
        <div className="mt-6">
          <Suspense fallback={<div className="min-h-[200px]" />}>
            <Gate />
          </Suspense>
        </div>
        <div className="mt-8 space-y-1 text-xs leading-relaxed text-gray-400">
          <p>자료: 국세청 사업자등록 상태조회(공공데이터포털 「국세청_사업자등록정보 진위확인 및 상태조회 서비스」). 조회 시점의 국세청 자료예요.</p>
          <p>
            한 번에 {(1000).toLocaleString()}개까지 조회할 수 있어요. 조회만 한 번호와 결과는 세무인에 저장하지 않아요. ☆로 지켜보기를 고른 번호만 메모·마지막 상태와 함께 저장하고, 빼면 바로 지워요.
          </p>
          <p>
            국민연금 사업장 찾기 자료: 국민연금공단 「국민연금 가입 사업장 내역」(공공데이터포털). 법인은 가입자 3명 이상, 개인사업장은 10명 이상만 나와요. 찾은 결과는 저장하지 않아요.
          </p>
        </div>
      </div>
    </div>
  );
}

async function Gate() {
  await connection();
  const me = await getMe();
  if (!me)
    return (
      <div className="rounded-xl border border-gray-200 bg-gray-50 px-5 py-8 text-center">
        <p className="text-gray-700">회원만 쓸 수 있어요.</p>
        <Link href="/login?next=/biz-status" className="mt-3 inline-block rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          로그인
        </Link>
      </div>
    );
  return <BizTabs />;
}
