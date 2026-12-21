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

// 재기산 판정 (기획재정부 재산세제과-1132·953·35 사례)
const hr = (o: Parameters<typeof holdingRestart>[0]) => holdingRestart(o);
assert.equal(hr({ saleDate: "2021-01-20", lastOtherDisposalDate: "2020-03-15" }).restart, false); // 1132
assert.equal(hr({ saleDate: "2021-06-01" }).restart, false);
assert.deepEqual(
  (({ restart, startDate }) => ({ restart, startDate }))(hr({ saleDate: "2022-03-01", lastOtherDisposalDate: "2021-05-09" })),
  { restart: true, startDate: "2021-05-09" },
);
assert.equal(hr({ saleDate: "2023-06-01", lastOtherDisposalDate: "2021-05-09" }).restart, false); // 2022.5.10. 이후 양도
assert.equal(hr({ saleDate: "2021-04-01", lastOtherDisposalDate: "2020-12-01", tempTwoNewAcqDate: "2020-10-01" }).restart, false); // 953 사례1
assert.equal(hr({ saleDate: "2021-04-01", lastOtherDisposalDate: "2021-03-01", tempTwoNewAcqDate: "2020-10-01" }).restart, false); // 953 사례2, 회신일 전 양도
assert.equal(hr({ saleDate: "2021-11-02", lastOtherDisposalDate: "2021-03-01", tempTwoNewAcqDate: "2020-10-01" }).restart, true); // 953 사례2
assert.equal(hr({ saleDate: "2021-04-01", lastOtherDisposalDate: "2021-03-01", tempTwoNewAcqDate: "2021-02-01" }).restart, true); // 953 사례3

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
