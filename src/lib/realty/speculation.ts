/**
 * 투기지역(소득세법상 지정지역) 판단. 자료는 src/data/tax-tables/designatedAreas.ts(관보 공고 49건, 2003~2023).
 *
 * 근거: 소득세법 제104조의2, 같은 법 시행령 제168조의3(2005.12.31. 전 공고는 당시 소득세법 제96조 제1항 제6호의2).
 * 공고마다 지정기간을 "공고일부터"로 적고 있어 공고일 당일부터 지정으로 본다(replayDesignatedAreas).
 *
 * 법정동 이름(예: "서울특별시 강남구 대치동")을 공고에 적힌 "서울 강남구" 꼴로 바꿔 비교한다.
 * 공고 뒤 행정구역이 바뀐 곳(군→시 승격, 통합·폐지, 구 이름 변경)은 이름이 바로 맞지 않을 수 있어
 * 아래 RENAMED_CHECK 에 걸리면 "확인 필요"로 둔다.
 */
import { replayDesignatedAreas, DESIGNATED_AREA_NOTICES } from "@/data/tax-tables/designatedAreas";
import { fmt, type RegionResult } from "./regions";

const SIDO: Record<string, string> = {
  서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천", 광주광역시: "광주",
  대전광역시: "대전", 울산광역시: "울산", 세종특별자치시: "세종", 경기도: "경기", 강원도: "강원",
  강원특별자치도: "강원", 충청북도: "충북", 충청남도: "충남", 전라북도: "전북", 전북특별자치도: "전북",
  전라남도: "전남", 경상북도: "경북", 경상남도: "경남", 제주특별자치도: "제주",
};

/**
 * 공고 뒤 행정구역이 합쳐지거나 이름·경계가 바뀐 곳: 지금 이름(앞부분) → 그 안에 들어간 공고 당시 이름.
 * 이 중 하나라도 그날 지정 중이면 필지가 옛 어느 구역인지 따로 봐야 하므로 "확인 필요".
 */
const CHANGED: { now: string; then: string[]; why: string }[] = [
  { now: "충북 청주시", then: ["충북 청주시", "충북 청원군"], why: "2014.7.1. 청주시·청원군 통합, 구 경계 재편" },
  { now: "경남 창원시", then: ["경남 창원시"], why: "2010.7.1. 창원·마산·진해 통합" },
  { now: "세종", then: ["충남 연기군", "충남 공주시", "세종 행정중심복합도시 건설 예정지역"], why: "2012.7.1. 세종시 출범(연기군 전체·공주시 일부 등)" },
  { now: "제주 서귀포시", then: ["제주 남제주군"], why: "2006.7.1. 남제주군이 서귀포시에 통합" },
  { now: "인천 미추홀구", then: ["인천 남구"], why: "2018.7.1. 남구가 미추홀구로 이름 변경" },
  { now: "경기 부천시", then: ["경기 부천시 원미구", "경기 부천시 소사구", "경기 부천시 오정구"], why: "2016.7.4. 구 폐지, 2024.1.1. 구 다시 설치" },
  { now: "경기 고양시 일산", then: ["경기 고양시 일산구"], why: "2005.5.16. 일산구가 일산동구·일산서구로 나뉨" },
];

/** "시"·"군"을 떼어 군→시 승격(여주군→여주시, 당진군→당진시)을 같은 곳으로 본다 */
const base = (s: string) => s.replace(/(시|군)(?= |$)/g, "");

function covers(designated: string, here: string): boolean {
  const a = base(designated);
  const b = base(here);
  return b === a || b.startsWith(a + " ");
}

/** 법정동 이름 → "서울 강남구 대치동" */
function shortName(ldName: string): string {
  const [sido, ...rest] = ldName.trim().split(/\s+/);
  return [SIDO[sido] ?? sido, ...rest].join(" ");
}

export const SPECULATION_FIRST = DESIGNATED_AREA_NOTICES[0].date;
const LAST = DESIGNATED_AREA_NOTICES[DESIGNATED_AREA_NOTICES.length - 1];

export function speculationArea(ldName: string, onDate: string): RegionResult {
  const basis = "소득세법 제104조의2, 같은 법 시행령 제168조의3 · 관보 공고 기준이라 효력 시점·경과 규정은 공고 원문 확인";
  if (onDate < SPECULATION_FIRST)
    return { verdict: "na", note: `첫 지정 공고(${fmt(SPECULATION_FIRST)}) 전입니다.`, basis };
  if (!ldName) return { verdict: "unknown", note: "소재지를 확인하지 못했습니다.", basis };
  const here = shortName(ldName);
  const st = replayDesignatedAreas(onDate);
  const lastNotice = [...DESIGNATED_AREA_NOTICES].reverse().find((n) => n.date <= onDate)!;
  const src = `그날 기준 최근 공고: ${lastNotice.no}(${fmt(lastNotice.date)})`;
  const changed = CHANGED.find((c) => here === c.now || here.startsWith(c.now));
  if (changed) {
    const live = [...st.housing, ...st.land].filter((x) => changed.then.some((t) => covers(t, x) || covers(x, t)));
    if (live.length)
      return { verdict: "check", note: `공고 당시 ${live.join(", ")} 지정 중이었고 그 뒤 행정구역이 바뀌었습니다(${changed.why}). 필지가 당시 어느 구역이었는지 확인하세요 · ${src}`, basis };
  }
  const h = st.housing.find((a) => covers(a, here));
  const l = st.land.find((a) => covers(a, here));
  if (h || l) {
    const kinds = [h && `주택(${h})`, l && `주택 외 부동산(${l})`].filter(Boolean).join(", ");
    return { verdict: "yes", note: `${kinds} 지정 중 · ${src}`, basis };
  }
  return { verdict: "no", note: `지정 지역 아님 · ${src}${onDate >= LAST.date ? " 이후 새 공고 없음(2026.12.11. 관보 확인)" : ""}`, basis };
}
