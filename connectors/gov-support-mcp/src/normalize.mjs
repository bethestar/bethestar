// 소스별 응답을 하나의 공고 형식으로 맞추기 위한 도우미.

/** 후보 키 중 처음으로 값이 있는 필드를 반환 (API 버전별 필드명 차이 대응). */
export function pick(row, ...keys) {
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
}

/** HTML 태그·엔티티 제거 후 공백 정리, 길이 제한. */
export function cleanText(text, max = 400) {
  const s = String(text ?? "")
    .replace(/<\/?[A-Za-z][^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/gi, (m, e) => {
      const named = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e.toLowerCase()];
      if (named) return named;
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    })
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

/** "20251101", "2025-11-01", "2025.11.01" 등을 "2025-11-01" 로. 아니면 "". */
export function toIsoDate(text) {
  const m = String(text ?? "").match(/(\d{4})[.\-/]?\s?(\d{1,2})[.\-/]?\s?(\d{1,2})/);
  if (!m) return "";
  const [, y, mo, d] = m;
  return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

/** "2025-11-01 ~ 2025-11-30" 형태의 기간 문자열을 시작/종료일로 분리. */
export function splitPeriod(text) {
  const parts = String(text ?? "").split(/~|∼|〜/);
  // "예산 소진시까지" 처럼 날짜 범위가 아니면 둘 다 비워 둔다 (원문은 applyPeriodText 로 유지).
  if (parts.length < 2) return { start: "", end: "" };
  return { start: toIsoDate(parts[0]), end: toIsoDate(parts[1]) };
}

/** 오늘(KST) 날짜 "YYYY-MM-DD". */
export function todayKst(now = new Date()) {
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 마감 상태: open | closed | upcoming | unknown */
export function deadlineStatus({ applyStart, applyEnd }, today = todayKst()) {
  if (applyEnd && applyEnd < today) return "closed";
  if (applyStart && applyStart > today) return "upcoming";
  if (applyEnd) return "open";
  return "unknown";
}

/** 공백으로 나눈 모든 키워드가 haystack 에 포함되는지 (대소문자·공백 무시). */
export function matchesKeyword(haystack, keyword) {
  if (!keyword) return true;
  const hay = String(haystack).toLowerCase().replace(/\s+/g, "");
  return String(keyword)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((t) => hay.includes(t));
}

const REGION_SHORT = {
  서울특별시: "서울", 서울시: "서울", 부산광역시: "부산", 부산시: "부산", 대구광역시: "대구",
  인천광역시: "인천", 광주광역시: "광주", 대전광역시: "대전", 울산광역시: "울산",
  세종특별자치시: "세종", 세종시: "세종", 경기도: "경기", 강원특별자치도: "강원", 강원도: "강원",
  충청북도: "충북", 충청남도: "충남", 전북특별자치도: "전북", 전라북도: "전북", 전라남도: "전남",
  경상북도: "경북", 경상남도: "경남", 제주특별자치도: "제주", 제주도: "제주",
};

export function shortRegion(region) {
  const r = String(region ?? "").trim();
  return REGION_SHORT[r] ?? r;
}

/** 지역 필터: 공고 지역에 요청 지역 또는 "전국" 이 포함되면 통과. 지역 정보가 없으면 통과. */
export function matchesRegion(itemRegion, wanted) {
  if (!wanted) return true;
  const hay = String(itemRegion ?? "");
  if (!hay) return true;
  const w = shortRegion(wanted);
  return hay.includes(w) || hay.includes(wanted) || hay.includes("전국");
}

/** 정수로 변환해 [lo, hi] 범위로 자른다. */
export function clamp(n, lo, hi) {
  const x = Number.isFinite(Number(n)) ? Math.trunc(Number(n)) : lo;
  return Math.min(hi, Math.max(lo, x));
}

/**
 * 분야 칩(사장님 상담용, 2026-12-20). 출처마다 분야 이름이 달라 칩 하나로 묶는다.
 * 기업마당 지원분야(금융·기술·인력·수출·내수·창업·경영·기타), K-Startup 지원사업 분류,
 * 판판대로(판로·마케팅 지원), 보조금24 서비스분야를 실자료에서 본 값 기준으로 나눈다. 어디에도 안 맞으면 칩 없음(전체에서만 보임).
 */
export const FIELDS = {
  fund: "정책자금",
  hr: "고용·인력",
  startup: "창업",
  market: "경영·판로",
  export: "수출",
  tech: "기술·R&D",
};

export function fieldsFor(source, category) {
  const c = String(category ?? "");
  const out = new Set();
  if (source === "bizinfo") {
    if (c.includes("금융")) out.add("fund");
    if (c.includes("인력")) out.add("hr");
    if (c.includes("창업")) out.add("startup");
    if (c.includes("경영") || c.includes("내수")) out.add("market");
    if (c.includes("수출")) out.add("export");
    if (c.includes("기술")) out.add("tech");
  } else if (source === "kstartup") {
    if (/융자|보증/.test(c)) out.add("fund");
    if (c.includes("인력")) out.add("hr");
    if (/글로벌|해외/.test(c)) out.add("export");
    if (/판로/.test(c)) out.add("market");
    if (/R&D|기술개발/.test(c)) out.add("tech");
    // K-Startup 은 창업지원 공고라서 위 분야가 아니면 창업으로 본다(사업화·시설ㆍ공간ㆍ보육·멘토링·창업교육·행사ㆍ네트워크).
    if (out.size === 0) out.add("startup");
  } else if (source === "panpan") {
    out.add("market");
  } else if (source === "gov24") {
    if (c.includes("고용")) out.add("hr");
    if (c.includes("창업")) out.add("startup");
  }
  return [...out];
}

/**
 * 사장님이 신청할 일이 없는 공고(기관·위원 모집, 입주 모집, 시험용 글)인지 제목으로 가린다.
 * "전문기관"은 소상공인 대상 공고 제목에도 쓰여(판판대로 소담스퀘어) 넣지 않는다. 구절로만 맞춘다.
 */
const INSTITUTION_RE = [
  /(주관|수행|운영|멘토|위탁|수탁|전담|협약|협력|지원)\s*기관\s*(\([^)]*\)\s*)?(신규\s*)?(모집|선정|공모)/,
  /창업보육센터\s*신규\s*사업자/,
  /(평가|심사|자문)\s*위원\s*(모집|위촉|공모|풀)/,
  /입주\s*(기업|업체|기관|자|사|생)?\s*(\([^)]*\)\s*)?(신규|추가|상시|수시)?\s*(모집|선정|공모)/,
  /^테스트\s*\d*$/,
];

export function isInstitutionRecruit(title) {
  const t = String(title ?? "").trim();
  return INSTITUTION_RE.some((re) => re.test(t));
}

/**
 * 출처 공통 조건: 분야 칩(opts.field)과 기관 모집 숨기기(opts.includeInstitutional 이 아니면 숨김).
 * @returns {{ kept: object[], hidden: number }} hidden = 기관 모집이라 뺀 건수(분야 조건을 통과한 것 중)
 */
export function applyCommonFilters(items, opts = {}) {
  const inField = opts.field && FIELDS[opts.field] ? items.filter((i) => (i.fields ?? []).includes(opts.field)) : items;
  if (opts.includeInstitutional) return { kept: inField, hidden: 0 };
  const kept = inField.filter((i) => !isInstitutionRecruit(i.title));
  return { kept, hidden: inField.length - kept.length };
}
