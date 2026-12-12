/**
 * 지정지역(투기지역) 지정·해제 공고 연혁
 *
 * 근거: 소득세법 제104조의2, 시행령 제168조의3(2005.12.31. 전 공고는 당시 소득세법 제96조 제1항 제6호의2,
 * 시행령 제162조의3). 지정·해제는 재정경제부(기획재정부)장관 공고로 하고, 지정기간은 공고마다
 * "공고일부터 지정해제일 전일까지"로 적혀 있어요.
 *
 * 출처: 대한민국 전자관보 고급검색(공고, 제목 "지정지역" 44건 + 제목 "투기지역" 5건)의 관보 원문 PDF 글자층을
 * 2026-12-12에 읽어 옮김. 발췌본은 프로젝트 파일 semuin-tax-tables/designated-area-notices-text-v1.md.
 *
 * 주의
 * - 제목이 다른 공고가 더 있을 수 있어요. 다만 49건을 날짜순으로 따라가면 모든 해제가 앞선 지정과 맞고
 *   (scripts/check-tax-tables.mts 가 확인), 2008.11.7. 해제 뒤에는 주택 지정지역으로 서울 강남·서초·송파구만 남아요.
 * - 지역 이름은 공고에 적힌 그대로예요(당시 행정구역). 시 전체로 지정하고 구 단위로 해제한 경우가 있어요.
 * - 해제일 0시부터인지 등 효력 시점과 경과 규정(공고일 전 매매계약분 등)은 담지 않았어요.
 * - 이 표로 중과 여부를 바로 판단하면 안 돼요. 화면에는 "공고 기준, 확인 필요"로만 써야 해요.
 */

export type AreaKind = "housing" | "land";

export type DesignatedAreaNotice = {
  /** 공고일(관보 발행일) */
  date: string;
  /** 공고 번호 */
  no: string;
  action: "designate" | "release";
  /** 주택(부속토지 포함) 지정지역. "시도: 시군구, 시군구; 시도: …" */
  housing?: string;
  /** 주택 외의 부동산 지정지역 */
  land?: string;
  note?: string;
};

const J = "재정경제부공고 제";
const K = "기획재정부공고 제";

export const DESIGNATED_AREA_NOTICES: DesignatedAreaNotice[] = [
  { date: "2003-02-27", no: `${J}2003-9호`, action: "designate", housing: "대전: 서구, 유성구; 충남: 천안시" },
  { date: "2003-04-30", no: `${J}2003-29호`, action: "designate", housing: "서울: 강남구; 경기: 광명시" },
  {
    date: "2003-05-29",
    no: `${J}2003-41호`,
    action: "designate",
    housing: "서울: 송파구, 강동구, 마포구; 경기: 과천시, 안양시, 수원시, 화성시, 안산시",
    land: "충남: 천안시",
  },
  {
    date: "2003-06-14",
    no: `${J}2003-51호`,
    action: "designate",
    housing:
      "서울: 서초구, 광진구, 용산구, 영등포구; 인천: 서구, 남동구; 경기: 성남시 수정구, 성남시 중원구, 부천시, 군포시, 구리시, 김포시, 파주시; 충북: 청주시; 경남: 창원시",
  },
  {
    date: "2003-07-19",
    no: `${J}2003-63호`,
    action: "designate",
    housing:
      "서울: 은평구, 금천구, 양천구, 중랑구, 동작구; 인천: 부평구; 경기: 용인시, 고양시 일산구; 강원: 춘천시; 부산: 북구, 해운대구",
  },
  {
    date: "2003-08-18",
    no: `${J}2003-69호`,
    action: "designate",
    housing: "경기: 오산시; 충남: 아산시",
    land: "대전: 서구, 유성구; 경기: 김포시",
  },
  {
    date: "2003-10-20",
    no: `${J}2003-99호`,
    action: "designate",
    housing:
      "대구: 서구, 수성구, 중구; 대전: 대덕구, 동구; 경기: 성남시 분당구, 고양시 덕양구, 평택시, 하남시, 안성시; 충남: 공주시; 경남: 양산시",
  },
  {
    date: "2004-02-26",
    no: `${J}2004-33호`,
    action: "designate",
    housing: "충북: 청원군",
    land: "서울: 강남구, 강동구, 강서구, 구로구, 서초구, 송파구, 양천구, 용산구; 경기: 성남시 수정구, 성남시 중원구, 성남시 분당구, 고양시 덕양구, 평택시, 하남시, 남양주시, 화성시; 충북: 청원군; 충남: 아산시, 공주시, 계룡시, 연기군",
  },
  { date: "2004-03-19", no: `${J}2004-40호`, action: "designate", housing: "서울: 서대문구" },
  {
    date: "2004-05-29",
    no: `${J}2004-70호`,
    action: "designate",
    housing: "경기: 의왕시",
    land: "경기: 오산시, 광명시, 광주시, 의왕시, 여주군, 이천시",
  },
  { date: "2004-06-21", no: `${J}2004-75호`, action: "designate", housing: "대전: 중구" },
  {
    date: "2004-08-25",
    no: `${J}2004-98호`,
    action: "designate",
    land: "경기: 고양시 일산구, 파주시; 충남: 서산시, 논산시, 당진군, 예산군, 홍성군, 청양군, 태안군",
  },
  {
    date: "2004-08-25",
    no: `${J}2004-98호`,
    action: "release",
    housing: "부산: 북구, 해운대구; 대구: 서구, 중구, 수성구; 강원: 춘천시; 경남: 양산시",
  },
  {
    date: "2004-12-29",
    no: `${J}2004-148호`,
    action: "release",
    housing:
      "서울: 중랑구, 서대문구; 인천: 남동구, 부평구; 경기: 군포시, 의왕시, 고양시 덕양구, 하남시; 대전: 서구, 유성구, 대덕구",
  },
  {
    date: "2005-01-31",
    no: `${J}2005-23호`,
    action: "release",
    housing: "서울: 광진구; 인천: 서구; 대전: 동구, 중구; 경기: 광명시, 부천시, 성남시 중원구; 충북: 청주시",
  },
  { date: "2005-03-29", no: `${J}2005-42호`, action: "designate", land: "강원: 원주시" },
  { date: "2005-04-29", no: `${J}2005-56호`, action: "designate", housing: "경기: 광명시" },
  {
    date: "2005-05-30",
    no: `${J}2005-77호`,
    action: "designate",
    housing: "경기: 의왕시; 대전: 중구, 서구, 유성구, 대덕구",
  },
  {
    date: "2005-06-30",
    no: `${J}2005-98호`,
    action: "designate",
    housing: "서울: 성동구; 부산: 수영구; 대구: 동구, 북구, 수성구, 달서구; 광주: 광산구; 경북: 포항시 북구",
    land: "서울: 마포구, 동작구, 성동구, 동대문구, 중구, 은평구, 관악구, 중랑구; 부산: 강서구; 인천: 중구, 서구, 계양구, 부평구, 연수구, 강화군, 옹진군; 대전: 대덕구; 경기: 안성시, 양주시; 충북: 충주시, 진천군; 충남: 금산군",
  },
  {
    date: "2005-07-20",
    no: `${J}2005-108호`,
    action: "designate",
    housing: "울산: 남구; 경기: 군포시; 충북: 청주시 흥덕구; 경북: 구미시",
    land: "서울: 광진구, 금천구; 대전: 동구; 경기: 수원시 영통구, 안양시 동안구, 과천시, 용인시; 충북: 음성군; 전북: 무주군",
  },
  {
    date: "2005-08-19",
    no: `${J}2005-129호`,
    action: "designate",
    housing: "서울: 구로구; 대구: 중구; 경기: 이천시, 광주시",
    land: "서울: 강북구; 부산: 기장군; 충남: 보령시; 전남: 무안군; 제주: 남제주군",
  },
  {
    date: "2005-09-15",
    no: `${J}2005-144호`,
    action: "designate",
    housing: "서울: 종로구; 대구: 달성군; 경기: 부천시 소사구",
    land: "경기: 부천시 소사구",
  },
  { date: "2005-12-23", no: `${J}2005-190호`, action: "designate", land: "서울: 성북구, 서대문구; 경남: 진주시" },
  {
    date: "2006-01-20",
    no: `${J}2006-28호`,
    action: "designate",
    housing: "경남: 진주시; 충남: 연기군",
    land: "서울: 종로구, 노원구, 영등포구; 경기: 수원시 권선구; 전북: 완주군; 전남: 나주시",
  },
  {
    date: "2006-02-21",
    no: `${J}2006-41호`,
    action: "designate",
    housing: "울산: 중구",
    land: "대구: 동구; 충북: 청주시 흥덕구; 경북: 김천시",
  },
  { date: "2006-03-22", no: `${J}2006-54호`, action: "designate", housing: "경기: 성남시 중원구" },
  {
    date: "2006-04-25",
    no: `${J}2006-70호`,
    action: "designate",
    housing: "서울: 중구, 강서구; 강원: 원주시; 충북: 청주시 상당구",
  },
  { date: "2006-05-26", no: `${J}2006-80호`, action: "designate", housing: "인천: 서구; 경기: 하남시" },
  {
    date: "2006-06-23",
    no: `${J}2006-91호`,
    action: "designate",
    housing: "서울: 광진구; 경기: 고양시 덕양구, 부천시 원미구",
  },
  { date: "2006-07-26", no: `${J}2006-103호`, action: "designate", land: "서울: 도봉구" },
  { date: "2006-09-29", no: `${J}2006-133호`, action: "designate", land: "경남: 거제시" },
  {
    date: "2006-09-29",
    no: `${J}2006-134호`,
    action: "release",
    housing: "부산: 수영구; 대구: 중구, 수성구, 달성군",
  },
  {
    date: "2006-10-27",
    no: `${J}2006-148호`,
    action: "designate",
    housing: "서울: 강북구, 성북구, 관악구; 경기: 부천시 오정구, 남양주시",
  },
  {
    date: "2006-11-24",
    no: `${J}2006-158호`,
    action: "designate",
    housing:
      "서울: 노원구, 도봉구, 동대문구, 서대문구, 중랑구; 인천: 연수구, 부평구; 울산: 동구, 북구; 경기: 시흥시",
  },
  {
    date: "2006-12-27",
    no: `${J}2006-172호`,
    action: "designate",
    housing: "인천: 남구, 계양구; 경기: 양주시",
    land: "인천: 동구, 남구, 남동구",
  },
  { date: "2007-01-26", no: `${J}2007-19호`, action: "designate", housing: "경기: 의정부시", land: "경기: 구리시" },
  { date: "2007-06-29", no: `${J}2007-118호`, action: "designate", housing: "인천: 남동구" },
  { date: "2007-09-28", no: `${J}2007-182호`, action: "designate", land: "경기: 안산시 단원구" },
  {
    date: "2007-09-28",
    no: `${J}2007-183호`,
    action: "release",
    housing:
      "대전: 중구, 서구, 대덕구; 대구: 동구, 북구, 달서구; 광주: 광산구; 충북: 청주시 상당구, 청주시 흥덕구, 청원군; 경북: 구미시, 포항시 북구",
    note: "당초 '충청북도 충주시'를 제2007-190호(2007.10.10.)로 '충청북도 청원군'으로 정정",
  },
  {
    date: "2007-12-03",
    no: `${J}2007-234호`,
    action: "release",
    housing: "대전: 유성구; 충남: 공주시, 연기군; 강원: 원주시; 경남: 창원시, 진주시",
    land: "대전: 서구, 대덕구; 충북: 청주시 흥덕구, 충주시; 충남: 논산시, 보령시, 금산군; 강원: 원주시; 전북: 완주군; 제주: 남제주군",
  },
  { date: "2007-12-03", no: `${J}2007-235호`, action: "designate", housing: "인천: 중구; 경기: 동두천시" },
  { date: "2008-01-30", no: `${J}2008-25호`, action: "designate", housing: "인천: 동구" },
  {
    date: "2008-01-30",
    no: `${J}2008-26호`,
    action: "release",
    housing: "충남: 천안시, 아산시; 울산: 중구, 남구, 북구, 동구",
    land: "충남: 태안군; 경남: 진주시",
  },
  {
    date: "2008-11-07",
    no: `${K}2008-104호`,
    action: "release",
    housing:
      "서울: 강동구, 마포구, 영등포구, 용산구, 은평구, 금천구, 양천구, 동작구, 성동구, 구로구, 종로구, 중구, 강서구, 광진구, 강북구, 성북구, 관악구, 노원구, 도봉구, 동대문구, 서대문구, 중랑구; 인천: 서구, 연수구, 부평구, 남구, 계양구, 중구, 동구, 남동구; 경기: 수원시 장안구, 수원시 권선구, 수원시 팔달구, 수원시 영통구, 안양시 동안구, 안양시 만안구, 과천시, 안산시 상록구, 안산시 단원구, 화성시, 성남시 수정구, 성남시 분당구, 성남시 중원구, 구리시, 김포시, 파주시, 고양시 일산동구, 고양시 일산서구, 고양시 덕양구, 용인시 처인구, 용인시 기흥구, 용인시 수지구, 오산시, 평택시, 안성시, 광명시, 의왕시, 군포시, 이천시, 광주시, 부천시 소사구, 부천시 원미구, 부천시 오정구, 하남시, 남양주시, 시흥시, 양주시, 의정부시, 동두천시",
    land: "서울: 강남구, 서초구, 송파구, 강동구, 마포구, 영등포구, 용산구, 은평구, 금천구, 양천구, 동작구, 성동구, 구로구, 종로구, 중구, 강서구, 광진구, 강북구, 성북구, 관악구, 노원구, 도봉구, 동대문구, 서대문구, 중랑구; 인천: 서구, 연수구, 부평구, 남구, 계양구, 남동구, 중구, 동구, 강화군, 옹진군; 경기: 수원시 영통구, 수원시 권선구, 안양시 동안구, 과천시, 안산시 단원구, 화성시, 성남시 수정구, 성남시 분당구, 성남시 중원구, 구리시, 김포시, 파주시, 고양시 일산동구, 고양시 일산서구, 고양시 덕양구, 용인시 처인구, 용인시 기흥구, 용인시 수지구, 오산시, 안성시, 광명시, 의왕시, 이천시, 광주시, 부천시 소사구, 하남시, 남양주시, 양주시, 여주군, 평택시; 대전: 유성구, 동구; 대구: 동구; 부산: 강서구, 기장군; 충북: 청원군, 진천군, 음성군; 충남: 천안시, 공주시, 아산시, 계룡시, 연기군, 서산시, 당진군, 청양군, 예산군, 홍성군; 전북: 무주군; 전남: 무안군, 나주시; 경북: 김천시; 경남: 거제시",
  },
  { date: "2012-05-15", no: `${K}2012-91호`, action: "release", housing: "서울: 강남구, 서초구, 송파구" },
  {
    date: "2017-08-03",
    no: `${K}2017-114호`,
    action: "designate",
    housing:
      "서울: 용산구, 성동구, 노원구, 마포구, 양천구, 강서구, 영등포구, 서초구, 강남구, 송파구, 강동구; 세종: 행정중심복합도시 건설 예정지역",
  },
  { date: "2018-08-28", no: `${K}2018-151호`, action: "designate", housing: "서울: 종로구, 중구, 동대문구, 동작구" },
  {
    date: "2022-09-26",
    no: `${K}2022-189호`,
    action: "release",
    housing: "세종: 행정중심복합도시 건설 예정지역",
    note: "건설교통부고시 제2006-418호 예정지역(특별법 제15조 제1호로 해제된 지역 포함)",
  },
  {
    date: "2023-01-05",
    no: `${K}2023-1호`,
    action: "release",
    housing: "서울: 성동구, 노원구, 마포구, 양천구, 강서구, 영등포구, 강동구, 종로구, 중구, 동대문구, 동작구",
  },
];

/** "시도: a, b; 시도: c" → ["시도 a", "시도 b", "시도 c"] */
export function parseAreas(s: string | undefined): string[] {
  if (!s) return [];
  return s.split(";").flatMap((part) => {
    const [sido, list] = part.split(":");
    return list.split(",").map((x) => `${sido.trim()} ${x.trim()}`);
  });
}

/** 지정 뒤 이름이 바뀐 곳: 해제 공고의 이름 → 지정 공고의 이름 */
const RENAMED: Record<string, string> = {
  // 지정 공고(2003·2004년)는 "고양시 일산구", 해제 공고(2008년)는 "일산동구·일산서구"로 적혀 있음
  "경기 고양시 일산동구": "경기 고양시 일산구",
  "경기 고양시 일산서구": "경기 고양시 일산구",
};

/** 시 전체와 그 시의 구는 같은 곳으로 봄 */
function covers(a: string, b: string): boolean {
  return a === b || a.startsWith(b + " ") || b.startsWith(a + " ") || RENAMED[b] === a;
}

const pendingWhole = new Set<string>();

export type ReplayIssue = { date: string; no: string; kind: AreaKind; area: string; issue: string };

/**
 * 공고를 날짜순으로 따라가 onDate 당일까지의 지정 상태를 계산해요(공고일 당일 포함).
 * issues: 지정된 적 없는 곳의 해제 등 자료가 맞지 않는 곳.
 */
export function replayDesignatedAreas(onDate: string): {
  housing: string[];
  land: string[];
  issues: ReplayIssue[];
} {
  const state: Record<AreaKind, string[]> = { housing: [], land: [] };
  const issues: ReplayIssue[] = [];
  for (const n of DESIGNATED_AREA_NOTICES) {
    if (n.date > onDate) break;
    for (const kind of ["housing", "land"] as const) {
      for (const area of parseAreas(n[kind])) {
        if (n.action === "designate") {
          if (!state[kind].includes(area)) state[kind].push(area);
        } else {
          const hit = state[kind].filter((x) => covers(x, area));
          if (hit.length === 0) {
            issues.push({ date: n.date, no: n.no, kind, area, issue: "지정 공고를 찾지 못한 곳의 해제" });
          }
          // 시 전체 지정 뒤 구 단위 해제: 시 전체 항목은 같은 공고의 다른 구 해제를 위해 표시만 바꿔 둠
          state[kind] = state[kind].filter((x) => !(x === area || x.startsWith(area + " ")));
          for (const whole of hit.filter((x) => area.startsWith(x + " ") || RENAMED[area] === x)) {
            // 시 전체 지정분은 그 공고가 끝난 뒤 지움(아래 cleanup)
            pendingWhole.add(`${kind}|${whole}`);
          }
        }
      }
    }
    for (const key of pendingWhole) {
      const [kind, whole] = key.split("|") as [AreaKind, string];
      state[kind] = state[kind].filter((x) => x !== whole);
    }
    pendingWhole.clear();
  }
  return { housing: state.housing, land: state.land, issues };
}

/** 그날 지정지역인지(공고 기준). 시군구 이름은 공고에 적힌 당시 이름으로 비교해요. */
export function isDesignatedOn(onDate: string, kind: AreaKind, area: string): boolean {
  return replayDesignatedAreas(onDate)[kind].some((x) => covers(x, area));
}
