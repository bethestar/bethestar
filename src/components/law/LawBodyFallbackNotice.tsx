import type { LawDocument } from "@/lib/lawGoKr";

/** 법제처 현행본에 조문이 없어 본문이 있는 마지막 판을 보여 줄 때의 안내 (lawGoKr.withBodyFallback). */
export default function LawBodyFallbackNotice({ doc }: { doc: LawDocument }) {
  const cur = doc.currentWithoutBody;
  if (!cur) return null;
  return (
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
      국가법령정보센터의 현행본(제{cur.promulgationNo}호 · {cur.promulgatedAt} 공포 · 시행 {cur.effectiveAt})에는 조문 본문이
      없어, 본문이 있는 마지막 판(시행 {doc.effectiveAt})을 보여 드립니다. 그 뒤 개정된 내용은 반영되지 않았으니 원문을 함께
      확인하세요.
    </div>
  );
}
