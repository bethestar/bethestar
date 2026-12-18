import "server-only";
import { SITE } from "@/lib/closeAlerts";
import { dotDate } from "@/lib/lawChangeTargets";
import type { ChangedArticle } from "@/lib/lawChanges";

// 즐겨찾기 조문 개정 알림 메일 (주 1회, Vercel Cron → /api/cron/law-change-alerts).
// 구독 표: supabase/migrations/0017_law_change_alerts.sql. 발송은 월 마감 알림과 같은 Resend 설정(src/lib/closeAlerts.ts sendMail)을 쓴다.
// 메일에는 법령 이름·조문·시행일과 사이트 링크만 넣는다. 개정 내용에 대한 의견·권고 문구는 넣지 않는다(세무사법 제2조·제20조).

export interface LawAlertSub {
  user_id: string;
  email: string;
  unsub_token: string;
  notified: string[];
  last_sent_on: string | null;
}

/** 이미 알렸는지 가리는 키 */
export const notifiedKey = (a: Pick<ChangedArticle, "lawId" | "anchor" | "date">) => `${a.lawId}:${a.anchor}:${a.date}`;

/** 이 회원에게 새로 알릴 조문 (즐겨찾기 ∩ 시행예정 개정 − 이미 알린 것), 시행일·법령 순 */
export function newItemsFor(sub: Pick<LawAlertSub, "notified">, bookmarked: Set<string>, all: ChangedArticle[]): ChangedArticle[] {
  const sent = new Set(sub.notified);
  return all
    .filter((a) => bookmarked.has(`${a.lawId}:${a.anchor}`) && !sent.has(notifiedKey(a)))
    .sort((x, y) => x.date.localeCompare(y.date) || x.name.localeCompare(y.name, "ko"));
}

/** 다음 notified: 시행일이 지난 키는 버리고 새로 보낸 키를 더한다. */
export function nextNotified(prev: string[], sent: ChangedArticle[], todayYmd: string): string[] {
  const keep = prev.filter((k) => (k.split(":")[2] ?? "") > todayYmd);
  return [...new Set([...keep, ...sent.map(notifiedKey)])].slice(-2000);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KIND: Record<string, string> = { add: " (신설)", del: " (삭제)" };

export function composeLawMail(sub: Pick<LawAlertSub, "unsub_token">, items: ChangedArticle[]) {
  const offUrl = `${SITE}/tax/changes/alerts-off?t=${sub.unsub_token}`;
  const listUrl = `${SITE}/tax/changes`;
  const subject = `[세무인] 즐겨찾기한 조문 ${items.length}개에 시행예정 개정이 있어요`;
  const rows = items.map((a) => {
    const url = `${SITE}/tax/changes?g=${a.group}&d=${a.date}&law=${a.lawId}&a=${a.anchor}`;
    const head = `${a.name} ${a.label}${a.title ? `(${a.title})` : ""}${KIND[a.kind] ?? ""}`;
    return {
      text: `- ${head}\n  시행 ${dotDate(a.date)} · 개정 전·후 보기: ${url}`,
      html: `<li style="margin:0 0 10px"><a href="${url}" style="color:#222;font-weight:bold;text-decoration:none">${esc(head)}</a><br><span style="color:#c2410c;font-size:13px">시행 ${esc(dotDate(a.date))}</span></li>`,
    };
  });
  const text = [
    "즐겨찾기한 조문에 공포된 시행예정 개정이 있어 알려 드려요.",
    "",
    ...rows.map((r) => r.text),
    "",
    `개정 법령 시행 일정: ${listUrl}`,
    "",
    "국가법령정보센터에 공포된 법령 원문과 시행일 기준이에요. 적용 시기와 경과조치는 근거 부칙을 확인하세요.",
    "이 메일은 세무인에서 즐겨찾기 조문 개정 알림을 신청한 회원에게 보내요.",
    `알림 그만 받기: ${offUrl}`,
  ].join("\n");
  const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px">
<p>즐겨찾기한 조문에 공포된 시행예정 개정이 있어 알려 드려요.</p>
<ul style="padding-left:18px">${rows.map((r) => r.html).join("")}</ul>
<p><a href="${listUrl}" style="color:#c2410c">개정 법령 시행 일정 보기</a></p>
<p style="color:#888;font-size:12px">국가법령정보센터에 공포된 법령 원문과 시행일 기준이에요. 적용 시기와 경과조치는 근거 부칙을 확인하세요.<br>
이 메일은 세무인에서 즐겨찾기 조문 개정 알림을 신청한 회원에게 보내요. <a href="${offUrl}" style="color:#888">알림 그만 받기</a></p>
</div>`;
  return { subject, text, html, offUrl };
}
