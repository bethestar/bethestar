import Link from "next/link";
import type { ReactNode } from "react";
import {
  getCasesByTier,
  searchInterpretations,
  searchTribunal,
  type CaseSummary,
  type InterpSummary,
  type ListSort,
  type TribunalSummary,
} from "@/lib/lawGoKr";

/**
 * 예규·판례 탭 (/tax/[lawId]/rulings?tab=&sort=&page=)
 * 대법원 · 하급심 · 조세심판원 · 국세청 해석(지방세는 행안부 해석)으로 나눠 보여 준다.
 * - 판례: 국가법령정보센터 판례명 검색 결과 전체를 받아 사건번호·법원명으로 나눈다 (lawGoKr getCasesByTier 주석 참고).
 * - 조세심판원: 재결례명 검색 (target=ttSpecialDecc, search=1).
 * - 해석: 국세청 target=ntsCgmExpc / 행정안전부 target=moisCgmExpc, 안건명 검색.
 */

export const RULING_TABS = ["supreme", "lower", "tribunal", "interp"] as const;
export type RulingTab = (typeof RULING_TABS)[number];

export function parseRulingTab(v: unknown): RulingTab {
  return RULING_TABS.includes(v as RulingTab) ? (v as RulingTab) : "supreme";
}
export function parseListSort(v: unknown): ListSort {
  return v === "old" ? "old" : "new";
}

function tabLabel(tab: RulingTab, lawId: string): string {
  if (tab === "supreme") return "대법원";
  if (tab === "lower") return "하급심";
  if (tab === "tribunal") return "조세심판원";
  return lawId === "local-tax" ? "행안부 해석" : "국세청 해석";
}

function href(lawId: string, tab: RulingTab, sort: ListSort, page = 1): string {
  const qs = new URLSearchParams();
  if (tab !== "supreme") qs.set("tab", tab);
  if (sort !== "new") qs.set("sort", sort);
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return `/tax/${lawId}/rulings${s ? `?${s}` : ""}`;
}

/** 대법원 · 하급심 · 조세심판원 · 해석 칩 줄 (커뮤니티·법령 칩과 같은 모양). 데이터를 기다리지 않고 바로 그린다. */
export function RulingTabs({ lawId, tab, sort }: { lawId: string; tab: RulingTab; sort: ListSort }) {
  return (
    <nav aria-label="예규·판례 분류" className="mb-4">
      <ul className="-mx-4 flex gap-2 overflow-x-auto whitespace-nowrap px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {RULING_TABS.map((t) => {
          const active = t === tab;
          return (
            <li key={t} className="shrink-0">
              <Link
                href={href(lawId, t, sort)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-8 items-center rounded-full border px-3 text-[13px] transition-colors ${
                  active
                    ? "border-brand-500 bg-brand-50 font-semibold text-brand-700"
                    : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                }`}
              >
                {tabLabel(t, lawId)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 고른 칩의 목록 (Suspense 안에서 그린다). */
export async function RulingsList({
  lawId,
  query,
  tab,
  sort,
  page,
}: {
  lawId: string;
  query: string;
  tab: RulingTab;
  sort: ListSort;
  page: number;
}) {
  const perPage = 20;
  type Loaded =
    | { kind: "cases"; data: Awaited<ReturnType<typeof getCasesByTier>> }
    | { kind: "tribunal"; data: Awaited<ReturnType<typeof searchTribunal>> }
    | { kind: "interp"; agency: "nts" | "mois"; data: Awaited<ReturnType<typeof searchInterpretations>> };
  let loaded: Loaded;
  let error = "";
  try {
    if (tab === "supreme" || tab === "lower") {
      loaded = { kind: "cases", data: await getCasesByTier(query, tab, sort, page, perPage) };
    } else if (tab === "tribunal") {
      loaded = { kind: "tribunal", data: await searchTribunal(query, page, perPage, { titleOnly: true, sort }) };
    } else {
      const agency = lawId === "local-tax" ? "mois" : "nts";
      loaded = { kind: "interp", agency, data: await searchInterpretations(agency, query, sort, page, perPage) };
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    loaded = { kind: "tribunal", data: { total: 0, page, perPage, items: [] } };
  }
  if (error) {
    return <p className="rounded-xl border border-gray-200 p-10 text-center text-gray-500">{error}</p>;
  }

  let rows: ReactNode[];
  let note: ReactNode;
  const total = loaded.data.total;
  if (loaded.kind === "cases") {
    const { counts } = loaded.data;
    rows = loaded.data.items.map((c) => <CaseRow key={c.id} c={c} basePath={`/tax/${lawId}/rulings`} />);
    note = (
      <>
        국가법령정보센터에서 사건명에 &lsquo;{query}&rsquo;이(가) 들어간 판례 {(counts.supreme + counts.lower).toLocaleString()}건
        (대법원 {counts.supreme.toLocaleString()} · 하급심 {counts.lower.toLocaleString()})이에요.
        {tab === "lower" && " 하급심은 고등법원·지방법원·행정법원·지원 판결이에요."}
      </>
    );
  } else if (loaded.kind === "tribunal") {
    rows = loaded.data.items.map((d) => <TribunalRow key={d.id} d={d} />);
    note = <>국가법령정보센터에서 사건명에 &lsquo;{query}&rsquo;이(가) 들어간 조세심판원 결정이에요.</>;
  } else {
    rows = loaded.data.items.map((d) => <InterpRow key={d.id} d={d} lawId={lawId} />);
    note =
      loaded.agency === "nts" ? (
        <>국가법령정보센터에 실린 국세청 법령해석(질의회신) 중 안건명에 &lsquo;{query}&rsquo;이(가) 들어간 것이에요. 본문은 국세법령정보시스템에서 열려요.</>
      ) : (
        <>국가법령정보센터에 실린 행정안전부 법령해석(지방세 유권해석) 중 안건명에 &lsquo;{query}&rsquo;이(가) 들어간 것이에요.</>
      );
  }

  const label = tabLabel(tab, lawId);
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  return (
    <div>
      <p className="mb-3 text-sm text-gray-500">{note}</p>
      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span className="text-gray-700">
          {label} <b className="font-semibold text-gray-900">{total.toLocaleString()}</b>건
        </span>
        <span className="flex items-center gap-2 text-gray-400">
          {(["new", "old"] as const).map((s, i) => (
            <span key={s} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">|</span>}
              <Link
                href={href(lawId, tab, s)}
                aria-current={s === sort ? "true" : undefined}
                className={s === sort ? "font-semibold text-gray-900" : "hover:text-gray-700"}
              >
                {s === "new" ? "최신순" : "오래된순"}
              </Link>
            </span>
          ))}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-gray-200 p-10 text-center text-gray-500">{label} 자료가 없어요.</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">{rows}</ul>
      )}
      {lastPage > 1 && (
        <nav aria-label="페이지" className="mt-6 flex items-center justify-center gap-2 text-sm">
          {page > 1 && (
            <Link href={href(lawId, tab, sort, page - 1)} className="rounded-lg border border-gray-200 px-3 py-1.5 hover:border-brand-300">
              &larr; 이전
            </Link>
          )}
          <span className="px-2 text-gray-500">
            {page} / {lastPage.toLocaleString()}
          </span>
          {page < lastPage && (
            <Link href={href(lawId, tab, sort, page + 1)} className="rounded-lg border border-gray-200 px-3 py-1.5 hover:border-brand-300">
              다음 &rarr;
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

const rowClass = "block px-4 py-3 hover:bg-brand-50/50";

function Meta({ children }: { children: ReactNode }) {
  return <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">{children}</div>;
}

function External() {
  return <span className="text-gray-400">국가법령정보센터에서 열림 ↗</span>;
}

function CaseRow({ c, basePath }: { c: CaseSummary; basePath: string }) {
  const meta = (
    <>
      <Meta>
        <span className="font-medium text-gray-700">{c.court}</span>
        <span>{c.caseNo}</span>
        {c.date && <span>· {c.date}</span>}
        {c.kind && <span className="rounded bg-gray-100 px-1.5 py-0.5">{c.kind}</span>}
        {!c.hasDetail && <External />}
      </Meta>
      <div className="text-sm text-gray-900 line-clamp-2">{c.name}</div>
    </>
  );
  return (
    <li>
      {c.hasDetail ? (
        <Link href={`${basePath}/${c.id}`} className={rowClass}>
          {meta}
        </Link>
      ) : (
        // 본문을 API 로 받을 수 없는 판례는 국가법령정보센터 공개 페이지로 바로 연결
        <a href={c.publicUrl} target="_blank" rel="noopener noreferrer" className={rowClass}>
          {meta}
        </a>
      )}
    </li>
  );
}

function TribunalRow({ d }: { d: TribunalSummary }) {
  return (
    <li>
      <Link href={`/search/tribunal/${d.id}${d.claimNo ? `?no=${encodeURIComponent(d.claimNo)}` : ""}`} className={rowClass}>
        <Meta>
          <span className="font-medium text-gray-700">조세심판원</span>
          {d.claimNo && <span>{d.claimNo}</span>}
          {d.decidedAt && <span>· {d.decidedAt}</span>}
          {d.kind && <span className="rounded bg-gray-100 px-1.5 py-0.5">{d.kind}</span>}
        </Meta>
        <div className="text-sm text-gray-900 line-clamp-2">{d.name}</div>
      </Link>
    </li>
  );
}

function InterpRow({ d, lawId }: { d: InterpSummary; lawId: string }) {
  const meta = (
    <>
      <Meta>
        <span className="font-medium text-gray-700">{d.agency || (lawId === "local-tax" ? "행정안전부" : "국세청")}</span>
        {d.no && <span>{d.no}</span>}
        {d.date && <span>· {d.date}</span>}
        {d.externalUrl && <span className="text-gray-400">국세법령정보시스템에서 열림 ↗</span>}
      </Meta>
      <div className="text-sm text-gray-900 line-clamp-2">{d.name}</div>
    </>
  );
  if (d.externalUrl) {
    return (
      <li>
        <a href={d.externalUrl} target="_blank" rel="noopener noreferrer" className={rowClass}>
          {meta}
        </a>
      </li>
    );
  }
  if (lawId === "local-tax" && /^\d{1,12}$/.test(d.id)) {
    return (
      <li>
        <Link href={`/tax/${lawId}/rulings/mois/${d.id}`} className={rowClass}>
          {meta}
        </Link>
      </li>
    );
  }
  return <li className="px-4 py-3">{meta}</li>;
}
