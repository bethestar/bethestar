import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { addDays, itemsDueOn, matchesWho, type CloseItem, type Who } from "@/lib/monthClose";

// 월 마감 도우미 기한 알림 메일 (매일 한 번, Vercel Cron → /api/cron/close-alerts).
// 구독 표: supabase/migrations/0009_close_alerts.sql
// 필요한 서버 전용 환경변수(NEXT_PUBLIC_ 금지):
// - SUPABASE_SECRET_KEY: 구독 목록 읽기·수신 거부 처리(RLS 우회). lawStore 와 같은 값.
// - RESEND_API_KEY: Resend 발송 키(보낸 주소 noreply@semuin.co.kr, 도메인 인증 완료 2026-12-10)
// - CRON_SECRET: Vercel Cron 이 Authorization: Bearer 로 보내는 값. 없으면 발송 주소를 막는다.
// 메일 내용은 회원이 신청한 기한 안내만 담는다(광고 문구를 넣지 않는다 — 정보통신망법 제50조의 광고성 정보가 되지 않도록).

export const SITE = "https://www.semuin.co.kr";
const FROM = "세무인 <noreply@semuin.co.kr>";

export interface AlertSub {
  user_id: string;
  email: string;
  who: Who[];
  days_before: 1 | 3 | 7;
  unsub_token: string;
  last_sent_on: string | null;
}

let admin: SupabaseClient | null | undefined;
export function adminClient(): SupabaseClient | null {
  if (admin === undefined) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    const key = (process.env.SUPABASE_SECRET_KEY ?? "").replace(/\s+/g, "");
    admin = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  }
  return admin;
}

/** 한국 시간(UTC+9) 기준 오늘 YYYY-MM-DD */
export function koreaToday(now = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 이 구독자에게 오늘 보낼 항목 (기한이 오늘 + days_before 일인 것) */
export function itemsFor(sub: Pick<AlertSub, "who" | "days_before">, today: string): { due: string; items: CloseItem[] } {
  const due = addDays(today, sub.days_before);
  return { due, items: itemsDueOn(due).filter((i) => matchesWho(i, sub.who)) };
}

const DAY = ["일", "월", "화", "수", "목", "금", "토"];
const md = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${DAY[d.getUTCDay()]})`;
};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function composeMail(sub: Pick<AlertSub, "days_before" | "unsub_token">, due: string, items: CloseItem[]) {
  const ym = due.slice(0, 7);
  const closeUrl = `${SITE}/close?ym=${ym}`;
  const offUrl = `${SITE}/close/alerts-off?t=${sub.unsub_token}`;
  const subject = `[세무인] ${md(due)} 기한 ${items.length}건 (${sub.days_before}일 전 알림)`;
  const lines = items.map((i) => {
    const moved = i.movedWhy ? ` (원래 ${Number(i.due.slice(5, 7))}.${Number(i.due.slice(8, 10))}, ${i.movedWhy}이라 미뤄짐)` : "";
    return { text: `- ${i.label}${moved}\n  근거: ${i.basis}`, html: `<li style="margin:0 0 10px"><b>${esc(i.label)}</b>${esc(moved)}<br><span style="color:#888;font-size:12px">근거: ${esc(i.basis)}</span></li>` };
  });
  const text = [
    `${md(due)}까지인 신고·납부·제출 기한을 알려 드려요.`,
    "",
    ...lines.map((l) => l.text),
    "",
    `월 마감 도우미에서 보기: ${closeUrl}`,
    "",
    "업종·규모·승인 여부에 따라 해당하지 않는 항목이 있을 수 있어요. 각 근거 조문을 확인하세요.",
    "이 메일은 세무인 월 마감 도우미에서 기한 알림을 신청한 회원에게 보내요.",
    `알림 그만 받기: ${offUrl}`,
  ].join("\n");
  const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px">
<p><b>${esc(md(due))}</b>까지인 신고·납부·제출 기한을 알려 드려요.</p>
<ul style="padding-left:18px">${lines.map((l) => l.html).join("")}</ul>
<p><a href="${closeUrl}" style="color:#c2410c">월 마감 도우미에서 보기</a></p>
<p style="color:#888;font-size:12px">업종·규모·승인 여부에 따라 해당하지 않는 항목이 있을 수 있어요. 각 근거 조문을 확인하세요.<br>
이 메일은 세무인 월 마감 도우미에서 기한 알림을 신청한 회원에게 보내요. <a href="${offUrl}" style="color:#888">알림 그만 받기</a></p>
</div>`;
  return { subject, text, html, offUrl };
}

export async function sendMail(to: string, mail: ReturnType<typeof composeMail>): Promise<boolean> {
  const key = (process.env.RESEND_API_KEY ?? "").trim();
  if (!key) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      headers: { "List-Unsubscribe": `<${mail.offUrl}>` },
    }),
  });
  if (!res.ok) console.error("[closeAlerts] send failed:", res.status, (await res.text()).slice(0, 200));
  return res.ok;
}
