/**
 * 거래처 지켜보기(사업자 상태 일괄조회 /biz-status). 표 구조: supabase/migrations/0019_biz_watch.sql
 * 회원이 고른 번호와 마지막으로 확인한 국세청 값을 남기고, 매일 아침 다시 조회해(/api/cron/biz-watch)
 * 상태(계속·휴업·폐업)·과세유형·폐업일이 바뀌면 상단 종 알림 숫자로 알린다. 메일은 보내지 않는다.
 * 자료: 국세청 사업자등록 상태조회(공공데이터포털 15081808), 국세청 자료는 30분 주기로 반영된다.
 */
import type { BizStatus } from "./bizStatus";

export const WATCH_MAX = 300;

/** DB 한 줄 중 국세청 값 부분 */
export type WatchSnapshot = { stt_cd: string; tax_type_cd: string; tax_type: string; end_dt: string };

export type WatchRow = WatchSnapshot & {
  id: number;
  b_no: string;
  memo: string;
  checked_at: string;
  changed_at: string | null;
  change_note: string;
  unseen: boolean;
};

export const STT_NAME: Record<string, string> = { "01": "계속", "02": "휴업", "03": "폐업" };
export const sttName = (cd: string) => STT_NAME[cd] ?? "미등록";
/** "부가가치세 일반과세자" → "일반과세자" */
export const shortTaxType = (t: string) => t.replace(/^부가가치세 /, "");

export function snapshotOf(r: BizStatus): WatchSnapshot {
  return { stt_cd: r.sttCd, tax_type_cd: r.taxTypeCd, tax_type: r.taxType.slice(0, 60), end_dt: r.endDt };
}

/**
 * 지난번 값과 이번 조회 값을 견줘 바뀐 내용을 한 줄로 돌려준다. 같으면 "".
 * 조회 결과에 그 번호가 없었던 경우("결과 없음")는 부르는 쪽에서 빼고 넘긴다(바뀜으로 치지 않음).
 */
export function diffNote(prev: WatchSnapshot, next: WatchSnapshot): string {
  const parts: string[] = [];
  if (prev.stt_cd !== next.stt_cd) {
    parts.push(`${sttName(prev.stt_cd)} → ${sttName(next.stt_cd)}${next.stt_cd === "03" && next.end_dt ? `(폐업일 ${next.end_dt})` : ""}`);
  } else if (prev.end_dt !== next.end_dt) {
    parts.push(next.end_dt ? `폐업일 ${prev.end_dt || "없음"} → ${next.end_dt}` : "폐업일 지워짐");
  }
  // 미등록 ↔ 등록은 상태 쪽에서 이미 말했으므로 과세유형 문구는 둘 다 등록된 번호일 때만
  if (prev.tax_type_cd !== next.tax_type_cd && prev.stt_cd !== "" && next.stt_cd !== "") {
    parts.push(`${shortTaxType(prev.tax_type) || "과세유형 없음"} → ${shortTaxType(next.tax_type) || "과세유형 없음"}`);
  }
  return parts.join(", ").slice(0, 120);
}

/** 이번 조회에서 그 번호의 결과를 받지 못했는지(국세청 응답에 번호가 빠진 경우) */
export const isMissing = (r: BizStatus) => r.taxType === "결과 없음" && r.sttCd === "" && r.taxTypeCd === "";
