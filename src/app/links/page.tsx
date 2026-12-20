import { USEFUL_SITE_GROUPS, type UsefulSite } from "@/data/usefulSites";
import LinksAccordion from "@/components/links/LinksAccordion";

export const metadata = {
  title: "콕링크 | 세무인",
  description: "홈택스·법령·고시·4대보험·부동산 평가 등 세무 실무에 쓰는 공공 사이트를 범주별로 모았어요.",
};

export default async function LinksPage({ searchParams }: { searchParams: Promise<{ g?: string | string[] }> }) {
  const { g } = await searchParams;
  const wanted = Array.isArray(g) ? g[0] : g;
  // 메뉴 서랍에서 고른 범주(?g=). 목록에 없는 값이면 전부 접힌 채 연다.
  const initialOpen = USEFUL_SITE_GROUPS.some((x) => x.id === wanted) ? (wanted as string) : null;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-extrabold text-gray-900">콕링크</h1>
      <p className="mt-1 text-sm text-gray-500">세무 실무에 자주 여는 공공 사이트를 범주별로 모았어요. 누르면 새 창으로 열려요.</p>
      {/* 폰·태블릿(lg 미만): 범주 접이식. key로 범주를 바꿔 들어올 때 펼침 상태를 새로 잡는다. PC는 아래 3단 전부 펼침 그대로. */}
      <LinksAccordion key={initialOpen ?? "none"} groups={USEFUL_SITE_GROUPS} initialOpen={initialOpen} />
      <div className="mt-6 hidden gap-4 lg:grid lg:grid-cols-3">
        {USEFUL_SITE_GROUPS.map((g, i) => {
          return (
            <section key={g.id} className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-base font-bold text-gray-900">
                <span className="mr-1.5 text-brand-600">{i + 1}</span>
                {g.title}
                {g.note && <span className="ml-1.5 text-xs font-normal text-gray-400">{g.note}</span>}
              </h2>
              <ul className="mt-3 space-y-1">
                {g.sites.map((s) => (
                  <SiteRow key={s.url} site={s} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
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
