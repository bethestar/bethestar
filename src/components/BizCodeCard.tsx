import { bizCode, type BizCodeResult, type Ksic11Hit, type KsicLink } from "@/lib/bizCode";

const LEVEL_VIEW: Record<BizCodeResult["level"], { label: string; cls: string }> = {
  all: { label: "융자제외 업종 해당", cls: "bg-red-50 text-red-700" },
  part: { label: "일부 해당 · 세부 업종 확인", cls: "bg-amber-50 text-amber-800" },
  none: { label: "융자제외 업종 아님", cls: "bg-green-50 text-green-700" },
  unknown: { label: "판정 불가", cls: "bg-gray-100 text-gray-600" },
};

/** 한 업종코드에 표준산업분류가 여럿 이어지면(최대 6개) 앞 2개만 펼쳐 둔다. */
const SHOW = 2;

const HIT_VIEW: Record<Ksic11Hit["level"], string> = { all: "해당", part: "일부", none: "아님" };

/** 업종코드 → 표준산업분류(10차·11차) → 중진공 정책자금 융자제외 업종 여부. 공고는 거르지 않는 참고 표시. */
export default function BizCodeCard({ code, invalid }: { code?: string; invalid?: boolean }) {
  if (invalid) {
    return (
      <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        업종코드는 숫자 6자리로 넣어 주세요. 사업자등록증명이나 홈택스 사업자 정보에서 확인할 수 있어요.
      </section>
    );
  }
  if (!code) return null;
  const r = bizCode.lookupBizCode(code);
  const s = bizCode.sources;

  return (
    <section className="mt-4 rounded-xl border border-gray-200 p-4 sm:p-5" aria-label="업종코드 확인">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 font-semibold text-gray-900">
          업종코드 {code}
          {r.title && <span className="ml-1.5 font-normal text-gray-600">{r.title}</span>}
        </h2>
        {r.found && (
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${LEVEL_VIEW[r.level].cls}`}>
            중진공 정책자금 · {LEVEL_VIEW[r.level].label}
          </span>
        )}
      </div>

      {!r.found ? (
        <p className="mt-2 text-sm text-gray-600">
          국세청 연계표(2021년 귀속 업종코드)에 없는 코드예요. 그 뒤 새로 생기거나 바뀐 코드일 수 있으니 홈택스 업종코드 조회로 확인해 주세요.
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
          중진공 정책자금 융자제외 대상 업종(2026.1.1판)
        </a>
        . 공고 목록은 업종으로 거르지 않아요. 소상공인시장진흥공단 융자와 각 공고의 제외 업종은 공고문에서 확인하세요.
      </p>
    </section>
  );
}

function LinkRow({ link: l }: { link: KsicLink }) {
  const k11Same = l.k11.length === 1 && l.k11[0].code === l.code && l.k11[0].name === l.name;
  const rows = l.k11.flatMap((h) => h.rows.map((x) => ({ ...x, k11: h.code })));
  const seen = new Set<string>();
  return (
    <li className="text-sm">
      {l.code ? (
        <p className="text-gray-800">
          <span className="text-gray-500">표준산업분류 10차</span> {l.code} {l.name}
          {l.plus && <span className="ml-1 text-xs text-gray-400">(연계표에 &lsquo;+&rsquo; 표시)</span>}
        </p>
      ) : (
        <p className="text-gray-600">연계표에 이 업종과 이어진 표준산업분류가 없어요(&ldquo;해당사항 없음&rdquo;).</p>
      )}
      {l.ntsName && <p className="mt-0.5 text-xs text-gray-500">국세청 업종명: {l.ntsName}</p>}
      {l.detail && <p className="mt-0.5 text-xs text-gray-500">적용 범위: {l.detail}</p>}
      {l.k11.length > 0 && (
        <p className="mt-1 text-xs text-gray-600">
          <span className="text-gray-500">11차</span>{" "}
          {k11Same
            ? "같은 코드·이름"
            : l.k11.map((h, i) => (
                <span key={h.code}>
                  {i > 0 && ", "}
                  {h.code} {h.name}
                  {l.k11.length > 1 && <span className="text-gray-400"> ({HIT_VIEW[h.level]})</span>}
                </span>
              ))}
        </p>
      )}
      {rows.length > 0 && (
        <ul className="mt-1.5 space-y-1">
          {rows
            .filter((x) => {
              const k = `${x.row.code}-${x.excepted}`;
              if (seen.has(k)) return false;
              seen.add(k);
              return true;
            })
            .map((x) => (
              <li
                key={`${x.row.code}-${x.excepted}`}
                className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${x.excepted ? "bg-green-50 text-green-800" : x.row.level === "all" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}
              >
                <span className="font-medium">
                  {x.excepted ? "지원 가능 예외" : x.row.level === "all" ? "융자제외" : "일부 제외"} · {x.row.code}
                </span>{" "}
                {x.row.text}
              </li>
            ))}
        </ul>
      )}
    </li>
  );
}
