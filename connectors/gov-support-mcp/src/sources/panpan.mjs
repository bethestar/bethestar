// 한국중소벤처기업유통원 판판대로 지원사업 정보 — 공공데이터포털 데이터셋 15163956.
// https://www.data.go.kr/data/15163956/openapi.do (활용신청 자동승인, data.go.kr 일반 인증키 사용)
//
// 요청 변수·응답 필드는 위 페이지의 활용명세(Swagger, 2026-12-20 확인)를 따른다.
//   GET https://apis.data.go.kr/B555280/sprtBizInfos1/getSprtBizInfos1
//   필수: serviceKey, pageNo, numOfRows, sprtBizYr(지원사업년도)
//   응답: resultCode, resultMsg, numOfRows, pageNo, totalCount, item{ sprtBizUrl, sprtBizCd, sprtBizCg1Nm~sprtBizCgDtlNm,
//         sprtBizYr, sprtBizNm, sprtBizPurpose, sprtBizTyNm, sprtBizTrgtNm, sprtBizCtpvNm, operInstNm, progrsSttusNm,
//         rcritBgngYmd, rcritEndYmd }
// 검색어·지역 변수가 없어서 그 해 공고를 전부 받아 두고 그 안에서 거른다(호출 한도: 개발계정 하루 100회).
// ⚠️ 응답 감싸기 형태(평평한 item 인지 response.body.items.item 인지)와 JSON/XML 여부는 실호출로 확인하지 못해 둘 다 받는다.

import { buildUrl, encodeServiceKey, getText, MissingKeyError, SourceError, AuthError, xmlErrorMessage } from "../http.mjs";
import { applyCommonFilters, clamp, cleanText, deadlineStatus, fieldsFor, matchesKeyword, matchesRegion, pick, todayKst, toIsoDate } from "../normalize.mjs";
import { looksLikeXml, parseXmlRecords } from "../xml.mjs";

export const SOURCE = "panpan";
const BASE = "https://apis.data.go.kr/B555280/sprtBizInfos1";

export function normalizePanpan(row) {
  const id = pick(row, "sprtBizCd");
  const title = cleanText(pick(row, "sprtBizNm"), 200);
  // 세부분류는 사업명과 거의 같은 경우가 많아(미리보기 실자료) 사업명과 겹치면 뺀다.
  const squash = (v) => v.replace(/[\s「」『』'"()]/g, "");
  const sameAsTitle = (v) => squash(v).length >= 6 && (squash(title).includes(squash(v)) || squash(v).includes(squash(title)));
  const category = [pick(row, "sprtBizCg1Nm"), pick(row, "sprtBizCg2Nm"), pick(row, "sprtBizCg3Nm"), pick(row, "sprtBizCgDtlNm")]
    .filter(Boolean)
    .filter((v, i, a) => a.indexOf(v) === i)
    .filter((v, i) => i < 2 || !sameAsTitle(v))
    .join(" > ");
  const item = {
    source: SOURCE,
    sourceName: "판판대로",
    id,
    title,
    summary: cleanText(pick(row, "sprtBizPurpose"), 300),
    category,
    supportType: pick(row, "sprtBizTyNm"),
    organization: pick(row, "operInstNm"),
    executor: "",
    target: cleanText(pick(row, "sprtBizTrgtNm"), 300),
    region: pick(row, "sprtBizCtpvNm"),
    progress: pick(row, "progrsSttusNm"),
    applyPeriodText: "",
    applyStart: toIsoDate(pick(row, "rcritBgngYmd")),
    applyEnd: toIsoDate(pick(row, "rcritEndYmd")),
    url: safeUrl(pick(row, "sprtBizUrl")),
  };
  item.applyPeriodText = [item.applyStart, item.applyEnd].filter(Boolean).join(" ~ ");
  item.status = /마감|종료|완료/.test(item.progress) ? "closed" : deadlineStatus(item);
  item.fields = fieldsFor(SOURCE, item.category);
  return item;
}

/** http(s) 주소만 링크로 쓴다(그 밖의 값은 버린다). */
function safeUrl(u) {
  return /^https?:\/\//i.test(u) ? u : "";
}

function getKey(env) {
  const key = (env.PANPAN_API_KEY || env.DATA_GO_KR_API_KEY)?.trim();
  if (!key) throw new MissingKeyError(SOURCE, "DATA_GO_KR_API_KEY", "공공데이터포털에서 데이터셋 15163956 활용신청(자동승인)");
  return key;
}

/** JSON(평평한 item / response.body.items.item) 또는 XML 본문에서 공고 줄과 totalCount 를 꺼낸다. */
export function parsePanpanBody(body) {
  const text = String(body ?? "");
  if (looksLikeXml(text)) {
    const code = text.match(/<resultCode>\s*([^<]*)</)?.[1]?.trim();
    if (code && code !== "00" && code !== "0") {
      const msg = xmlErrorMessage(text);
      const Err = ["30", "31", "32", "33"].includes(code) ? AuthError : SourceError;
      throw new Err(SOURCE, `API 오류 ${code}${msg ? `: ${msg}` : ""}`);
    }
    if (!code && /returnAuthMsg|SERVICE_KEY/i.test(text)) throw new AuthError(SOURCE, `인증 오류: ${xmlErrorMessage(text)}`);
    const total = Number(text.match(/<totalCount>\s*(\d+)/)?.[1]);
    return { rows: parseXmlRecords(text, "item"), total: Number.isFinite(total) ? total : undefined };
  }
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    throw new SourceError(SOURCE, "JSON·XML 이 아닌 응답 — 키 미등록·활용신청 미승인일 수 있습니다.");
  }
  const header = j?.response?.header ?? j?.header ?? j;
  const bodyObj = j?.response?.body ?? j?.body ?? j;
  const code = String(header?.resultCode ?? "");
  if (code && code !== "00" && code !== "0") {
    throw new SourceError(SOURCE, `API 오류 ${code}: ${header?.resultMsg ?? ""}`);
  }
  let rows = bodyObj?.items?.item ?? bodyObj?.items ?? bodyObj?.item ?? bodyObj?.data;
  if (rows && !Array.isArray(rows) && typeof rows === "object") rows = [rows];
  if (rows === undefined || rows === null || rows === "") rows = [];
  if (!Array.isArray(rows)) {
    throw new SourceError(SOURCE, `예상과 다른 응답 형식 (응답 키: ${Object.keys(bodyObj ?? {}).slice(0, 8).join(", ")})`);
  }
  const total = Number(bodyObj?.totalCount);
  return { rows, total: Number.isFinite(total) ? total : undefined };
}

/**
 * 그 해(기본: 올해, KST) 판판대로 지원사업을 전부 받는다. 한 번에 numOfRows 건씩, 최대 maxPages 쪽.
 * @returns {{ items: object[], total: number|undefined, fetched: number }}
 */
export async function fetchPanpanItems(opts = {}, env = process.env, fetchImpl) {
  const key = getKey(env);
  const year = String(opts.year ?? todayKst().slice(0, 4));
  const numOfRows = clamp(opts.numOfRows ?? 1000, 1, 1000);
  const maxPages = clamp(opts.maxPages ?? 5, 1, 10);
  const rows = [];
  let total;
  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    const url = buildUrl(`${BASE}/getSprtBizInfos1`, { pageNo, numOfRows, sprtBizYr: year }, { serviceKey: encodeServiceKey(key) });
    const body = await getText(SOURCE, url, { secret: key, fetchImpl, timeoutMs: opts.timeoutMs ?? 30000 });
    const page = parsePanpanBody(body);
    rows.push(...page.rows);
    if (page.total !== undefined) total = page.total;
    if (page.rows.length < numOfRows || (total !== undefined && rows.length >= total)) break;
  }
  const items = rows.map(normalizePanpan).filter((i) => i.title);
  return { items, total, fetched: items.length };
}

/** 받아 둔 목록에서 검색어·지역·대상·모집 중으로 거른다. */
export function filterPanpan(all, opts = {}) {
  const openOnly = opts.openOnly ?? true;
  return all.filter(
    (i) =>
      matchesKeyword(`${i.title} ${i.summary} ${i.target} ${i.category} ${i.organization}`, opts.keyword) &&
      matchesRegion(i.region, opts.region) &&
      (!opts.target || i.target.includes(opts.target)) &&
      (!openOnly || i.status !== "closed"),
  );
}

/**
 * @param {object} opts
 * @param {object[]} [opts.items]  미리 받아 둔 목록(캐시). 없으면 새로 받는다.
 * @param {string} [opts.keyword] @param {string} [opts.region] @param {string} [opts.target]
 * @param {boolean} [opts.openOnly] 마감 빼기 (기본 true)
 * @param {number} [opts.limit]
 */
export async function searchPanpan(opts = {}, env = process.env, fetchImpl) {
  const limit = clamp(opts.limit ?? 20, 1, 100);
  let all = opts.items;
  let total;
  if (!Array.isArray(all)) {
    const r = await fetchPanpanItems(opts, env, fetchImpl);
    all = r.items;
    total = r.total;
  }
  const { kept: filtered, hidden } = applyCommonFilters(filterPanpan(all, opts), opts);
  // 마감 임박순, 마감일 없는 것은 뒤로
  filtered.sort((a, b) => (a.applyEnd || "9999").localeCompare(b.applyEnd || "9999"));
  return { source: SOURCE, total: total ?? all.length, fetched: all.length, matched: filtered.length, hidden, items: filtered.slice(0, limit) };
}
