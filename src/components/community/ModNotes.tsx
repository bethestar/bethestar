import { CONTACT_EMAIL, type HiddenOriginal } from "@/lib/communityShared";

/**
 * 운영 정책에 따라 가려진 글·댓글 자리에 보이는 안내.
 * 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」 제44조의2제2항(조치 사실을 게시판에 공시)에 따라 자리를 남긴다.
 * original 은 글쓴이 본인과 운영자에게만 온다: 사유와 원래 내용, 이의 제기 방법을 함께 보인다.
 */
export function HiddenNote({ what, original, small = false }: { what: "글" | "댓글" | "답변"; original?: HiddenOriginal; small?: boolean }) {
  return (
    <div className={small ? "" : "rounded-xl bg-gray-50 px-4 py-4"}>
      <p className="text-[15px] text-gray-500">운영 정책에 따라 가려진 {what}입니다.</p>
      {original && (
        <details className="mt-2 text-sm text-gray-700">
          <summary className="cursor-pointer text-[13px] font-semibold text-gray-600 hover:text-gray-900">사유와 원래 내용 보기 (나에게만 보여요)</summary>
          <dl className="mt-2 space-y-2 rounded-lg border border-gray-200 bg-white p-3">
            <div>
              <dt className="text-xs text-gray-500">사유</dt>
              <dd className="mt-0.5 break-words">{original.reason}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">원래 내용</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-words">
                {original.title && <b className="block font-semibold">{original.title}</b>}
                {original.body}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-[13px] leading-relaxed text-gray-500">
            가리는 기간은 30일 이내입니다(이용약관 제10조). 이의가 있으면{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">{CONTACT_EMAIL}</a>
            로 알려 주세요.
          </p>
        </details>
      )}
    </div>
  );
}

/** 글쓰기 제한 중인 회원에게 글쓰기·댓글 칸 대신 보이는 안내 (이용약관 제11조) */
export function WriteBanNote({ ban }: { ban: { reason: string; untilText: string } }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-[15px] text-gray-800" role="status">
      <p className="font-semibold">글쓰기가 제한되어 있어요 ({ban.untilText})</p>
      <p className="mt-1 break-words text-sm text-gray-700">사유: {ban.reason}</p>
      <p className="mt-2 text-[13px] text-gray-500">
        읽기와 내 글 지우기는 그대로 할 수 있어요. 이의가 있으면{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">{CONTACT_EMAIL}</a>
        로 알려 주세요.
      </p>
    </div>
  );
}
