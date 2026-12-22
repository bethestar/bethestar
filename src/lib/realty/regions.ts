/**
 * 조정대상지역·과밀억제권역 판단.
 *
 * 법정동 이름(예: "경기도 성남시 분당구 정자동")으로 판단한다. 법정동 이름은 브이월드 응답의 ldCodeNm.
 */

/** na = 그 날짜에는 제도 자체가 시행 전 (해당사항 없음) */
import { ADJ_HISTORY, DONGTAN2, SEJONG, judge, type AdjPeriod, type AdjRule } from "./adjHistory";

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
 * 2023.1.5. 이후 공고는 국토부 행정규칙 게시판에 없고 국가법령정보센터 행정규칙 「조정대상지역 지정」(행정규칙ID 85055)
 * 연혁에 첨부파일로 있다: 제2023-2호(2023.1.5.)·제2025-1223호(2025.10.16.)·제2026-882호(2026.7.1., 2026-12-12 확인).
 * 읍·면·동 단위로 일부만 지정된 곳과 택지개발지구로 지정된 곳이 있어, 기간마다 규칙(AdjRule)으로 적는다.
 */

const SEOUL_4 = ["강남구", "서초구", "송파구", "용산구"].map((g) => `서울특별시 ${g}`);
const SEOUL_21 = [
  "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구", "도봉구", "동대문구", "동작구",
  "마포구", "서대문구", "성동구", "성북구", "양천구", "영등포구", "은평구", "종로구", "중구", "중랑구",
].map((g) => `서울특별시 ${g}`);
const GYEONGGI_12 = [
  "경기도 과천시", "경기도 광명시", "경기도 성남시 분당구", "경기도 성남시 수정구", "경기도 성남시 중원구",
  "경기도 수원시 영통구", "경기도 수원시 장안구", "경기도 수원시 팔달구", "경기도 안양시 동안구", "경기도 용인시 수지구",
  "경기도 의왕시", "경기도 하남시",
];
/** 국토교통부공고 제2026-882호(2026.7.1.) 신규 지정. 화성시 동탄구는 2026.2. 일반구 설치로 생긴 구 */
const GYEONGGI_2026 = ["경기도 화성시 동탄구", "경기도 용인시 기흥구", "경기도 구리시"];
const whole = (areas: string[]): AdjRule[] => areas.map((area) => ({ area }));

/** 오래된 것부터. 확인한 공고만 넣는다. 2023.1.4.까지는 adjHistory.ts */
const PERIODS: AdjPeriod[] = [
  ...ADJ_HISTORY,
  {
    from: "2023-01-05",
    rules: whole(SEOUL_4),
    source: "국토교통부공고 제2023-2호(2023.1.5. 조정대상지역 지정 해제): 서초구·강남구·송파구·용산구만 유지",
  },
  {
    from: "2025-10-16",
    rules: whole([...SEOUL_4, ...SEOUL_21, ...GYEONGGI_12]),
    source: "국토교통부공고 제2025-1223호(2025.10.16. 조정대상지역 지정): 서울 21개 자치구·경기 12곳 신규 지정, 강남·서초·송파·용산 유지",
  },
  {
    from: "2026-07-01",
    rules: whole([...SEOUL_4, ...SEOUL_21, ...GYEONGGI_12, ...GYEONGGI_2026]),
    source: "국토교통부공고 제2026-882호(2026.7.1. 조정대상지역 지정): 화성시 동탄구·용인시 기흥구·구리시 신규 지정, 기존 지역 유지",
  },
];

/**
 * 조정대상지역 제도 시행일. 「주택법」 제63조의2는 법률 제14866호(2017.8.9. 공포)로 신설돼 2017.11.10. 시행됐다
 * (국가법령정보센터 연혁 확인: 2017.10.19. 시행본에는 제63조의2가 없고 2017.11.10. 시행본에 있다).
 */
export const ADJ_LAW_FROM = "2017-11-10";

export function adjustmentArea(ldName: string, onDate: string): RegionResult {
  const basis = "주택법 제63조의2, 소득세법 제104조 제7항";
  if (onDate < ADJ_LAW_FROM)
    return { verdict: "na", note: `조정대상지역 제도 시행(${fmt(ADJ_LAW_FROM)}) 전입니다.`, basis: "주택법 제63조의2(법률 제14866호, 2017.11.10. 시행)" };
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis };
  const period = [...PERIODS].reverse().find((p) => p.from <= onDate)!;
  const hit = judge(period.rules, ldName);
  if (hit.verdict === "yes") return { verdict: "yes", note: `${hit.rule!.area} 지정 중 · 그날 기준 최근 공고: ${period.source}`, basis };
  if (hit.verdict === "check") return { verdict: "check", note: `${hit.rule!.check} · 그날 기준 최근 공고: ${period.source}`, basis };
  return { verdict: "no", note: `지정 지역 아님 · 그날 기준 최근 공고: ${period.source}`, basis };
}

/* ───────── 1세대 1주택 거주 요건용 조정대상지역(2017.8.3.~2017.11.9.) ─────────
 * 「소득세법 시행령」 제154조 제2항: 제1항(1세대1주택 거주 요건)에서 조정대상지역을 적용할 때
 * 2017년 8월 3일부터 2017년 11월 9일까지의 기간에는 아래 표의 지역을 조정대상지역으로 한다.
 * (2026-12-22 국가법령정보센터 현행본 제154조 제2항 표 확인. 신설 2017.9.19.)
 * 이 표는 거주 요건 판정에만 쓴다. 다주택 중과(소득세법 제104조 제7항)는 주택법 지정만 보므로 adjustmentArea 를 쓴다.
 */
export const ADJ_INTERIM_FROM = "2017-08-03";
const ADJ_INTERIM: AdjPeriod = {
  from: ADJ_INTERIM_FROM,
  rules: [
    { area: "서울특별시" },
    ...["해운대구", "연제구", "동래구", "남구", "부산진구", "수영구", "기장군"].map((g) => ({ area: `부산광역시 ${g}` })),
    ...["과천시", "광명시", "성남시", "고양시", "남양주시", "하남시"].map((g) => ({ area: `경기도 ${g}` })),
    DONGTAN2,
    SEJONG,
  ],
  source: "소득세법 시행령 제154조 제2항 표(2017.8.3.~2017.11.9. 조정대상지역으로 보는 지역)",
};

/**
 * 1세대 1주택 비과세 거주 요건(소득세법 시행령 제154조 제1항)의 "취득 당시 조정대상지역" 판정.
 * 2017.8.3.~2017.11.9. 취득은 시행령 제154조 제2항 표, 2017.11.10. 이후는 adjustmentArea(주택법 지정 연혁).
 */
export function adjustmentAreaForResidence(ldName: string, acqDate: string): RegionResult {
  if (acqDate < ADJ_INTERIM_FROM)
    return { verdict: "na", note: `${fmt(ADJ_INTERIM_FROM)} 전 취득이라 거주 요건이 없습니다.`, basis: "소득세법 시행령 제154조 제1항·제2항" };
  if (acqDate >= ADJ_LAW_FROM) return adjustmentArea(ldName, acqDate);
  const basis = "소득세법 시행령 제154조 제2항";
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis };
  const hit = judge(ADJ_INTERIM.rules, ldName);
  if (hit.verdict === "yes") return { verdict: "yes", note: `${hit.rule!.area} · ${ADJ_INTERIM.source}`, basis };
  if (hit.verdict === "check") return { verdict: "check", note: `${hit.rule!.check} · ${ADJ_INTERIM.source}`, basis };
  return { verdict: "no", note: `표에 없는 지역 · ${ADJ_INTERIM.source}`, basis };
}

/* ───────── 과밀억제권역 ─────────
 * 근거: 「수도권정비계획법」 제6조 제1항 제1호·제2항, 같은 법 시행령 제9조 [별표 1].
 * 제도: 법률 제4721호(1994.1.7. 전부개정, 1994.4.8. 시행)로 권역 구분이 생겼고, 범위는 대통령령 제14234호
 * (1994.4.30. 전부개정·시행) [별표 1]에서 처음 정했다.
 * [별표 1]의 과밀억제권역 칸은 국가법령정보센터 연혁본으로 아래 9개 판을 확인했다(2026-12-11).
 *   ① 1994.4.30.  서울, 인천직할시(남동유치지역 제외), 의정부·구리·미금·하남·고양·수원·성남·안양·부천·광명·과천·의왕·군포시, 시흥시(반월특수지역 제외)
 *   ② 1995.1.1.   미금시 → 남양주시(와부읍·진정읍·화도읍·별내면·퇴계원면·진건면·수동면·조안면 제외)
 *   ③ 1996.6.4.   인천광역시(강화군, 옹진군, 서구 검단동, 남동유치지역 제외), 남양주시(호평동·평내동·금곡동·양정동·지금동·도농동)
 *   ④ 1998.2.20.  인천 제외 지역에 중구 운남동·운북동·운서동·중산동·남북동·덕교동·을왕동·무의동, 연수구 송도매립지 추가
 *   ⑤ 2000.3.28.  서구 검단동 → 서구 대곡동·불노동·마전동·금곡동·오류동·왕길동·당하동·원당동,
 *                 남양주시(호평동·평내동·금곡동·일패동·이패동·삼패동·가운동·수석동·지금동·도농동)
 *   ⑥ 2004.4.24.  과밀억제권역 칸은 ⑤와 같음
 *   ⑦ 2009.1.16.  인천(강화군, 옹진군, 서구 8개 동, 인천경제자유구역, 남동 국가산업단지 제외)
 *   ⑧ 2011.3.9.   시흥시 반월특수지역에 "해제된 지역 포함" 추가
 *   ⑨ 2017.7.18.  인천경제자유구역에 "해제된 지역 포함" 추가 (2017.6.20. 개정, 현행)
 * 서울특별시와 경기 12개 시(의정부·구리·하남·고양·수원·성남·안양·부천·광명·과천·의왕·군포)는 9개 판 모두 전역이다.
 * 경제자유구역·산업단지·특수지역·매립지처럼 법정동 경계와 맞지 않는 곳과, 옛 행정구역 이름(미금시·양정동·검단동)으로
 * 적혀 지금의 법정동과 바로 대응시키지 못한 곳은 "확인 필요"로 둔다.
 */

/** 범위를 정한 시행령 [별표 1] 시행일 */
export const OVERCROWDED_FROM = "1994-04-30";

const OVERCROWDED_CITIES = [
  "경기도 의정부시", "경기도 구리시", "경기도 하남시", "경기도 고양시", "경기도 수원시", "경기도 성남시", "경기도 안양시",
  "경기도 부천시", "경기도 광명시", "경기도 과천시", "경기도 의왕시", "경기도 군포시",
];
/** ⑤판부터의 남양주시 10개 동 */
const NAMYANGJU_DONGS = ["호평동", "평내동", "금곡동", "일패동", "이패동", "삼패동", "가운동", "수석동", "지금동", "도농동"];
/** ③④판에 그대로 적혀 있는 남양주시 동 (나머지 5개 동은 당시 "양정동"으로 적혀 있다) */
const NAMYANGJU_DONGS_1996 = ["호평동", "평내동", "금곡동", "지금동", "도농동"];
/** ②판에서 제외된 읍·면 (지금 이름 기준: 진건면→진건읍, 퇴계원면→퇴계원읍). "진정읍"으로 적힌 진접읍, 당시 없던 오남읍은 확인 필요로 둔다 */
const NAMYANGJU_OUT_1995 = ["와부읍", "화도읍", "별내면", "퇴계원읍", "퇴계원면", "진건읍", "진건면", "수동면", "조안면"];
/** ⑤판부터 제외된 인천 서구 8개 동 (③④판에는 "서구 검단동"으로 적혀 있다) */
const INCHEON_SEOGU_OUT = ["대곡동", "불로동", "마전동", "금곡동", "오류동", "왕길동", "당하동", "원당동"];
/** ④~⑥판에서 제외된 인천 중구 8개 동 */
const INCHEON_JUNGGU_OUT = ["운남동", "운북동", "운서동", "중산동", "남북동", "덕교동", "을왕동", "무의동"];
/** ⑦판부터: 인천경제자유구역·남동 국가산업단지가 걸칠 수 있는 구 */
const INCHEON_CHECK_GU = ["연수구", "중구", "서구", "남동구"];

export function overcrowdedArea(ldName: string, onDate?: string): RegionResult {
  const date = onDate ?? todayKst();
  const basis = "수도권정비계획법 제6조, 같은 법 시행령 제9조 [별표 1]";
  if (date < OVERCROWDED_FROM)
    return {
      verdict: "na",
      note: `과밀억제권역 범위를 처음 정한 시행령 [별표 1] 시행(${fmt(OVERCROWDED_FROM)}) 전입니다.`,
      basis: "수도권정비계획법 제6조(법률 제4721호, 1994.4.8. 시행), 같은 법 시행령 [별표 1](대통령령 제14234호, 1994.4.30. 시행)",
    };
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis };
  const [sido, sigungu = "", ...rest] = ldName.split(/\s+/);
  const dong = rest[rest.length - 1] ?? "";
  const at = (d: string) => date >= d;
  const yes = (note: string): RegionResult => ({ verdict: "yes", note, basis });
  const no = (note: string): RegionResult => ({ verdict: "no", note, basis });
  const check = (note: string): RegionResult => ({ verdict: "check", note, basis });

  if (sido === "서울특별시") return yes("서울특별시 전역");

  if (sido === "인천광역시") {
    if (sigungu === "강화군" || sigungu === "옹진군")
      return no(at("1996-06-04") ? `인천 ${sigungu}은 제외(성장관리권역)` : `${sigungu}은 당시 별표에서 성장관리권역`);
    if (sigungu === "서구" && INCHEON_SEOGU_OUT.includes(dong)) {
      if (at("2000-03-28")) return no(`인천 서구 ${dong}은 제외(성장관리권역)`);
      if (at("1996-06-04")) return check(`당시 별표는 "서구 검단동" 제외로 적혀 있습니다. ${dong}이 당시 검단동에 속했는지 확인 필요`);
      return check("당시 별표는 인천직할시(남동유치지역 제외)로만 적혀 있습니다. 이 동이 당시 인천에 속했는지 확인 필요");
    }
    if (at("2009-01-16")) {
      if (INCHEON_CHECK_GU.includes(sigungu))
        return check(
          at("2017-07-18")
            ? "인천 해당 구. 단 인천경제자유구역(해제 지역 포함)·남동 국가산업단지 안이면 제외 — 확인 필요"
            : "인천 해당 구. 단 인천경제자유구역·남동 국가산업단지 안이면 제외 — 확인 필요",
        );
      return yes(`인천광역시 ${sigungu}`);
    }
    if (at("1998-02-20")) {
      if (sigungu === "중구" && INCHEON_JUNGGU_OUT.includes(dong)) return no(`인천 중구 ${dong}은 제외(성장관리권역)`);
      if (sigungu === "연수구") return check("인천 연수구. 단 송도매립지 안이면 제외 — 확인 필요");
    }
    if (sigungu === "남동구") return check("인천 남동구. 단 남동유치지역 안이면 제외 — 확인 필요");
    return yes(`인천광역시 ${sigungu}`);
  }

  if (sido === "경기도") {
    const city = OVERCROWDED_CITIES.find((c) => ldName.startsWith(`${c} `) || ldName === c);
    if (city) return yes(city.replace("경기도 ", ""));
    if (sigungu === "남양주시") {
      if (at("2000-03-28"))
        return NAMYANGJU_DONGS.includes(dong) ? yes(`남양주시 ${dong}`) : no("남양주시 중 별표 1에 열거된 동이 아님");
      if (at("1996-06-04")) {
        if (NAMYANGJU_DONGS_1996.includes(dong)) return yes(`남양주시 ${dong}`);
        if (NAMYANGJU_DONGS.includes(dong)) return check(`당시 별표는 "양정동"으로 적혀 있습니다. ${dong}이 당시 양정동에 속했는지 확인 필요`);
        return no("남양주시 중 당시 별표 1에 열거된 동이 아님");
      }
      if (at("1995-01-01")) {
        if (rest.some((t) => NAMYANGJU_OUT_1995.includes(t))) return no("남양주시 중 당시 별표 1에서 제외된 읍·면");
        if (NAMYANGJU_DONGS_1996.includes(dong)) return yes(`남양주시 ${dong} (제외 읍·면이 아닌 지역)`);
        return check("당시 별표는 남양주시에서 8개 읍·면을 제외했습니다. 이 주소가 당시 어느 읍·면·동이었는지 확인 필요");
      }
      return check("당시 별표는 미금시를 과밀억제권역으로, 남양주군 일부를 다른 권역으로 적었습니다. 당시 미금시 지역인지 확인 필요");
    }
    if (sigungu === "시흥시")
      return check(at("2011-03-09") ? "시흥시. 단 반월특수지역(해제 지역 포함) 안이면 제외 — 확인 필요" : "시흥시. 단 반월특수지역 안이면 제외 — 확인 필요");
    return no("경기도 중 과밀억제권역 아님");
  }
  return no("수도권 밖");
}

export function fmt(d: string): string {
  return d.replace(/-/g, ".") + ".";
}

/** 오늘 날짜(한국 시간) YYYY-MM-DD */
export function todayKst(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}
