import { Suspense } from "react";
import { connection } from "next/server";
import MembersGate from "@/components/community/MembersGate";
import { getMe } from "@/lib/supabase/server";
import { PREVIEW_COUNT, USEFUL_SITE_GROUPS, type UsefulSite } from "@/data/usefulSites";

export const metadata = {
  title: "유용한 사이트 | 세무인",
  description: "홈택스·법령·고시·4대보험·부동산 평가 등 세무 실무에 쓰는 공공 사이트를 범주별로 모았어요.",
  robots: { index: false, follow: false },
};

export default function LinksPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-extrabold text-gray-900">유용한 사이트</h1>
      <p className="mt-1 text-sm text-gray-500">세무 실무에 자주 여는 공공 사이트를 범주별로 모았어요. 누르면 새 창으로 열려요.</p>
      <Suspense fallback={<div className="min-h-[200px]" />}>
        <Gate />
      </Suspense>
    </div>
  );
}

async function Gate() {
  await connection();
  const me = await getMe();
  if (!me) return <MembersGate kind="login" next="/links" title="회원만 볼 수 있어요." body="로그인하면 사이트 모음을 볼 수 있습니다." />;
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {USEFUL_SITE_GROUPS.map((g, i) => {
        const shown = g.sites.slice(0, PREVIEW_COUNT);
        const rest = g.sites.slice(PREVIEW_COUNT);
        return (
          <section key={g.id} className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-base font-bold text-gray-900">
              <span className="mr-1.5 text-brand-600">{i + 1}</span>
              {g.title}
              {g.note && <span className="ml-1.5 text-xs font-normal text-gray-400">{g.note}</span>}
            </h2>
            <ul className="mt-3 space-y-1">
              {shown.map((s) => (
                <SiteRow key={s.url} site={s} />
              ))}
            </ul>
            {rest.length > 0 && (
              <details className="group mt-1">
                <summary className="cursor-pointer list-none px-2 py-1.5 text-sm font-medium text-brand-700 hover:underline">
                  <span className="group-open:hidden">더 보기 ({rest.length})</span>
                  <span className="hidden group-open:inline">접기</span>
                </summary>
                <ul className="space-y-1">
                  {rest.map((s) => (
                    <SiteRow key={s.url} site={s} />
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}

function SiteRow({ site }: { site: UsefulSite }) {
  return (
    <li>
      <a
        href={site.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-lg px-2 py-1.5 transition-colors hover:bg-brand-50"
      >
        <span className="block text-sm font-medium text-gray-800">{site.name}</span>
        <span className="block text-xs text-gray-500">{site.desc}</span>
      </a>
    </li>
  );
}
