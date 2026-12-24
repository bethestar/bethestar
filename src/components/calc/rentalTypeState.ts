/** 임대주택 유형 찾기 화면의 저장 상태. 양도소득세 계산기가 이 결과를 불러 쓴다 */
import type { YesNo } from "@/lib/calc/longTermRental";
import { NO_LEGACY } from "@/lib/calc/legacyRental";
import type { RentalTypeInput } from "@/lib/calc/rentalType";

export const RENTAL_TYPE_KEY = "semuin-calc-rental-type-v1";
const SHORT6_FROM = "2025-06-04";

/** 화면 상태. 단기는 등록일로 4년(옛 매입임대 포함)과 6년을 가른다 */
export const RENTAL_TYPE_INITIAL = {
  supply: "buy" as "buy" | "build",
  apt: true,
  capital: true,
  area85: true,
  twoUnits: true,
  areaOk: true,
  acquired: "",
  contracted: "",
  sold: "",
  hadHome: "" as YesNo,
  adjusted: "" as YesNo,
  kind: "long" as "long" | "short" | "none",
  applied: "",
  bizReg: "",
  state: "active" as "active" | "auto" | "self",
  cancelled: "",
  changed: false,
  converted: "",
  later: false,
  leaseStart: "",
  overRaised: false,
  price: null as number | null,
  homeAcquired: "",
  homeLived: "" as YesNo,
  others: false,
  firstCancelled: "",
  ...NO_LEGACY,
};

/** 판정에 넣을 값. 끈 칩에 남은 값은 뺀다 */
export function rentalInput(s: typeof RENTAL_TYPE_INITIAL): RentalTypeInput {
  const kind = s.kind === "short" ? (s.applied >= SHORT6_FROM ? "short6" : "short4") : s.kind;
  return {
    ...s,
    kind,
    converted: kind === "short4" && s.changed ? s.converted : "",
    leaseStart: s.later ? s.leaseStart : "",
    cancelled: s.state === "active" ? "" : s.cancelled,
    firstCancelled: s.others && s.state !== "active" ? s.firstCancelled : "",
    homeSold: "",
    acqPrice: s.stdPrice,
    // 옛 건설임대의 호수는 옛 유형과 같은 칸을 쓴다
    fiveUnits: s.units === "5" ? "yes" : s.units ? "no" : "",
    old: s,
  };
}
