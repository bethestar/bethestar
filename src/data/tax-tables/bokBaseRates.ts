/**
 * 한국은행 기준금리 변경 이력(연 %, 100배 정수로 적는다: 3.25% → 325).
 *
 * 쓰는 곳: 보증금·월세 전환 산정률
 *   민간임대주택에 관한 특별법 제44조 제4항 → 같은 법 시행규칙 제18조 → 주택임대차보호법 제7조의2
 *   = 연 1할과 "한국은행 공시 기준금리 + 연 2퍼센트"(같은 법 시행령 제9조) 중 낮은 비율.
 * 출처: 한국은행 "한국은행 기준금리 추이" https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643
 *   (2026-12-22 표 전체를 다른 금리 표와 대조, 19건 일치)
 * 갱신 계기: 금융통화위원회가 기준금리를 바꾼 날. 바뀌면 맨 뒤에 한 줄 더하고 BOK_CHECKED 를 고친다.
 */
export const BOK_CHECKED = "2026-12-22";

export const BOK_BASE_RATES: readonly { from: string; bp: number }[] = [
  { from: "2020-03-17", bp: 75 },
  { from: "2020-05-28", bp: 50 },
  { from: "2021-08-26", bp: 75 },
  { from: "2021-11-25", bp: 100 },
  { from: "2022-01-14", bp: 125 },
  { from: "2022-04-14", bp: 150 },
  { from: "2022-05-26", bp: 175 },
  { from: "2022-07-13", bp: 225 },
  { from: "2022-08-25", bp: 250 },
  { from: "2022-10-12", bp: 300 },
  { from: "2022-11-24", bp: 325 },
  { from: "2023-01-13", bp: 350 },
  { from: "2024-10-11", bp: 325 },
  { from: "2024-11-28", bp: 300 },
  { from: "2025-02-25", bp: 275 },
  { from: "2025-05-29", bp: 250 },
  { from: "2026-07-16", bp: 275 },
  { from: "2026-08-27", bp: 300 },
  { from: "2026-11-26", bp: 325 },
];

/** 그날의 기준금리(100배 정수). 표가 시작하기 전 날짜는 null. */
export function bokBaseRateOn(date: string): number | null {
  let bp: number | null = null;
  for (const r of BOK_BASE_RATES) if (r.from <= date) bp = r.bp;
  return bp;
}
