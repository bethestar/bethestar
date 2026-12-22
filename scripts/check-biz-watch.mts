// 거래처 지켜보기 변동 판정 점검: npm run bizwatch:check
// src/lib/bizWatch.ts diffNote·isMissing 이 어떤 변화를 "바뀜"으로 보는지 사례로 맞춰 본다.
import assert from "node:assert/strict";
import { diffNote, isMissing, snapshotOf } from "../src/lib/bizWatch.ts";

let n = 0;
const ok = (f: () => void) => {
  f();
  n++;
};
const S = (stt_cd: string, tax_type_cd: string, tax_type: string, end_dt = "") => ({ stt_cd, tax_type_cd, tax_type, end_dt });
const GEN = ["01", "부가가치세 일반과세자"] as const;
const SIMPLE = ["02", "부가가치세 간이과세자"] as const;

// 그대로면 빈 값
ok(() => assert.equal(diffNote(S("01", ...GEN), S("01", ...GEN)), ""));
// 계속 → 폐업(폐업일 함께)
ok(() => assert.equal(diffNote(S("01", ...GEN), S("03", ...GEN, "2026-12-18")), "계속 → 폐업(폐업일 2026-12-18)"));
// 계속 → 휴업
ok(() => assert.equal(diffNote(S("01", ...GEN), S("02", ...GEN)), "계속 → 휴업"));
// 휴업 → 계속(재개)
ok(() => assert.equal(diffNote(S("02", ...GEN), S("01", ...GEN)), "휴업 → 계속"));
// 과세유형만 전환(간이 → 일반)
ok(() => assert.equal(diffNote(S("01", ...SIMPLE), S("01", ...GEN)), "간이과세자 → 일반과세자"));
// 상태와 과세유형이 함께
ok(() => assert.equal(diffNote(S("01", ...SIMPLE), S("03", ...GEN, "2026-12-01")), "계속 → 폐업(폐업일 2026-12-01), 간이과세자 → 일반과세자"));
// 폐업 상태에서 폐업일만 정정
ok(() => assert.equal(diffNote(S("03", ...GEN, "2026-11-30"), S("03", ...GEN, "2026-12-01")), "폐업일 2026-11-30 → 2026-12-01"));
// 등록 → 미등록: 과세유형 문구는 붙이지 않는다
ok(() => assert.equal(diffNote(S("01", ...GEN), S("", "", "국세청에 등록되지 않은 사업자등록번호입니다")), "계속 → 미등록"));
// 미등록 → 등록(신규 개업 반영)
ok(() => assert.equal(diffNote(S("", "", ""), S("01", ...GEN)), "미등록 → 계속"));

// 국세청 응답에 번호가 빠진 경우는 바뀜으로 치지 않도록 따로 가린다
const missing = { bNo: "1234567890", sttCd: "", stt: "", taxTypeCd: "", taxType: "결과 없음", endDt: "", taxTypeChangeDt: "", invoiceApplyDt: "", rbfTaxType: "", utcc: false };
ok(() => assert.equal(isMissing(missing), true));
const unreg = { ...missing, taxType: "국세청에 등록되지 않은 사업자등록번호입니다" };
ok(() => assert.equal(isMissing(unreg), false));
// snapshotOf 는 국세청 값을 DB 칸으로 옮긴다
ok(() => assert.deepEqual(snapshotOf({ ...missing, sttCd: "03", taxTypeCd: "01", taxType: "부가가치세 일반과세자", endDt: "2026-12-18" }), S("03", "01", "부가가치세 일반과세자", "2026-12-18")));

console.log(`bizwatch:check ${n}건 통과`);
