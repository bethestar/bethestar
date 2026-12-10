/**
 * 조정대상지역·과밀억제권역 판단.
 *
 * 법정동 이름(예: "경기도 성남시 분당구 정자동")으로 판단한다. 법정동 이름은 브이월드 응답의 ldCodeNm.
 */

/** na = 그 날짜에는 제도 자체가 시행 전 (해당사항 없음) */
export type Verdict = "yes" | "no" | "check" | "unknown" | "na";

export interface RegionResult {
  verdict: Verdict;
  /** 판단 이유 한 줄 */
  note: string;
  /** 근거 */
  basis: string;
}

/* ───────── 조정대상지역 ─────────
 * 근거: 「주택법」 제63조의2 제1항(국토교통부장관 지정)·제4항(지정 공고)·제7항(해제 공고).
 * 「소득세법」 제104조 제7항 각 호가 "「주택법」 제63조의2제1항제1호에 따른 조정대상지역"을 인용한다.
 * 지정·해제는 국토교통부 공고로만 바뀌므로 아래 표를 직접 관리한다. 공고가 새로 나오면 PERIODS 에 한 줄 더한다.
 */

interface Period {
  /** 이 날부터 (YYYY-MM-DD, 효력 발생일) */
  from: string;
  /** 이 기간 동안 지정된 지역: "시도 시군구" 또는 "시도 시 구" */
  areas: string[];
  /** 근거 공고 */
  source: string;
}

const SEOUL_4 = ["서울특별시 강남구", "서울특별시 서초구", "서울특별시 송파구", "서울특별시 용산구"];
const SEOUL_21 = [
  "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구", "도봉구", "동대문구", "동작구",
  "마포구", "서대문구", "성동구", "성북구", "양천구", "영등포구", "은평구", "종로구", "중구", "중랑구",
].map((g) => `서울특별시 ${g}`);
const GYEONGGI_12 = [
  "경기도 과천시", "경기도 광명시", "경기도 성남시 분당구", "경기도 성남시 수정구", "경기도 성남시 중원구",
  "경기도 수원시 영통구", "경기도 수원시 장안구", "경기도 수원시 팔달구", "경기도 안양시 동안구", "경기도 용인시 수지구",
  "경기도 의왕시", "경기도 하남시",
];

/** 오래된 것부터. 확인한 공고만 넣는다. */
const PERIODS: Period[] = [
  {
    from: "2023-01-05",
    areas: SEOUL_4,
    source: "국토교통부공고 제2023-2호(2023.1.5. 조정대상지역 지정 해제): 서초구·강남구·송파구·용산구만 유지",
  },
  {
    from: "2025-10-16",
    areas: [...SEOUL_4, ...SEOUL_21, ...GYEONGGI_12],
    source: "국토교통부 「주택시장 안정화 대책」(2025.10.15.): 서울 21개 자치구·경기 12곳 2025.10.16. 지정·효력 발생, 강남·서초·송파·용산 유지",
  },
];

/** 이 날짜 전은 아직 공고를 정리하지 않았다. */
export const ADJ_DATA_FROM = PERIODS[0].from;
/**
 * 조정대상지역 제도 시행일. 「주택법」 제63조의2는 법률 제14866호(2017.8.9. 공포)로 신설돼 2017.11.10. 시행됐다
 * (국가법령정보센터 연혁 확인: 2017.10.19. 시행본에는 제63조의2가 없고 2017.11.10. 시행본에 있다).
 */
export const ADJ_LAW_FROM = "2017-11-10";
/**
 * 과밀억제권역 제도 시행일. 「수도권정비계획법」 법률 제4721호(1994.1.7. 전부개정, 1994.4.8. 시행) 제6조에서
 * 과밀억제권역·성장관리권역·자연보전권역 구분이 생겼다(직전 시행본 제6조는 기본계획의 결정).
 */
export const OVERCROWDED_LAW_FROM = "1994-04-08";
/** 현행 시행령 [별표 1]의 개정일. 이 날짜 전 기준일은 그날의 별표와 다를 수 있다. */
const OVERCROWDED_TABLE_FROM = "2017-06-20";

export function adjustmentArea(ldName: string, onDate: string): RegionResult {
  const basis = "주택법 제63조의2, 소득세법 제104조 제7항";
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis };
  if (onDate < ADJ_LAW_FROM)
    return { verdict: "na", note: `조정대상지역 제도 시행(${fmt(ADJ_LAW_FROM)}) 전입니다.`, basis: "주택법 제63조의2(법률 제14866호, 2017.11.10. 시행)" };
  if (onDate < ADJ_DATA_FROM)
    return { verdict: "unknown", note: `${fmt(ADJ_LAW_FROM)}~${fmt(ADJ_DATA_FROM)} 전 사이의 지정·해제 내역은 아직 싣지 않았습니다. 국토교통부 공고로 확인하세요.`, basis };
  const period = [...PERIODS].reverse().find((p) => p.from <= onDate)!;
  const hit = period.areas.find((a) => ldName === a || ldName.startsWith(`${a} `));
  return hit
    ? { verdict: "yes", note: `${hit} 지정 (${period.source})`, basis }
    : { verdict: "no", note: `지정 지역 아님 (${period.source})`, basis };
}

/* ───────── 과밀억제권역 ─────────
 * 근거: 「수도권정비계획법」 제6조 제1항 제1호·제2항, 같은 법 시행령 제9조 [별표 1] (2017.6.20. 개정, 현행).
 * 인천경제자유구역·남동 국가산업단지·시흥 반월특수지역은 법정동 경계와 맞지 않아 "확인 필요"로 둔다.
 */

const OVERCROWDED_CITIES = [
  "경기도 의정부시", "경기도 구리시", "경기도 하남시", "경기도 고양시", "경기도 수원시", "경기도 성남시", "경기도 안양시",
  "경기도 부천시", "경기도 광명시", "경기도 과천시", "경기도 의왕시", "경기도 군포시",
];
const NAMYANGJU_DONGS = ["호평동", "평내동", "금곡동", "일패동", "이패동", "삼패동", "가운동", "수석동", "지금동", "도농동"];
const INCHEON_SEOGU_OUT = ["대곡동", "불로동", "마전동", "금곡동", "오류동", "왕길동", "당하동", "원당동"];
/** 인천경제자유구역·남동 국가산업단지가 걸칠 수 있는 구 */
const INCHEON_CHECK_GU = ["연수구", "중구", "서구", "남동구"];

export function overcrowdedArea(ldName: string, onDate?: string): RegionResult {
  if (onDate && onDate < OVERCROWDED_LAW_FROM)
    return { verdict: "na", note: `과밀억제권역 제도 시행(${fmt(OVERCROWDED_LAW_FROM)}) 전입니다.`, basis: "수도권정비계획법 제6조(법률 제4721호, 1994.4.8. 시행)" };
  const r = overcrowdedNow(ldName);
  // 과거 기준일: 현행 별표로 판단한 결과임을 밝힌다(그날의 별표는 싣지 않았다).
  if (onDate && onDate < OVERCROWDED_TABLE_FROM && r.verdict !== "unknown")
    return { ...r, note: `${r.note} · 현행 [별표 1] 기준이며 기준일 당시 별표와 다를 수 있습니다.` };
  return r;
}

function overcrowdedNow(ldName: string): RegionResult {
  const basis = "수도권정비계획법 제6조, 같은 법 시행령 제9조 [별표 1]";
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis };
  const [sido, sigungu = "", ...rest] = ldName.split(/\s+/);
  const dong = rest[rest.length - 1] ?? "";
  if (sido === "서울특별시") return { verdict: "yes", note: "서울특별시 전역", basis };
  if (sido === "인천광역시") {
    if (sigungu === "강화군" || sigungu === "옹진군") return { verdict: "no", note: `인천 ${sigungu}은 제외(성장관리권역)`, basis };
    if (sigungu === "서구" && INCHEON_SEOGU_OUT.includes(dong)) return { verdict: "no", note: `인천 서구 ${dong}은 제외(성장관리권역)`, basis };
    if (INCHEON_CHECK_GU.includes(sigungu))
      return { verdict: "check", note: "인천 해당 구. 단 인천경제자유구역(해제 지역 포함)·남동 국가산업단지 안이면 제외 — 확인 필요", basis };
    return { verdict: "yes", note: `인천광역시 ${sigungu}`, basis };
  }
  if (sido === "경기도") {
    const city = OVERCROWDED_CITIES.find((c) => ldName.startsWith(`${c} `) || ldName === c);
    if (city) return { verdict: "yes", note: city.replace("경기도 ", ""), basis };
    if (sigungu === "남양주시")
      return NAMYANGJU_DONGS.includes(dong)
        ? { verdict: "yes", note: `남양주시 ${dong}`, basis }
        : { verdict: "no", note: "남양주시 중 별표 1에 열거된 동이 아님", basis };
    if (sigungu === "시흥시")
      return { verdict: "check", note: "시흥시. 단 반월특수지역(해제 지역 포함) 안이면 제외 — 확인 필요", basis };
    return { verdict: "no", note: "경기도 중 과밀억제권역 아님", basis };
  }
  return { verdict: "no", note: "수도권 밖", basis };
}

export function fmt(d: string): string {
  return d.replace(/-/g, ".") + ".";
}

/** 오늘 날짜(한국 시간) YYYY-MM-DD */
export function todayKst(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}
