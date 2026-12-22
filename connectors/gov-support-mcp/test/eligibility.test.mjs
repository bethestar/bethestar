import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAge, checkRegion, checkStage, classify, judge, parseAgeRange, regionKey } from "../src/eligibility.mjs";

const ks = (over = {}) => ({ source: "kstartup", title: "공고", status: "open", region: "전국", businessAge: "", targetAge: "", fields: ["startup"], ...over });

test("지역 이름 읽기", () => {
  assert.equal(regionKey("서울특별시 강남구"), "서울");
  assert.equal(regionKey("전남광주통합특별시"), "전남광주");
  assert.equal(regionKey("강원특별자치도"), "강원");
  assert.equal(regionKey("온라인"), "");
});

test("지역: 전국·같은 곳은 맞음, 다른 시·도만 있으면 안 맞음, 없으면 확인 필요", () => {
  assert.equal(checkRegion(ks({ region: "전국" }), "서울"), "match");
  assert.equal(checkRegion(ks({ region: "서울" }), "서울"), "match");
  assert.equal(checkRegion(ks({ region: "부산" }), "서울"), "mismatch");
  assert.equal(checkRegion(ks({ region: "" }), "서울"), "unknown");
  assert.equal(checkRegion({ source: "panpan", region: "온라인" }, "서울"), "unknown");
  // 기업마당: 해시태그 중 지역 태그만 본다(실호출 형태: "창업,전남광주,2026,전남광주통합특별시,기초자치단체,보성군,청년").
  const biz = { source: "bizinfo", hashtags: "창업,전남광주,2026,전남광주통합특별시,기초자치단체,보성군,청년" };
  assert.equal(checkRegion(biz, "광주"), "match");
  assert.equal(checkRegion(biz, "전남"), "match");
  assert.equal(checkRegion(biz, "서울"), "mismatch");
  assert.equal(checkRegion({ source: "bizinfo", hashtags: "금융,2026,중소벤처기업부" }, "서울"), "unknown");
});

test("업력: K-Startup 창업업력 토큰", () => {
  const item = ks({ businessAge: "예비창업자,1년미만,2년미만,3년미만" });
  assert.equal(checkStage(item, "pre"), "match");
  assert.equal(checkStage(item, "y3"), "match");
  assert.equal(checkStage(item, "y5"), "mismatch");
  assert.equal(checkStage(item, "y1"), "match");
  // 앞 칸이 빠진 목록: 자기 칸은 맞음, 더 긴 칸만 있으면 확인 필요(실자료 "7년미만" 단독 5건).
  assert.equal(checkStage(ks({ businessAge: "7년미만" }), "y7"), "match");
  assert.equal(checkStage(ks({ businessAge: "7년미만" }), "y3"), "unknown");
  assert.equal(checkStage(ks({ businessAge: "2년미만,3년미만,5년미만,7년미만,10년미만" }), "y1"), "unknown");
  assert.equal(checkStage(ks({ businessAge: "2년미만,3년미만" }), "y5"), "mismatch");
  assert.equal(checkStage(ks({ businessAge: "10년이상" }), "y10p"), "match");
  assert.equal(checkStage(ks({ businessAge: "7년미만" }), "pre"), "mismatch");
  assert.equal(checkStage(ks({ businessAge: "기타" }), "y1"), "unknown");
  assert.equal(checkStage({ source: "bizinfo" }, "y1"), "unknown");
});

test("나이: 대상연령 문장", () => {
  assert.deepEqual(parseAgeRange("만 20세 이상 ~ 만 39세 이하"), { lo: 20, hi: 39, hiInclusive: true });
  assert.equal(checkAge(ks({ targetAge: "만 20세 이상 ~ 만 39세 이하" }), 39), "match");
  assert.equal(checkAge(ks({ targetAge: "만 20세 이상 ~ 만 39세 이하" }), 40), "mismatch");
  assert.equal(checkAge(ks({ targetAge: "만 40세 미만" }), 40), "mismatch");
  assert.equal(checkAge(ks({ targetAge: "전체" }), 70), "match");
  assert.equal(checkAge(ks({ targetAge: "청년" }), 30), "unknown");
  assert.equal(checkAge(ks({ targetAge: "" }), 30), "unknown");
});

test("보조금24: 개인만이면 빼고 소상공인·법인은 남김", () => {
  assert.equal(judge({ source: "gov24", userType: "개인" }, { region: "서울" }).verdict, "out");
  assert.equal(judge({ source: "gov24", userType: "개인||소상공인" }, { region: "서울" }).verdict, "match");
  assert.equal(judge({ source: "gov24", userType: "" }, { region: "서울" }).verdict, "check");
});

test("나누기: 마감·기관 모집 빼고, 안 맞는 이유 세기", () => {
  const items = [
    ks({ title: "A", region: "서울", businessAge: "1년미만,3년미만" }),
    ks({ title: "B", region: "부산" }),
    ks({ title: "C", region: "서울", status: "closed" }),
    { source: "bizinfo", title: "운영기관 모집 공고", status: "open", hashtags: "서울" },
    { source: "bizinfo", title: "D", status: "open", hashtags: "서울", fields: ["fund"] },
  ];
  const r = classify(items, { region: "서울", stage: "y1" });
  assert.deepEqual(r.match.map((i) => i.title), ["A"]);
  assert.deepEqual(r.check.map((i) => i.title), ["D"]);
  assert.equal(r.out, 1);
  assert.deepEqual(r.outBy, { region: 1 });
  assert.deepEqual(classify(items, { region: "서울" }, { field: "fund" }).match.map((i) => i.title), ["D"]);
  // 여러 조건이 안 맞아도 이유는 하나만 센다.
  const both = classify([ks({ title: "E", region: "부산", businessAge: "예비창업자" })], { region: "서울", stage: "y5" });
  assert.deepEqual(both.outBy, { region: 1 });
});
