// 사업장 조건(지역·업력·대표자 나이)으로 공고를 "맞음 / 공고문 확인 필요 / 안 맞음"으로 나눈다.
// 출처가 준 필드만 본다. 필드가 없거나 읽을 수 없는 값이면 "확인 필요"로 두고 빼지 않는다(받을 수 있는 공고를 놓치지 않게).
//
// 필드 근거(2026-12-21 확인):
// - 기업마당: hashtags 의 지역 태그(서울…제주, 전남광주). 업력·나이 필드 없음. (bizinfo.go.kr/apiDetail.do?id=bizinfoApi)
// - K-Startup: supt_regin(지원지역), biz_enyy(창업업력, 예 "예비창업자,1년미만,2년미만,3년미만"),
//   biz_trgt_age(대상연령, 예 "만 20세 이상 ~ 만 39세 이하"). 2026-11 실호출 형태(test/live-shapes.test.mjs).
// - 판판대로: sprtBizCtpvNm(지역). 업력·나이 필드 없음. (data.go.kr 15163956 활용명세)
// - 보조금24: 지자체 소관기관명으로 그 지역 혜택만 받아 온다(지역 맞음). 사용자구분(개인·소상공인·법인/시설/단체)으로 사업자 대상만 남긴다.

import { isInstitutionRecruit, shortRegion } from "./normalize.mjs";

/** 지역 선택값(짧은 이름). 기업마당 태그는 광주·전남이 "전남광주" 하나다. */
export const REGIONS = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];

/** 지역마다 같은 곳으로 보는 이름. 광주·전남은 통합 이름 "전남광주"를 함께 맞음으로 본다(기업마당 지역 태그·소관기관명 실자료). */
const REGION_ALIASES = {
  광주: ["광주", "광주광역시", "전남광주"],
  전남: ["전남", "전라남도", "전남광주"],
};

/** 보조금24 소관기관명 검색어(LIKE). "광주"만 쓰면 경기도 광주시가 섞여 전체 이름으로 찾는다. */
export const GOV24_ORG_QUERIES = {
  서울: ["서울특별시"], 부산: ["부산광역시"], 대구: ["대구광역시"], 인천: ["인천광역시"],
  광주: ["광주광역시", "전남광주"], 대전: ["대전광역시"], 울산: ["울산광역시"], 세종: ["세종특별자치시"],
  경기: ["경기도"], 강원: ["강원"], 충북: ["충청북도"], 충남: ["충청남도"],
  전북: ["전북특별자치도", "전라북도"], 전남: ["전라남도", "전남광주"], 경북: ["경상북도"], 경남: ["경상남도"], 제주: ["제주특별자치도"],
};

/** 사업 단계 선택값. 창업 후 연수 구간 [lo, hi) (년). */
export const STAGES = {
  pre: { label: "예비창업자", lo: -1, hi: 0 },
  y1: { label: "1년 미만", lo: 0, hi: 1 },
  y2: { label: "1~2년", lo: 1, hi: 2 },
  y3: { label: "2~3년", lo: 2, hi: 3 },
  y5: { label: "3~5년", lo: 3, hi: 5 },
  y7: { label: "5~7년", lo: 5, hi: 7 },
  y10: { label: "7~10년", lo: 7, hi: 10 },
  y10p: { label: "10년 이상", lo: 10, hi: Infinity },
};

const REGION_TAG_RE = new RegExp(`^(${[...REGIONS, "전남광주", "전국"].join("|")})$`);

function splitTokens(text) {
  return String(text ?? "")
    .split(/[,，/·|]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** 지역 이름 하나를 짧은 이름으로("서울특별시 강남구"→"서울", "전남광주통합특별시"→"전남광주"). 시·도가 아니면 "". */
export function regionKey(name) {
  const first = String(name ?? "").trim().split(/\s+/)[0] ?? "";
  if (first.startsWith("전남광주")) return "전남광주";
  const s = shortRegion(first);
  return REGION_TAG_RE.test(s) ? s : "";
}

/** 공고의 지역 이름들(시·도로 읽히는 것만). 기업마당은 해시태그 중 지역 태그, 나머지는 지역 필드를 나눈 값. */
export function itemRegions(item) {
  const raw = item.source === "bizinfo" ? item.hashtags ?? item.region : item.region;
  return [...new Set(splitTokens(raw).map(regionKey).filter(Boolean))];
}

/** @returns {"match"|"mismatch"|"unknown"} */
export function checkRegion(item, wanted) {
  if (item.source === "gov24") return "match"; // 그 지역 소관기관명으로 받아 온 혜택만 있다.
  const tokens = itemRegions(item);
  if (tokens.length === 0) return "unknown";
  const ok = REGION_ALIASES[wanted] ?? [wanted];
  if (tokens.some((t) => t === "전국" || ok.includes(t))) return "match";
  return "mismatch";
}

/** "1년미만"·"10년이상"·"예비창업자" 토큰을 읽는다. 못 읽으면 null. */
export function parseAgeToken(tok) {
  const t = tok.replace(/\s+/g, "");
  if (/예비창업/.test(t)) return { pre: true };
  let m = t.match(/^(\d+)년미만$/);
  if (m) return { under: Number(m[1]) };
  m = t.match(/^(\d+)년이상$/);
  if (m) return { atLeast: Number(m[1]) };
  return null;
}

/**
 * 창업업력(K-Startup biz_enyy)과 사업 단계 비교.
 * 값은 K-Startup 검색 화면의 업력 칸(예비창업자·1년미만·2년미만·3년미만·5년미만·7년미만·10년미만)을 고른 목록이다.
 * 실자료에 "7년미만" 하나만, "2년미만,3년미만,…" 처럼 앞 칸이 빠진 목록이 있어(2026-12-21 미리보기 116건),
 * "7년 미만 전체"인지 "5~7년 칸만"인지 정해지지 않는다. 그래서 자기 칸이 있으면 맞음,
 * 자기 칸은 없지만 더 긴 칸이 있으면(두 뜻이 갈림) 확인 필요, 어느 뜻으로도 안 되면 안 맞음으로 본다.
 */
export function checkStage(item, stageKey) {
  const stage = STAGES[stageKey];
  if (!stage || item.source !== "kstartup") return "unknown";
  const tokens = splitTokens(item.businessAge);
  if (tokens.length === 0) return "unknown";
  const parsed = tokens.map(parseAgeToken);
  const known = parsed.filter(Boolean);
  if (stageKey === "pre") {
    if (known.some((p) => p.pre)) return "match";
    return known.length === parsed.length ? "mismatch" : "unknown";
  }
  const ownCell = known.some((p) => (p.under !== undefined && p.under === stage.hi) || (p.atLeast !== undefined && stage.lo >= p.atLeast));
  if (ownCell) return "match";
  const longer = known.some((p) => p.under !== undefined && p.under > stage.hi);
  if (longer) return "unknown";
  return known.length === parsed.length ? "mismatch" : "unknown";
}

/** "만 20세 이상 ~ 만 39세 이하" 같은 구간 하나를 읽는다. 못 읽으면 null. */
export function parseAgeRange(seg) {
  const s = seg.replace(/\s+/g, "");
  if (/^(전체|제한없음|무관|연령무관|누구나)$/.test(s)) return { lo: 0, hi: Infinity, hiInclusive: true };
  const lo = s.match(/(\d+)세이상/);
  const hiM = s.match(/(\d+)세(이하|미만)/);
  if (!lo && !hiM) return null;
  return {
    lo: lo ? Number(lo[1]) : 0,
    hi: hiM ? Number(hiM[1]) : Infinity,
    hiInclusive: hiM ? hiM[2] === "이하" : true,
  };
}

/** 대표자 만 나이와 K-Startup 대상연령(biz_trgt_age) 비교. */
export function checkAge(item, age) {
  if (item.source !== "kstartup") return "unknown";
  const segs = splitTokens(item.targetAge);
  if (segs.length === 0) return "unknown";
  const ranges = segs.map(parseAgeRange);
  const covers = ranges.some((r) => r && age >= r.lo && (r.hiInclusive ? age <= r.hi : age < r.hi));
  if (covers) return "match";
  return ranges.every(Boolean) ? "mismatch" : "unknown";
}

/** 보조금24 사용자구분: 소상공인·법인이 있으면 사업자 대상, "개인"만 있으면 안 맞음, 비었으면 확인 필요. */
export function checkBusinessUser(item) {
  if (item.source !== "gov24") return "match";
  const u = String(item.userType ?? "");
  if (!u.trim()) return "unknown";
  if (/소상공인|법인/.test(u)) return "match";
  return "mismatch";
}

export const CHECK_LABEL = { region: "지역", stage: "업력", age: "나이", user: "사업자 대상" };

/**
 * 공고 하나를 판정한다.
 * @param {object} item 정규화한 공고
 * @param {{ region?: string, stage?: string, age?: number }} profile
 * @returns {{ verdict: "match"|"check"|"out", checks: Record<string, "match"|"mismatch"|"unknown"> }}
 */
export function judge(item, profile) {
  const checks = {};
  if (profile.region) checks.region = checkRegion(item, profile.region);
  if (profile.stage) checks.stage = checkStage(item, profile.stage);
  if (Number.isFinite(profile.age)) checks.age = checkAge(item, profile.age);
  if (item.source === "gov24") checks.user = checkBusinessUser(item);
  const values = Object.values(checks);
  const verdict = values.includes("mismatch") ? "out" : values.every((v) => v === "match") ? "match" : "check";
  return { verdict, checks };
}

/**
 * 여러 출처 공고를 판정해 나눈다. 마감·기관 모집 공고는 먼저 뺀다. 분야(field)가 있으면 그 분야만.
 * @returns {{ match: object[], check: object[], out: number, outBy: Record<string, number> }}
 */
export function classify(items, profile, opts = {}) {
  const match = [];
  const check = [];
  const outBy = {};
  let out = 0;
  for (const item of items) {
    if (item.status === "closed") continue;
    if (item.source !== "kstartup" && isInstitutionRecruit(item.title)) continue;
    if (opts.field && !(item.fields ?? []).includes(opts.field)) continue;
    const r = judge(item, profile);
    const withChecks = { ...item, checks: r.checks };
    if (r.verdict === "match") match.push(withChecks);
    else if (r.verdict === "check") check.push(withChecks);
    else {
      out++;
      // 이유는 공고마다 하나만 센다(지역 → 사업자 대상 → 업력 → 나이 차례). 합이 뺀 건수와 같게.
      const k = ["region", "user", "stage", "age"].find((key) => r.checks[key] === "mismatch");
      if (k) outBy[k] = (outBy[k] ?? 0) + 1;
    }
  }
  const byDeadline = (a, b) => (a.applyEnd || "9999").localeCompare(b.applyEnd || "9999");
  match.sort(byDeadline);
  check.sort(byDeadline);
  return { match, check, out, outBy };
}
