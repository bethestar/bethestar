import Link from "next/link";

/**
 * 폰(lg 미만) 화면 오른쪽 아래에 떠 있는 글쓰기 버튼. 하단 탭바 바로 위에 놓인다.
 * 안내 상자(Toast)는 같은 높이 가운데에 잠깐(4초) 뜨며 z-50 이라 그동안은 안내 상자가 위에 보인다.
 */
export default function WriteFab({ href, label = "글쓰기" }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-12 items-center gap-1.5 rounded-full bg-brand-600 pl-4 pr-5 text-sm font-bold text-white shadow-lg shadow-brand-900/20 hover:bg-brand-700 lg:hidden"
    >
      <PencilIcon className="h-4 w-4" />
      {label}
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
