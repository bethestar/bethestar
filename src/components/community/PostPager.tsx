import Link from "next/link";
import { MAX_LIST, PAGE_SIZE } from "@/lib/community";

/** 목록 아래 "더 보기": 보이는 글 수(?n=)를 50개씩 늘린다. 거르기(f, t)는 그대로 둔다 */
export function MoreLink({ path, f = "", t = "", size }: { path: string; f?: string; t?: string; size: number }) {
  if (size >= MAX_LIST) return <p className="py-4 text-center text-[13px] text-gray-500">{MAX_LIST}개까지 보여요. 더 오래된 글은 검색으로 찾아 주세요.</p>;
  const qs = new URLSearchParams({ ...(f ? { f } : {}), ...(t ? { t } : {}), n: String(size + PAGE_SIZE) });
  return (
    <Link
      href={`${path}?${qs}`}
      scroll={false}
      className="mt-3 flex h-11 items-center justify-center rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:border-gray-400"
    >
      더 보기
    </Link>
  );
}

/** 목록을 읽지 못했을 때. "글이 없어요"로 보이지 않게 한다 */
export function ListFailed() {
  return (
    <p className="py-10 text-center text-sm text-gray-600" role="alert">
      글을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.
    </p>
  );
}
