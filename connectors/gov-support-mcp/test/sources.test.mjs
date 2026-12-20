import { test } from "node:test";
import assert from "node:assert/strict";
import { searchBizinfo } from "../src/sources/bizinfo.mjs";
import { searchKstartup } from "../src/sources/kstartup.mjs";
import { searchGov24, getGov24Detail } from "../src/sources/gov24.mjs";
import { searchAll } from "../src/search.mjs";
import { getJson, redact, encodeServiceKey } from "../src/http.mjs";
import { splitPeriod, deadlineStatus, matchesRegion, cleanText } from "../src/normalize.mjs";

const KEY = "abc+def/ghi==";
const ENV = { BIZINFO_API_KEY: "BIZKEY123", DATA_GO_KR_API_KEY: KEY };

/** 호출된 URL 을 기록하고 host 별로 준비된 응답을 돌려주는 가짜 fetch. */
function mockFetch(byHost, calls = []) {
  return async (url) => {
    calls.push(url);
    const host = new URL(url).hostname;
    const r = byHost[host];
    if (!r) throw new Error(`unexpected host ${host}`);
    const { status = 200, body } = typeof r === "function" ? r(url) : r;
    return { status, ok: status >= 200 && status < 300, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) };
  };
}

const bizinfoBody = {
  jsonArray: [
    {
      pblancId: "PBLN_000001",
      pblancNm: "2026년 소상공인 세무·회계 교육 지원",
      pblancUrl: "/web/lay1/bbs/S1T122C128/AS/74/view.do?pblancId=PBLN_000001",
      bsnsSumryCn: "<p>소상공인 대상 세무 교육</p>",
      jrsdInsttNm: "중소벤처기업부",
      excInsttNm: "소상공인시장진흥공단",
      reqstBeginEndDe: "20991101 ~ 20991130",
      pldirSportRealmLclasCodeNm: "경영",
      hashtags: "서울,소상공인,교육",
      trgetNm: "소상공인",
      creatPnttm: "2026-11-01 09:00:00",
    },
    {
      pblancId: "PBLN_000002",
      pblancNm: "마감된 수출 바우처",
      reqstBeginEndDe: "20200101 ~ 20200131",
      pldirSportRealmLclasCodeNm: "수출",
      hashtags: "부산",
    },
  ],
};

const kstartupBody = {
  currentCount: 2,
  totalCount: 2,
  data: [
    {
      pbanc_sn: 170001,
      biz_pbanc_nm: "2027년 예비창업패키지 예비창업자 모집",
      supt_regin: "전국",
      aply_trgt: "예비창업자",
      biz_enyy: "예비창업자",
      pbanc_rcpt_bgng_dt: "20990201",
      pbanc_rcpt_end_dt: "20990301",
      rcrt_prgs_yn: "Y",
      supt_biz_clsfc: "사업화",
      pbanc_ntrp_nm: "창업진흥원",
      detl_pg_url: "https://www.k-startup.go.kr/web/contents/bizpbanc-ongoing.do?schM=view&pbancSn=170001",
    },
    {
      pbanc_sn: 170002,
      biz_pbanc_nm: "부산 창업 공간 입주기업 모집",
      supt_regin: "부산",
      aply_trgt: "일반기업",
      pbanc_rcpt_end_dt: "20990101",
      rcrt_prgs_yn: "Y",
    },
  ],
};

const gov24Body = {
  totalCount: 2,
  data: [
    {
      서비스ID: "000000465790",
      서비스명: "소상공인 고용보험료 지원",
      서비스목적요약: "1인 소상공인 고용보험료 일부 지원",
      소관기관명: "중소벤처기업부",
      사용자구분: "소상공인",
      서비스분야: "고용·창업",
      신청기한: "상시신청",
      상세조회URL: "https://www.gov.kr/portal/rcvfvrSvc/dtlEx/000000465790",
    },
    { 서비스ID: "1", 서비스명: "아동수당", 사용자구분: "개인" },
  ],
};

test("bizinfo: 정규화·키워드·마감 필터·상대 URL 보정", async () => {
  const calls = [];
  const r = await searchBizinfo({ keyword: "세무", openOnly: true }, ENV, mockFetch({ "www.bizinfo.go.kr": { body: bizinfoBody } }, calls));
  assert.equal(r.fetched, 2);
  assert.equal(r.items.length, 1);
  const i = r.items[0];
  assert.equal(i.title, "2026년 소상공인 세무·회계 교육 지원");
  assert.equal(i.summary, "소상공인 대상 세무 교육");
  assert.equal(i.applyStart, "2099-11-01");
  assert.equal(i.applyEnd, "2099-11-30");
  assert.equal(i.status, "upcoming");
  assert.equal(i.applyPeriodText, "2099-11-01 ~ 2099-11-30");
  assert.ok(i.url.startsWith("https://www.bizinfo.go.kr/web/"));
  assert.match(calls[0], /crtfcKey=BIZKEY123/);
  assert.match(calls[0], /dataType=json/);
});

test("bizinfo: 분야 필터, 마감 포함", async () => {
  const r = await searchBizinfo({ category: "수출", openOnly: false }, ENV, mockFetch({ "www.bizinfo.go.kr": { body: bizinfoBody } }));
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].status, "closed");
});

test("bizinfo: 키 없으면 안내 오류", async () => {
  await assert.rejects(() => searchBizinfo({}, {}, mockFetch({})), /BIZINFO_API_KEY/);
});

test("kstartup: 서비스키 인코딩, 지역 클라이언트 필터(전국 포함)", async () => {
  const calls = [];
  const r = await searchKstartup({ region: "서울특별시" }, ENV, mockFetch({ "apis.data.go.kr": { body: kstartupBody } }, calls));
  assert.equal(r.items.length, 1, "부산 공고는 제외, 전국 공고는 포함");
  assert.equal(r.items[0].title, "2027년 예비창업패키지 예비창업자 모집");
  assert.equal(r.items[0].applyEnd, "2099-03-01");
  assert.match(calls[0], new RegExp(`serviceKey=${encodeURIComponent(KEY).replace(/[+]/g, "\\+")}`));
  assert.match(decodeURIComponent(calls[0]), /cond\[rcrt_prgs_yn::EQ\]=Y/);
  assert.match(calls[0], /getAnnouncementInformation01/);
});

test("kstartup: resultCode 오류 전달", async () => {
  await assert.rejects(
    () => searchKstartup({}, ENV, mockFetch({ "apis.data.go.kr": { body: { resultCode: "30", resultMsg: "SERVICE KEY IS NOT REGISTERED" } } })),
    /SERVICE KEY IS NOT REGISTERED/,
  );
});

test("kstartup: XML 오류 응답 안내", async () => {
  const xml = "<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>";
  await assert.rejects(() => searchKstartup({}, ENV, mockFetch({ "apis.data.go.kr": { body: xml } })), /SERVICE_KEY_IS_NOT_REGISTERED_ERROR/);
});

test("gov24: cond LIKE 파라미터, 사용자구분 필터", async () => {
  const calls = [];
  const r = await searchGov24({ keyword: "소상공인", userType: "소상공인" }, ENV, mockFetch({ "api.odcloud.kr": { body: gov24Body } }, calls));
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].id, "000000465790");
  assert.match(decodeURIComponent(calls[0]), /cond\[서비스명::LIKE\]=소상공인/);
});

test("gov24 상세: cond EQ, 전체 필드", async () => {
  const calls = [];
  const d = await getGov24Detail("000000465790", ENV, mockFetch({ "api.odcloud.kr": { body: { data: [{ ...gov24Body.data[0], 구비서류: "신분증" }] } } }, calls));
  assert.equal(d.documents, "신분증");
  assert.match(decodeURIComponent(calls[0]), /serviceDetail\?.*cond\[서비스ID::EQ\]=000000465790/);
});

test("searchAll: 한 소스 실패해도 나머지 반환, complete=false", async () => {
  const f = mockFetch({
    "www.bizinfo.go.kr": { status: 500, body: "err" },
    "apis.data.go.kr": { body: kstartupBody },
    "api.odcloud.kr": { body: gov24Body },
  });
  const r = await searchAll({}, ENV, f);
  assert.equal(r.complete, false);
  assert.equal(r.sources.bizinfo.ok, false);
  assert.equal(r.sources.kstartup.ok, true);
  assert.ok(r.items.length >= 3);
  // 마감 임박순: 2099-01-01 이 2099-03-01 보다 앞
  const ends = r.items.map((i) => i.applyEnd).filter(Boolean);
  assert.deepEqual(ends, [...ends].sort());
});

test("http: 허용되지 않은 호스트 차단, 리다이렉트 차단, 오류에서 키 마스킹", async () => {
  await assert.rejects(() => getJson("t", "https://evil.example.com/x", { retries: 0 }), /허용되지 않은 호스트/);
  await assert.rejects(
    () => getJson("t", "https://api.odcloud.kr/x", { retries: 0, fetchImpl: async () => ({ status: 302, ok: false, text: async () => "" }) }),
    /리다이렉트/,
  );
  await assert.rejects(
    () =>
      getJson("t", "https://api.odcloud.kr/x", {
        secret: KEY,
        retries: 0,
        fetchImpl: async () => {
          throw new Error(`failed https://api.odcloud.kr/x?serviceKey=${encodeURIComponent(KEY)}`);
        },
      }),
    (err) => !err.message.includes(KEY) && !err.message.includes(encodeURIComponent(KEY)),
  );
  assert.equal(redact(`k=${KEY}`, KEY), "k=***");
  assert.equal(encodeServiceKey("a%2Bb"), "a%2Bb");
  assert.equal(encodeServiceKey("a+b"), "a%2Bb");
});

test("normalize: HTML 엔티티 해석", () => {
  assert.equal(cleanText("&apos;신산업&apos; &amp; &#39;A&#39; &#x41; &nbsp;<p>x</p>"), "'신산업' & 'A' A x");
});

test("normalize: 기간 분리·상태·지역", () => {
  assert.deepEqual(splitPeriod("2026.01.02 ~ 2026.1.31"), { start: "2026-01-02", end: "2026-01-31" });
  assert.deepEqual(splitPeriod("예산 소진시까지"), { start: "", end: "" });
  assert.equal(deadlineStatus({ applyEnd: "2026-01-01" }, "2026-02-01"), "closed");
  assert.equal(deadlineStatus({ applyStart: "", applyEnd: "" }, "2026-02-01"), "unknown");
  assert.ok(matchesRegion("서울,경기", "서울특별시"));
  assert.ok(!matchesRegion("부산", "서울"));
});

test("bizinfo: 기본은 전체 받기(searchCnt=0, pageUnit 없음), 받아 둔 목록이 있으면 다시 받지 않음", async () => {
  const calls = [];
  const r = await searchBizinfo({}, ENV, mockFetch({ "www.bizinfo.go.kr": { body: bizinfoBody } }, calls));
  assert.match(calls[0], /searchCnt=0/);
  assert.doesNotMatch(calls[0], /pageUnit/);
  assert.equal(r.total, 2);
  const again = [];
  const r2 = await searchBizinfo({ keyword: "세무", items: r.items.length ? (await searchBizinfo({ openOnly: false }, ENV, mockFetch({ "www.bizinfo.go.kr": { body: bizinfoBody } }))).items : [] }, ENV, mockFetch({}, again));
  assert.equal(again.length, 0);
  assert.equal(r2.items.length, 1);
});

test("kstartup: 여러 쪽 받기(matchCount까지), total 보고", async () => {
  const calls = [];
  const row = (n) => ({ pbanc_sn: String(n), biz_pbanc_nm: `공고 ${n}`, supt_regin: "전국", pbanc_rcpt_end_dt: "20991231", rcrt_prgs_yn: "Y" });
  const fetch = mockFetch({
    "apis.data.go.kr": (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      const data = page === 1 ? Array.from({ length: 200 }, (_, i) => row(i)) : [row(200), row(201)];
      return { body: { currentCount: data.length, matchCount: 202, totalCount: 9999, page, perPage: 200, data } };
    },
  }, calls);
  const r = await searchKstartup({ limit: 100 }, ENV, fetch);
  assert.equal(calls.length, 2);
  assert.equal(r.fetched, 202);
  assert.equal(r.total, 202);
  assert.equal(r.matched, 202);
});

test("gov24: 검색어 없으면 첫 쪽만, searchAll이 partial 보고", async () => {
  const calls = [];
  const fetch = mockFetch({
    "api.odcloud.kr": () => ({ body: { currentCount: 200, matchCount: 10000, totalCount: 10000, page: 1, perPage: 200, data: Array.from({ length: 200 }, (_, i) => ({ 서비스ID: String(i), 서비스명: `혜택 ${i}` })) } }),
  }, calls);
  const res = await searchAll({ sources: ["gov24"], limitPerSource: 20 }, ENV, fetch);
  assert.equal(calls.length, 1);
  assert.equal(res.sources.gov24.total, 10000);
  assert.equal(res.sources.gov24.partial, true);
});

test("panpan: 올해 전체 받기(쪽 넘김), 평평한 JSON·XML 모두 읽기, 마감·지역·검색어 거르기", async () => {
  const { searchPanpan, parsePanpanBody } = await import("../src/sources/panpan.mjs");
  const row = (n, extra = {}) => ({
    sprtBizCd: `S${n}`, sprtBizNm: `판로 지원 ${n}`, sprtBizPurpose: "온라인 판로", sprtBizCg1Nm: "판로", sprtBizCg2Nm: "온라인",
    sprtBizTrgtNm: "소상공인", sprtBizCtpvNm: "전국", operInstNm: "중소기업유통원", progrsSttusNm: "모집중",
    rcritBgngYmd: "20260101", rcritEndYmd: "20991231", sprtBizUrl: "https://fanfandaero.kr/x", ...extra,
  });
  const calls = [];
  const fetchImpl = mockFetch(
    {
      "apis.data.go.kr": (url) => {
        const page = Number(new URL(url).searchParams.get("pageNo"));
        const items = page === 1 ? [row(1), row(2, { sprtBizCtpvNm: "부산" })] : [row(3, { progrsSttusNm: "모집마감" })];
        return { body: { resultCode: "00", resultMsg: "OK", numOfRows: 2, pageNo: page, totalCount: 3, item: items } };
      },
    },
    calls,
  );
  const r = await searchPanpan({ numOfRows: 2, year: 2026, region: "서울" }, ENV, fetchImpl);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /sprtBizYr=2026/);
  assert.equal(r.total, 3);
  assert.equal(r.fetched, 3);
  assert.deepEqual(r.items.map((i) => i.id), ["S1"]); // 부산 공고·마감 공고 빠짐
  assert.equal(r.items[0].category, "판로 > 온라인");
  const { normalizePanpan } = await import("../src/sources/panpan.mjs");
  const dup = normalizePanpan(row(5, { sprtBizNm: "「2026 콘텐츠 제작 지원사업」", sprtBizCg1Nm: "소상공인지원사업", sprtBizCg2Nm: "실전단계 사업", sprtBizCgDtlNm: "「2026 콘텐츠 제작 지원사업」" }));
  assert.equal(dup.category, "소상공인지원사업 > 실전단계 사업");
  assert.equal(r.items[0].applyEnd, "2099-12-31");
  const x = parsePanpanBody("<response><header><resultCode>00</resultCode></header><body><items><item><sprtBizNm>A</sprtBizNm></item></items><totalCount>1</totalCount></body></response>");
  assert.equal(x.total, 1);
  assert.equal(x.rows[0].sprtBizNm, "A");
  const nested = parsePanpanBody(JSON.stringify({ response: { header: { resultCode: "00" }, body: { items: { item: row(9) }, totalCount: 1 } } }));
  assert.equal(nested.rows.length, 1);
  assert.throws(() => parsePanpanBody(JSON.stringify({ resultCode: "30", resultMsg: "SERVICE_KEY_IS_NOT_REGISTERED_ERROR" })), /API 오류 30/);
});

test("분야 칩·기관 모집 숨기기", async () => {
  const { fieldsFor, isInstitutionRecruit, applyCommonFilters } = await import("../src/normalize.mjs");
  assert.deepEqual(fieldsFor("bizinfo", "금융"), ["fund"]);
  assert.deepEqual(fieldsFor("bizinfo", "내수"), ["market"]);
  assert.deepEqual(fieldsFor("kstartup", "시설ㆍ공간ㆍ보육"), ["startup"]);
  assert.deepEqual(fieldsFor("kstartup", "글로벌"), ["export"]);
  assert.deepEqual(fieldsFor("panpan", "소상공인지원사업"), ["market"]);
  assert.deepEqual(fieldsFor("gov24", "고용·창업"), ["hr", "startup"]);
  assert.deepEqual(fieldsFor("gov24", "농림축산어업"), []);
  // 실제 공고 제목(2026-12-20 기업마당·판판대로)
  assert.equal(isInstitutionRecruit("2027년 모두의 창업 프로젝트 멘토기관 모집 공고"), true);
  assert.equal(isInstitutionRecruit("2027년 창업중심대학 신규 주관기관 모집 공고"), true);
  assert.equal(isInstitutionRecruit("2026년 하반기 창업보육센터 신규 사업자 모집 공고"), true);
  assert.equal(isInstitutionRecruit("테스트3"), true);
  assert.equal(isInstitutionRecruit("2026년 상생형 AX선도모델 주관기관(대기업 등) 모집 공고"), true);
  assert.equal(isInstitutionRecruit("부산글로벌테크비즈센터 입주기관(기업) 모집공고(수시모집)"), false);
  assert.equal(isInstitutionRecruit("한국폴리텍Ⅱ대학 창업보육센터 입주기업 상시 모집"), false);
  assert.equal(isInstitutionRecruit("광진경제허브센터 운영 수탁기관 모집 공고"), true);
  assert.equal(isInstitutionRecruit("[서울바이오허브] 2025년 혁신네트워크 기반 전문성 연계 지원 사업 지원기관 모집 공고"), true);
  assert.equal(isInstitutionRecruit("2026년 판교테크노밸리 입주기업 임대보증금 지원사업"), false);
  assert.equal(isInstitutionRecruit("독일 아헨대학 연계 공동 R&D 기획 지원 참여기업ㆍ연구기관 모집 공고"), false);
  assert.equal(isInstitutionRecruit("2026 디지털커머스 전문기관(소담스퀘어 in 전주) 소상공인 지원 프로그램 지원대상 모집 공고"), false);
  assert.equal(isInstitutionRecruit("[전북] 정읍시 2026년 중소기업육성기금 지원계획 변경 공고"), false);
  assert.equal(isInstitutionRecruit("행복한백화점 입점모집(가구/주방)"), false);
  const items = [
    { title: "정책자금 융자", fields: ["fund"] },
    { title: "멘토기관 모집 공고", fields: ["fund"] },
    { title: "수출 바우처", fields: ["export"] },
  ];
  assert.deepEqual(applyCommonFilters(items, { field: "fund" }), { kept: [items[0]], hidden: 1 });
  assert.equal(applyCommonFilters(items, { includeInstitutional: true }).kept.length, 3);
});
