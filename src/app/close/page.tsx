import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { monthItems } from "@/lib/monthClose";
import { HOLIDAY_YEARS } from "@/data/tax-tables/holidays";
import CloseChecklist from "@/components/close/CloseChecklist";
import CloseAlertForm, { type AlertSettings } from "@/components/close/CloseAlertForm";
import { createClient, getMe } from "@/lib/supabase/server";

export const metadata = {
  title: "월 마감 도우미 | 세무인",
  description: "이번 달 원천세·4대보험·지급명세서·부가세 등 신고·납부 기한을 공휴일까지 반영해 한눈에 보고 체크해요.",
};

type Search = Promise<{ ym?: string }>;

/** 한국 시간(UTC+9) 기준 오늘 YYYY-MM-DD. connection() 뒤에서만 부른다. */
function koreaToday(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function parseYm(ym: string | undefined, today: string): [number, number] {
  const m = ym?.match(/^(\d{4})-(\d{2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12) return [y, mo];
  }
  return [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
}

const ymStr = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

export default function ClosePage({ searchParams }: { searchParams: Search }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-extrabold text-gray-900">월 마감 도우미</h1>
        <p className="mt-1 text-sm text-gray-500">이번 달 신고·납부·제출 기한을 모아 보고, 끝낸 일은 체크해 두세요.</p>
        <Suspense fallback={<div className="mt-6 min-h-[400px]" />}>
          <CloseBody searchParams={searchParams} />
        </Suspense>
        <div className="mt-6 space-y-1 text-xs leading-relaxed text-gray-400">
          <p>
            기한이 토·일요일, 공휴일·대체공휴일, 노동절이면 다음 날로 미뤄요(국세기본법 제5조 제1항, 지방세기본법 제24조 제1항). 4대보험료는
            민법 제161조에 따라 같은 방식으로 미뤘어요. 임시공휴일은 지정되면 반영해요.
          </p>
          <p>
            사업연도가 12월에 끝나는 법인 기준이에요. 업종·규모·승인 여부에 따라 해당하지 않는 항목이 있으니 각 근거 조문을 확인하세요. 체크 표시는 이
            브라우저에만 저장돼요.
          </p>
        </div>
      </div>
    </div>
  );
}

async function CloseBody({ searchParams }: { searchParams: Search }) {
  await connection();
  const today = koreaToday();
  const { ym } = await searchParams;
  const [y, m] = parseYm(ym, today);
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
  const items = monthItems(y, m);
  const weekendOnly = !HOLIDAY_YEARS.includes(y);

  return (
    <div className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <Link href={`/close?ym=${ymStr(py, pm)}`} className="rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100" aria-label="이전 달">
          ← {pm}월
        </Link>
        <h2 className="text-lg font-bold text-gray-900">
          {y}년 {m}월
        </h2>
        <Link href={`/close?ym=${ymStr(ny, nm)}`} className="rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100" aria-label="다음 달">
          {nm}월 →
        </Link>
      </div>
      {weekendOnly && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {y}년 공휴일 목록이 아직 없어 토·일요일만 반영했어요.
        </p>
      )}
      <CloseChecklist items={items} today={today} />
      <AlertSection />
    </div>
  );
}

/** 기한 알림 메일 신청 칸. 로그인 회원만. */
async function AlertSection() {
  const me = await getMe();
  if (!me) {
    return (
      <p className="mt-8 rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-600">
        <Link href="/login?next=/close" className="font-semibold text-brand-700 underline">로그인</Link>하면 기한 며칠 전에 메일로 알려 드려요.
      </p>
    );
  }
  const supabase = await createClient();
  const { data } = supabase
    ? await supabase.from("close_alert_subs").select("email, who, days_before").eq("user_id", me.id).maybeSingle()
    : { data: null };
  return <CloseAlertForm current={(data as AlertSettings | null) ?? null} defaultEmail={me.email} />;
}
