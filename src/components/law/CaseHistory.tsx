import Link from "next/link";
import { buildCaseChain, type ChainRow } from "@/lib/caseChain";
import type { CaseDetail } from "@/lib/lawGoKr";

/**
 * 판례 상세의 "심급" 줄: 제1심 → 원심 → 이 판결 → 상급심.
 * 전심은 판결문 머리(【원심판결】 등)에 적힌 글자 그대로, 상급심은 사이트에 수록된 판결 가운데
 * 판결문이 이 판결을 전심으로 적은 것만 잇는다. 이을 것이 없으면 아무것도 그리지 않는다.
 */
export default async function CaseHistory({ detail, basePath }: { detail: CaseDetail; basePath: string }) {
  const { rows, upperFailed } = await buildCaseChain(detail);
  if (rows.length < 2 && !upperFailed) return null;
  return (
    <section aria-label="심급" className="mb-8 rounded-lg border border-gray-200 px-4 py-3 text-sm">
      <ol className="space-y-1.5">
        {rows.map((r, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-16 shrink-0 text-gray-500 sm:w-[5.5rem]">{r.label}</span>
            <span className="min-w-0 break-keep">
              <RowText row={r} basePath={basePath} />
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-gray-400">
        {upperFailed ? "상급심은 지금 확인하지 못했어요. 잠시 뒤 다시 열어 주세요." : "전심은 판결문에 적힌 그대로이고, 상급심은 사이트에 수록된 판결만 이어져요."}
      </p>
    </section>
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
