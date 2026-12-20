import Link from "next/link";
import { Suspense } from "react";
import { buildCaseChain, quickCaseChain, type ChainRow } from "@/lib/caseChain";
import type { CaseDetail } from "@/lib/lawGoKr";

/**
 * 판례 상세의 "심급" 줄: 제1심 → 원심 → 이 판결 → 상급심.
 * 전심은 판결문 머리(【원심판결】 등)에 적힌 글자 그대로, 상급심은 사이트에 수록된 판결 가운데
 * 판결문이 이 판결을 전심으로 적은 것만 잇는다. 이을 것이 없으면 아무것도 그리지 않는다.
 * 줄 아래 한 줄 요지는 원자료 글자 그대로다(판결문 주문 첫 줄, 본문 없는 출처는 목록 제목).
 * PC 는 펼쳐 두고, 폰은 한 줄로 접어 둔다(<details>, 스크립트 없이 열고 닫는다).
 */
export default function CaseHistory({ detail, basePath }: { detail: CaseDetail; basePath: string }) {
  // 링크·요지·상급심 조회(처음 열 때 1초쯤)를 기다리는 동안, 판결문에서 바로 읽은 줄을 같은 자리에 먼저 보인다.
  // 본문이 늦게 밀리지 않게 하려는 것이다 (폰은 접힌 한 줄이라 높이가 같다).
  const quick = quickCaseChain(detail);
  return (
    <Suspense fallback={quick.length < 2 ? null : <Box rows={quick} basePath={basePath} pending />}>
      <Resolved detail={detail} basePath={basePath} />
    </Suspense>
  );
}

async function Resolved({ detail, basePath }: { detail: CaseDetail; basePath: string }) {
  const { rows, upperFailed } = await buildCaseChain(detail);
  if (rows.length < 2 && !upperFailed) return null;
  return <Box rows={rows} basePath={basePath} upperFailed={upperFailed} />;
}

function Box({ rows, basePath, upperFailed = false, pending = false }: { rows: ChainRow[]; basePath: string; upperFailed?: boolean; pending?: boolean }) {
  // 위 단추 줄(mb-8)과 아래 본문 사이가 넓어 보여 위 20px·아래 20px 로 좁힌다 (상자가 없을 때 간격은 그대로)
  const box = "-mt-3 mb-5 rounded-lg border border-gray-200 text-sm";
  const body = <Rows rows={rows} basePath={basePath} upperFailed={upperFailed} pending={pending} />;
  return (
    <section aria-label="심급" aria-busy={pending || undefined}>
      {/* PC: 펼친 채로 */}
      <div data-chain="pc" className={`${box} hidden px-4 py-3 sm:block`}>
        {body}
      </div>
      {/* 폰: 한 줄로 접어 두고 누르면 펼친다 */}
      <details data-chain="mobile" className={`${box} group sm:hidden`}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 [&::-webkit-details-marker]:hidden">
          <span className="shrink-0 font-medium text-gray-900">심급 {rows.length}건</span>
          <span className="min-w-0 flex-1 truncate text-gray-500">{rows.map((r) => r.label).join(" → ")}</span>
          <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <div className="border-t border-gray-100 px-4 py-3">{body}</div>
      </details>
    </section>
  );
}

function Rows({ rows, basePath, upperFailed, pending }: { rows: ChainRow[]; basePath: string; upperFailed: boolean; pending: boolean }) {
  return (
    <>
      <ol className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-16 shrink-0 text-gray-500 sm:w-[5.5rem]">{r.label}</span>
            <div className="min-w-0 break-keep">
              <RowText row={r} basePath={basePath} />
              {r.note ? (
                <p data-note={r.note.kind} className="mt-0.5 line-clamp-2 text-xs text-gray-500 sm:line-clamp-1" title={r.note.text}>
                  <span className="text-gray-400">{r.note.kind}</span> {r.note.text}
                </p>
              ) : (
                // 요지를 찾는 동안 그 줄 자리를 잡아 둔다 (PC 에서 아래 본문이 밀리지 않게)
                pending && <p aria-hidden className="mt-0.5 h-4" />
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-gray-400">
        {upperFailed ? "상급심은 지금 확인하지 못했어요. 잠시 뒤 다시 열어 주세요." : "전심은 판결문에 적힌 그대로이고, 상급심은 사이트에 수록된 판결만 이어져요."}
      </p>
    </>
  );
}

function RowText({ row, basePath }: { row: ChainRow; basePath: string }) {
  if (row.current) return <span className="font-medium text-gray-900">{row.text}</span>;
  const t = row.target;
  if (!t) return <span className="text-gray-700">{row.text}</span>;
  if (t.hasDetail) {
    return (
      <Link href={`${basePath}/${t.id}`} className="text-brand-700 hover:underline">
        {row.text}
      </Link>
    );
  }
  // 본문을 API 로 받을 수 없는 출처(국세법령정보시스템)는 목록과 같이 국가법령정보센터로 연다
  return (
    <a href={t.publicUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">
      {row.text}
      <span className="text-gray-400">&nbsp;↗</span>
    </a>
  );
}
