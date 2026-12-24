/** 운영자가 확인한 세무사가 스스로 켠 표시(DB 0026 profiles.semusa_badge). 닉네임 바로 뒤에 붙인다 */
export default function SemusaBadge() {
  return (
    <span title="운영자가 확인한 세무사" className="ml-1 inline-flex items-center gap-0.5 whitespace-nowrap rounded bg-brand-50 px-1 align-middle text-[11px] font-semibold leading-4 text-brand-700">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-2.5 w-2.5" aria-hidden="true">
        <path d="m4 10.5 4 4 8-9" />
      </svg>
      세무사
    </span>
  );
}
