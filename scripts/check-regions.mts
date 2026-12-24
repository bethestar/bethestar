// 조정대상지역 판정 점검: node --import ./scripts/lib/next-node-hooks.mjs --experimental-strip-types --no-warnings scripts/check-regions.mts
import assert from "node:assert/strict";
import { adjustmentArea, adjustmentAreaForResidence, overcrowdedArea } from "../src/lib/realty/regions.ts";
import { growthManagementArea, natureConservationArea } from "../src/lib/realty/capitalZones.ts";
import { tempTwoBothAdjusted } from "../src/lib/realty/tempTwoAdjusted.ts";

const v = (ld: string, d: string) => adjustmentAreaForResidence(ld, d).verdict;

// 시행령 제154조 제2항 표 기간(2017.8.3.~2017.11.9.)
assert.equal(v("서울특별시 강남구 대치동", "2017-08-02"), "na");
assert.equal(v("서울특별시 강남구 대치동", "2017-08-03"), "yes");
assert.equal(v("서울특별시 노원구 상계동", "2017-11-09"), "yes");
assert.equal(v("부산광역시 해운대구 우동", "2017-09-01"), "yes");
assert.equal(v("부산광역시 기장군 기장읍 대라리", "2017-09-01"), "yes");
assert.equal(v("부산광역시 사하구 하단동", "2017-09-01"), "no");
assert.equal(v("경기도 성남시 분당구 정자동", "2017-09-01"), "yes");
assert.equal(v("경기도 고양시 일산동구 장항동", "2017-09-01"), "yes");
assert.equal(v("경기도 과천시 별양동", "2017-09-01"), "yes");
assert.equal(v("경기도 화성시 반송동", "2017-09-01"), "check");
assert.equal(v("경기도 화성시 동탄구 반송동", "2017-09-01"), "check"); // 2026.2. 일반구 설치 뒤 이름
assert.equal(v("경기도 화성시 동탄면 청계리", "2017-09-01"), "check");
assert.equal(v("경기도 화성시 봉담읍 와우리", "2017-09-01"), "no");
assert.equal(v("세종특별자치시 보람동", "2017-09-01"), "check");
assert.equal(v("경기도 수원시 영통구 이의동", "2017-09-01"), "no"); // 광교는 이 표에 없음
assert.equal(v("대구광역시 수성구 범어동", "2017-09-01"), "no");
assert.equal(v("", "2017-09-01"), "unknown");

// 2017.11.10. 이후는 주택법 지정 연혁과 같아야 한다
for (const [ld, d] of [
  ["서울특별시 강남구 대치동", "2017-11-10"],
  ["경기도 수원시 영통구 이의동", "2018-01-01"],
  ["부산광역시 사하구 하단동", "2020-12-18"],
  ["경기도 구리시 인창동", "2026-07-01"],
] as const) assert.deepEqual(adjustmentAreaForResidence(ld, d), adjustmentArea(ld, d));

// 기존 함수(부동산 조회·중과용)는 그대로: 2017.11.9.까지 제도 시행 전
assert.equal(adjustmentArea("서울특별시 강남구 대치동", "2017-09-01").verdict, "na");

// 일시적 2주택: 종전·신규 주택이 모두 조정대상지역인지
const tt = (oldLd: string, newLd: string, newAcqDate: string, newContractDate?: string) =>
  tempTwoBothAdjusted({ oldLd, newLd, newAcqDate, newContractDate }).verdict;
const GN = "서울특별시 강남구 대치동";
const SH = "부산광역시 사하구 하단동"; // 2020.12.18. 지정
assert.equal(tt(GN, "서울특별시 송파구 잠실동", "2019-03-01"), "yes");
assert.equal(tt(GN, "대구광역시 수성구 범어동", "2019-03-01"), "no");
assert.equal(tt("대구광역시 수성구 범어동", GN, "2019-03-01"), "no");
assert.equal(tt(GN, SH, "2021-03-01"), "yes");
assert.equal(tt(GN, SH, "2021-03-01", "2020-12-19"), "yes");
assert.equal(tt(GN, SH, "2021-03-01", "2020-12-18"), "no"); // 공고일 당일 계약
assert.equal(tt(GN, SH, "2021-03-01", "2020-11-01"), "no"); // 공고 전 계약
assert.equal(tt(GN, SH, "2020-12-18"), "no"); // 공고일 당일 취득
assert.equal(tt(SH, GN, "2021-03-01", "2020-11-01"), "check"); // 종전 주택 지역만 지정 전
assert.equal(tt(GN, "경기도 화성시 반송동", "2019-03-01"), "check"); // 동탄2 여부 미확정
assert.equal(tt(GN, "서울특별시 노원구 상계동", "2024-03-01"), "no"); // 2023.1.5. 해제

// 수도권정비계획법 시행령 [별표 1]: 별내동은 2017.7.18. 시행본부터 적혔고 그 전 판은 별내면
for (const d of ["2009-01-16", "2011-12-31", "2012-01-02", "2017-07-17", "2017-07-18", "2026-12-24"])
  for (const ld of ["경기도 남양주시 별내동", "경기도 남양주시 별내면 청학리"]) {
    assert.equal(growthManagementArea(ld, d).verdict, "yes", `${ld} ${d}`);
    assert.equal(natureConservationArea(ld, d).verdict, "no", `${ld} ${d}`);
    assert.equal(overcrowdedArea(ld, d).verdict, "no", `${ld} ${d}`);
  }
assert.match(growthManagementArea("경기도 남양주시 별내동", "2017-07-17").note, /별내면으로 적혀/);
assert.equal(growthManagementArea("경기도 남양주시 별내동", "2017-07-18").note, "남양주시 별내동");

console.log("지역·권역 판정 점검 통과");
