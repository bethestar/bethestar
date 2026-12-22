/**
 * 직전거주주택보유주택의 양도소득금액 (소득세법 시행령 제161조).
 *
 * 임대주택으로 등록한 적이 있고, 그 집을 가진 동안 다른 거주주택을 비과세로 판 집은 그 거주주택을 판 날 뒤의 기간분만
 * 1주택으로 본다(제154조⑩, 제155조⑳ 후단). 그래서 전체 양도소득금액을 기준시가 비율로 나눈다.
 * - ①: 고가주택이 아니면 직전거주주택 양도일 이전분만 과세
 * - ②: 고가주택이면 이전분 전액 + 이후분 × (양도가액 − 12억) ÷ 양도가액
 * - ③: 계산한 금액이 법 제95조①의 양도소득금액을 넘으면 넘는 금액은 없는 것으로 본다
 * - ④: 이전분 장기보유특별공제는 표1, 고가주택 이후분은 표2. 보유기간은 취득일부터 양도일까지 전체(서면-2017-법령해석재산-1577)
 * - 이전분 비율이 음수면 과세할 금액이 없다(사전-2021-법규재산-0585)
 */
import { prevHomeHighPriceOn } from "../../data/tax-tables/rentalHousingRules.ts";

export interface PrevHomeInput {
  sold: string;
  /** 양도가액 */
  price: number;
  /** 양도차익(장기보유특별공제 전, 고가주택 안분 전 전체) */
  gain: number;
  /** 장기보유특별공제율(%) 표1·표2 */
  table1: number;
  table2: number;
  /** 이 집의 기준시가: 취득 때 / 직전거주주택을 판 때 / 이 집을 판 때 */
  stdAcquired: number;
  stdPrevSold: number;
  stdSold: number;
}

export interface PrevHomeResult {
  /** 직전거주주택 양도일 이전분 / 이후분(고가주택만) 과세 양도소득금액 */
  before: number;
  after: number;
  total: number;
  high: boolean;
}

/** 기준시가가 오르지 않아(분모가 0 이하) 산식을 쓸 수 없거나 표에 없는 양도일이면 null */
export function prevHomeIncome(i: PrevHomeInput): PrevHomeResult | null {
  const limit = prevHomeHighPriceOn(i.sold);
  const span = i.stdSold - i.stdAcquired;
  if (!limit || span <= 0) return null;
  const high = i.price > limit.amount;
  const income1 = (i.gain * (100 - i.table1)) / 100;
  const income2 = (i.gain * (100 - i.table2)) / 100;
  // 비율을 0~1로 자르면 제3항(초과분 없음)과 음수 회신이 함께 지켜진다
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const before = Math.floor(income1 * clamp((i.stdPrevSold - i.stdAcquired) / span));
  const after = high ? Math.floor((income2 * clamp((i.stdSold - i.stdPrevSold) / span) * (i.price - limit.amount)) / i.price) : 0;
  return { before, after, total: before + after, high };
}
