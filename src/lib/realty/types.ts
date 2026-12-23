/** 부동산 정보검색에서 쓰는 자료 모양. 값은 모두 공공 API 원자료에서 옮긴다. */

/** 주소 검색 후보 한 줄 */
export interface AddressCandidate {
  /** 19자리 필지고유번호: 법정동코드(10) + 특수지(1: 일반, 2: 산) + 본번(4) + 부번(4) */
  pnu: string;
  /** 지번 주소 (예: 서울특별시 강남구 대치동 316) */
  jibun: string;
  /** 도로명 주소 (없으면 빈 문자열) */
  road: string;
  /** 건물 이름 (없으면 빈 문자열) */
  building: string;
  /** 입력한 지번과 정확히 같은지 */
  exact: boolean;
}

/** 연도별 토지 정보 (개별공시지가 기준연도마다 한 줄) */
export interface LandYear {
  year: number;
  /** 개별공시지가 (원/㎡) */
  pricePerM2: number | null;
  /** 공시일자 YYYY-MM-DD */
  noticeDate: string;
}

/** 토지대장(현재) */
export interface LandLedger {
  /** 지목 */
  category: string;
  /** 면적(㎡) */
  area: number | null;
  /** 소유구분 */
  ownership: string;
  /** 법정동 이름 (예: 서울특별시 강남구 대치동) */
  ldName: string;
}

export interface AptPrice {
  year: number;
  complex: string;
  dong: string;
  ho: string;
  floor: string;
  /** 전용면적(㎡) */
  area: number | null;
  /** 공동주택가격(원) */
  price: number | null;
  /** 브이월드 단지코드(aphusCode). 같은 단지가 해마다 다른 지번에 등록된 경우 이 값으로 잇는다 */
  code?: string;
  /** 이 가격이 등록된 필지 */
  pnu?: string;
  /** 기준월(stdrMt): "01" 1월 1일 기준, "06" 6월 1일 기준 */
  month?: string;
  /** 공시일(관보 게재일, aptNotice.ts). 브이월드 자료에는 없어 기준연도·기준월로 찾아 붙인다 */
  noticeDate?: string;
}

export interface HousePrice {
  year: number;
  /** 한 필지에 주택이 여러 채일 때 나누는 동 코드(10001…). 없으면 빈 문자열 */
  dongCode?: string;
  /** 개별주택가격(원) */
  price: number | null;
  /** 토지대장 면적(㎡) */
  landArea: number | null;
  /** 산정 대지면적(㎡) */
  plotArea: number | null;
  /** 건물 연면적(㎡) */
  buildingArea: number | null;
  /** 산정 건물면적(㎡) */
  calcBuildingArea: number | null;
}

export interface CommercialPrice {
  year: number;
  /** 시행일 YYYY-MM-DD (국세청 파일의 고시일자 칸, 해마다 그해 1월 1일) */
  noticeDate: string;
  building: string;
  dong: string;
  floor: string;
  ho: string;
  /** 단위면적당 기준시가(원/㎡) */
  pricePerM2: number | null;
  /** 전용면적(㎡) */
  privateArea: number | null;
  /** 공유면적(㎡) */
  sharedArea: number | null;
}

/** 부수토지(부속지번) */
export interface AttachedLot {
  pnu: string;
  jibun: string;
}

/** 건축물대장 표제부 한 줄 (그 필지에 있는 건물 한 동) */
/** 건축물대장 총괄표제부(여러 동으로 된 단지 전체). 동별 표제부에는 대지면적이 0으로 적힌다. */
export interface BuildingRecap {
  /** 건물명(단지명) */
  name: string;
  /** 대지면적(㎡) */
  platArea: number | null;
  /** 건축면적(㎡) */
  archArea: number | null;
  /** 연면적(㎡) */
  totalArea: number | null;
  /** 건폐율(%) */
  bcRat: number | null;
  /** 용적률(%) */
  vlRat: number | null;
  /** 세대수 */
  households: number | null;
  /** 주건축물 수 */
  mainCount: number | null;
  /** 부속건축물 수 */
  subCount: number | null;
  /** 사용승인일 YYYY-MM-DD */
  approvalDate: string;
}

export interface BuildingInfo {
  /** 건물명 */
  name: string;
  /** 동 명칭 */
  dong: string;
  /** 주건축물·부속건축물 구분 */
  mainOrSub: string;
  /** 주용도 */
  purpose: string;
  /** 구조 */
  structure: string;
  /** 대지면적(㎡) */
  platArea: number | null;
  /** 건축면적(㎡) */
  archArea: number | null;
  /** 연면적(㎡) */
  totalArea: number | null;
  /** 지상 층수 */
  floorsUp: number | null;
  /** 지하 층수 */
  floorsDown: number | null;
  /** 사용승인일 YYYY-MM-DD */
  approvalDate: string;
  /** 건축물대장 관리번호(층별개요와 잇는 열쇠). 예시 자료에는 없다. */
  pk?: string;
  /** 지붕(표제부 roofCdNm, 없으면 기타지붕) */
  roof?: string;
  /** 표제부가 없어 기본개요·층별개요로 세운 줄(연면적은 층별 합계, 건축면적·대지면적·사용승인일 없음) */
  fromOutline?: boolean;
}

/** 건축물대장 층별개요 한 줄 (getBrFlrOulnInfo) */
export interface FloorInfo {
  pk: string;
  dong: string;
  mainOrSub: string;
  /** 지상·지하 */
  floorKind: string;
  /** 층 번호(지하는 지하 몇 층의 수) */
  floorNo: number | null;
  /** 층 이름(예: 지1층, 1층) */
  floorName: string;
  structure: string;
  purpose: string;
  /** 기타용도(예: 노래연습장) */
  etcPurpose: string;
  area: number | null;
  /** 대장에 적힌 구조 글자(기타구조, 예: 철근콘크리트조). 화면 표시용 */
  etcStructure?: string;
  /** 면적제외여부(areaExctYn = 1). 옥탑 등 연면적에서 빠지는 층 */
  areaExcluded?: boolean;
}

/** 자료를 어디서 받았는지: live = 공공 API, demo = 키가 없어 예시 자료, error = 호출 실패 */
export type DataSource = "live" | "demo" | "error";

export interface Fetched<T> {
  data: T;
  source: DataSource;
  /** 실패 이유(사용자에게 보여 줄 짧은 문장) */
  message?: string;
}
