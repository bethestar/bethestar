import Link from "next/link";

/**
 * 글 내용을 볼 수 없을 때 본문 자리에 두는 안내.
 * - kind "login": 로그아웃 상태. 글 내용은 회원만 본다.
 * - kind "board": 회원 전용 게시판(구인·구직)인데 로그아웃 상태다. 목록부터 회원만 본다.
 * - kind "semusa": 세무사 전용 게시판인데 하시는 일이 세무사가 아니다(로그아웃 포함).
 */
export default function MembersGate({
  kind,
  next,
  signedIn = false,
  floating = false,
}: {
  kind: "login" | "board" | "semusa";
  next: string;
  signedIn?: boolean;
  /** 회색 목록 위에 띄우는 창 안에 넣을 때(바깥 여백·테두리 없이) */
  floating?: boolean;
}) {
  const loginHref = `/login?next=${encodeURIComponent(next)}`;
  return (
    <div className={floating ? "px-5 py-8 text-center" : "mt-6 rounded-xl border border-gray-200 bg-gray-50 px-5 py-8 text-center"}>
      {kind === "login" ? (
        <>
          <p className="text-[15px] font-semibold text-gray-900">글 내용은 회원만 볼 수 있어요.</p>
          <p className="mt-1 text-sm text-gray-500">로그인하면 본문과 댓글을 볼 수 있습니다.</p>
        </>
      ) : kind === "board" ? (
        <>
          <p className="text-[15px] font-semibold text-gray-900">회원만 볼 수 있는 게시판이에요.</p>
          <p className="mt-1 text-sm text-gray-500">로그인하면 글 목록과 내용을 볼 수 있습니다.</p>
        </>
      ) : (
        <>
          <p className="text-[15px] font-semibold text-gray-900">세무사 회원만 볼 수 있는 게시판이에요.</p>
          <p className="mt-1 text-sm text-gray-500">
            {signedIn ? "세무사이시면 내 정보에서 하시는 일을 세무사로 바꿔 주세요." : "세무사 회원으로 로그인해 주세요."}
          </p>
        </>
      )}
      <div className="mt-5 flex justify-center gap-2">
        {signedIn ? (
          <Link href="/me" className="inline-flex h-11 items-center rounded-lg bg-ink px-5 text-sm font-semibold text-white hover:bg-black">
            내 정보
          </Link>
        ) : (
          <>
            <Link href={loginHref} className="inline-flex h-11 items-center rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">
              로그인
            </Link>
            <Link href="/signup" className="inline-flex h-11 items-center rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-700 hover:border-gray-400">
              회원가입
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
