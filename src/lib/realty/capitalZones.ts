/**
 * 성장관리권역·자연보전권역 판단.
 *
 * 근거: 「수도권정비계획법」 제6조 제1항 제2호·제3호, 같은 법 시행령 제9조 [별표 1].
 * [별표 1]은 과밀억제권역·성장관리권역·자연보전권역을 한 표에 정한다. 과밀억제권역은 regions.ts overcrowdedArea.
 *
 * 확인한 판(국가법령정보센터, 2026-12-12):
 *   - 2009.1.16. 시행(대통령령 제21268호 전부개정) [별표 1]
 *   - 현행 [별표 1](2017.6.20. 개정)
 * 두 판의 성장관리·자연보전 칸은 다음만 다르다: 남양주시 성장관리에 "별내동" 추가, 여주군 → 여주시,
 * 인천경제자유구역·반월특수지역에 "해제된 지역 포함" 문구.
 * 별내동은 대통령령 제28137호(2017.6.20. 개정, 2017.7.18. 시행) 별표에서 처음 적혔다. 개정이유는 "행정구역의 개편을 반영하여
 * 수도권의 권역을 조정". 그 전 판(2009.5.29.~2015.12.31. 시행본 전부)은 "별내면"만 적혀 있다(2026-12-24 별표 원문 대조).
 * 별내동은 2012년 별내면 일부가 나뉘어 생겼으므로(한국민족문화대백과사전 「남양주시」), 그 전에도 별내면으로 보아 성장관리권역으로 둔다.
 * 현행 별표의 "진전읍"은 2009년 판의 "진접읍"과 같은 곳으로 보고 진접읍으로 읽는다(현행 원문 표기는 "진전읍").
 *
 * 2009.1.16. 전의 판(1994·1996·1998·2000·2004년)은 기흥읍·구성읍·수지읍·중앙동·역삼동처럼 지금은 없는
 * 행정구역 이름으로 적혀 있어 지금의 법정동과 바로 대응시키지 못한다. 그 기간은 "확인 필요"로 둔다.
 *
 * 읍·면은 승격으로 이름 끝이 바뀐 곳이 있어(남사면→남사읍 등) 끝의 읍·면을 떼고 견준다.
 */
import { overcrowdedArea, OVERCROWDED_FROM, fmt, todayKst, type RegionResult } from "./regions";

/** 성장관리·자연보전 칸을 지금의 법정동 이름과 견줄 수 있는 첫 판의 시행일 */
export const ZONES_FROM = "2009-01-16";
/** [별표 1] 성장관리권역 칸에 "별내동"이 처음 적힌 판의 시행일 */
const BYEOLLAE_DONG_FROM = "2017-07-18";

const BASIS = "수도권정비계획법 제6조, 같은 법 시행령 제9조 [별표 1]";

const GROWTH_WHOLE = ["동두천시", "안산시", "오산시", "평택시", "파주시", "연천군", "포천시", "양주시", "김포시", "화성시"];
const NATURE_WHOLE = ["이천시", "가평군", "양평군", "여주시", "여주군", "광주시"];

const NAMYANGJU_GROWTH = ["와부", "진접", "별내", "퇴계원", "진건", "오남"]; // 읍·면 (별내면)
const NAMYANGJU_NATURE = ["화도", "수동", "조안"];

const YONGIN_GROWTH_DONG = [
  "신갈동", "하갈동", "영덕동", "구갈동", "상갈동", "보라동", "지곡동", "공세동", "고매동", "농서동", "서천동", "언남동", "청덕동",
  "마북동", "동백동", "중동", "상하동", "보정동", "풍덕천동", "신봉동", "죽전동", "동천동", "고기동", "상현동", "성복동",
];
const YONGIN_GROWTH_EM = ["남사", "이동"];
const YONGIN_GROWTH_WONSAM = ["목신리", "죽릉리", "학일리", "독성리", "고당리", "문촌리"];
const YONGIN_NATURE_DONG = ["김량장동", "남동", "역북동", "삼가동", "유방동", "고림동", "마평동", "운학동", "호동", "해곡동"];
const YONGIN_NATURE_EM = ["포곡", "모현", "백암", "양지"];
const YONGIN_NATURE_WONSAM = ["가재월리", "사암리", "미평리", "좌항리", "맹리", "두창리"];

const ANSEONG_GROWTH_DONG = [
  "가사동", "가현동", "명륜동", "숭인동", "봉남동", "구포동", "동본동", "영동", "봉산동", "성남동", "창전동", "낙원동", "옥천동", "현수동",
  "발화동", "옥산동", "석정동", "서인동", "인지동", "아양동", "신흥동", "도기동", "계동", "중리동", "사곡동", "금석동", "당왕동",
  "신모산동", "신소현동", "신건지동", "금산동", "연지동", "대천동",
];
const ANSEONG_GROWTH_EM = ["대덕", "미양", "공도", "원곡", "보개", "금광", "서운", "양성", "고삼"];
const ANSEONG_GROWTH_JUKSAN = ["두교리", "당목리", "칠장리"];
const ANSEONG_GROWTH_SAMJUK = ["마전리", "미장리", "진촌리", "기솔리", "내강리"];
const ANSEONG_NATURE_JUKSAN = ["죽산리", "용설리", "장계리", "매산리", "장릉리", "장원리", "두현리"];
const ANSEONG_NATURE_SAMJUK = ["용월리", "덕산리", "율곡리", "내장리", "배태리"];

export type Zone = "과밀억제권역" | "성장관리권역" | "자연보전권역";

interface ZoneHit {
  /** 확정된 권역. 수도권 밖이면 null */
  zone: Zone | null;
  /** 확정하지 못했으면 이유 */
  check?: string;
  note: string;
}

const em = (s: string) => s.replace(/[읍면]$/, "");

function locate(ldName: string, date: string): ZoneHit {
  const over = overcrowdedArea(ldName, date);
  if (over.verdict === "yes") return { zone: "과밀억제권역", note: over.note };
  const parts = ldName.split(/\s+/);
  const [sido, sigungu = ""] = parts;
  const rest = parts.slice(2);
  const last = rest[rest.length - 1] ?? "";
  if (sido !== "서울특별시" && sido !== "인천광역시" && sido !== "경기도") return { zone: null, note: "수도권 밖" };

  if (sido === "인천광역시") {
    // 과밀억제권역에서 빠지는 곳이 그대로 성장관리권역 칸에 적혀 있다.
    if (over.verdict === "no") return { zone: "성장관리권역", note: over.note.replace("(성장관리권역)", "").trim() + " — 별표 1 성장관리권역 칸" };
    return { zone: null, check: over.note, note: over.note };
  }
  if (sigungu === "시흥시") return { zone: null, check: over.note.replace("제외", "성장관리권역"), note: over.note };

  const whole = (list: string[]) => list.find((c) => sigungu === c);
  const g = whole(GROWTH_WHOLE);
  if (g) return { zone: "성장관리권역", note: `${g} 전역` };
  const n = whole(NATURE_WHOLE);
  if (n) return { zone: "자연보전권역", note: `${n} 전역` };

  const emName = rest.find((t) => /[읍면]$/.test(t));
  if (sigungu === "남양주시") {
    if (emName && NAMYANGJU_GROWTH.includes(em(emName))) return { zone: "성장관리권역", note: `남양주시 ${emName}` };
    if (emName && NAMYANGJU_NATURE.includes(em(emName))) return { zone: "자연보전권역", note: `남양주시 ${emName}` };
    if (last === "별내동")
      return {
        zone: "성장관리권역",
        note:
          date >= BYEOLLAE_DONG_FROM
            ? "남양주시 별내동"
            : `남양주시 별내동 — 당시 별표에는 별내면으로 적혀 있고, 별내동은 2012년 별내면에서 나뉜 곳. 별표에 별내동이 적힌 것은 ${fmt(BYEOLLAE_DONG_FROM)} 시행본부터`,
      };
    const why = "남양주시 중 별표 1의 세 권역 어디에도 이름이 적혀 있지 않은 동입니다 — 확인 필요";
    return { zone: null, check: why, note: why };
  }
  if (sigungu === "용인시") {
    const wonsam = emName && em(emName) === "원삼";
    if (wonsam) {
      if (YONGIN_GROWTH_WONSAM.includes(last)) return { zone: "성장관리권역", note: `용인시 원삼면 ${last}` };
      if (YONGIN_NATURE_WONSAM.includes(last)) return { zone: "자연보전권역", note: `용인시 원삼면 ${last}` };
    } else if (emName) {
      if (YONGIN_GROWTH_EM.includes(em(emName))) return { zone: "성장관리권역", note: `용인시 ${emName}` };
      if (YONGIN_NATURE_EM.includes(em(emName))) return { zone: "자연보전권역", note: `용인시 ${emName}` };
    } else {
      if (YONGIN_GROWTH_DONG.includes(last)) return { zone: "성장관리권역", note: `용인시 ${last}` };
      if (YONGIN_NATURE_DONG.includes(last)) return { zone: "자연보전권역", note: `용인시 ${last}` };
    }
    const why = "용인시 중 별표 1에 이름이 적혀 있지 않은 곳입니다 — 확인 필요";
    return { zone: null, check: why, note: why };
  }
  if (sigungu === "안성시") {
    const e = emName ? em(emName) : "";
    if (e === "일죽") return { zone: "자연보전권역", note: "안성시 일죽면" };
    if (e === "죽산") {
      if (ANSEONG_GROWTH_JUKSAN.includes(last)) return { zone: "성장관리권역", note: `안성시 죽산면 ${last}` };
      if (ANSEONG_NATURE_JUKSAN.includes(last)) return { zone: "자연보전권역", note: `안성시 죽산면 ${last}` };
    } else if (e === "삼죽") {
      if (ANSEONG_GROWTH_SAMJUK.includes(last)) return { zone: "성장관리권역", note: `안성시 삼죽면 ${last}` };
      if (ANSEONG_NATURE_SAMJUK.includes(last)) return { zone: "자연보전권역", note: `안성시 삼죽면 ${last}` };
    } else if (e) {
      if (ANSEONG_GROWTH_EM.includes(e)) return { zone: "성장관리권역", note: `안성시 ${emName}` };
    } else if (ANSEONG_GROWTH_DONG.includes(last)) return { zone: "성장관리권역", note: `안성시 ${last}` };
    const why = "안성시 중 별표 1에 이름이 적혀 있지 않은 곳입니다 — 확인 필요";
    return { zone: null, check: why, note: why };
  }
  const why = `${sigungu || sido}은(는) 별표 1에 이름이 적혀 있지 않습니다 — 확인 필요`;
  return { zone: null, check: why, note: why };
}

function zoneResult(target: Zone, ldName: string, onDate?: string): RegionResult {
  const date = onDate ?? todayKst();
  if (date < OVERCROWDED_FROM)
    return {
      verdict: "na",
      note: `권역 범위를 처음 정한 시행령 [별표 1] 시행(${fmt(OVERCROWDED_FROM)}) 전입니다.`,
      basis: "수도권정비계획법 제6조(법률 제4721호, 1994.4.8. 시행), 같은 법 시행령 [별표 1](대통령령 제14234호, 1994.4.30. 시행)",
    };
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis: BASIS };
  const sido = ldName.split(/\s+/)[0];
  if (sido !== "서울특별시" && sido !== "인천광역시" && sido !== "경기도") return { verdict: "no", note: "수도권 밖", basis: BASIS };
  if (sido === "서울특별시") return { verdict: "no", note: "서울특별시 전역은 과밀억제권역", basis: BASIS };
  if (date < ZONES_FROM) {
    const over = overcrowdedArea(ldName, date);
    if (over.verdict === "yes") return { verdict: "no", note: `당시 과밀억제권역 (${over.note})`, basis: BASIS };
    return {
      verdict: "check",
      note: `${fmt(ZONES_FROM)} 전의 별표는 지금은 없는 행정구역 이름으로 적혀 있어 이 주소를 바로 대응시키지 못합니다 — 확인 필요`,
      basis: BASIS,
    };
  }
  const hit = locate(ldName, date);
  if (hit.zone === target) return { verdict: "yes", note: hit.note, basis: BASIS };
  if (hit.zone) return { verdict: "no", note: `${hit.zone} (${hit.note})`, basis: BASIS };
  if (hit.check) {
    // 인천·시흥은 별표상 과밀억제권역 아니면 성장관리권역이다. 자연보전권역일 수는 없다.
    const sigungu = ldName.split(/\s+/)[1] ?? "";
    if (target === "자연보전권역" && (sido === "인천광역시" || sigungu === "시흥시"))
      return { verdict: "no", note: "과밀억제권역 또는 성장관리권역 (별표 1에 자연보전권역으로 적힌 곳이 아님)", basis: BASIS };
    return { verdict: "check", note: hit.check, basis: BASIS };
  }
  return { verdict: "no", note: hit.note, basis: BASIS };
}

export function growthManagementArea(ldName: string, onDate?: string): RegionResult {
  return zoneResult("성장관리권역", ldName, onDate);
}

export function natureConservationArea(ldName: string, onDate?: string): RegionResult {
  return zoneResult("자연보전권역", ldName, onDate);
}
