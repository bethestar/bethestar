/**
 * 조정대상지역 지정·해제 연혁 (2017.11.10. ~ 2023.1.4.).
 *
 * 출처: 국토교통부 누리집 행정규칙 게시판(주제어 "조정대상")에 실린 공고문 원문을 2026-12-11에 하나씩 열어 옮겼다.
 * 기간마다 "그 기간에 지정돼 있던 지역 전체"를 적는다(공고문 끝의 「조정대상지역 지정 현황」 표와 대조).
 * 「주택법」 제63조의2 제4항(지정 공고)·제7항(해제 공고), 법률 제14866호 부칙 제2조(예정지 → 시행일에 지정 간주).
 */

export interface AdjRule {
  /** "시도 시군구" 또는 "시도 시 구". 이 이름으로 시작하는 법정동에 적용 */
  area: string;
  /** 이 읍·면·동(리)은 빼고 지정 */
  except?: string[];
  /** 이 읍·면·동(리)만 지정 */
  only?: string[];
  /** 택지개발지구처럼 법정동 경계와 맞지 않아 주소만으로는 판단할 수 없는 경우의 안내 */
  check?: string;
}

export interface AdjPeriod {
  /** 효력 발생일 (YYYY-MM-DD) */
  from: string;
  rules: AdjRule[];
  source: string;
}

const gg = (name: string, extra: Omit<AdjRule, "area"> = {}): AdjRule => ({ area: `경기도 ${name}`, ...extra });
const many = (sido: string, names: string[]): AdjRule[] => names.map((n) => ({ area: `${sido} ${n}` }));

const SEOUL: AdjRule = { area: "서울특별시" };
export const SEJONG: AdjRule = { area: "세종특별자치시", check: "행정중심복합도시 건설 예정지역 안이면 해당 — 확인 필요" };

/** 동탄2택지개발지구: 화성시 반송동·석우동, 동탄면 금곡리·목리·방교리·산척리·송리·신리·영천리·오산리·장지리·중리·청계리 일원 */
const DONGTAN_STEMS = ["금곡", "목", "방교", "산척", "송", "신", "영천", "오산", "장지", "중", "청계"];
export const DONGTAN2 = gg("화성시", {
  only: ["반송동", "석우동", ...DONGTAN_STEMS.flatMap((s) => [`${s}리`, `${s}동`])],
  check: "동탄2택지개발지구 안이면 해당 — 확인 필요",
});
/** 광교택지개발지구: 수원시 영통구 이의동·원천동·하동·매탄동, 팔달구 우만동, 장안구 연무동, 용인시 수지구 상현동, 기흥구 영덕동 일원 */
const GWANGGYO_NOTE = "광교택지개발지구 안이면 해당 — 확인 필요";
const GWANGGYO_YEONGTONG = gg("수원시 영통구", { only: ["이의동", "원천동", "하동", "매탄동"], check: GWANGGYO_NOTE });
const GWANGGYO_PALDAL = gg("수원시 팔달구", { only: ["우만동"], check: GWANGGYO_NOTE });
const GWANGGYO_JANGAN = gg("수원시 장안구", { only: ["연무동"], check: GWANGGYO_NOTE });
const GWANGGYO_SUJI = gg("용인시 수지구", { only: ["상현동"], check: GWANGGYO_NOTE });
const GWANGGYO_GIHEUNG = gg("용인시 기흥구", { only: ["영덕동"], check: GWANGGYO_NOTE });

const GOYANG_7 = gg("고양시", {
  check: "삼송택지개발지구, 원흥·지축·향동 공공주택지구, 덕은·킨텍스 1단계·고양관광문화단지 도시개발구역 안이면 해당 — 확인 필요",
});
const NAMYANGJU_2 = gg("남양주시", { only: ["다산동", "별내동"] });
const NAMYANGJU = gg("남양주시", { except: ["화도읍", "수동면", "조안면"] });
const YONGIN_CHEOIN = gg("용인시 처인구", {
  except: ["포곡읍", "모현읍", "백암면", "양지면", "원삼면 가재월리", "원삼면 사암리", "원삼면 미평리", "원삼면 좌항리", "원삼면 맹리", "원삼면 두창리"],
});
const GWANGJU_SI = gg("광주시", { except: ["초월읍", "곤지암읍", "도척면", "퇴촌면", "남종면", "남한산성면"] });
/** 2020.6.19. 지정 때의 안성시 */
const ANSEONG_A = gg("안성시", {
  except: [
    "일죽면", "죽산면 죽산리", "죽산면 용설리", "죽산면 장계리", "죽산면 매산리", "죽산면 장릉리", "죽산면 장원리", "죽산면 두현리",
    "삼죽면 용월리", "삼죽면 덕산리", "삼죽면 율곡리", "삼죽면 내장리", "삼죽면 배태리",
  ],
});
/** 2020.12.18. 일부 해제 뒤의 안성시 */
const ANSEONG_B = gg("안성시", { except: ["일죽면", "죽산면", "삼죽면", "미양면", "대덕면", "양성면", "고삼면", "보개면", "서운면", "금광면"] });
const YANGJU_B = gg("양주시", { except: ["백석읍", "남면", "광적면", "은현면"] });
const GIMPO = gg("김포시", { except: ["통진읍", "대곶면", "월곶면", "하성면"] });
const PAJU = gg("파주시", {
  except: ["문산읍", "파주읍", "법원읍", "조리읍", "월롱면", "탄현면", "광탄면", "파평면", "적성면", "군내면", "장단면", "진동면", "진서면"],
});
const DONGDUCHEON = gg("동두천시", { except: ["광암동", "걸산동", "안흥동", "상봉암동", "하봉암동", "탑동동"] });
const ANSAN_B = gg("안산시", { except: ["대부동동", "대부남동", "대부북동", "선감동", "풍도동"] });
const HWASEONG_B = gg("화성시", { except: ["서신면"] });

const INCHEON_8 = many("인천광역시", ["중구", "동구", "미추홀구", "연수구", "남동구", "부평구", "계양구", "서구"]);
const INCHEON_8B: AdjRule[] = [
  { area: "인천광역시 중구", except: ["을왕동", "남북동", "덕교동", "무의동"] },
  ...many("인천광역시", ["동구", "미추홀구", "연수구", "남동구", "부평구", "계양구", "서구"]),
];
const DAEJEON = many("대전광역시", ["동구", "중구", "서구", "유성구", "대덕구"]);
const CHEONGJU: AdjRule = {
  area: "충청북도 청주시",
  except: ["낭성면", "미원면", "가덕면", "남일면", "문의면", "남이면", "현도면", "강내면", "옥산면", "내수읍", "북이면"],
};
const BUSAN_5 = many("부산광역시", ["해운대구", "수영구", "동래구", "연제구", "남구"]);
const BUSAN_9 = many("부산광역시", ["서구", "동구", "영도구", "부산진구", "금정구", "북구", "강서구", "사상구", "사하구"]);
const DAEGU_SUSEONG: AdjRule = { area: "대구광역시 수성구" };
const DAEGU_7: AdjRule[] = [
  ...many("대구광역시", ["중구", "동구", "서구", "남구", "북구", "달서구"]),
  { area: "대구광역시 달성군", except: ["가창면", "구지면", "하빈면", "논공읍", "옥포읍", "유가읍", "현풍읍"] },
];
const GWANGJU_METRO = many("광주광역시", ["동구", "서구", "남구", "북구", "광산구"]);
const ULSAN = many("울산광역시", ["중구", "남구"]);
const CHUNGNAM: AdjRule[] = [
  { area: "충청남도 천안시 동남구", except: ["목천읍", "풍세면", "광덕면", "북면", "성남면", "수신면", "병천면", "동면"] },
  { area: "충청남도 천안시 서북구", except: ["성환읍", "성거읍", "직산읍", "입장면"] },
  {
    area: "충청남도 논산시",
    except: ["강경읍", "연무읍", "성동면", "광석면", "노성면", "상월면", "부적면", "연산면", "벌곡면", "양촌면", "가야곡면", "은진면", "채운면"],
  },
  { area: "충청남도 공주시", except: ["유구읍", "이인면", "탄천면", "계룡면", "반포면", "의당면", "정안면", "우성면", "사곡면", "신풍면"] },
];
// 전라북도는 2024.1.18. 전북특별자치도로 이름이 바뀌었다. 지금 받는 법정동 이름으로 맞춘다.
const JEONJU: AdjRule[] = ["전라북도", "전북특별자치도"].flatMap((s) => many(s, ["전주시 완산구", "전주시 덕진구"]));
const JEONNAM_3: AdjRule[] = [
  { area: "전라남도 여수시", except: ["돌산읍", "율촌면", "화양면", "남면", "화정면", "삼산면"] },
  { area: "전라남도 순천시", except: ["승주읍", "황전면", "월등면", "주암면", "송광면", "외서면", "낙안면", "별량면", "상사면"] },
  { area: "전라남도 광양시", except: ["봉강면", "옥룡면", "옥곡면", "진상면", "진월면", "다압면"] },
];
const POHANG_NAM: AdjRule = { area: "경상북도 포항시 남구", except: ["구룡포읍", "연일읍", "오천읍", "대송면", "동해면", "장기면", "호미곶면"] };
const GYEONGSAN: AdjRule = { area: "경상북도 경산시", except: ["하양읍", "진량읍", "압량읍", "와촌면", "자인면", "용성면", "남산면", "남천면"] };
const CHANGWON: AdjRule = { area: "경상남도 창원시 성산구" };

/** 2020.6.19. 이후 경기도에서 시 전체(또는 일부 읍·면 제외)로 지정된 곳 가운데, 2022.9.26.까지 그대로 이어진 곳 */
const GG_CORE: AdjRule[] = [
  gg("과천시"), gg("광명시"), gg("성남시"), gg("하남시"), gg("구리시"), gg("안양시"), gg("수원시"), gg("의왕시"), gg("고양시"), NAMYANGJU,
  gg("군포시"), gg("부천시"), gg("시흥시"), gg("용인시 수지구"), gg("용인시 기흥구"), YONGIN_CHEOIN, gg("오산시"), GWANGJU_SI, gg("의정부시"),
];

/** 오래된 것부터 */
export const ADJ_HISTORY: AdjPeriod[] = [
  {
    from: "2017-11-10",
    source:
      "국토교통부공고 제2017-1305호(2017.9.6. 조정대상지역 예정지 지정): 예정지는 주택법 제63조의2 시행일(2017.11.10.)에 지정된 것으로 봄",
    rules: [
      SEOUL, gg("과천시"), gg("광명시"), gg("성남시"), gg("고양시"), gg("남양주시"), gg("하남시"), DONGTAN2,
      ...many("부산광역시", ["해운대구", "연제구", "동래구", "남구", "부산진구", "수영구", "기장군"]),
      SEJONG,
    ],
  },
  {
    from: "2018-08-28",
    source: "국토교통부공고 제2018-1088호(지정)·제2018-1089호(해제), 2018.8.28.",
    rules: [
      SEOUL, gg("과천시"), gg("광명시"), gg("성남시"), gg("고양시"), gg("남양주시"), gg("하남시"), DONGTAN2,
      gg("구리시"), gg("안양시 동안구"), GWANGGYO_YEONGTONG, GWANGGYO_PALDAL, GWANGGYO_JANGAN, GWANGGYO_SUJI, GWANGGYO_GIHEUNG,
      ...many("부산광역시", ["해운대구", "연제구", "동래구", "남구", "부산진구", "수영구"]),
      { area: "부산광역시 기장군", only: ["일광면"] },
      SEJONG,
    ],
  },
  {
    from: "2018-12-31",
    source: "국토교통부공고 제2018-1766호(지정)·제2018-1767호(해제), 2018.12.31.",
    rules: [
      SEOUL, gg("과천시"), gg("광명시"), gg("성남시"), gg("고양시"), gg("남양주시"), gg("하남시"), DONGTAN2,
      gg("구리시"), gg("안양시 동안구"), GWANGGYO_YEONGTONG, GWANGGYO_JANGAN,
      gg("수원시 팔달구"), gg("용인시 수지구"), gg("용인시 기흥구"),
      ...many("부산광역시", ["해운대구", "동래구", "수영구"]),
      SEJONG,
    ],
  },
  {
    from: "2019-11-08",
    source: "국토교통부공고 제2019-1540호(2019.11.8. 해제)",
    rules: [
      SEOUL, gg("과천시"), gg("광명시"), gg("성남시"), GOYANG_7, NAMYANGJU_2, gg("하남시"), DONGTAN2,
      gg("구리시"), gg("안양시 동안구"), GWANGGYO_YEONGTONG, GWANGGYO_JANGAN,
      gg("수원시 팔달구"), gg("용인시 수지구"), gg("용인시 기흥구"),
      SEJONG,
    ],
  },
  {
    from: "2020-02-21",
    source: "국토교통부공고 제2020-197호(2020.2.21. 지정)",
    rules: [
      SEOUL, gg("과천시"), gg("광명시"), gg("성남시"), GOYANG_7, NAMYANGJU_2, gg("하남시"), DONGTAN2,
      gg("구리시"), gg("안양시"), gg("수원시"), gg("용인시 수지구"), gg("용인시 기흥구"), gg("의왕시"),
      SEJONG,
    ],
  },
  {
    from: "2020-06-19",
    source: "국토교통부공고 제2020-828호(2020.6.19. 지정, 제2020-877호로 정정)",
    rules: [SEOUL, ...GG_CORE, gg("화성시"), ANSEONG_A, gg("안산시"), gg("평택시"), gg("양주시"), ...INCHEON_8, ...DAEJEON, CHEONGJU, SEJONG],
  },
  {
    from: "2020-11-20",
    source: "국토교통부공고 제2020-1521호(2020.11.20. 지정)",
    rules: [
      SEOUL, ...GG_CORE, gg("화성시"), ANSEONG_A, gg("안산시"), gg("평택시"), gg("양주시"), GIMPO,
      ...INCHEON_8, ...DAEJEON, CHEONGJU, SEJONG, ...BUSAN_5, DAEGU_SUSEONG,
    ],
  },
  {
    from: "2020-12-18",
    source: "국토교통부공고 제2020-1650호(2020.12.18. 지정 및 해제)",
    rules: [
      SEOUL, ...GG_CORE, gg("화성시"), ANSEONG_B, gg("안산시"), gg("평택시"), YANGJU_B, GIMPO, PAJU,
      ...INCHEON_8B, ...DAEJEON, CHEONGJU, SEJONG, ...BUSAN_5, ...BUSAN_9, DAEGU_SUSEONG, ...DAEGU_7,
      ...GWANGJU_METRO, ...ULSAN, ...CHUNGNAM, ...JEONJU, ...JEONNAM_3, POHANG_NAM, GYEONGSAN, CHANGWON,
    ],
  },
  {
    from: "2021-08-30",
    source: "국토교통부공고 제2021-1309호(2021.8.30. 지정)",
    rules: [
      SEOUL, ...GG_CORE, gg("화성시"), ANSEONG_B, gg("안산시"), gg("평택시"), YANGJU_B, GIMPO, PAJU, DONGDUCHEON,
      ...INCHEON_8B, ...DAEJEON, CHEONGJU, SEJONG, ...BUSAN_5, ...BUSAN_9, DAEGU_SUSEONG, ...DAEGU_7,
      ...GWANGJU_METRO, ...ULSAN, ...CHUNGNAM, ...JEONJU, ...JEONNAM_3, POHANG_NAM, GYEONGSAN, CHANGWON,
    ],
  },
  {
    from: "2022-07-05",
    source: "국토교통부공고 제2022-883호(2022.7.5. 해제)",
    rules: [
      SEOUL, ...GG_CORE, HWASEONG_B, ANSEONG_B, ANSAN_B, gg("평택시"), YANGJU_B, GIMPO, PAJU, DONGDUCHEON,
      ...INCHEON_8B, ...DAEJEON, CHEONGJU, SEJONG, ...BUSAN_5, ...BUSAN_9, DAEGU_SUSEONG,
      ...GWANGJU_METRO, ...ULSAN, ...CHUNGNAM, ...JEONJU, POHANG_NAM, CHANGWON,
    ],
  },
  {
    from: "2022-09-26",
    source: "국토교통부공고 제2022-1207호(2022.9.26. 해제)",
    rules: [SEOUL, ...GG_CORE, HWASEONG_B, ANSAN_B, GIMPO, ...INCHEON_8B, SEJONG],
  },
  {
    from: "2022-11-14",
    source: "국토교통부공고 제2022-1408호(2022.11.14. 해제)",
    rules: [SEOUL, gg("과천시"), gg("성남시 분당구"), gg("성남시 수정구"), gg("하남시"), gg("광명시")],
  },
];

const eup = /(읍|면)$/;
/** 읍·면은 승격으로 이름 끝이 바뀌므로(모현면→모현읍, 일광면→일광읍) 같은 것으로 본다 */
const sameToken = (a: string, b: string) => a === b || (eup.test(a) && eup.test(b) && a.slice(0, -1) === b.slice(0, -1));

/** rest(시군구 뒤의 읍·면·동·리 토큰들) 안에 pattern("죽산면 죽산리" 같은 연속 토큰)이 있는지 */
function hasTokens(rest: string[], pattern: string): boolean {
  const p = pattern.split(" ");
  for (let i = 0; i + p.length <= rest.length; i++) if (p.every((t, j) => sameToken(rest[i + j], t))) return true;
  return false;
}

export type AdjHit = { verdict: "yes" | "check" | "no"; rule?: AdjRule };

/** 한 기간의 규칙으로 법정동 이름을 판단한다. 여러 규칙이 걸리면 해당 > 확인 필요 > 해당 없음 순. */
export function judge(rules: AdjRule[], ldName: string): AdjHit {
  let best: AdjHit = { verdict: "no" };
  for (const r of rules) {
    if (ldName !== r.area && !ldName.startsWith(`${r.area} `)) continue;
    const rest = ldName.slice(r.area.length).trim().split(/\s+/).filter(Boolean);
    if (r.only && !r.only.some((p) => hasTokens(rest, p))) continue;
    if (r.except && r.except.some((p) => hasTokens(rest, p))) continue;
    if (!r.check) return { verdict: "yes", rule: r };
    if (best.verdict === "no") best = { verdict: "check", rule: r };
  }
  return best;
}
