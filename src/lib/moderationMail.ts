/**
 * 새 신고가 들어오면 운영자에게 메일로 알린다(자동 가리기를 하지 않으므로 운영자가 빨리 보게 하려는 것).
 * 메일에는 게시판·사유·운영자 화면 링크만 넣고, 신고한 회원과 글 내용은 넣지 않는다.
 * 받는 주소: 환경변수 ADMIN_REPORT_EMAIL, 없으면 사이트 문의 메일. RESEND_API_KEY 가 없으면 보내지 않는다.
 */
import { CONTACT_EMAIL, REPORT_REASON_LABEL } from "@/lib/communityShared";

const FROM = "세무인 <noreply@semuin.co.kr>";
const ADMIN_URL = "https://www.semuin.co.kr/admin";

export async function sendReportMail(boardLabel: string, isComment: boolean, reason: string): Promise<void> {
  const key = (process.env.RESEND_API_KEY ?? "").trim();
  if (!key) return;
  const to = (process.env.ADMIN_REPORT_EMAIL ?? "").trim() || CONTACT_EMAIL;
  const what = `${boardLabel} ${isComment ? "댓글" : "글"}`;
  const label = REPORT_REASON_LABEL[reason] ?? reason;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM,
        to: [to],
        subject: `[세무인] 새 신고: ${what} (${label})`,
        text: `${what}에 신고가 들어왔어요.\n사유: ${label}\n\n운영자 화면에서 확인: ${ADMIN_URL}`,
      }),
    });
    if (!res.ok) console.error("[moderation] report mail failed:", res.status, (await res.text()).slice(0, 200));
  } catch (e) {
    console.error("[moderation] report mail error:", e instanceof Error ? e.message : e);
  }
}
