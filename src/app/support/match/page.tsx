import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import SupportCard, { type CardBadge } from "@/components/SupportCard";
import SupportTabs from "@/components/SupportTabs";
import BizCodeCard from "@/components/BizCodeCard";
import { normalizeBizCode } from "@/lib/bizCodeCore";
import {
  configuredSources,
  ELIGIBLE_REGIONS,
  matchSupportPrograms,
  SOURCE_INFO,
  STAGES,
  SUPPORT_FIELDS,
  type EligibleProfile,
  type JudgedItem,
  type SupportField,
  type SupportSource,
} from "@/lib/govSupport";

export const metadata = {
  title: "받을 수 있는 지원사업 찾기 | 세무인",
  description: "사업장 지역·업력·대표자 나이를 넣으면 조건이 안 맞는 지원사업 공고를 빼고 보여 줍니다. 업종코드·업종명으로 정책자금 융자제외 업종인지도 확인합니다.",
};

/** 묶음마다 보여 줄 개수: 처음 20건, 더보기를 누를 때마다 늘린다. */
const PAGE_STEPS = [20, 60, 200];

const CHECK_LABEL: Record<string, string> = { region: "지역", stage: "업력", age: "나이", user: "사업자 대상" };
const SOURCE_ORDER: SupportSource[] = ["bizinfo", "kstartup", "panpan", "gov24"];

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

interface View extends EligibleProfile {
  /** 국세청 업종코드 6자리(공고를 거르지 않고 업종 확인 카드만 띄운다) */
  biz?: string;
  /** 업종코드 칸에 넣은 업종명(코드 후보를 보여 준다) */
  bizQuery?: string;
  n: number;
  m: number;
}

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  const t = s?.trim();
  return t ? t.slice(0, 20) : undefined;
}

function parse(sp: { [key: string]: string | string[] | undefined }): View {
  const region = one(sp.region);
  const stage = one(sp.stage);
  const field = one(sp.field);
  const age = Number(one(sp.age));
  const bizRaw = one(sp.biz);
  const biz = normalizeBizCode(bizRaw);
  const step = (v?: string) => (PAGE_STEPS.includes(Number(v)) ? Number(v) : PAGE_STEPS[0]);
  return {
    region: region && ELIGIBLE_REGIONS.includes(region) ? region : undefined,
    stage: stage && stage in STAGES ? stage : undefined,
    age: Number.isInteger(age) && age >= 14 && age <= 100 ? age : undefined,
    field: field && field in SUPPORT_FIELDS ? (field as SupportField) : undefined,
    biz,
    bizQuery: bizRaw && !biz ? bizRaw : undefined,
    n: step(one(sp.n)),
    m: step(one(sp.m)),
  };
}

function href(v: View, change: Partial<View>): string {
  const q = { ...v, ...change };
  const p = new URLSearchParams();
  if (q.region) p.set("region", q.region);
  if (q.stage) p.set("stage", q.stage);
  if (q.age !== undefined) p.set("age", String(q.age));
  if (q.field) p.set("field", q.field);
  if (q.biz) p.set("biz", q.biz);
  else if (q.bizQuery) p.set("biz", q.bizQuery);
  if (q.n !== PAGE_STEPS[0]) p.set("n", String(q.n));
  if (q.m !== PAGE_STEPS[0]) p.set("m", String(q.m));
  const qs = p.toString();
  return qs ? `/support/match?${qs}` : "/support/match";
}

export default async function SupportMatchPage({ searchParams }: { searchParams: SearchParams }) {
  const view = parse(await searchParams);
  const hasProfile = Boolean(view.region || view.stage || view.age !== undefined);
  const anyConfigured = Object.values(configuredSources()).some(Boolean);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <SupportTabs active="match" />
      <div className="mb-6">
        <h1 className="mb-2 text-2xl font-bold text-gray-900 sm:text-3xl">받을 수 있는 지원사업 찾기</h1>
        <p className="text-gray-500">사업장 조건을 넣으면 조건이 안 맞는 공고를 빼고 보여 드려요.</p>
      </div>

      <ProfileForm view={view} />
      <BizCodeCard code={view.biz} query={view.bizQuery} hrefFor={(c) => href(view, { biz: c, bizQuery: undefined })} />

      {!anyConfigured ? (
        <p className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
          서버에 지원사업 API 키가 설정되지 않아 공고를 불러올 수 없어요.
        </p>
      ) : hasProfile ? (
        <Suspense key={JSON.stringify({ ...view, biz: undefined, bizQuery: undefined })} fallback={<Skeleton />}>
          <Results view={view} />
        </Suspense>
      ) : view.biz || view.bizQuery ? null : (
        <HowItWorks />
      )}

      <p className="mt-10 text-xs leading-relaxed text-gray-400">
        각 기관 공개 API의 지역·창업업력·대상연령 칸으로만 가려요. 업종코드는 융자제외 업종 확인용이며 공고를 거르지 않아요. 매출·상시근로자 수·체납·중복 수혜 같은 요건은 공고문에만 있어
        가리지 못하니, 신청 전에 반드시 공식 공고문을 확인하세요. 세무인은 신청을 대행하지 않아요.
      </p>
    </div>
  );
}

function ProfileForm({ view }: { view: View }) {
  const cls =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500";
  return (
    <Form action="/support/match" className="rounded-xl border border-gray-200 bg-gray-50 p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-12">
        <label className="md:col-span-2">
          <span className="mb-1 block text-xs font-medium text-gray-500">사업장 지역</span>
          <select name="region" defaultValue={view.region ?? ""} className={cls}>
            <option value="">선택</option>
            {ELIGIBLE_REGIONS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="md:col-span-2">
          <span className="mb-1 block text-xs font-medium text-gray-500">창업 후 기간</span>
          <select name="stage" defaultValue={view.stage ?? ""} className={cls}>
            <option value="">선택</option>
            {Object.entries(STAGES).map(([k, s]) => (
              <option key={k} value={k}>{s.label}</option>
            ))}
          </select>
        </label>
        <label className="md:col-span-2">
          <span className="mb-1 block text-xs font-medium text-gray-500">대표자 만 나이</span>
          <input
            name="age"
            type="number"
            inputMode="numeric"
            min={14}
            max={100}
            defaultValue={view.age}
            placeholder="선택"
            className={cls}
          />
        </label>
        <label className="md:col-span-2">
          <span className="mb-1 block text-xs font-medium text-gray-500">업종코드·업종명</span>
          <input
            name="biz"
            type="text"
            maxLength={20}
            defaultValue={view.biz ?? view.bizQuery}
            placeholder="552101 또는 한식"
            title="국세청 업종코드 6자리나 업종명"
            className={cls}
          />
        </label>
        <label className="md:col-span-2">
          <span className="mb-1 block text-xs font-medium text-gray-500">관심 분야</span>
          <select name="field" defaultValue={view.field ?? ""} className={cls}>
            <option value="">전체</option>
            {(Object.entries(SUPPORT_FIELDS) as [SupportField, string][]).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end md:col-span-2">
          <button type="submit" className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-700">
            찾기
          </button>
        </div>
      </div>
    </Form>
  );
}

function HowItWorks() {
  return (
    <ol className="mt-6 space-y-2 text-sm text-gray-600">
      <li>1. 사업장 지역, 창업 후 기간, 대표자 나이 중 아는 것만 넣으세요.</li>
      <li>2. 공고에 적힌 조건과 다르면 뺍니다. 공고에 그 칸이 없으면 빼지 않고 &ldquo;공고문 확인&rdquo;으로 따로 모아 둡니다.</li>
      <li>3. 업종코드(6자리)나 업종명을 넣으면 표준산업분류와 중진공·소진공 정책자금 융자제외 업종인지 함께 보여 드려요. 공고는 업종으로 거르지 않아요.</li>
      <li>4. 주소에 조건이 담겨 있어 거래처별로 즐겨찾기해 두면 다음에 바로 볼 수 있어요.</li>
    </ol>
  );
}

function badgesFor(item: JudgedItem): CardBadge[] {
  const raw: Record<string, string | undefined> = {
    region: item.source === "bizinfo" ? (item as { hashtags?: string }).hashtags : item.region || undefined,
    stage: (item as { businessAge?: string }).businessAge || undefined,
    age: (item as { targetAge?: string }).targetAge || undefined,
    user: (item as { userType?: string }).userType || undefined,
  };
  return Object.entries(item.checks).map(([k, v]) => ({ label: CHECK_LABEL[k] ?? k, ok: v === "match", raw: raw[k] }));
}

async function Results({ view }: { view: View }) {
  const r = await matchSupportPrograms(view);
  const configured = configuredSources();
  const outParts = Object.entries(r.outBy).map(([k, n]) => `${CHECK_LABEL[k] ?? k} ${n.toLocaleString()}`);
  const nextN = PAGE_STEPS.find((s) => s > view.n);
  const nextM = PAGE_STEPS.find((s) => s > view.m);

  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap gap-2">
        {SOURCE_ORDER.filter((s) => configured[s] || r.sources[s]).map((s) => {
          const rep = r.sources[s];
          const state = !configured[s] ? "nokey" : rep?.ok ? "ok" : rep ? "error" : "skip";
          if (state === "skip") return null;
          return (
            <span
              key={s}
              title={state === "error" ? rep?.error : undefined}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                state === "ok" ? "bg-green-50 text-green-700" : state === "nokey" ? "bg-gray-100 text-gray-500" : "bg-red-50 text-red-700"
              }`}
            >
              {SOURCE_INFO[s].label}
              {state === "ok" && ` ${(rep?.matched ?? 0).toLocaleString()}건`}
              {state === "nokey" && " · 키 미설정"}
              {state === "error" && " · 조회 실패"}
            </span>
          );
        })}
        {!view.region && configured.gov24 && (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500">보조금24는 지역을 고르면 함께 찾아요</span>
        )}
      </div>

      {!r.complete && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-700">
          일부 출처를 조회하지 못했어요. 빠진 공고가 있을 수 있으니 각 포털에서도 확인해 주세요.
        </p>
      )}
      {r.sources.gov24?.ok && r.sources.gov24.partial && (
        <p className="mb-4 rounded-lg bg-gray-50 px-4 py-2.5 text-sm text-gray-600">
          보조금24는 이 지역 혜택 {(r.sources.gov24.total ?? 0).toLocaleString()}건 중 {(r.sources.gov24.fetched ?? 0).toLocaleString()}건에서 찾았어요.
        </p>
      )}

      <h2 className="text-lg font-bold text-gray-900">
        조건에 맞는 공고 <span className="text-brand-700">{r.match.length.toLocaleString()}건</span>
      </h2>
      <p className="mb-4 mt-1 text-sm text-gray-500">
        공고문 확인 필요 {r.check.length.toLocaleString()}건
        {r.out > 0 && ` · 조건이 안 맞아 뺀 공고 ${r.out.toLocaleString()}건(${outParts.join(", ")})`}
      </p>

      {r.match.length === 0 ? (
        <p className="mb-6 rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500">
          조건이 모두 확인된 공고는 없어요. 아래 &ldquo;공고문 확인 필요&rdquo; 공고를 살펴보세요.
        </p>
      ) : (
        <>
          <ul className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {r.match.slice(0, view.n).map((item) => (
              <SupportCard key={`${item.source}-${item.id}-${item.title}`} item={item} badges={badgesFor(item)} />
            ))}
          </ul>
          {r.match.length > view.n && nextN && (
            <div className="mt-5 text-center">
              <Link href={href(view, { n: nextN })} scroll={false} className="inline-block rounded-lg bg-brand-50 px-5 py-2.5 text-sm font-medium text-brand-700 hover:bg-brand-100">
                더보기
              </Link>
            </div>
          )}
        </>
      )}

      {r.check.length > 0 && (
        <details className="group mt-8 rounded-xl border border-gray-200" open={view.m !== PAGE_STEPS[0]}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5">
            <span>
              <span className="font-semibold text-gray-900">공고문 확인 필요 {r.check.length.toLocaleString()}건</span>
              <span className="mt-0.5 block text-xs text-gray-500">출처에 업력·나이 같은 칸이 없어 자동으로 가릴 수 없는 공고예요.</span>
            </span>
            <span className="shrink-0 text-sm text-brand-700 group-open:hidden">펼치기</span>
            <span className="hidden shrink-0 text-sm text-brand-700 group-open:inline">접기</span>
          </summary>
          <div className="border-t border-gray-100 p-4">
            <ul className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              {r.check.slice(0, view.m).map((item) => (
                <SupportCard key={`${item.source}-${item.id}-${item.title}`} item={item} badges={badgesFor(item)} />
              ))}
            </ul>
            {r.check.length > view.m && nextM && (
              <div className="mt-5 text-center">
                <Link href={href(view, { m: nextM })} scroll={false} className="inline-block rounded-lg bg-brand-50 px-5 py-2.5 text-sm font-medium text-brand-700 hover:bg-brand-100">
                  더보기
                </Link>
              </div>
            )}
          </div>
        </details>
      )}
    </section>
  );
}

function Skeleton() {
  return (
    <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2" aria-busy="true" aria-label="공고를 불러오는 중">
      {Array.from({ length: 4 }).map((_, i) => (
        <li key={i} className="animate-pulse rounded-xl border border-gray-200 p-5">
          <div className="mb-3 h-3 w-24 rounded bg-gray-200" />
          <div className="mb-2 h-4 w-3/4 rounded bg-gray-200" />
          <div className="h-3 w-2/3 rounded bg-gray-100" />
        </li>
      ))}
    </ul>
  );
}
