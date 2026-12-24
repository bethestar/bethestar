/** 쓴 사람이 "AI 작성"을 켠 글·댓글에 붙는 표시 */
export function AiBadge() {
  return (
    <span className="ml-1.5 inline-block whitespace-nowrap rounded border border-gray-300 px-1 align-[1px] text-[11px] font-medium leading-4 text-gray-600">AI 작성</span>
  );
}

/** 글·댓글 쓰기 칸의 "AI 작성" 켜기(폼 값 ai=on). small 은 댓글 칸의 등록 버튼 옆에 둔다 */
export function AiCheck({ defaultChecked = false, small = false, note }: { defaultChecked?: boolean; small?: boolean; note?: string }) {
  if (small) {
    return (
      <label className="mr-auto inline-flex h-10 cursor-pointer items-center gap-1.5 text-[13px] text-gray-600" title="AI가 쓴 내용을 그대로 올리면 켜 주세요">
        <input type="checkbox" name="ai" defaultChecked={defaultChecked} className="h-4 w-4 accent-brand-600" />
        AI 작성
      </label>
    );
  }
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-gray-700">
      <input type="checkbox" name="ai" defaultChecked={defaultChecked} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" />
      <span>
        AI 작성
        <span className="ml-1.5 text-[13px] text-gray-500">AI가 쓴 내용을 그대로 올리면 켜 주세요.{note && ` ${note}`}</span>
      </span>
    </label>
  );
}
