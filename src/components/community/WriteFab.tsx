import Link from "next/link";

/**
 * 떠 있는 글쓰기 버튼: 주황 동그라미 + 흰 연필 아이콘(글자 없음). 스크롤해도 화면 오른쪽 아래에 붙어 있다.
 * 폰(lg 미만)에서만 보이며 하단 탭바 바로 위. PC는 각 화면 위쪽 글쓰기 버튼을 쓴다(사용자 지정 12/13).
 * 안내 상자(Toast)는 같은 높이 가운데에 잠깐(4초) 뜨며 z-50 이라 폰에서는 그동안 안내 상자가 위에 보인다.
 */
export default function WriteFab({ href, label = "글쓰기" }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-900/25 transition-colors hover:bg-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 lg:hidden"
    >
      <PencilIcon className="h-6 w-6" />
    </Link>
  );
}

export function PencilIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M13.586 3.586a2 2 0 1 1 2.828 2.828l-.793.793-2.828-2.828.793-.793ZM11.379 5.793 3 14.172V17h2.828l8.38-8.379-2.83-2.828Z" />
    </svg>
  );
}
