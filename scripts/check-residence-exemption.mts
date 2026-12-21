// 1세대 1주택 비과세 요건 연혁 점검: node --experimental-strip-types --no-warnings scripts/check-residence-exemption.mts
import assert from "node:assert/strict";
import {
  highPriceThresholdOn,
  holdingRestart,
  holdingRestartOn,
  ltdTable2ResidenceYearsOn,
  marriageYearsOn,
  parentSupportYearsOn,
  rentalResidenceWaiverOn,
  residenceRequirement,
  tempTwoHouseRule,
} from "../src/data/tax-tables/residenceExemption.ts";

// 수록 전
assert.equal(highPriceThresholdOn("2016-12-31"), null);
assert.equal(tempTwoHouseRule({ saleDate: "2016-12-31", newAcqDate: "2015-01-01", bothAdjusted: false }), null);

// 고가주택 9억 → 12억 (법률 제18578호: 2021.12.8. 이후 양도)
assert.equal(highPriceThresholdOn("2017-01-01"), 900_000_000);
assert.equal(highPriceThresholdOn("2021-12-07"), 900_000_000);
assert.equal(highPriceThresholdOn("2021-12-08"), 1_200_000_000);
assert.equal(highPriceThresholdOn("2026-12-22"), 1_200_000_000);

// 거주 요건 (대통령령 제28293호 부칙 제2조)
const res = (o: Partial<Parameters<typeof residenceRequirement>[0]>) =>
  residenceRequirement({ saleDate: "2020-06-01", acqDate: "2017-10-01", adjustedAtAcq: true, ...o })?.required;
assert.equal(res({}), true);
assert.equal(res({ acqDate: "2017-08-02" }), false);
assert.equal(res({ acqDate: "2017-08-03" }), true);
assert.equal(res({ acqDate: "2017-08-10", saleDate: "2017-09-18" }), false); // 시행 전 양도
assert.equal(res({ acqDate: "2017-08-10", saleDate: "2017-09-19" }), true);
assert.equal(res({ contractDate: "2017-08-02", noHouseAtContract: true }), false);
assert.equal(res({ contractDate: "2017-08-02", noHouseAtContract: false }), true);
assert.equal(res({ contractDate: "2017-08-03", noHouseAtContract: true }), true);
assert.equal(res({ adjustedAtAcq: false }), false);
// 제5호: 공고일 이전 계약 + 무주택
assert.equal(res({ acqDate: "2021-03-01", contractDate: "2020-12-18", designatedDate: "2020-12-18", noHouseAtContract: true }), false);
assert.equal(res({ acqDate: "2021-03-01", contractDate: "2020-12-19", designatedDate: "2020-12-18", noHouseAtContract: true }), true);
assert.equal(res({ acqDate: "2021-03-01", contractDate: "2020-12-18", designatedDate: "2020-12-18" }), true);

// 임대사업자 등록 거주 요건 면제 (2017.9.19.~2020.2.10. 양도, 2019.12.16. 이전 등록 신청분은 이후에도)
assert.equal(rentalResidenceWaiverOn("2017-09-18", "2017-09-01"), false);
assert.equal(rentalResidenceWaiverOn("2019-06-01", "2018-01-01"), true);
assert.equal(rentalResidenceWaiverOn("2020-02-10", "2020-01-05"), true);
assert.equal(rentalResidenceWaiverOn("2020-02-11", "2020-01-05"), false);
assert.equal(rentalResidenceWaiverOn("2024-01-01", "2019-12-16"), true);
assert.equal(rentalResidenceWaiverOn("2024-01-01", "2019-12-17"), false);

// 보유기간 재기산 (2021.1.1.~2022.5.9. 양도)
assert.equal(holdingRestartOn("2020-12-31"), false);
assert.equal(holdingRestartOn("2021-01-01"), true);
assert.equal(holdingRestartOn("2022-05-09"), true);
assert.equal(holdingRestartOn("2022-05-10"), false);

// 재기산 판정: 회신의 실제 사실관계로 대조
type HR = Parameters<typeof holdingRestart>[0];
const hr = (saleDate: string, date?: string, kind: NonNullable<HR["lastDisposal"]>["kind"] = "taxedSale", tempTwoNewAcqDate?: string) => {
  const r = holdingRestart({ saleDate, lastDisposal: date ? { date, kind } : undefined, tempTwoNewAcqDate });
  return r.restart === true ? r.startDate : r.restart;
};
const caution = (o: HR) => Boolean(holdingRestart(o).caution);
assert.equal(hr("2021-06-01"), false);
assert.equal(hr("2021-01-20", "2020-03-15"), false); // 재산세제과-1132
assert.equal(hr("2022-03-01", "2021-05-09"), "2021-05-09"); // 재산세제과-194 쟁점5, 재산세제과-35
assert.equal(hr("2023-06-01", "2021-05-09"), false); // 2022.5.10. 이후 양도
assert.equal(hr("2022-04-15", "2022-03-15"), "2022-03-15"); // 서면-2021-법령해석재산-0565(입주권 양도)
assert.equal(hr("2021-09-17", "2021-05-26", "gift"), "2021-05-26"); // 조세정책과-1225
assert.equal(hr("2021-06-01", "2021-02-01", "gift"), false); // 2021.2.17. 전 증여
assert.equal(hr("2021-04-01", "2020-12-01", "taxedSale", "2020-10-01"), false); // 953 사례1
assert.equal(hr("2021-04-01", "2021-03-01", "taxedSale", "2020-10-01"), false); // 953 사례2, 회신일 전 양도
assert.equal(hr("2021-04-15", "2021-02-15", "taxedSale", "2020-07-15"), false); // 사전-2021-법령해석재산-0246
assert.equal(hr("2021-11-22", "2021-04-15", "taxedSale", "2019-02-15"), "2021-04-15"); // 서면-2022-부동산-5347
assert.equal(hr("2021-11-30", "2021-09-17", "gift", "2020-04-17"), "2021-09-17"); // 사전-2021-법령해석재산-1480
assert.equal(hr("2021-04-01", "2021-03-01", "taxedSale", "2021-02-01"), "2021-03-01"); // 953 사례3
assert.equal(hr("2021-01-07", "2020-04-20", "taxedSale", "2020-04-20"), false); // 사전-2021-법령해석재산-0065
assert.equal(hr("2022-02-15", "2020-01-15", "taxedSale", "2021-06-15"), false); // 사전-2021-법령해석재산-1427
assert.equal(hr("2022-03-01", "2021-11-10", "exemptSale", "2021-11-23"), false); // 서면-2021-부동산-7660
assert.equal(hr("2021-12-24", "2021-08-15", "exemptSale", "2019-11-27"), false); // 사전-2021-법령해석재산-1805
assert.equal(hr("2021-12-15", "2021-02-15", "specialHouse"), false); // 재산세제과-895 사례2(상속주택)
assert.equal(hr("2021-09-10", "2021-08-31", "specialHouse"), false); // 조심 2022서5805(장기임대주택 먼저 양도)
assert.equal(hr("2021-12-02", "2021-04-29", "tempTwoNewHouseSold"), "check"); // 재산세제과-678 대 조심 2023광10149
assert.equal(hr("2021-11-10", "2021-06-01", "taxedSale"), "2021-06-01"); // 조심 2025전0555(요건 못 갖춘 상속주택)
assert.equal(hr("2021-10-29", "2021-08-20", "taxedSale", "2020-11-30"), false); // 조심 2023구6875 사실관계, 회신일 전 양도
assert.equal(hr("2021-06-22", "2021-03-19", "taxedSale", "2021-03-05"), "2021-03-19"); // 조심 2025부3723
assert.equal(hr("2022-04-01", "2021-05-10", "taxedSale", "2019-04-11"), "2021-05-10"); // 조심 2023부0132
assert.equal(hr("2022-04-04", "2021-05-28", "taxedSale", "2020-02-27"), "2021-05-28"); // 조심 2023서3434
assert.equal(hr("2021-11-26", "2021-01-13", "taxedSale", "2019-04-19"), "2021-01-13"); // 대법원 2024두55426 사실관계
// 3주택이었다가 2주택이 된 경우에는 대법원 판결 경고가 붙는다
assert.equal(caution({ saleDate: "2021-11-26", lastDisposal: { date: "2021-01-13", kind: "taxedSale" }, tempTwoNewAcqDate: "2019-04-19" }), true);
assert.equal(caution({ saleDate: "2021-10-29", lastDisposal: { date: "2021-08-20", kind: "taxedSale" }, tempTwoNewAcqDate: "2020-11-30" }), true);
assert.equal(caution({ saleDate: "2022-03-01", lastDisposal: { date: "2021-05-09", kind: "taxedSale" } }), false);
assert.equal(hr("2021-07-16", "2021-07-05", "demolition", "2020-10-15"), false); // 사전-2021-법령해석재산-1098
assert.equal(hr("2022-01-15", "2021-06-01", "spouseGiftThenDivorce"), false); // 재산세제과-863

// 일시적 2주택 처분기한
const t = (saleDate: string, newAcqDate: string, bothAdjusted = true, newContractDate?: string) => {
  const r = tempTwoHouseRule({ saleDate, newAcqDate, bothAdjusted, newContractDate });
  return r && `${r.years}${r.moveInWithinYear ? "+전입" : ""}`;
};
assert.equal(t("2019-05-01", "2018-10-01", false), "3"); // 조정→조정 아님
assert.equal(t("2021-05-01", "2020-06-01", false), "3");
assert.equal(t("2020-05-01", "2018-09-13"), "3"); // 2018.9.13. 이전 취득
assert.equal(t("2020-05-01", "2018-09-14"), "2");
assert.equal(t("2020-05-01", "2018-12-01", true, "2018-09-13"), "3"); // 2018.9.13. 이전 계약
assert.equal(t("2018-10-22", "2018-09-20"), "3"); // 개정령 시행 전 양도
assert.equal(t("2018-10-23", "2018-09-20"), "2");
assert.equal(t("2021-06-01", "2019-12-16"), "2"); // 2019.12.16. 이전 취득
assert.equal(t("2021-06-01", "2020-03-01", true, "2019-12-16"), "2"); // 2019.12.16. 이전 계약
assert.equal(t("2020-02-10", "2019-12-20"), "2"); // 개정령 시행 전 양도
assert.equal(t("2020-02-11", "2019-12-17"), "1+전입");
assert.equal(t("2022-05-09", "2021-06-01"), "1+전입");
assert.equal(t("2022-05-10", "2021-06-01"), "2"); // 2022.5.10. 이후 양도
assert.equal(t("2023-01-11", "2021-06-01"), "2");
assert.equal(t("2023-01-12", "2021-06-01"), "3"); // 2023.1.12. 이후 양도
assert.equal(t("2023-01-12", "2019-01-01"), "3");
assert.equal(t("2026-09-30", "2026-08-10"), "3"); // 2026.10.1. 시행 전 양도
assert.equal(t("2026-10-01", "2026-08-04"), "2");
assert.equal(t("2026-10-01", "2026-08-03"), "3"); // 2026.8.3. 이전 취득
assert.equal(t("2027-03-01", "2026-09-01", true, "2026-08-03"), "3"); // 2026.8.3. 이전 계약
assert.equal(t("2027-03-01", "2026-09-01", false), "3");

// 동거봉양·혼인 합가
assert.equal(parentSupportYearsOn("2018-02-12"), 5);
assert.equal(parentSupportYearsOn("2018-02-13"), 10);
assert.equal(marriageYearsOn("2024-11-11"), 5);
assert.equal(marriageYearsOn("2024-11-12"), 10);

// 장특공제 표2 거주 2년 (2020.1.1. 이후 양도)
assert.equal(ltdTable2ResidenceYearsOn("2019-12-31"), 0);
assert.equal(ltdTable2ResidenceYearsOn("2020-01-01"), 2);
assert.equal(ltdTable2ResidenceYearsOn("2016-12-31"), null);

console.log("비과세 요건 연혁 점검 통과");
