/**
 * 2026.1.1. 시행 국세청 건물 기준시가 (일반건물: 개별·공동주택, 오피스텔·상업용 고시 건물 제외)
 *
 * 근거
 * - 「소득세법」 제99조 제1항 제1호 나목, 「상속세 및 증여세법」 제61조 제1항 제2호
 * - 국세청 「건물 기준시가 계산방법 고시」(국세청 고시 제2025-39호, 2025.12.31. 고시, 2026.1.1. 이후 양도·상속·증여분부터)
 * - 국세청 「2026 건물 기준시가 계산방법 해설」(2026.2.) — 아래 쪽수는 이 책자 기준
 *
 * 책자 안 오기(誤記): 구조지수 표(6쪽)는 목구조 120, 위치지수 표(32쪽) 18번은 118로 인쇄돼 있으나
 * 같은 책자의 2026 개정 내역과 계산 사례(54·58쪽)는 115·108이다. 사례로 검증되는 115·108을 쓴다.
 */

/** 이 표를 쓰는 양도·상속·증여일 범위 */
export const STD_YEAR = 2026;
export const STD_FROM = "2026-01-01";
export const STD_TO = "2026-12-31";

/** 건물신축가격기준액(원/㎡) — 해설 5쪽 */
export const BASE_PRICE = 860_000;

export type Group = "Ⅰ" | "Ⅱ" | "Ⅲ" | "Ⅳ";

/** 구조지수 — 해설 6쪽. group: 경과연수별잔가율 그룹(34쪽) */
export const STRUCTURES: { no: number; label: string; index: number; group: Group }[] = [
  { no: 1, label: "통나무조", index: 135, group: "Ⅰ" },
  { no: 2, label: "목구조", index: 115, group: "Ⅰ" },
  { no: 3, label: "철골(철골철근)콘크리트조", index: 110, group: "Ⅰ" },
  { no: 4, label: "철근콘크리트조·석조·프리캐스트 콘크리트조·라멘조", index: 100, group: "Ⅰ" },
  { no: 104, label: "목조", index: 100, group: "Ⅱ" },
  { no: 204, label: "ALC조·스틸하우스조", index: 100, group: "Ⅱ" },
  { no: 5, label: "연와조·철골조·보강콘크리트조·보강블록조", index: 95, group: "Ⅱ" },
  { no: 6, label: "시멘트벽돌조·와이어패널조", index: 90, group: "Ⅱ" },
  { no: 106, label: "황토조·시멘트블록조", index: 90, group: "Ⅲ" },
  { no: 7, label: "철골조 중 조립식패널(EPS패널에 한함)", index: 85, group: "Ⅱ" },
  { no: 8, label: "조립식패널조", index: 80, group: "Ⅲ" },
  { no: 9, label: "경량철골조", index: 79, group: "Ⅲ" },
  { no: 10, label: "석회 및 흙벽돌조·돌담 및 토담조", index: 60, group: "Ⅲ" },
  { no: 11, label: "철파이프조·컨테이너건물", index: 59, group: "Ⅳ" },
];
// 고시 4번(철근콘크리트조…스틸하우스조)과 6번(시멘트벽돌조…와이어패널조)은 지수는 같지만 잔가율 그룹이 갈린다
// (해설 34쪽 그룹표: 목조·ALC조·스틸하우스조·시멘트벽돌조·와이어패널조는 Ⅱ, 황토조·시멘트블록조는 Ⅲ).
// 7번(철골조 중 EPS 조립식패널)은 그룹표(34쪽)에 따로 없다. 철골조(Ⅱ)로 두었으나 확실하지 않다(사용자 확인 대기).
// 7번 지수는 납세자가 사실관계를 입증하는 경우에만 적용한다(해설 9쪽 (3)).
// 화면에는 고시 번호(no % 100)를 보인다.

/** 용도지수 — 해설 11~14쪽 (번호 61 기계식주차전용빌딩은 별도 산식이라 뺀다) */
export const USES: { no: number; group: string; label: string; index: number; residential?: "apt" | "other" }[] = [
  { no: 1, group: "주거시설", label: "아파트", index: 110, residential: "apt" },
  { no: 2, group: "주거시설", label: "단독주택·다가구·연립·다세대·기숙사·도시형 생활주택 등", index: 100, residential: "other" },
  { no: 3, group: "숙박시설", label: "관광호텔(5성급·4성급)", index: 140 },
  { no: 4, group: "숙박시설", label: "호텔·관광호텔(3성급 이하)·생활숙박시설·휴양콘도·펜션 등", index: 130 },
  { no: 5, group: "숙박시설", label: "외국인관광 도시민박·한옥체험시설", index: 120 },
  { no: 6, group: "숙박시설", label: "여관(모텔 포함)", index: 112 },
  { no: 7, group: "숙박시설", label: "다중생활시설(제2종 근린생활시설 제외)", index: 105 },
  { no: 8, group: "숙박시설", label: "여인숙", index: 100 },
  { no: 9, group: "판매시설", label: "백화점", index: 135 },
  { no: 10, group: "판매시설", label: "대형점(매장 3,000㎡ 이상)·쇼핑센터·복합쇼핑몰 등 대규모점포", index: 125 },
  { no: 11, group: "판매시설", label: "일반상점(1,000㎡ 이상~3,000㎡ 미만) 등 기타 판매시설", index: 95 },
  { no: 12, group: "판매시설", label: "도매시장·전통(재래)시장·공판장·경매장", index: 85 },
  { no: 13, group: "운수시설", label: "여객자동차터미널·철도·공항·항만시설", index: 120 },
  { no: 14, group: "위락시설", label: "무도장", index: 140 },
  { no: 15, group: "위락시설", label: "유흥주점·카지노영업소", index: 130 },
  { no: 16, group: "위락시설", label: "테마파크업 시설 등", index: 120 },
  { no: 17, group: "위락시설", label: "단란주점(풍속영업시설 제외)", index: 115 },
  { no: 18, group: "위락시설", label: "무도학원", index: 90 },
  { no: 19, group: "문화 및 집회시설", label: "집회장(경마·경륜·경정 장외발매소·전화투표소)", index: 130 },
  { no: 20, group: "문화 및 집회시설", label: "예식장·공연장·집회장(공회당·회의장 등)", index: 115 },
  { no: 21, group: "문화 및 집회시설", label: "동물원·식물원·수족관·전시장", index: 110 },
  { no: 22, group: "문화 및 집회시설", label: "관람장(관람석 1,000㎡ 이상 체육관·운동장 포함)", index: 105 },
  { no: 23, group: "종교시설", label: "종교집회장(제2종 근린생활시설 제외)", index: 100 },
  { no: 24, group: "운동시설", label: "골프장·스키장·수영장·볼링장·종합체육시설업 등", index: 125 },
  { no: 25, group: "운동시설", label: "그 밖의 체육시설", index: 105 },
  { no: 26, group: "의료시설", label: "종합병원", index: 125 },
  { no: 27, group: "의료시설", label: "일반병원·치과병원·한방병원·요양병원 등", index: 110 },
  { no: 28, group: "업무시설", label: "오피스텔", index: 135 },
  { no: 29, group: "업무시설", label: "사무소·금융업소 등(제2종 근린생활시설 제외)", index: 115 },
  { no: 30, group: "방송통신시설", label: "방송국·촬영소·전신전화국·통신용시설", index: 110 },
  { no: 31, group: "관광휴게시설", label: "야외음악당·야외극장·휴게소·관망탑 등", index: 110 },
  { no: 32, group: "교육연구시설", label: "학원·교습소(제2종 근린생활시설 제외)", index: 107 },
  { no: 33, group: "교육연구시설", label: "학교·연수원·직업훈련소·연구소·도서관", index: 102 },
  { no: 34, group: "노유자시설", label: "아동관련시설·노인복지시설·사회복지시설 등", index: 109 },
  { no: 35, group: "노유자시설", label: "고아원·노인주거복지시설·경로당 등", index: 85 },
  { no: 36, group: "수련시설", label: "청소년수련관·유스호스텔 등", index: 110 },
  { no: 37, group: "근린생활시설", label: "목욕장(3,000㎡ 이상)", index: 130 },
  { no: 38, group: "근린생활시설", label: "목욕장(1,000㎡ 이상~3,000㎡ 미만)", index: 115 },
  { no: 39, group: "근린생활시설", label: "목욕장(1,000㎡ 미만)", index: 110 },
  { no: 40, group: "근린생활시설", label: "풍속영업시설(단란주점 150㎡ 미만·노래연습장·안마시술소 등)", index: 105 },
  { no: 41, group: "근린생활시설", label: "제1종·제2종 근린생활시설(위에 없는 것)", index: 95 },
  { no: 42, group: "묘지관련시설", label: "화장시설·봉안당 등", index: 130 },
  { no: 43, group: "묘지관련시설", label: "동물화장·동물 전용 납골시설", index: 105 },
  { no: 44, group: "장례시설", label: "장례식장", index: 115 },
  { no: 45, group: "장례시설", label: "동물 전용 장례식장", index: 105 },
  { no: 46, group: "공장", label: "지식산업센터(아파트형공장)", index: 115 },
  { no: 47, group: "공장", label: "냉동공장·반도체 및 평면디스플레이 공장", index: 100 },
  { no: 48, group: "공장", label: "그 밖의 공장", index: 78 },
  { no: 49, group: "발전시설", label: "원자력 발전시설", index: 300 },
  { no: 50, group: "발전시설", label: "발전소", index: 90 },
  { no: 51, group: "창고시설", label: "냉동·냉장창고", index: 105 },
  { no: 52, group: "창고시설", label: "그 밖의 창고·하역장·물류터미널", index: 75 },
  { no: 53, group: "위험물 저장 및 처리시설", label: "주유소·가스충전소·위험물저장소 등", index: 90 },
  { no: 54, group: "자원순환 관련시설", label: "하수처리·고물상·폐기물처리시설", index: 80 },
  { no: 55, group: "자동차 관련시설", label: "자동차매매장·운전학원·정비학원", index: 75 },
  { no: 56, group: "자동차 관련시설", label: "세차장·폐차장·검사장·정비공장·차고", index: 67 },
  { no: 57, group: "자동차 관련시설", label: "주차장(자주식 주차전용빌딩 포함)·전기차 충전소", index: 60 },
  { no: 58, group: "동물 및 식물 관련시설", label: "가축용 운동시설·인공수정센터·동물검역소 등", index: 70 },
  { no: 59, group: "동물 및 식물 관련시설", label: "축사·가축시설·도축장·작물재배사", index: 55 },
  { no: 60, group: "동물 및 식물 관련시설", label: "온실·기타 식물관련시설", index: 50 },
];

/** 위치지수 — 해설 32쪽. [이상(원/㎡), 지수], 오름차순 */
export const LOCATION_BANDS: [number, number][] = [
  [0, 78], [20_000, 83], [30_000, 85], [50_000, 86], [70_000, 87], [100_000, 88], [130_000, 89], [150_000, 90],
  [180_000, 91], [200_000, 92], [300_000, 93], [350_000, 94], [500_000, 97], [650_000, 100], [800_000, 102],
  [1_000_000, 104], [1_200_000, 106], [1_600_000, 108], [2_000_000, 114], [2_500_000, 116], [3_000_000, 118],
  [3_500_000, 120], [4_000_000, 122], [4_500_000, 124], [5_000_000, 126], [5_500_000, 128], [6_000_000, 130],
  [7_000_000, 132], [8_000_000, 134], [9_000_000, 137], [10_000_000, 140], [15_000_000, 143], [20_000_000, 146],
  [25_000_000, 149], [30_000_000, 152], [35_000_000, 155], [40_000_000, 158], [45_000_000, 161], [50_000_000, 164],
  [55_000_000, 167], [60_000_000, 170], [65_000_000, 173], [70_000_000, 176], [75_000_000, 179], [80_000_000, 182],
];

/** ㎡당 개별공시지가 → { 번호, 지수 } */
export function locationIndex(pricePerM2: number): { no: number; index: number } {
  let i = 0;
  while (i + 1 < LOCATION_BANDS.length && pricePerM2 >= LOCATION_BANDS[i + 1][0]) i++;
  return { no: i + 1, index: LOCATION_BANDS[i][1] };
}

/**
 * 여러 필지 부속토지: 토지면적으로 가중평균한 ㎡당 개별공시지가 (해설 33쪽 (3)).
 * 원 미만은 버리지 않고 그대로 구간을 찾는다(평균값 처리 규정은 책자에 없다).
 */
export function weightedLandPrice(lots: { area: number; pricePerM2: number }[]): number | null {
  const ok = lots.filter((l) => l.area > 0 && l.pricePerM2 >= 0);
  const area = ok.reduce((s, l) => s + l.area, 0);
  if (!ok.length || area <= 0) return null;
  return ok.reduce((s, l) => s + l.area * l.pricePerM2, 0) / area;
}

/** 경과연수별잔가율 — 해설 34~38쪽. 내용연수, 최종잔존가치 10%, 정액법 */
export const LIFE: Record<Group, number> = { "Ⅰ": 50, "Ⅱ": 40, "Ⅲ": 30, "Ⅳ": 20 };

/**
 * 신축연도별 잔가율 = 1 − 0.9 / 내용연수 × (2026 − 신축연도), 최저 0.1.
 * 2026년 신축 = 1.000, 2025년 신축 = 경과 1년(해설 35쪽). 신축연도별 잔가율표(37·38쪽)와 같은 값.
 * remodelYear(상속·증여만): 리모델링(대수선) 할증 Rn = 1 − 0.9 × (n − 0.3ⓝ) / N (해설 36쪽).
 */
export function residualRate(group: Group, builtYear: number, remodelYear?: number): number {
  const N = LIFE[group];
  const n = Math.max(0, STD_YEAR - builtYear);
  let m = 0;
  if (remodelYear !== undefined && remodelYear > builtYear && remodelYear <= STD_YEAR) m = Math.min(remodelYear - builtYear, N);
  const used = n - 0.3 * m;
  if (used >= N) return 0.1;
  return Math.round((1 - (0.9 * used) / N) * 10000) / 10000;
}

/** 개별건물의 특성에 따른 조정률(상속·증여만) — 해설 39~44쪽. 값은 % */
/** Ⅰ 지붕재료: 구조지수 100 미만인 건물만 */
export const ROOF = [
  { no: 1, label: "슬래브·기와·아스팔트슁글·천연슬레이트·동판·징크 등", index: 100 },
  { no: 2, label: "패널(칼라아연도강판 포함)·유리·폴리카보네이트·FRP·슬레이트", index: 80 },
  { no: 3, label: "함석·자연석·천막·초가·썬라이트·너와 등", index: 60 },
] as const;

/** Ⅱ 최고층수(지하층·옥탑 제외) */
export function floorsIndex(floorsUp: number): { no: number; index: number } {
  if (floorsUp <= 5) return { no: 4, index: 90 };
  if (floorsUp <= 10) return { no: 5, index: 100 };
  if (floorsUp <= 15) return { no: 6, index: 110 };
  if (floorsUp <= 20) return { no: 7, index: 120 };
  return { no: 8, index: 130 };
}
/** Ⅱ 연면적(지하층·옥탑 포함 전체면적, 해설 44쪽 (4)) */
export function totalAreaIndex(area: number): { no: number; index: number } {
  if (area < 1000) return { no: 9, index: 90 };
  if (area < 5000) return { no: 10, index: 100 };
  if (area < 10000) return { no: 11, index: 110 };
  if (area < 50000) return { no: 12, index: 120 };
  return { no: 13, index: 130 };
}
/** Ⅱ 지능형건축물 인증 */
export const SMART = [
  { no: 0, label: "인증 없음", index: 0 },
  { no: 14, label: "지능형 건축물 3·4등급", index: 110 },
  { no: 15, label: "지능형 건축물 1·2등급", index: 120 },
] as const;

/** Ⅲ 주택 규모 */
export function houseSizeIndex(kind: "house" | "apt", area: number): { no: number; index: number } | null {
  if (kind === "house") return area >= 331 ? { no: 17, index: 140 } : area >= 264 ? { no: 16, index: 120 } : null;
  return area >= 215 ? { no: 19, index: 140 } : area >= 149 ? { no: 18, index: 120 } : null;
}

/** Ⅳ 위치(가장 낮은 하나. 20~23과 24~25가 함께면 60) */
export const POSITION = [
  { no: 0, label: "해당 없음", index: 100 },
  { no: 20, label: "상가의 1층", index: 120 },
  { no: 21, label: "상가의 2층", index: 105 },
  { no: 22, label: "최고층수 5층 이하 건물의 지하 1층", index: 80 },
  { no: 23, label: "최고층수 5층 이하 건물의 지하 2층 이하", index: 70 },
  { no: 24, label: "부속 주차장·기계실·보일러실·대피소·옥탑·물탱크실", index: 60 },
  { no: 25, label: "주택 간이부속건물(창고·화장실·세면장 등)", index: 60 },
] as const;

/** Ⅴ 일부 개축(개축 부분만) */
export const REBUILD = [
  { no: 0, label: "해당 없음", index: 100 },
  { no: 26, label: "1회 개축", index: 110 },
  { no: 27, label: "2회 이상 개축", index: 120 },
] as const;

/** Ⅵ 무벽건물 무벽면적비율 (납세자가 입증하는 경우만) */
export const NO_WALL = [
  { no: 0, label: "해당 없음", index: 100 },
  { no: 28, label: "1/4 초과~2/4 미만", index: 80 },
  { no: 29, label: "2/4 이상~3/4 미만", index: 70 },
  { no: 30, label: "3/4 이상", index: 60 },
] as const;

/** Ⅶ 안전진단·철거대상 (관계 행정기관에 신고하고 납세자가 입증하는 경우만, 가장 낮은 하나) */
export const DAMAGE = [
  { no: 0, label: "해당 없음", index: 100 },
  { no: 31, label: "안전진단 B급(보조부재 경미결함)", index: 90 },
  { no: 32, label: "안전진단 C급(보조부재 손상)", index: 80 },
  { no: 33, label: "안전진단 D급(주요부재 손상)", index: 60 },
  { no: 34, label: "안전진단 E급(주요부재 심각한 결함)", index: 30 },
  { no: 35, label: "철거대상 건물(사용 중)", index: 30 },
  { no: 36, label: "철거대상 건물(사용 안 함)", index: 0 },
] as const;

export type Tax = "transfer" | "gift";

/** 건물 한 부분(구조·용도·신축연도가 같은 면적 묶음) */
export interface StdPart {
  label?: string;
  structureNo: number;
  useNo: number;
  area: number;
  builtYear: number;
  /** 상속·증여만: 리모델링(대수선) 연도 */
  remodelYear?: number;
  /** 상속·증여만: Ⅳ 위치 */
  positionNo?: number;
  /** 상속·증여만: Ⅴ 개축 */
  rebuildNo?: number;
  /** 상속·증여만: Ⅲ 공동주택 전유면적(㎡) — 공동주택일 때만 */
  aptPrivateArea?: number;
}

/** 건물 전체에 걸리는 조건 */
export interface StdBuilding {
  tax: Tax;
  /** 부속토지 ㎡당 개별공시지가(여러 필지면 면적 가중평균) */
  landPricePerM2: number;
  /** 지상 최고층수(지하·옥탑 제외) */
  floorsUp: number;
  /** 연면적(지하·옥탑 포함 전체) */
  totalArea: number;
  roofNo?: number;
  smartNo?: number;
  noWallNo?: number;
  damageNo?: number;
}

export interface Factor {
  label: string;
  value: number;
  basis: string;
}

export interface StdPartResult {
  part: StdPart;
  factors: Factor[];
  /** 조정률(상속·증여만, 양도는 1) */
  adjust: number;
  adjustBasis: string[];
  /** 천 원 미만 버린 ㎡당 금액 */
  perM2: number;
  /** 버리기 전 값 */
  perM2Raw: number;
  amount: number;
}

export interface StdResult {
  parts: StdPartResult[];
  total: number;
  location: { no: number; index: number };
}

const byNo = <T extends { no: number }>(list: readonly T[], no: number | undefined): T | undefined => list.find((x) => x.no === no);

export function structureOf(no: number) {
  return STRUCTURES.find((s) => s.no === no);
}
export function purposeOf(no: number) {
  return USES.find((u) => u.no === no);
}

/**
 * 조정률(상속·증여) = Ⅰ × Ⅱ × Ⅲ × Ⅳ × Ⅴ × Ⅵ × Ⅶ (구분이 다르면 곱해서 중복 적용, 해설 43쪽 (2)).
 * Ⅱ는 최고층수·연면적·지능형 중 가장 높은 하나. 통나무조는 최고층수 제외. 주거용은 아파트만 최고층수, 연면적·지능형 제외.
 * Ⅲ 단독주택 연면적(houseArea)은 건물 안 주택 부분(용도 2) 면적의 합이다. 해설 71쪽 사례(연면적 390㎡ 중 주택
 * 200㎡+지하 귀속 60㎡)가 주택 부분에 Ⅲ을 적용하지 않은 것과 맞춘 것이다.
 */
export function adjustRate(b: StdBuilding, p: StdPart, houseArea = b.totalArea): { value: number; basis: string[] } {
  const st = structureOf(p.structureNo);
  const use = purposeOf(p.useNo);
  const basis: string[] = [];
  let v = 1;
  // Ⅰ 지붕
  if (st && st.index < 100) {
    const r = byNo(ROOF, b.roofNo) ?? ROOF[0];
    v *= r.index / 100;
    basis.push(`Ⅰ ${r.no}. 지붕 ${r.index}`);
  }
  // Ⅱ 규모
  const cands: { no: number; index: number; label: string }[] = [];
  if (use?.residential === "apt") {
    cands.push({ ...floorsIndex(b.floorsUp), label: "최고층수" });
  } else if (!use?.residential) {
    if (p.structureNo !== 1) cands.push({ ...floorsIndex(b.floorsUp), label: "최고층수" });
    cands.push({ ...totalAreaIndex(b.totalArea), label: "연면적" });
    const sm = byNo(SMART, b.smartNo);
    if (sm && sm.index) cands.push({ no: sm.no, index: sm.index, label: "지능형건축물" });
  }
  if (cands.length) {
    const top = cands.reduce((a, c) => (c.index > a.index ? c : a));
    v *= top.index / 100;
    basis.push(`Ⅱ ${top.no}. ${top.label} ${top.index}`);
  }
  // Ⅲ 주택 규모
  if (use?.residential === "other" && p.useNo === 2) {
    const h = houseSizeIndex("house", houseArea);
    if (h) {
      v *= h.index / 100;
      basis.push(`Ⅲ ${h.no}. 단독주택 연면적 ${h.index}`);
    }
  }
  if (use?.residential === "apt" && p.aptPrivateArea) {
    const h = houseSizeIndex("apt", p.aptPrivateArea);
    if (h) {
      v *= h.index / 100;
      basis.push(`Ⅲ ${h.no}. 공동주택 전유면적 ${h.index}`);
    }
  }
  // Ⅳ 위치
  const pos = byNo(POSITION, p.positionNo);
  if (pos && pos.no) {
    v *= pos.index / 100;
    basis.push(`Ⅳ ${pos.no}. ${pos.label} ${pos.index}`);
  }
  // Ⅴ 일부 개축
  const rb = byNo(REBUILD, p.rebuildNo);
  if (rb && rb.no) {
    v *= rb.index / 100;
    basis.push(`Ⅴ ${rb.no}. ${rb.label} ${rb.index}`);
  }
  // Ⅵ 무벽
  const nw = byNo(NO_WALL, b.noWallNo);
  if (nw && nw.no) {
    v *= nw.index / 100;
    basis.push(`Ⅵ ${nw.no}. 무벽 ${nw.label} ${nw.index}`);
  }
  // Ⅶ 안전진단·철거
  const dm = byNo(DAMAGE, b.damageNo);
  if (dm && dm.no) {
    v *= dm.index / 100;
    basis.push(`Ⅶ ${dm.no}. ${dm.label} ${dm.index}`);
  }
  return { value: Math.round(v * 1e6) / 1e6, basis };
}

/**
 * 기준시가 = ㎡당 금액 × 면적, ㎡당 금액 = 860,000 × 구조 × 용도 × 위치 × 잔가율 (× 조정률, 상속·증여만),
 * ㎡당 금액은 1,000원 미만 버림(해설 4쪽). 면적을 곱한 금액은 원 미만 반올림(책자에 원 미만 처리 규정 없음).
 */
export function calcBuildingStd(b: StdBuilding, parts: StdPart[]): StdResult {
  const location = locationIndex(b.landPricePerM2);
  const houseArea = parts.filter((p) => p.useNo === 2).reduce((s, p) => s + p.area, 0);
  const out: StdPartResult[] = parts.map((p) => {
    const st = structureOf(p.structureNo)!;
    const use = purposeOf(p.useNo)!;
    const remodel = b.tax === "gift" ? p.remodelYear : undefined;
    const rr = residualRate(st.group, p.builtYear, remodel);
    const factors: Factor[] = [
      { label: "구조지수", value: st.index / 100, basis: `${st.no % 100}. ${st.label}` },
      { label: "용도지수", value: use.index / 100, basis: `${use.no}. ${use.label}` },
      { label: "위치지수", value: location.index / 100, basis: `${location.no}번 구간` },
      { label: "잔가율", value: rr, basis: `${st.group}그룹 ${p.builtYear}년 신축${remodel ? `, ${remodel}년 대수선` : ""}` },
    ];
    const adj = b.tax === "gift" ? adjustRate(b, p, houseArea) : { value: 1, basis: [] };
    let raw = BASE_PRICE;
    for (const f of factors) raw *= f.value;
    raw *= adj.value;
    // 부동소수점 오차로 1,000원 경계에서 잘못 버리지 않게 소수 여섯째 자리에서 정리한 뒤 버린다
    const perM2 = Math.floor(Math.round(raw * 1e6) / 1e6 / 1000) * 1000;
    return { part: p, factors, adjust: adj.value, adjustBasis: adj.basis, perM2, perM2Raw: raw, amount: Math.round(perM2 * p.area) };
  });
  return { parts: out, total: out.reduce((s, r) => s + r.amount, 0), location };
}

/**
 * 건축물대장 구조 이름 → 고시 구조 번호. 이름만으로 하나로 정해지는 것만 고르고, 나머지(벽돌·블록·조적 등)는 사용자가 고른다.
 * 목구조에는 건축법 시행령상 한옥구조(목구조·일반(한식)목구조)가 포함된다(해설 7쪽 (6)).
 */
export function guessStructure(name: string): number | null {
  const t = name.replace(/\s/g, "");
  if (!t) return null;
  if (/통나무/.test(t)) return 1;
  if (/철골철근콘크리트|철골콘크리트|SRC/i.test(t)) return 3;
  if (/철근콘크리트|프리캐스트|라멘/.test(t)) return 4;
  if (/^석조$|^석구조$/.test(t)) return 4;
  if (/경량철골/.test(t)) return 9;
  if (/조립식패널/.test(t)) return 8;
  if (/철골/.test(t)) return 5;
  if (/컨테이너|강파이프|철파이프/.test(t)) return 11;
  if (/시멘트벽돌/.test(t)) return 6;
  if (/목구조/.test(t)) return 2;
  if (/^목조$/.test(t)) return 104;
  return null;
}

/** 건축물대장 주용도 이름 → 용도 번호 기본값(하나로 정해지지 않는 용도는 null) */
export function guessUse(name: string): number | null {
  const t = name.replace(/\s/g, "");
  if (/근린생활/.test(t)) return 41;
  if (/단독주택/.test(t)) return 2;
  if (/업무시설/.test(t)) return 29;
  if (/창고시설/.test(t)) return 52;
  if (/공장/.test(t)) return 48;
  if (/종교시설/.test(t)) return 23;
  if (/운수시설/.test(t)) return 13;
  if (/위험물/.test(t)) return 53;
  if (/자원순환/.test(t)) return 54;
  if (/장례/.test(t)) return 44;
  return null;
}

/** 층별개요의 부속시설(주용도 지수를 따르고 상속·증여 때 조정률 24번) — 해설 16쪽 (4), 39쪽 Ⅳ */
const ACCESSORY = /주차장|기계실|보일러실|대피소|옥탑|물탱크|전기실|발전기실|공조실|계단실/;

/**
 * 용도 칸의 "부속시설(주용도 따름)" 값. 용도분류표에 없는 주차장·계단·기계실·공조실·물탱크실 등은
 * 그 건물 주용도의 용도지수를 쓰고, 귀속이 불분명하면 주용도별 면적으로 안분한다(고시 용도지수 적용요령 (4), 해설 16쪽).
 */
export const ACCESSORY_USE = -1;
/** 용도 목록에서 이 글자로 찾으면 "부속시설" 항목이 나온다 — 적용요령 (4)·조정률 24번에 적힌 이름과 대장에 흔한 이름 */
export const ACCESSORY_KEYWORDS = "주차장 대피소 옥탑 로비 현관 복도 계단 계단실 수위실 기계실 공조실 물탱크실 화장실 보일러실 전기실 발전기실 부속 공용";

/**
 * 부속시설 부분(useNo = ACCESSORY_USE)을 주용도로 바꾼다. 주용도 = 같은 건물의 나머지 부분 용도.
 * 주용도가 하나면 그 용도, 여럿이면 주용도별 면적 비율로 면적을 나눈다(계산서 작성요령 Ⅴ: Bi = Ai ÷ At, 해설 85쪽·71~74쪽 사례).
 * 나눈 면적은 소수 둘째 자리까지, 끝수는 면적이 가장 큰 주용도에 붙여 합계를 맞춘다(끝수 처리 방법은 고시에 없음).
 * 주용도가 하나도 없으면 null(계산 불가).
 */
export function splitAccessory<T extends { useNo: number; area: number; label?: string }>(parts: T[]): T[] | null {
  if (!parts.some((p) => p.useNo === ACCESSORY_USE)) return parts;
  const main = new Map<number, number>();
  for (const p of parts) if (p.useNo > 0 && p.area > 0) main.set(p.useNo, (main.get(p.useNo) ?? 0) + p.area);
  if (!main.size) return null;
  const uses = [...main.entries()];
  const total = uses.reduce((s, [, a]) => s + a, 0);
  const biggest = uses.reduce((b, u) => (u[1] > b[1] ? u : b))[0];
  return parts.flatMap((p) => {
    if (p.useNo !== ACCESSORY_USE) return [p];
    if (uses.length === 1) return [{ ...p, useNo: uses[0][0] }];
    const pieces = uses.map(([useNo, a]) => ({ useNo, area: Math.round(((p.area * a) / total) * 100) / 100 }));
    const rest = Math.round((p.area - pieces.reduce((s, x) => s + x.area, 0)) * 100) / 100;
    pieces.find((x) => x.useNo === biggest)!.area = Math.round((pieces.find((x) => x.useNo === biggest)!.area + rest) * 100) / 100;
    return pieces.filter((x) => x.area > 0).map((x) => ({ ...p, useNo: x.useNo, area: x.area, label: p.label ? `${p.label} 안분` : "부속 안분" }));
  });
}

/**
 * 층별개요 한 줄의 용도 → 용도 번호. 기타용도(예: 노래연습장)를 먼저 보고, 없으면 주용도 기본값(guessUse).
 * 면적 기준이 있는 용도(단란주점 150㎡, 인터넷컴퓨터게임시설 500㎡, 목욕장 1,000·3,000㎡)는 그 층 면적으로 고른다
 * (고시는 "바닥면적의 합계" 기준이라 여러 층에 걸친 시설은 사용자가 바꿔야 한다).
 * accessory: 주차장·기계실 등 부속시설이면 true (용도는 건물 주용도를 쓴다).
 */
export function guessFloorUse(purpose: string, etc: string, area: number | null): { useNo: number | null; accessory: boolean; assumed?: boolean; note?: string; /** 한 번 눌러 바꿀 대안 용도 번호(2026년 표) */ alternatives?: number[] } {
  const t = etc.replace(/\s/g, "");
  const a = area ?? 0;
  if (t && ACCESSORY.test(t)) return { useNo: null, accessory: true };
  // 대장에 "지하실"로만 적힌 층: 적용요령 (4)의 부속시설 이름에 글자로는 없다. 사용자 결정(2026-12-20)으로
  // 부속시설(주용도 따름)을 기본값으로 두고 노란 칸·확인 안내를 띄운다. 조정률 24번은 자동으로 넣지 않는다(24번 대상에 없음).
  if (t === "지하실") return { useNo: null, accessory: true, assumed: true, note: "대장에 \"지하실\"로만 적혀 부속시설(주용도 따름)로 골랐어요. 따로 쓰는 용도가 있으면 그 용도로 바꾸세요." };
  if (/유흥주점|카지노/.test(t)) return { useNo: 15, accessory: false };
  if (/무도학원/.test(t)) return { useNo: 18, accessory: false };
  if (/무도장/.test(t)) return { useNo: 14, accessory: false };
  if (/단란주점/.test(t)) return { useNo: a < 150 ? 40 : 17, accessory: false };
  if (/노래연습장|안마시술소|비디오물감상실|게임제공업|사행/.test(t)) return { useNo: 40, accessory: false };
  if (/인터넷컴퓨터게임|PC방|피시방/i.test(t)) return { useNo: a >= 500 ? 40 : 41, accessory: false };
  if (/목욕장|목욕탕|사우나|찜질/.test(t)) return { useNo: a >= 3000 ? 37 : a >= 1000 ? 38 : 39, accessory: false };
  const base = guessUse(purpose) ?? (t ? guessUse(t) : null);
  // 대장에 업종 없이 "위락시설"만 적힌 경우: 지수가 140·130·120·115·105·90으로 갈리고 대장만으로 못 고른다.
  // 사용자 결정(12/14)으로 유흥주점·카지노영업소 15번(130)을 기본값으로 두고, 화면에 노란 칸·확인 안내를 띄운다(assumed).
  if (base === null && /위락/.test(`${purpose}${t}`)) return { useNo: 15, accessory: false, assumed: true, alternatives: [14, 17, 40] };
  // 대장에 "병원"으로만 적힌 층: 용도표는 종합병원(26번)과 일반병원·치과병원·한방병원·요양병원 등(27번)으로 갈린다.
  // 사용자 결정(2026-12-20)으로 27번을 기본값으로 두고 노란 칸·확인 안내를 띄운다.
  if (base === null && (t === "병원" || (!t && purpose.replace(/\s/g, "") === "병원"))) return { useNo: 27, accessory: false, assumed: true, note: "대장에 \"병원\"으로만 적혀 일반병원으로 골랐어요. 종합병원이면 바꾸세요.", alternatives: [26] };
  return { useNo: base, accessory: false };
}

/**
 * 근린생활시설 41번에 면적 기준이 붙은 용도 — 용도표 41번(해설 13~14쪽), 건축법 시행령 별표1 제3호·제4호.
 * 같은 건물에서 그 용도로 쓰는 바닥면적 합계가 limit 이상이면 41번이 아니라 over 번호의 대상이다.
 * 대장에는 층별 면적만 있어 합계로 어림한다(별표1 비고 1의 공용부분 비례 배분 면적과 다를 수 있다) → 자동으로 바꾸지 않고 알리기만 한다.
 */
export const AREA_RULES: { name: string; test: RegExp; not?: RegExp; limit: number; over: (sum: number) => number }[] = [
  { name: "직업훈련소", test: /직업훈련소/, not: /운전|정비/, limit: 500, over: () => 33 },
  { name: "학원·교습소", test: /학원|교습소/, not: /자동차|무도|운전|정비/, limit: 500, over: () => 32 },
  { name: "사무소 등 일반업무시설", test: /사무소|사무실|금융업소|부동산중개|출판사/, limit: 500, over: () => 29 },
  { name: "종교집회장", test: /종교집회장|교회|성당|사찰|기도원/, limit: 500, over: () => 23 },
  { name: "공연장", test: /공연장|극장|영화관/, limit: 500, over: () => 20 },
  { name: "소매점", test: /소매점|슈퍼마켓/, limit: 1000, over: (sum) => (sum >= 3000 ? 10 : 11) },
  { name: "다중생활시설", test: /다중생활시설|고시원/, limit: 500, over: () => 7 },
  { name: "제조업소·수리점", test: /제조업소|수리점/, limit: 500, over: () => 48 },
];

/**
 * 층마다: 면적 기준이 있는 용도이고 같은 건물 합계가 기준 이상이면 { 용도 이름, 합계, 기준, 대상 번호 }, 아니면 null.
 * 합계는 대장 글자에 그 용도가 적힌 층 면적을 모두 더한다(다른 용도와 함께 적힌 층도 넣어 넘칠 가능성을 놓치지 않는다).
 */
export function areaLimitAlerts(floors: { purpose: string; etc: string; area: number | null }[]): ({ name: string; sum: number; limit: number; over: number } | null)[] {
  const ruleOf = floors.map((f) => {
    const t = `${f.purpose}${f.etc}`.replace(/\s/g, "");
    return AREA_RULES.findIndex((r) => r.test.test(t) && !(r.not && r.not.test(t)));
  });
  const sums = AREA_RULES.map((_, i) => Math.round(floors.reduce((s, f, j) => (ruleOf[j] === i ? s + (f.area ?? 0) : s), 0) * 100) / 100);
  return ruleOf.map((i) => (i >= 0 && sums[i] >= AREA_RULES[i].limit ? { name: AREA_RULES[i].name, sum: sums[i], limit: AREA_RULES[i].limit, over: AREA_RULES[i].over(sums[i]) } : null));
}

/** 상가 1·2층 조정률(20·21번)을 쓰는 용도 번호 — 해설 44쪽 (5). 격리병원·제조업소·종교집회장은 번호로 가릴 수 없어 사용자가 고친다. */
const SHOP_USES = new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 37, 38, 39, 40, 41]);

/** 층 위치로 정하는 Ⅳ 조정률 번호(상속·증여). 부속시설 24번, 5층 이하 건물 지하 1층 22번·지하 2층 이하 23번, 상가 1층 20번·2층 21번. */
export function autoPosition(o: { underground: boolean; floorNo: number | null; floorsUp: number; useNo: number | null; accessory: boolean }): number {
  if (o.accessory) return 24;
  if (o.underground) {
    if (o.floorsUp > 5) return 0;
    return (o.floorNo ?? 1) >= 2 ? 23 : 22;
  }
  if (o.useNo !== null && SHOP_USES.has(o.useNo)) {
    if (o.floorNo === 1) return 20;
    if (o.floorNo === 2) return 21;
  }
  return 0;
}
