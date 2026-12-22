import { Suspense } from "react";
import Link from "next/link";
import ChangesView from "@/components/law/changes/ChangesView";
import LawChangeAlertForm from "@/components/law/changes/LawChangeAlertForm";
import { CHANGE_GROUPS, type ChangeGroup } from "@/lib/lawChangeTargets";
import { createClient, getMe } from "@/lib/supabase/server";

export const metadata = {
  title: "연도별 세법 개정 · 시행일 | 세무인",
  description: "2027년 이후 공포된 세법·부동산 법령 개정을 연도·시행일·조문별로 보고, 개정 전·후 조문을 비교해요. 시행된 개정도 남겨 둬요.",
};

type Search = Promise<{ g?: string; d?: string; law?: string; a?: string }>;

export default function LawChangesPage({ searchParams }: { searchParams: Search }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-14 pt-6 sm:px-6 sm:pt-8">
      <h1 className="text-2xl font-extrabold text-gray-900">연도별 세법 개정 · 시행일</h1>
      <p className="mt-1 text-sm text-gray-500">2027년부터 공포된 개정을 연도·시행일·조문별로 모았어요. 시행된 개정도 접어서 남겨 두고, 조문을 누르면 개정 전·후를 비교해요.</p>
      <Suspense fallback={<div className="mt-5 h-10" />}>
        <Body searchParams={searchParams} />
      </Suspense>
      <p className="mt-8 text-xs leading-relaxed text-gray-400">
        국가법령정보센터에 공포된 법령 원문과 시행일만 보여 드려요. 국회를 통과했어도 공포 전인 개정은 공포된 뒤 표시돼요. 바뀐 조문은 법제처의
        시행일별 법령을 자동으로 견준 결과라 빠진 조문이 있을 수 있어요. 적용 시기와 경과조치는 근거 부칙과 국가법령정보센터 원문을 확인하세요.
      </p>
    </div>
  );
}

async function Body({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const group: ChangeGroup = sp.g === "realty" ? "realty" : "tax";
  const focus = {
    d: /^\d{8}$/.test(sp.d ?? "") ? sp.d : undefined,
    law: /^\d{1,10}$/.test(sp.law ?? "") ? sp.law : undefined,
    a: /^a\d{1,4}(-\d{1,2})?$/.test(sp.a ?? "") ? sp.a : undefined,
  };
  return (
    <>
      <nav aria-label="법령 묶음" className="mt-5 flex gap-1 rounded-xl bg-gray-100 p-1">
        {CHANGE_GROUPS.map((g) => (
          <Link
            key={g.id}
            href={`/tax/changes${g.id === "tax" ? "" : `?g=${g.id}`}`}
            aria-current={g.id === group ? "page" : undefined}
            className={`h-9 flex-1 rounded-lg text-center text-sm font-semibold leading-9 ${
              g.id === group ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"
            }`}
          >
            {g.label}
          </Link>
        ))}
      </nav>
      <ChangesView key={group} group={group} focus={focus} />
      <AlertSection />
    </>
  );
}

/** 즐겨찾기 조문 개정 알림 신청 칸. 로그인 회원만. */
async function AlertSection() {
  const me = await getMe();
  if (!me) {
    return (
      <p className="mt-6 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
        <Link href="/login?next=/tax/changes" className="font-semibold text-brand-700 underline">
          로그인
        </Link>
        하면 즐겨찾기한 조문에 시행예정 개정이 생길 때 주 1회 메일로 알려 드려요.
      </p>
    );
  }
  const supabase = await createClient();
  const { data } = supabase ? await supabase.from("law_change_alert_subs").select("email").eq("user_id", me.id).maybeSingle() : { data: null };
  return <LawChangeAlertForm current={(data as { email: string } | null) ?? null} defaultEmail={me.email} />;
}
