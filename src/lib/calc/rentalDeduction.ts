/**
 * 등록임대주택의 장기보유특별공제 특례와 세액감면 계산 (조세특례제한법 제97조의3·제97조의4·제97조의5)
 *
 * 요건은 판정하지 않는다. rentalType.ts 의 findRentalType 이 돌려준 benefits[].calc(공제율·임대 시작일·끝난 날)를 받아 쓴다.
 * 화면과 무관한 순수 함수이고, 금액은 내 지분의 원 단위다(원 미만 버림).
 *
 * 근거(2026-12-23 국가법령정보센터 현행본과 법률 제22151호·제22152호 시행예정본, 국세청 회신 본문 확인)
 * - 제97조의3: 시행령 제97조의3⑤ 임대기간 중 양도차익 = 양도차익 × (임대 끝 − 임대 시작) ÷ (양도 − 취득) 기준시가.
 *   분자가 분모 이상이면 양도차익 전체(사전-2026-법규재산-0671), 둘 다 음수면 없음(사전-2026-법규재산-0906).
 *   분자만 양수고 분모가 0 이하인 경우는 회신이 없어, 산식으로 나눌 수 없는 임대기간분을 0으로 보고 전체로 볼 때의 금액을 함께 알린다.
 *   나머지 양도차익에는 자산 전체 보유기간의 일반 공제율(사전-2021-법령해석재산-1392, 사전-2026-법규재산-0439).
 * - 제97조의4: 전체 양도차익 × (보유기간별 공제율 + 추가공제율)(사전-2025-법규재산-0557). 1세대 1주택 표 2를 쓰면 더하지 않는다(제1항 단서).
 * - 제97조의5: 시행령 제97조의5② 감면소득 = 양도소득금액 × (임대 끝 − 취득) ÷ (양도 − 취득) 기준시가, 100% 감면.
 *   제97조의3과 달리 임대 시작이 아니라 취득 당시 기준시가를 뺀다.
 * - 감면세액: 소득세법 제90조① 산출세액 × (감면소득 − 기본공제) ÷ 과세표준 × 감면율. 기본공제는 감면소득이 아닌 소득에서 먼저 뺀다(제103조②).
 *   조세특례제한법 제133조 종합한도에는 제97조의5가 없다.
 * - 농어촌특별세: 감면세액의 20%(농어촌특별세법 제5조①1호). 제97조의5는 비과세 목록(제4조·시행령 제4조)에 없다.
 *   제97조의3·4는 감면세액이 없어 0원으로 둔다. 직접 다룬 회신은 찾지 못했다
 *   (조심 2024서2915: 납세자는 부과되지 않는다고 했고, 처분청은 다투지 않았으며 심판원은 판단하지 않음).
 * - 개인지방소득세: 감면되는 소득세의 10%를 감면(지방세특례제한법 제167조의2①).
 * - 셋은 함께 받을 수 없고(제97조의3②, 제97조의5②), 제97조·제98조·제98조의3·제99조의3 등과도 하나만 고른다
 *   (제127조⑦, 재산세제과-182, 조심 2024서2915).
 *
 * 부르는 쪽이 지킬 것
 * - 기준시가는 그날 고시돼 있던 것(새 고시 전이면 직전 것). 공동주택가격이 처음 공시되기 전에 취득했으면
 *   소득세법 시행령 제164조⑦로 환산한 값(사전-2026-법규재산-0794).
 * - 입주권으로 바뀐 뒤 팔면 양도차익은 관리처분계획 인가 전 것만 넣는다(사전-2025-법규재산-1012).
 * - 다가구주택은 요건을 갖춘 호의 몫만(서면-2024-법규재산-2823), 따로 취득한 지분은 지분별로(서면-2023-부동산-0207) 나눠 부른다.
 * - 1세대 1주택 고가주택이면 12억원 초과분으로 줄인 양도차익을 넣는다(제97조 감면 회신 사전-2015-법령해석재산-0387과 같은 순서).
 */

/** 기준시가(원). 임대 시작은 제97조의3에만 쓴다 */
export interface StdPrices {
  acquired: number;
  rentStart: number;
  rentEnd: number;
  sale: number;
}

/** 임대기간분을 정한 방법: 비율대로, 전체, 없음, 산식으로 정할 수 없음 */
export type ShareKind = "part" | "all" | "none" | "unknown";

export interface Share {
  kind: ShareKind;
  amount: number;
}

const floorDiv = (a: number, b: number, c: number) => Number((BigInt(a) * BigInt(b)) / BigInt(c));

/** 금액을 기준시가 차이의 비율로 나눈다. num = 임대기간 동안 오른 값, den = 보유기간 동안 오른 값 */
export function shareByStdPrice(amount: number, num: number, den: number): Share {
  if (amount <= 0 || num <= 0) return { kind: "none", amount: 0 };
  if (den <= 0) return { kind: "unknown", amount: 0 };
  if (num >= den) return { kind: "all", amount };
  return { kind: "part", amount: floorDiv(amount, num, den) };
}

export interface DeductionResult {
  /** 임대기간에 생긴 양도차익(제97조의3만). 제97조의4는 전체에 적용해 null */
  rent: Share | null;
  /** 특례 공제율을 곱한 공제액 */
  special: number;
  /** 나머지 양도차익에 일반 공제율을 곱한 공제액 */
  general: number;
  /** 공제액 합계(한도 적용 뒤) */
  total: number;
  /** 한도에 걸렸는지 */
  capped: boolean;
  /** 이 특례를 안 쓸 때의 공제액. total 이 이보다 작으면 특례를 신청하지 않는 편이 낫다 */
  without: number;
  checks: string[];
}

interface CommonInput {
  /** 양도차익. 1세대 1주택 고가주택이면 과세되는 부분만 */
  gain: number;
  /** 특례를 안 쓸 때의 공제율(%). ltdRateOn 의 값 */
  generalRate: number;
  /** 다주택 중과로 장기보유특별공제가 배제되는지(judgeMultiHome 의 ltdExcluded) */
  ltdExcluded?: boolean;
  /** 2028년 이후 장기거주 소득공제 한도(내 지분). 그 전 양도는 null */
  cap?: number | null;
}

const pct = (amount: number, rate: number) => floorDiv(amount, rate, 100);

function finish(i: CommonInput, general: number, special: number, rent: Share | null, checks: string[]): DeductionResult {
  const cap = i.cap ?? Infinity;
  const sum = special + general;
  const capped = sum > cap;
  if (capped && rent) checks.push("2028년부터 생긴 공제 한도를 임대기간분에도 적용해 계산했어요. 개정 시행령이 공포되면 결과가 바뀔 수 있어요.");
  return { rent, special, general, total: Math.min(sum, cap), capped, without: i.ltdExcluded || i.gain <= 0 ? 0 : Math.min(pct(i.gain, i.generalRate), cap), checks };
}

/** 제97조의3: 임대기간분에 50%·70%, 나머지에 일반 공제율 */
export function deduct973(i: CommonInput & { rate: number; std: StdPrices }): DeductionResult {
  const checks: string[] = [];
  const gain = Math.max(i.gain, 0);
  const rent = shareByStdPrice(gain, i.std.rentEnd - i.std.rentStart, i.std.sale - i.std.acquired);
  if (rent.kind === "unknown") checks.push(`임대기간에는 기준시가가 올랐는데 보유기간 전체로는 오르지 않아 시행령 제97조의3 제5항 산식의 분모가 0 이하예요. 임대기간분 양도차익을 0원으로 보고 계산했어요. 양도차익 전체를 임대기간분으로 보면 공제액은 ${Math.min(pct(gain, i.rate), i.cap ?? Infinity).toLocaleString("ko-KR")}원이에요.`);
  if (i.ltdExcluded && rent.amount > 0) checks.push("다주택 중과 대상이라 일반 공제는 없지만, 제97조의3은 소득세법 제95조 제2항에도 불구하고 공제한다고 정해 임대기간분만 공제했어요. 중과면 이 공제도 없다고 보면 공제액은 0원이에요.");
  const general = i.ltdExcluded ? 0 : pct(gain - rent.amount, i.generalRate);
  return finish(i, general, pct(rent.amount, i.rate), rent, checks);
}

/** 제97조의4: 전체 양도차익에 보유기간별 공제율 + 추가공제율 */
export function deduct974(i: CommonInput & { add: number; /** 1세대 1주택 공제율(표 2)을 쓰는지 */ table2?: boolean }): DeductionResult {
  const checks: string[] = [];
  const gain = Math.max(i.gain, 0);
  // 받는 집(시행령 제167조의3①2호 가·다목)은 중과에서도 빠지므로, 둘이 함께 들어오면 입력이 어긋난 것
  if (i.ltdExcluded) checks.push("추가 공제를 받는 임대주택은 다주택 중과에서도 빠져요. 다주택 칸에서 팔 집의 사유를 \"장기임대주택\"으로 골라 주세요.");
  const general = i.ltdExcluded ? 0 : pct(gain, i.generalRate);
  const special = i.ltdExcluded || i.table2 ? 0 : pct(gain, i.generalRate + i.add) - general;
  return finish(i, general, special, null, checks);
}

/** 제97조의5: 양도소득금액 가운데 감면되는 금액(시행령 제97조의5②) */
export function exemptIncome975(income: number, std: Pick<StdPrices, "acquired" | "rentEnd" | "sale">): Share & { checks: string[] } {
  const num = std.rentEnd - std.acquired;
  const den = std.sale - std.acquired;
  const s = shareByStdPrice(income, num, den);
  const checks: string[] = [];
  if (s.kind === "unknown") checks.push("임대기간에는 기준시가가 올랐는데 보유기간 전체로는 오르지 않아 시행령 제97조의5 제2항 산식의 분모가 0 이하예요. 감면소득을 0원으로 보고 계산했어요. 소득 전체를 임대기간분으로 보면 양도소득세가 모두 감면돼요.");
  else if (income > 0 && (num > den || num <= 0)) checks.push("기준시가가 내린 기간이 있어, 같은 산식을 쓰는 제97조의3의 국세청 회신(사전-2026-법규재산-0671·0906)에 맞춰 계산했어요.");
  return { ...s, checks };
}

export interface ReliefInput {
  /** 양도소득 산출세액 */
  tax: number;
  /** 양도소득 과세표준 */
  taxBase: number;
  /** 과세기간의 양도소득금액(감면소득 포함) */
  income: number;
  /** 감면대상 양도소득금액 */
  exempt: number;
  /** 뺀 양도소득 기본공제 */
  basic: number;
}
export interface ReliefResult {
  /** 감면소득에서 뺀 기본공제(소득세법 제90조① 산식의 C) */
  basicOnExempt: number;
  /** 양도소득세 감면세액 */
  reduced: number;
  /** 농어촌특별세 */
  ruralTax: number;
  /** 개인지방소득세 감면세액 */
  localReduced: number;
}

/** 감면율 100% 세액감면의 감면세액과 농어촌특별세 */
export function relief975(i: ReliefInput): ReliefResult {
  if (i.tax <= 0 || i.taxBase <= 0 || i.exempt <= 0) return { basicOnExempt: 0, reduced: 0, ruralTax: 0, localReduced: 0 };
  const basicOnExempt = Math.max(i.basic - (i.income - i.exempt), 0);
  const part = Math.min(Math.max(i.exempt - basicOnExempt, 0), i.taxBase);
  const reduced = floorDiv(i.tax, part, i.taxBase);
  return { basicOnExempt, reduced, ruralTax: pct(reduced, 20), localReduced: pct(reduced, 10) };
}
