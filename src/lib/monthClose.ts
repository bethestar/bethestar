import { shiftDeadline } from "@/data/tax-tables/holidays";

/**
 * 월 마감 도우미: 한 달 동안 챙길 신고·납부·제출 기한 목록.
 *
 * 근거 조문(현행, 2026-12-13 국가법령정보센터 korean-law 도구로 확인):
 * - 원천세 납부: 징수일이 속하는 달의 다음 달 10일 (소득세법 제128조 제1항).
 *   반기납부 승인자는 반기 마지막 달의 다음 달 10일(같은 조 제2항) → 1.10, 7.10.
 * - 개인지방소득세 특별징수분 납부: 다음 달 10일, 반기납부는 반기 마지막 달의 다음 달 10일 (지방세법 제103조의13 제2항)
 * - 일용근로소득 지급명세서: 지급일이 속하는 달의 다음 달 말일 (소득세법 제164조 제1항 단서)
 * - 간이지급명세서(원천징수대상 사업소득): 지급일이 속하는 달의 다음 달 말일 (소득세법 제164조의3 제1항 제2호)
 *   인적용역 기타소득(같은 항 제3호)도 2024.1.1 이후 지급분부터 매달 (법률 제19196호 부칙 제1조 제3호, 제6조 제1항)
 * - 간이지급명세서(상용 근로소득, 같은 항 제1호):
 *   2027.1.1 이후 지급분부터 다음 달 말일 (법률 제19196호 부칙 제1조 제5호 <개정 2023.12.31, 2025.12.23>, 제6조 제2항).
 *   2027.1.1 전 지급분은 종전 규정(반기 마지막 달의 다음 달 말일 → 7월 말, 다음 해 1월 말)에 따른다 (같은 부칙 제6조 제5항).
 *   종전 반기 규정은 2021.7.1 시행본·2022.7.1 시행본 문구로 확인했으므로 2022~2026년 지급분만 반기 항목으로 보여 준다.
 * - 지급명세서(근로·퇴직·원천징수대상 사업소득): 다음 연도 3월 10일, 이자·배당·기타소득: 다음 연도 2월 말일 (소득세법 제164조 제1항)
 * - 4대보험 월별 보험료: 다음 달 10일 — 건강보험(국민건강보험법 제78조 제1항), 국민연금(국민연금법 제89조 제1항),
 *   고용·산재(고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률 제16조의7 제1항)
 * - 사업장현황신고(면세 개인사업자): 다음 연도 2월 10일 (소득세법 제78조 제1항)
 * - 부가가치세 예정신고: 예정신고기간 끝난 뒤 25일 (부가가치세법 제48조 제1항). 개인사업자 등은 같은 날까지 고지 징수(같은 조 제3항)
 * - 부가가치세 확정신고: 과세기간 끝난 뒤 25일 (부가가치세법 제49조 제1항)
 * - 법인세: 사업연도 종료일이 속하는 달의 말일부터 3개월 (법인세법 제60조 제1항) — 12월 결산 3.31
 * - 법인지방소득세: 같은 기준 4개월 (지방세법 제103조의23 제1항) — 12월 결산 4.30
 * - 법인세 중간예납: 중간예납기간(사업연도 개시일부터 6개월)이 지난 날부터 2개월 (법인세법 제63조 제2항·제3항) — 12월 결산 8.31
 * - 종합소득세 확정신고: 5.1~5.31 (소득세법 제70조 제1항), 성실신고확인대상은 6.30 (같은 법 제70조의2 제2항)
 * - 종합소득세 중간예납: 11.30까지 징수(고지 11.1~11.15) (소득세법 제65조 제1항)
 * - 종합부동산세: 12.1~12.15 고지 납부 또는 신고 납부 (종합부동산세법 제16조 제1항·제3항)
 * - 종합부동산세 합산배제 주택 보유현황 신고·1세대 1주택 특례 신청·공동명의 1주택 특례 신청: 9.16~9.30 (같은 법 제8조 제3항·제5항, 제10조의2 제2항)
 * - 재산세: 건축물·선박·항공기 7.16~7.31, 토지 9.16~9.30, 주택은 세액의 절반씩 7.16~7.31과 9.16~9.30
 *   (20만원 이하는 조례로 7월에 한꺼번에 가능) (지방세법 제115조 제1항)
 *
 * 기한 이월: 국세는 국세기본법 제5조 제1항, 지방세는 지방세기본법 제24조 제1항(토·일요일, 공휴일·대체공휴일, 노동절이면 다음 날).
 * 4대보험은 해당 법에 따로 정한 조문을 찾지 못해 민법 제161조(말일이 토요일 또는 공휴일이면 그 익일)를 따라 같은 방식으로 미룬다.
 */

export type Who = "employer" | "corp" | "individual" | "realty" | "some";

export const WHO_LABEL: Record<Who, string> = {
  employer: "직원·원천징수",
  corp: "법인",
  individual: "개인사업자",
  realty: "부동산 보유",
  some: "해당자만",
};

export interface CloseItem {
  /** 같은 달 안에서 겹치지 않는 키 (체크 상태 저장용) */
  key: string;
  /** 원래 기한 YYYY-MM-DD */
  due: string;
  /** 미룬 뒤 기한 YYYY-MM-DD */
  date: string;
  /** 미뤄진 이유 (예: "토요일·일요일") */
  movedWhy: string;
  label: string;
  note?: string;
  who: Who[];
  basis: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** 그 달의 말일 */
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

type Raw = Omit<CloseItem, "date" | "movedWhy" | "due"> & { day: number };

/** y년 m월(1~12)에 원래 기한이 있는 항목 */
function rawItems(y: number, m: number): Raw[] {
  const prev = m === 1 ? 12 : m - 1;
  const end = lastDay(y, m);
  const list: Raw[] = [];

  // ── 매달
  list.push({
    key: "withholding",
    day: 10,
    label: `${prev}월분 원천세 납부`,
    note: m === 1 || m === 7 ? `반기납부 승인 사업자는 ${m === 1 ? "하반기(7~12월)" : "상반기(1~6월)"}분도 이날까지` : undefined,
    who: ["employer"],
    basis: m === 1 || m === 7 ? "소득세법 제128조 제1항·제2항" : "소득세법 제128조 제1항",
  });
  list.push({
    key: "local-withholding",
    day: 10,
    label: `${prev}월분 지방소득세(특별징수) 납부`,
    who: ["employer"],
    basis: "지방세법 제103조의13 제2항",
  });
  list.push({
    key: "social-insurance",
    day: 10,
    label: `${prev}월분 4대보험료 납부`,
    note: "건강·연금·고용·산재 월별 보험료",
    who: ["employer"],
    basis: "국민건강보험법 제78조 제1항, 국민연금법 제89조 제1항, 고용산재보험료징수법 제16조의7 제1항",
  });
  list.push({
    key: "daily-worker-slip",
    day: end,
    label: `${prev}월 지급분 일용근로소득 지급명세서 제출`,
    who: ["employer"],
    basis: "소득세법 제164조 제1항 단서",
  });
  // 전달(지급월)이 속한 연도
  const payY = m === 1 ? y - 1 : y;
  list.push({
    key: "simple-slip-business",
    day: end,
    label: payY >= 2024 ? `${prev}월 지급분 간이지급명세서(사업소득·인적용역 기타소득) 제출` : `${prev}월 지급분 간이지급명세서(사업소득) 제출`,
    note: payY >= 2024 ? "3.3% 원천징수한 사업소득이나 강의료 등 인적용역 기타소득을 지급한 경우" : "3.3% 원천징수한 사업소득을 지급한 경우",
    who: ["employer"],
    basis: payY >= 2024 ? "소득세법 제164조의3 제1항 제2호·제3호" : "소득세법 제164조의3 제1항 제2호",
  });
  if (payY >= 2027) {
    list.push({
      key: "simple-slip-wage",
      day: end,
      label: `${prev}월 지급분 간이지급명세서(근로소득) 제출`,
      note: payY === 2027 && prev === 1 ? "상용 근로소득 매달 제출 첫 회 (2027.1월 지급분부터)" : "일용직이 아닌 직원 급여",
      who: ["employer"],
      basis: "소득세법 제164조의3 제1항 제1호, 법률 제19196호 부칙 제6조 제2항",
    });
  }
  // 상용 근로소득 반기 제출(2026년 지급분까지, 종전 규정)
  if ((m === 7 && y >= 2022 && y <= 2026) || (m === 1 && y - 1 >= 2022 && y - 1 <= 2026)) {
    const half = m === 7 ? `${y}년 상반기(1~6월)` : `${y - 1}년 하반기(7~12월)`;
    list.push({
      key: "simple-slip-wage-half",
      day: end,
      label: `${half} 지급분 간이지급명세서(근로소득) 제출`,
      note: m === 1 && y === 2027 ? "반기 제출 마지막 회. 2027.1월 지급분부터는 매달 제출" : "일용직이 아닌 직원 급여",
      who: ["employer"],
      basis: "소득세법 제164조의3 제1항 제1호(종전), 법률 제19196호 부칙 제6조 제5항",
    });
  }

  // ── 해마다
  if (m === 1) {
    list.push({ key: "vat-2-final", day: 25, label: `부가가치세 ${y - 1}년 2기 확정신고·납부`, who: ["corp", "individual"], basis: "부가가치세법 제49조 제1항" });
  }
  if (m === 2) {
    list.push({ key: "biz-status", day: 10, label: "사업장현황신고", note: "면세 개인사업자", who: ["individual", "some"], basis: "소득세법 제78조 제1항" });
    list.push({ key: "slip-interest-etc", day: end, label: "이자·배당·기타소득 지급명세서 제출", note: `${y - 1}년 지급분`, who: ["employer"], basis: "소득세법 제164조 제1항" });
  }
  if (m === 3) {
    list.push({ key: "slip-wage", day: 10, label: "근로·퇴직·사업소득 지급명세서 제출", note: `${y - 1}년 지급분, 연말정산분 포함`, who: ["employer"], basis: "소득세법 제164조 제1항" });
    list.push({ key: "corp-tax", day: 31, label: "법인세 신고·납부 (12월 결산법인)", who: ["corp"], basis: "법인세법 제60조 제1항" });
  }
  if (m === 4) {
    list.push({ key: "vat-1-pre", day: 25, label: `부가가치세 ${y}년 1기 예정신고·납부`, note: "개인사업자 등은 고지된 세액 납부", who: ["corp", "individual"], basis: "부가가치세법 제48조 제1항·제3항" });
    list.push({ key: "corp-local", day: 30, label: "법인지방소득세 신고·납부 (12월 결산법인)", who: ["corp"], basis: "지방세법 제103조의23 제1항" });
  }
  if (m === 5) {
    list.push({ key: "income-tax", day: 31, label: "종합소득세 확정신고·납부", who: ["individual"], basis: "소득세법 제70조 제1항" });
  }
  if (m === 6) {
    list.push({ key: "income-tax-sincere", day: 30, label: "종합소득세 확정신고·납부 (성실신고확인대상)", who: ["individual", "some"], basis: "소득세법 제70조의2 제2항" });
  }
  if (m === 7) {
    list.push({ key: "vat-1-final", day: 25, label: `부가가치세 ${y}년 1기 확정신고·납부`, who: ["corp", "individual"], basis: "부가가치세법 제49조 제1항" });
  }
  if (m === 7) {
    list.push({ key: "property-tax-1", day: 31, label: "재산세 납부 (건축물·주택 1기분)", note: "주택은 세액의 절반. 20만원 이하면 조례에 따라 이때 한꺼번에", who: ["realty"], basis: "지방세법 제115조 제1항 제2호·제3호" });
  }
  if (m === 8) {
    list.push({ key: "corp-interim", day: 31, label: "법인세 중간예납 (12월 결산법인)", who: ["corp"], basis: "법인세법 제63조 제2항·제3항" });
  }
  if (m === 9) {
    list.push({ key: "property-tax-2", day: 30, label: "재산세 납부 (토지·주택 2기분)", note: "주택은 나머지 절반", who: ["realty"], basis: "지방세법 제115조 제1항 제1호·제3호" });
    list.push({ key: "realty-exclusion", day: 30, label: "종합부동산세 합산배제·1세대 1주택 특례·부부 공동명의 1주택 신고·신청", note: "임대주택·사원용 주택 등 보유현황 신고, 일시적 2주택·상속주택·지방 저가주택 특례, 공동명의 특례 (9.16~9.30)", who: ["realty", "some"], basis: "종합부동산세법 제8조 제3항·제5항, 제10조의2 제2항" });
  }
  if (m === 10) {
    list.push({ key: "vat-2-pre", day: 25, label: `부가가치세 ${y}년 2기 예정신고·납부`, note: "개인사업자 등은 고지된 세액 납부", who: ["corp", "individual"], basis: "부가가치세법 제48조 제1항·제3항" });
  }
  if (m === 11) {
    list.push({ key: "income-interim", day: 30, label: "종합소득세 중간예납 납부", note: "고지서는 11.1~11.15 발송", who: ["individual"], basis: "소득세법 제65조 제1항" });
  }
  if (m === 12) {
    list.push({ key: "comprehensive-realty", day: 15, label: "종합부동산세 납부 (고지분) 또는 신고·납부 (신고납부 선택자)", note: "신고하면 고지 결정은 없었던 것으로 봄", who: ["realty"], basis: "종합부동산세법 제16조 제1항·제3항" });
  }
  return list;
}

/**
 * y년 m월(1~12)에 챙길 항목. 미룬 뒤 기한이 그 달에 있는 것만, 날짜순.
 * (원래 기한이 전달 말일인데 이 달로 미뤄진 것도 포함)
 */
export function monthItems(y: number, m: number): CloseItem[] {
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const out: CloseItem[] = [];
  for (const [yy, mm] of [
    [py, pm],
    [y, m],
  ]) {
    for (const r of rawItems(yy, mm)) {
      const due = iso(yy, mm, r.day);
      const s = shiftDeadline(due);
      if (!s.date.startsWith(iso(y, m, 1).slice(0, 8))) continue;
      const { day: _day, ...rest } = r;
      void _day;
      out.push({ ...rest, key: `${yy}-${pad(mm)}-${r.key}`, due, date: s.date, movedWhy: [...new Set(s.reasons)].join("·") });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label, "ko"));
}

/** 고른 대상(빈 배열 = 전체)에 맞는 항목인지. 화면 필터와 같은 기준: 고른 대상 중 하나라도 항목 대상에 있으면 보여 준다. */
export function matchesWho(item: CloseItem, who: readonly Who[]): boolean {
  return who.length === 0 || who.some((w) => item.who.includes(w));
}

/** 미룬 뒤 기한이 정확히 date(YYYY-MM-DD)인 항목 */
export function itemsDueOn(date: string): CloseItem[] {
  return monthItems(Number(date.slice(0, 4)), Number(date.slice(5, 7))).filter((i) => i.date === date);
}

/** YYYY-MM-DD 에 n일을 더한다 */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
