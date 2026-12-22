import Link from "next/link";
import type { SemusaStatus } from "@/lib/communityShared";
import SemusaRequest from "./SemusaRequest";

/**
 * 글 내용을 볼 수 없을 때 본문 자리에 두는 안내.
 * - kind "login": 로그아웃 상태. 글 내용은 회원만 본다.
 * - kind "board": 회원 전용 게시판(구인·구직)인데 로그아웃 상태다. 목록부터 회원만 본다.
 * - kind "semusa": 세무사 전용 게시판인데 운영자가 확인한 세무사가 아니다(로그아웃 포함, DB 0022).
 *   하시는 일이 세무사인 회원에게는 확인 요청 칸(요청 전·반려) 또는 확인 중 안내를 보인다.
 */
export default function MembersGate({
  kind,
  next,
  signedIn = false,
  semusaStatus = "not_semusa",
  floating = false,
}: {
  kind: "login" | "board" | "semusa";
  next: string;
  signedIn?: boolean;
  /** kind "semusa"일 때 내 세무사 확인 상태 */
  semusaStatus?: SemusaStatus;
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
      ) : signedIn && (semusaStatus === "none" || semusaStatus === "rejected") ? (
        <>
          <p className="text-[15px] font-semibold text-gray-900">운영자가 확인한 세무사만 볼 수 있어요.</p>
          <p className="mt-1 text-sm text-gray-500">
            {semusaStatus === "rejected" ? "확인되지 않았어요. 사유는 알림에서 볼 수 있어요. 다시 요청할 수 있습니다." : "성명과 사무소명을 보내 주시면 운영자가 한국세무사회 등록 정보와 맞춰 보고 열어 드려요."}
          </p>
          <SemusaRequest />
        </>
      ) : signedIn && semusaStatus === "requested" ? (
        <>
          <p className="text-[15px] font-semibold text-gray-900">세무사 확인을 기다리고 있어요.</p>
          <p className="mt-1 text-sm text-gray-500">운영자가 확인하면 알림으로 알려 드리고 바로 열려요.</p>
        </>
      ) : signedIn && semusaStatus === "error" ? (
        <>
          <p className="text-[15px] font-semibold text-gray-900">세무사 확인 상태를 불러오지 못했어요.</p>
          <p className="mt-1 text-sm text-gray-500">잠시 뒤 새로 고쳐 주세요.</p>
        </>
      ) : (
        <>
          <p className="text-[15px] font-semibold text-gray-900">세무사 회원만 볼 수 있는 게시판이에요.</p>
          <p className="mt-1 text-sm text-gray-500">
            {signedIn ? "세무사이시면 내 정보에서 하시는 일을 세무사로 바꾼 뒤 확인을 요청해 주세요." : "세무사 회원으로 로그인해 주세요."}
          </p>
        </>
      )}
      {kind === "semusa" && signedIn && semusaStatus !== "not_semusa" ? null : (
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
      )}
    </div>
  );
}
