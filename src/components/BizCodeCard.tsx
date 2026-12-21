import Link from "next/link";
import { bizCode, FUND_IDS, type FundId, type FundResult, type Ksic11Hit, type KsicLink, type RowHit } from "@/lib/bizCode";

const FUND_LABEL: Record<FundId, string> = { kosmes: "중진공", semas: "소진공" };

function levelView(f: FundResult): { label: string; cls: string } {
  if (f.level === "all") return { label: "융자제외 업종", cls: "bg-red-50 text-red-700" };
  if (f.level === "part" && f.broad) return { label: "특정 품목·업태만 제외", cls: "bg-amber-50 text-amber-800" };
  if (f.level === "part") return { label: "일부 해당 · 세부 업종 확인", cls: "bg-amber-50 text-amber-800" };
  if (f.level === "none") return { label: "융자제외 아님", cls: "bg-green-50 text-green-700" };
  return { label: "판정 불가", cls: "bg-gray-100 text-gray-600" };
}

const HIT_VIEW: Record<string, string> = { all: "제외", part: "일부", none: "아님" };

/** 한 업종코드에 표준산업분류가 여럿 이어지면(최대 6개) 앞 2개만 펼쳐 둔다. */
const SHOW = 2;

/**
 * 업종코드 → 표준산업분류(10차·11차) → 중진공·소진공 정책자금 융자제외 업종 여부.
 * 업종명을 넣으면 코드 후보를 보여 준다. 공고는 거르지 않는 참고 표시.
 */
export default function BizCodeCard({
  code,
  query,
  hrefFor,
}: {
  code?: string;
  query?: string;
  /** 후보 코드를 눌렀을 때 갈 주소(다른 조건은 유지) */
  hrefFor: (code: string) => string;
}) {
  if (code) return <Result code={code} />;
  if (query) return <Search query={query} hrefFor={hrefFor} />;
  return null;
}

function Search({ query, hrefFor }: { query: string; hrefFor: (code: string) => string }) {
  const { hits, total } = bizCode.searchBizCodes(query);
  return (
    <section className="mt-4 rounded-xl border border-gray-200 p-4 sm:p-5" aria-label="업종코드 찾기">
      <h2 className="font-semibold text-gray-900">
        &lsquo;{query}&rsquo; 업종 <span className="text-brand-700">{total.toLocaleString()}개</span>
      </h2>
      {total === 0 ? (
        <p className="mt-2 text-sm text-gray-600">맞는 업종이 없어요. 더 짧은 낱말(예: 한식, 세무, 미용)로 찾아 보세요.</p>
      ) : (
        <>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {hits.map((h) => (
              <li key={h.code} className="min-w-0">
                <Link
                  href={hrefFor(h.code)}
                  className="block rounded-lg border border-gray-200 px-3 py-2 text-sm hover:border-brand-300 hover:bg-brand-50"
                >
                  <span className="font-medium text-gray-900">{h.code}</span> <span className="text-gray-700">{h.title}</span>
                  {h.detail && <span className="mt-0.5 block truncate text-xs text-gray-500">{h.detail}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {total > hits.length && <p className="mt-2 text-xs text-gray-500">앞 {hits.length}개만 보여요. 낱말을 더 넣으면 좁혀져요.</p>}
        </>
      )}
    </section>
  );
}

function Result({ code }: { code: string }) {
  const r = bizCode.lookupBizCode(code);
  const s = bizCode.sources;

  return (
    <section className="mt-4 rounded-xl border border-gray-200 p-4 sm:p-5" aria-label="업종코드 확인">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 font-semibold text-gray-900">
          업종코드 {code}
          {r.title && <span className="ml-1.5 font-normal text-gray-600">{r.title}</span>}
        </h2>
        {r.found && (
          <div className="flex flex-wrap gap-1.5">
            {FUND_IDS.map((f) => {
              const v = levelView(r.funds[f]);
              return (
                <span key={f} className={`rounded-full px-3 py-1 text-xs font-medium ${v.cls}`}>
                  {FUND_LABEL[f]} · {v.label}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {r.newName ? (
        <p className="mt-2 text-sm text-gray-600">
          2025년 귀속 경비율 고시에 새로 생긴 코드예요. 국세청 표준산업분류 연계표(2021년 귀속)에 없어 융자제외 업종인지 판정할 수 없어요.
        </p>
      ) : !r.found ? (
        <p className="mt-2 text-sm text-gray-600">
          국세청 연계표(2021년 귀속)와 2025년 귀속 경비율 고시에 없는 코드예요. 홈택스 업종코드 조회로 확인해 주세요.
        </p>
      ) : (
        <>
          <ul className="mt-3 space-y-3">
            {r.links.slice(0, SHOW).map((l, i) => (
              <LinkRow key={`${l.code}-${i}`} link={l} />
            ))}
          </ul>
          {r.links.length > SHOW && (
            <details className="group mt-3">
              <summary className="cursor-pointer list-none text-sm text-brand-700">
                <span className="group-open:hidden">이어진 표준산업분류 {r.links.length - SHOW}개 더 보기</span>
                <span className="hidden group-open:inline">접기</span>
              </summary>
              <ul className="mt-3 space-y-3">
                {r.links.slice(SHOW).map((l, i) => (
                  <LinkRow key={`${l.code}-${i}`} link={l} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      <p className="mt-4 text-xs leading-relaxed text-gray-400">
        출처:{" "}
        <a href={s.nts.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-600">
          국세청 업종코드-10차 표준산업분류 연계표(2021.9.23)
        </a>
        {" · "}
        <a href={s.k11.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-600">
          국가데이터처 산업분류 연계표(10차→11차, 2026.4.30)
        </a>
        {" · "}
        <a href={s.kosmes.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-600">
          중진공 융자제외 대상 업종(2026.1.1판)
        </a>
        {" · "}
        <a href={s.semas.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-600">
          소진공 2026 융자 공고 별표1(제2025-656호)
        </a>
        {r.newName && (
          <>
            {" · "}
            <a href={s.ntsNew.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-600">
              2025년 귀속 경비율 고시
            </a>
          </>
        )}
        . 공고 목록은 업종으로 거르지 않아요. 소진공 표 끝의 &lsquo;기타 불건전 업종&rsquo;과 재해자금 예외는 코드가 없어 판정에 넣지 않았으니
        공고문에서 확인하세요.
      </p>
    </section>
  );
}

function LinkRow({ link: l }: { link: KsicLink }) {
  const k11Same = l.k11.length === 1 && l.k11[0].code === l.code && l.k11[0].name === l.name;
  return (
    <li className="text-sm">
      {l.code ? (
        <p className="text-gray-800">
          <span className="text-gray-500">표준산업분류 10차</span> {l.code} {l.name}
        </p>
      ) : (
        <p className="text-gray-600">연계표에 이 업종과 이어진 표준산업분류가 없어요(&ldquo;해당사항 없음&rdquo;).</p>
      )}
      {l.ntsName && <p className="mt-0.5 text-xs text-gray-500">국세청 업종명: {l.ntsName}</p>}
      {l.detail && <p className="mt-0.5 text-xs text-gray-500">적용 범위: {l.detail}</p>}
      {l.k11.length > 0 && (
        <p className="mt-1 text-xs text-gray-600">
          <span className="text-gray-500">11차</span>{" "}
          {k11Same ? "같은 코드·이름" : l.k11.map((h, i) => <K11 key={h.code} hit={h} first={i === 0} many={l.k11.length > 1} />)}
        </p>
      )}
      <RowList hits={l.k11} />
    </li>
  );
}

function K11({ hit: h, first, many }: { hit: Ksic11Hit; first: boolean; many: boolean }) {
  return (
    <span>
      {!first && ", "}
      {h.code} {h.name}
      {many && (
        <span className="text-gray-400">
          {" "}
          (중진공 {HIT_VIEW[h.funds.kosmes.level]} · 소진공 {HIT_VIEW[h.funds.semas.level]})
        </span>
      )}
    </span>
  );
}

function RowList({ hits }: { hits: Ksic11Hit[] }) {
  const seen = new Set<string>();
  const items: { fund: FundId; hit: RowHit }[] = [];
  for (const h of hits) {
    for (const f of FUND_IDS) {
      for (const x of h.funds[f].rows) {
        const k = `${f}-${x.row.code}-${x.level}`;
        if (seen.has(k)) continue;
        seen.add(k);
        items.push({ fund: f, hit: x });
      }
    }
  }
  if (!items.length) return null;
  return (
    <ul className="mt-1.5 space-y-1">
      {items.map(({ fund, hit: x }) => (
        <li
          key={`${fund}-${x.row.code}-${x.level}`}
          className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
            x.level === "none" ? "bg-green-50 text-green-800" : x.level === "all" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"
          }`}
        >
          <span className="font-medium">
            {FUND_LABEL[fund]}{" "}
            {x.level === "none" ? "신청 가능 예외" : x.level === "all" ? "융자제외" : x.row.level === "all" ? "조건부 신청 가능" : "일부 제외"} ·{" "}
            {x.row.code}
          </span>{" "}
          {x.row.text}
        </li>
      ))}
    </ul>
  );
}
