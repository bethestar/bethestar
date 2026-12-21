// 일시적 2주택(소득세법 시행령 제155조 제1항)에서 "종전 주택이 조정대상지역에 있는 상태에서
// 조정대상지역에 있는 신규 주택을 취득"했는지를 주소와 날짜로 판정한다.
// 결과는 src/data/tax-tables/residenceExemption.ts 의 tempTwoHouseRule({ bothAdjusted }) 에 넣는다.
import { adjustmentArea, type RegionResult, type Verdict } from "./regions";

export type TempTwoAdjustedInput = {
  /** 종전 주택 법정동 주소 */
  oldLd: string;
  /** 신규 주택 법정동 주소 */
  newLd: string;
  /** 신규 주택 취득일 */
  newAcqDate: string;
  /** 신규 주택(취득할 수 있는 권리 포함) 매매계약을 맺고 계약금을 낸 날 */
  newContractDate?: string;
};

export type TempTwoAdjustedResult = {
  /** yes=둘 다 조정대상지역, no=아님(공고일 이전 취득·계약 제외 포함), check=확인 필요 */
  verdict: Extract<Verdict, "yes" | "no" | "check">;
  note: string;
  old: RegionResult;
  new: RegionResult;
};

function dayBefore(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

const off = (v: Verdict) => v === "no" || v === "na";

export function tempTwoBothAdjusted(i: TempTwoAdjustedInput): TempTwoAdjustedResult {
  const old = adjustmentArea(i.oldLd, i.newAcqDate);
  const neu = adjustmentArea(i.newLd, i.newAcqDate);
  const out = (verdict: TempTwoAdjustedResult["verdict"], note: string): TempTwoAdjustedResult => ({ verdict, note, old, new: neu });

  if (off(old.verdict)) return out("no", "신규 주택 취득일에 종전 주택이 조정대상지역에 없어요.");
  if (off(neu.verdict)) return out("no", "신규 주택 취득일에 신규 주택이 조정대상지역에 없어요.");
  if (old.verdict !== "yes" || neu.verdict !== "yes") return out("check", "조정대상지역인지 주소만으로 확정하지 못했어요.");

  // 조문 괄호: 조정대상지역 공고일 이전에 신규 주택을 취득했거나 계약하고 계약금을 낸 경우는 제외.
  // 그 전날 지정 전이었으면 "공고일 이전"으로 본다(공고일 당일 포함).
  const base = i.newContractDate && i.newContractDate < i.newAcqDate ? i.newContractDate : i.newAcqDate;
  const prev = dayBefore(base);
  const what = base === i.newAcqDate ? "취득" : "계약";
  const newPrev = adjustmentArea(i.newLd, prev).verdict;
  const oldPrev = adjustmentArea(i.oldLd, prev).verdict;
  if (off(newPrev)) return out("no", `신규 주택 지역의 조정대상지역 공고일 이전에 ${what}했어요(제155조 제1항 괄호).`);
  if (newPrev !== "yes") return out("check", `${what}일 무렵 신규 주택 지역이 지정돼 있었는지 확정하지 못했어요.`);
  if (oldPrev !== "yes")
    return out(
      "check",
      `${what}일 무렵 종전 주택 지역은 지정 전이었어요. 조문은 어느 지역의 공고일인지 적지 않아 확인이 필요해요.`,
    );
  return out("yes", "종전 주택과 신규 주택이 모두 조정대상지역에 있어요.");
}
