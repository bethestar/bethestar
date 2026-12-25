import Link from "next/link";
import type { ReactNode } from "react";
import {
  getCasesByTier,
  searchInterpretations,
  NO_TRIBUNAL_NAME,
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

export const PAGE_SIZES = [20, 50, 100] as const;
export function parsePageSize(v: unknown): number {
  const n = Number(v);
  return (PAGE_SIZES as readonly number[]).includes(n) ? n : 20;
}
/** 결과 내 검색어: 앞뒤 공백을 빼고 50자까지 */
export function parseKeyword(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 50) : "";
}

export interface RulingsState {
  tab: RulingTab;
  sort: ListSort;
  size: number;
  q: string;
}

function href(lawId: string, st: RulingsState, page = 1): string {
  const qs = new URLSearchParams();
  if (st.tab !== "supreme") qs.set("tab", st.tab);
  if (st.q) qs.set("q", st.q);
  if (st.sort !== "new") qs.set("sort", st.sort);
  if (st.size !== 20) qs.set("size", String(st.size));
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return `/tax/${lawId}/rulings${s ? `?${s}` : ""}`;
}

/** 대법원 · 하급심 · 조세심판원 · 해석 칩 줄 (커뮤니티·법령 칩과 같은 모양). 데이터를 기다리지 않고 바로 그린다. */
export function RulingTabs({ lawId, state }: { lawId: string; state: RulingsState }) {
  const { tab } = state;
  return (
    <nav aria-label="예규·판례 분류" className="mb-4">
      <ul className="-mx-4 flex gap-2 overflow-x-auto whitespace-nowrap px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {RULING_TABS.map((t) => {
          const active = t === tab;
          return (
            <li key={t} className="shrink-0">
              <Link
                href={href(lawId, { ...state, tab: t })}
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
  state,
  page,
}: {
  lawId: string;
  query: string;
  state: RulingsState;
  page: number;
}) {
  const { tab, sort, q } = state;
  const perPage = state.size;
  // 조세심판원·해석은 API 검색어에 낱말을 더한다 (띄어쓰기 = 그리고)
  const apiQuery = q ? `${query} ${q}` : query;
  type Loaded =
    | { kind: "cases"; data: Awaited<ReturnType<typeof getCasesByTier>> }
    | { kind: "tribunal"; data: Awaited<ReturnType<typeof searchTribunal>> }
    | { kind: "interp"; agency: "nts" | "mois"; data: Awaited<ReturnType<typeof searchInterpretations>> };
  let loaded: Loaded;
  let error = "";
  try {
    if (tab === "supreme" || tab === "lower") {
      loaded = { kind: "cases", data: await getCasesByTier(query, tab, sort, page, perPage, q) };
    } else if (tab === "tribunal") {
      loaded = { kind: "tribunal", data: await searchTribunal(apiQuery, page, perPage, { titleOnly: true, sort }) };
    } else {
      const agency = lawId === "local-tax" ? "mois" : "nts";
      loaded = { kind: "interp", agency, data: await searchInterpretations(agency, apiQuery, sort, page, perPage) };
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
        국가법령정보센터에서 사건명에 &lsquo;{query}&rsquo;이(가) 들어간 판례{q && <> 중 &lsquo;{q}&rsquo;이(가) 들어간 것</>}{" "}
        {(counts.supreme + counts.lower).toLocaleString()}건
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
      <form action={`/tax/${lawId}/rulings`} className="mb-3 flex items-center gap-2" role="search">
        {tab !== "supreme" && <input type="hidden" name="tab" value={tab} />}
        {sort !== "new" && <input type="hidden" name="sort" value={sort} />}
        {state.size !== 20 && <input type="hidden" name="size" value={state.size} />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={50}
          placeholder="결과 내 검색 (예: 합병, 2024두)"
          aria-label="결과 내 검색"
          className="h-9 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 text-sm outline-none placeholder:text-gray-400 focus:border-brand-500 sm:max-w-xs"
        />
        <button type="submit" className="h-9 shrink-0 rounded-lg bg-gray-900 px-3 text-sm font-semibold text-white hover:bg-gray-700">
          찾기
        </button>
        {q && (
          <Link href={href(lawId, { ...state, q: "" })} className="shrink-0 text-sm text-gray-500 hover:text-gray-800">
            지우기
          </Link>
        )}
      </form>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <span className="text-gray-700">
          {label} {q && <span className="text-brand-700">&lsquo;{q}&rsquo; </span>}
          <b className="font-semibold text-gray-900">{total.toLocaleString()}</b>건
        </span>
        <span className="flex items-center gap-2 text-gray-400">
          {(["new", "old"] as const).map((s, i) => (
            <span key={s} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">|</span>}
              <Link
                href={href(lawId, { ...state, sort: s })}
                aria-current={s === sort ? "true" : undefined}
                className={s === sort ? "font-semibold text-gray-900" : "hover:text-gray-700"}
              >
                {s === "new" ? "최신순" : "오래된순"}
              </Link>
            </span>
          ))}
          <span aria-hidden="true">|</span>
          {PAGE_SIZES.map((n) => (
            <Link
              key={n}
              href={href(lawId, { ...state, size: n })}
              aria-current={n === state.size ? "true" : undefined}
              aria-label={`한 쪽에 ${n}건씩`}
              className={n === state.size ? "font-semibold text-gray-900" : "hover:text-gray-700"}
            >
              {n}개
            </Link>
          ))}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-gray-200 p-10 text-center text-gray-500">{label} 자료가 없어요.</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">{rows}</ul>
      )}
      {lastPage > 1 && <Pager lawId={lawId} state={state} page={page} lastPage={lastPage} />}
    </div>
  );
}

/**
 * 쪽 번호 줄 (국가법령정보센터 판례 목록과 같은 구성): « 처음 ‹ 이전 [번호 10개씩] 다음 › 끝 » + 쪽 번호 넣어 이동.
 * 폰에서는 번호를 5개만 보인다.
 */
function Pager({ lawId, state, page, lastPage }: { lawId: string; state: RulingsState; page: number; lastPage: number }) {
  const block = 10;
  const start = Math.floor((page - 1) / block) * block + 1;
  const end = Math.min(lastPage, start + block - 1);
  // 폰: 지금 쪽을 가운데 둔 5개
  const mStart = Math.max(1, Math.min(page - 2, lastPage - 4));
  const mEnd = Math.min(lastPage, mStart + 4);
  const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  const mNums = Array.from({ length: mEnd - mStart + 1 }, (_, i) => mStart + i);
  const all = Array.from(new Set([...nums, ...mNums])).sort((a, b) => a - b);
  const box = "h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm";
  const btn = `inline-flex ${box}`;
  const arrow = (to: number, label: string, text: string, show: boolean) =>
    show ? (
      <Link href={href(lawId, state, to)} aria-label={label} className={`${btn} text-gray-600 hover:bg-gray-100`}>
        {text}
      </Link>
    ) : (
      <span aria-hidden="true" className={`${btn} text-gray-300`}>
        {text}
      </span>
    );
  return (
    <nav aria-label="페이지" className="mt-6 flex flex-col items-center gap-3">
      <div className="flex items-center gap-0.5">
        {arrow(1, "첫 쪽", "«", page > 1)}
        {arrow(page - 1, "이전 쪽", "‹", page > 1)}
        {all.map((n) => {
          const inPc = n >= start && n <= end;
          const inMobile = n >= mStart && n <= mEnd;
          const vis = `${inMobile ? "inline-flex" : "hidden"} ${inPc ? "sm:inline-flex" : "sm:hidden"}`;
          return n === page ? (
            <span key={n} aria-current="page" className={`${box} ${vis} bg-brand-600 font-semibold text-white`}>
              {n.toLocaleString()}
            </span>
          ) : (
            <Link key={n} href={href(lawId, state, n)} className={`${box} ${vis} text-gray-700 hover:bg-gray-100`}>
              {n.toLocaleString()}
            </Link>
          );
        })}
        {arrow(page + 1, "다음 쪽", "›", page < lastPage)}
        {arrow(lastPage, "마지막 쪽", "»", page < lastPage)}
      </div>
      <form action={`/tax/${lawId}/rulings`} className="flex items-center gap-2 text-sm text-gray-500">
        {state.tab !== "supreme" && <input type="hidden" name="tab" value={state.tab} />}
        {state.q && <input type="hidden" name="q" value={state.q} />}
        {state.sort !== "new" && <input type="hidden" name="sort" value={state.sort} />}
        {state.size !== 20 && <input type="hidden" name="size" value={state.size} />}
        <input
          type="number"
          name="page"
          min={1}
          max={lastPage}
          defaultValue={page}
          aria-label="이동할 쪽 번호"
          className="h-9 w-20 rounded-lg border border-gray-300 px-2 text-center text-gray-900 outline-none focus:border-brand-500"
        />
        <span>/ {lastPage.toLocaleString()}쪽</span>
        <button type="submit" className="h-9 rounded-lg border border-gray-300 px-3 text-gray-700 hover:border-gray-400">
          이동
        </button>
      </form>
    </nav>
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
        <div className="text-sm text-gray-900 line-clamp-2">{d.name || NO_TRIBUNAL_NAME}</div>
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
