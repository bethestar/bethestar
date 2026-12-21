/**
 * 1세대 1주택 비과세 요건 연혁 (소득세법 제89조 제1항 제3호, 시행령 제154조·제155조·제156조·제159조의4)
 *
 * 양도일이 과거여도 그때 규정으로 판정하도록, 요건 값이 바뀐 시점만 담았어요.
 * 수록 범위는 2017.1.1. 이후 양도분이에요. 그 전 날짜는 함수가 null 을 돌려줘요.
 *
 * 출처: 국가법령정보센터에서 아래 조문의 연혁본을 판마다 받아 앞뒤 판을 비교하고, 개정령 부칙의
 * 시행일·적용례·경과조치를 열어 확인(2026-12-22).
 * - 소득세법 제89조: 2014.1.1., 2017.1.1., 2018.2.9., 2019.1.1., 2021.1.1., 2021.12.8., 2022.1.1. 시행본
 * - 시행령 제154조: 2015.12.29.~2026.1.2. 시행본 17개 판
 * - 시행령 제155조: 2015.12.29.~2026.12.3. 시행본 35개 판(제1항·제4항·제5항만 비교)
 * - 시행령 제156조: 2014.2.21., 2022.2.15. 시행본
 * - 시행령 제159조의3(구): 2016.1.1., 2020.1.1. 시행본 / 제159조의4: 2021.2.17.~2025.2.28. 시행본 4개 판
 * - 부칙: 대통령령 제28293호·제28637호·제29242호·제29523호·제30395호·제31442호·제32420호·제32654호·
 *   제33267호·제34265호·제34990호·제35349호·제36737호, 법률 제18578호
 *
 * 주의
 * - 여기는 "요건 값"만 있어요. 1세대인지, 주택 수가 몇 채인지, 조정대상지역인지는 따로 판정해요.
 *   조정대상지역은 src/lib/realty/regions.ts 의 adjustmentAreaForResidence(법정동, 취득일)를 써요.
 * - 보유·거주기간 제한을 받지 않는 예외(시행령 제154조 제1항 제1호~제3호: 건설임대 5년 거주, 수용,
 *   해외이주·출국, 1년 거주 후 부득이한 사유)는 2017년 이후 호 구성이 바뀌지 않아 표로 만들지 않았어요.
 *   거주기간만 면제하는 제4호(임대사업자 등록)·제5호(무주택 세대의 지정 전 계약)는 아래에 있어요.
 * - 비거주자가 거주자로 된 경우의 보유 3년(제154조 제8항 제2호)은 담지 않았어요.
 * - 상속주택·농어촌주택·장기임대 거주주택 특례(제155조 제2항·제7항·제20항), 조합원입주권·분양권
 *   특례(제156조의2·제156조의3)의 연혁은 담지 않았어요. 해당 단계에서 따로 만들어요.
 * - 보유기간 재기산(holdingRestart)에는 기획재정부 회신 10건(재산세제과-194·1132·35·953·863·895·1049·236·678,
 *   조세정책과-1225)과 국세청 회신 28건의 본문을 국세법령정보시스템 공개 페이지에서 열어 반영했어요(2026-12-22).
 *   회신은 조문 해석이라 사실관계가 다르면 결론이 달라질 수 있어요.
 *   조세심판례 8건(조심 2023구6875·2025부3723·2022서5805·2025전0555·2023광10149·2024중3784·2023부0132·2023서3434)과
 *   판결 13건(대법원 2024두55426, 부산고법 2024누20314, 대구고법 2024누11892, 광주고법(전주) 2022누2096 등)도 열어 반영했어요.
 * - 2016.12.31. 이전 양도분(보유 3년·서울 등 거주 2년이던 시기 포함)은 확인하지 않았어요.
 */

/** 이 표가 다루는 가장 이른 양도일 */
export const EXEMPTION_HISTORY_FROM = "2017-01-01";

type Span<T> = T & {
  /** 양도일 기준 적용 시작일 */
  from: string;
  /** 양도일 기준 적용 마지막 날. null 이면 다음 개정 전까지 계속 */
  to: string | null;
  source: string;
  note?: string;
};

function spanOn<T>(rows: Span<T>[], saleDate: string): Span<T> | null {
  if (saleDate < EXEMPTION_HISTORY_FROM) return null;
  let hit: Span<T> | null = null;
  for (const r of rows) if (r.from <= saleDate && (r.to === null || saleDate <= r.to)) hit = r;
  return hit;
}

/* ───────── 고가주택 기준금액 (법 제89조 제1항 제3호, 시행령 제156조) ───────── */

export const HIGH_PRICE_THRESHOLD: Span<{ amount: number }>[] = [
  {
    from: "2017-01-01",
    to: "2021-12-07",
    amount: 900_000_000,
    source: "소득세법 시행령 제156조 제1항(2014.2.21. 시행본: 실지거래가액 합계 9억원 초과)",
  },
  {
    from: "2021-12-08",
    to: null,
    amount: 1_200_000_000,
    source:
      "소득세법 제89조 제1항 제3호(법률 제18578호, 부칙 제1조 제3호 공포일 시행·제7조 제4항 시행일 이후 양도하는 주택부터), 시행령 제156조(대통령령 제32420호 부칙 제8조: 2021.12.8. 이후 양도분)",
    note: "조합원입주권 비과세(제89조 제1항 제4호 단서)의 기준금액도 같은 날 양도분부터 12억원이에요(법률 제18578호 부칙 제7조 제5항).",
  },
];

/** 양도일의 고가주택 기준금액(원). 수록 전이면 null */
export function highPriceThresholdOn(saleDate: string): number | null {
  return spanOn(HIGH_PRICE_THRESHOLD, saleDate)?.amount ?? null;
}

/* ───────── 보유·거주 요건 (시행령 제154조 제1항) ───────── */

/** 보유기간 요건(년). 2017년 이후 바뀌지 않았어요 */
export const HOLDING_YEARS = 2;
/** 취득 당시 조정대상지역 주택의 거주기간 요건(년) */
export const RESIDENCE_YEARS = 2;
/** 거주 요건 개정령(대통령령 제28293호) 시행일. 이날 이후 양도분부터 적용 */
export const RESIDENCE_RULE_SALE_FROM = "2017-09-19";
/** 이날 이후 취득한 주택부터 거주 요건 대상(2017.8.2. 이전 취득·계약분은 종전 규정) */
export const RESIDENCE_RULE_ACQ_FROM = "2017-08-03";

export type ResidenceInput = {
  /** 양도일. 계약 후 용도변경 양도는 useChangeAfterContract 참고 */
  saleDate: string;
  /** 취득일 */
  acqDate: string;
  /** 취득 당시 조정대상지역인지(2017.8.3.~11.9.는 시행령 제154조 제2항 표) */
  adjustedAtAcq: boolean;
  /** 매매계약을 맺고 계약금을 낸 날(증빙으로 확인되는 날) */
  contractDate?: string;
  /** 계약금 지급일 현재 세대가 무주택이었는지 */
  noHouseAtContract?: boolean;
  /** 그 지역의 조정대상지역 지정 공고일(취득 전 지정분) */
  designatedDate?: string;
};

export type ResidenceVerdict = {
  /** 2년 거주가 필요한지 */
  required: boolean;
  reason: string;
  source: string;
};

const SRC_154_1 = "소득세법 시행령 제154조 제1항";

/** 취득 당시 조정대상지역 주택의 2년 거주 요건이 붙는지. 수록 전 양도일이면 null */
export function residenceRequirement(i: ResidenceInput): ResidenceVerdict | null {
  if (i.saleDate < EXEMPTION_HISTORY_FROM) return null;
  const add2 = "대통령령 제28293호 부칙 제2조";
  if (i.saleDate < RESIDENCE_RULE_SALE_FROM)
    return { required: false, reason: "2017.9.19. 전 양도분은 거주 요건이 없어요.", source: `${add2} 제1항·제2항 제3호` };
  if (i.acqDate < RESIDENCE_RULE_ACQ_FROM)
    return { required: false, reason: "2017.8.2. 이전에 취득한 주택이에요.", source: `${add2} 제2항 제1호` };
  if (i.contractDate && i.contractDate < RESIDENCE_RULE_ACQ_FROM && i.noHouseAtContract)
    return {
      required: false,
      reason: "2017.8.2. 이전에 계약하고 계약금을 냈고, 그날 세대가 무주택이었어요.",
      source: `${add2} 제2항 제2호`,
    };
  if (!i.adjustedAtAcq)
    return { required: false, reason: "취득 당시 조정대상지역이 아니에요.", source: SRC_154_1 };
  if (i.contractDate && i.designatedDate && i.contractDate <= i.designatedDate && i.noHouseAtContract)
    return {
      required: false,
      reason: "조정대상지역 공고일 이전에 계약하고 계약금을 냈고, 그날 세대가 무주택이었어요.",
      source: `${SRC_154_1} 제5호`,
    };
  return { required: true, reason: "취득 당시 조정대상지역에 있는 주택이라 2년 거주가 필요해요.", source: SRC_154_1 };
}

/**
 * 임대사업자 등록 주택의 거주 요건 면제(구 시행령 제154조 제1항 제4호).
 * 세무서 사업자등록과 민간임대주택법 임대사업자등록을 한 주택은 거주기간 제한을 받지 않았어요.
 */
export const RENTAL_RESIDENCE_WAIVER = {
  /** 양도일 기준 시작(대통령령 제28293호 시행) */
  from: "2017-09-19",
  /** 이날 전 양도분까지는 종전 규정 그대로(대통령령 제30395호 부칙 제38조 제1항) */
  deletedFrom: "2020-02-11",
  /** 이날 이전에 사업자등록과 임대사업자 등록을 신청했으면 삭제 뒤 양도해도 종전 규정(같은 부칙 제38조 제2항) */
  grandfatherApplyBy: "2019-12-16",
  /** 이날 이후 맺거나 갱신한 임대차계약부터 임대료 증가율 5% 요건(대통령령 제29523호 부칙 제6조) */
  rentCapFrom: "2019-02-12",
  source:
    "구 소득세법 시행령 제154조 제1항 제4호(2017.9.19. 신설, 2019.2.12. 개정, 2020.2.11. 삭제), 대통령령 제30395호 부칙 제38조",
  note: "임대의무기간 중 양도하면 면제되지 않아요(당시 제4호 단서).",
} as const;

/** 임대사업자 등록으로 거주 요건이 면제되는 양도인지. applyDate 는 두 등록을 신청한 날 */
export function rentalResidenceWaiverOn(saleDate: string, applyDate: string): boolean {
  const w = RENTAL_RESIDENCE_WAIVER;
  if (saleDate < w.from) return false;
  if (saleDate < w.deletedFrom) return applyDate <= saleDate;
  return applyDate <= w.grandfatherApplyBy;
}

/** 계약 후 용도변경해 양도하면 매매계약일 현재로 1주택을 판정(시행령 제154조 제1항·제159조의4). 이날 이후 매매계약분부터 */
export const USE_CHANGE_CONTRACT_BASIS_FROM = "2025-02-28";
export const USE_CHANGE_CONTRACT_BASIS_SOURCE =
  "소득세법 시행령 제154조 제1항·제159조의4(대통령령 제35349호 부칙 제13조: 시행 이후 매매계약을 체결하는 경우부터)";

/* ───────── 보유기간 재기산 (구 시행령 제154조 제5항 단서) ───────── */

/**
 * 2주택 이상 세대가 1주택 외의 주택을 모두 처분한 경우, 1주택이 된 날부터 보유기간을 다시 세던 규정.
 * 양도일이 이 기간이면 적용돼요.
 */
export const HOLDING_RESTART = {
  from: "2021-01-01",
  to: "2022-05-09",
  /** 처분에 증여·용도변경이 들어간 날(이날 이후 증여·용도변경분부터). 그 전에는 양도만 */
  giftAndUseChangeFrom: "2021-02-17",
  source:
    "구 소득세법 시행령 제154조 제5항 단서(대통령령 제29523호 부칙 제1조 제3호 2021.1.1. 시행·제2조 제2항, 대통령령 제31442호 부칙 제9조, 대통령령 제32654호 부칙 제2조: 2022.5.10. 이후 양도분부터 삭제)",
  note: "일시적 2주택(제155조·제155조의2·제156조의2·제156조의3)에 해당하는 2주택은 재기산 대상에서 빠졌어요. 다만 다주택 세대가 1주택만 남긴 뒤 새로 사서 일시적 2주택이 된 경우는 빠지지 않았어요.",
} as const;

/** 양도일에 보유기간 재기산 규정이 살아 있는지 */
export function holdingRestartOn(saleDate: string): boolean {
  return HOLDING_RESTART.from <= saleDate && saleDate <= HOLDING_RESTART.to;
}

/** 이 주택을 팔기 직전에 세대가 마지막으로 처분한 다른 주택(조합원입주권 포함)의 처분 종류 */
export type DisposalKind =
  /** 일반 주택·조합원입주권·분양권을 과세로 양도 */
  | "taxedSale"
  /** 증여(2021.2.17. 이후분만 처분으로 봄) */
  | "gift"
  /** 주택 외 용도로 용도변경(2021.2.17. 이후분만 처분으로 봄) */
  | "useChange"
  /** 일시적 2주택 등 특례로 비과세 양도 */
  | "exemptSale"
  /**
   * 다주택 판정에서 빠지는 주택의 처분: 조세특례제한법상 소유주택으로 보지 않는 주택, 상속주택·공동상속 소수지분
   * (제155조 제2항·제3항), 장기임대주택(제155조 제20항). 각 특례 요건을 갖춘 주택만 해당해요. 상속주택을 먼저 취득하고
   * 일반주택을 나중에 산 경우, 임대 등록을 폐업한 경우처럼 요건이 빠지면 taxedSale 로 넣어요
   * (조심 2025전0555, 조심 2024중3784).
   */
  | "specialHouse"
  /** 일시적 2주택(종전·신규 2채만 보유)에서 신규 주택을 먼저 과세로 양도. 해석이 갈려요 */
  | "tempTwoNewHouseSold"
  /** 멸실 */
  | "demolition"
  /** 배우자에게 증여한 뒤 이혼 */
  | "spouseGiftThenDivorce";

export type HoldingRestartInput = {
  /** 양도하는 주택의 양도일(잔금일 등 소득세법 제98조의 양도 시기) */
  saleDate: string;
  /** 직전 처분. 다주택이었던 적이 없으면 비워요 */
  lastDisposal?: { date: string; kind: DisposalKind };
  /**
   * 직전 처분 뒤 남은 주택들이 일시적 2주택(제155조 제1항, 제156조의2 등)이고 그중 종전 주택을 양도하는 경우,
   * 신규 주택(입주권) 취득일. 최종 1주택 상태로 양도하면 비워요.
   */
  tempTwoNewAcqDate?: string;
};

export type HoldingRestartVerdict = {
  /** 보유기간(취득 당시 조정대상지역이면 거주기간도)을 다시 세는지. check=해석이 갈려 확인 필요 */
  restart: boolean | "check";
  /** 다시 세는 경우 시작일 */
  startDate?: string;
  reason: string;
  /** 근거. 회신은 기획재정부·국세청의 조문 해석 */
  source: string;
  /** 판정과 별도로 꼭 알려야 할 쟁점 */
  caution?: string;
};

/**
 * 2주택 세대가 신규 주택을 사서 3주택이 됐다가 1채를 처분해 2주택이 된 경우.
 * 대법원은 일시적 2주택 특례(제155조 제1항) 대상 자체가 아니라고 봤어요. 기획재정부 회신(재산세제과-953)은
 * 특례가 적용될 수 있다는 전제에서 보유기간만 다시 세도록 했어요. 사건은 2021년 양도분(구 시행령)이고,
 * 조문 문언("국내에 1주택을 소유한 1세대가 ... 신규 주택을 취득함으로써 일시적으로 2주택이 된 경우")은 지금도 같아요.
 * 재기산 규정이 없어진 2022.5.10. 이후 양도분에 같은 결론을 낸 판결은 확인하지 못했어요.
 */
export const THREE_TO_TWO_CAUTION =
  "3주택이었다가 1채를 처분해 2주택이 된 경우는 일시적 2주택 특례 대상이 아니라는 대법원 판결이 있어요(대법원 2025.2.13. 선고 2024두55426). 과세관청 회신(기획재정부 재산세제과-953)과 결론이 달라 비과세가 부인될 수 있어요.";

const MOEF_194 = "기획재정부 재산세제과-194(2020.2.18.)";
const MOEF_1132 = "기획재정부 재산세제과-1132(2020.12.24.)";
const MOEF_953 = "기획재정부 재산세제과-953(2021.11.2.)";
const MOEF_35 = "기획재정부 재산세제과-35(2021.1.14.)";

/** 재기산 사유가 아닌 처분과 그 근거 회신 */
const NO_RESTART_KINDS: Partial<Record<DisposalKind, [reason: string, source: string]>> = {
  exemptSale: [
    "직전 주택을 일시적 2주택 등 특례로 비과세 양도했어요.",
    `${MOEF_194} 쟁점3·4·6, 국세청 서면-2021-부동산-7660(2022.4.7.), 사전-2021-법령해석재산-1805(2021.12.24.), 서면-2021-부동산-0770(2021.9.8.)`,
  ],
  specialHouse: [
    "직전에 처분한 주택이 다주택 판정에서 빠지는 주택(조특법 특례주택, 상속주택, 장기임대주택)이에요.",
    "기획재정부 재산세제과-895(2022.8.5.), 재산세제과-1049(2022.8.25.), 재산세제과-236(2023.2.10.), 조심 2022서5805(2023.4.18. 취소)",
  ],
  demolition: [
    "멸실은 처분(양도·증여·용도변경)이 아니에요.",
    "국세청 사전-2021-법령해석재산-1098(2021.12.24.), 사전-2021-법규재산-0957(2022.5.24.)",
  ],
  spouseGiftThenDivorce: ["배우자에게 증여한 뒤 이혼한 경우예요.", "기획재정부 재산세제과-863(2022.8.2.)"],
};

const COURT_RESTART =
  "조심 2023구6875(2023.8.10.), 조심 2023부0132(2023.5.30.), 조심 2025부3723(2026.2.5.), 대구고등법원 2024누11892(2024.12.6.), 서울행정법원 2024구단60537(2025.1.8.)";

/**
 * 보유기간 재기산 판정. 조문(구 제154조 제5항 단서)에 기획재정부·국세청 회신을 반영했어요.
 * - 직전 처분이 2020.12.31. 이전이면 취득일부터(재산세제과-1132, 953 사례1·질의2, 국세청 사전-2021-법령해석재산-1427 등)
 * - 2021.1.1. 이후 과세 양도(2021.2.17. 이후 증여·용도변경 포함)로 최종 1주택이 되면 처분일부터(재산세제과-194 쟁점5·7,
 *   조세정책과-1225). 조합원입주권 양도도 같아요(국세청 서면-2021-법령해석재산-0565)
 * - 처분 뒤 남은 주택이 일시적 2주택이면 그 종전 주택도 처분일부터. 다만 신규 주택을 2020.12.31. 이전에 취득한 경우는
 *   2021.11.2. 이후 양도분부터(재산세제과-953 사례2·3, 국세청 서면-2022-부동산-5347: 계약이 아니라 양도일 기준)
 * - 비과세 양도, 특례주택 처분, 멸실, 배우자 증여 후 이혼은 재기산 사유가 아님(NO_RESTART_KINDS)
 * - 일시적 2주택의 신규 주택을 먼저 과세 양도한 경우는 해석이 갈려 check: 기획재정부 재산세제과-678(2023.5.10.)은
 *   취득일부터, 조심 2023광10149(2024.2.1.)·광주지방법원 2024구합11921(2024.9.26.)은 신규 주택 양도일부터
 * - 3주택에서 1채를 처분해 남은 2주택은 대법원 2024두55426이 일시적 2주택 특례 대상이 아니라고 봄(caution)
 * - 재기산하면 거주기간도 새로 셈(재산세제과-35)
 */
export function holdingRestart(i: HoldingRestartInput): HoldingRestartVerdict {
  const no = (reason: string, source: string = HOLDING_RESTART.source): HoldingRestartVerdict => ({ restart: false, reason, source });
  if (!holdingRestartOn(i.saleDate)) return no("양도일이 재기산 규정 적용 기간(2021.1.1.~2022.5.9.)이 아니에요.");
  const d = i.lastDisposal;
  if (!d) return no("다른 주택을 처분해 1주택이 된 경우가 아니에요.");
  const skip = NO_RESTART_KINDS[d.kind];
  if (skip) return no(skip[0], skip[1]);
  if (d.date < HOLDING_RESTART.from)
    return no("2020.12.31. 이전에 다른 주택을 모두 처분했어요.", i.tempTwoNewAcqDate ? `${MOEF_953} 사례1·질의2` : MOEF_1132);
  if ((d.kind === "gift" || d.kind === "useChange") && d.date < HOLDING_RESTART.giftAndUseChangeFrom)
    return no("2021.2.17. 전의 증여·용도변경은 처분으로 보지 않았어요.", "대통령령 제31442호 부칙 제9조");
  if (d.kind === "tempTwoNewHouseSold")
    return {
      restart: "check",
      startDate: d.date,
      reason:
        "일시적 2주택에서 신규 주택을 먼저 과세로 양도한 경우예요. 과세관청 회신은 취득일부터, 심판례·판결은 신규 주택 양도일부터 세도록 해 결론이 갈려요.",
      source:
        "납세자 측: 기획재정부 재산세제과-678(2023.5.10.) / 과세 측: 조심 2023광10149(2024.2.1.), 광주지방법원 2024구합11921(2024.9.26.)",
    };
  // 신규 주택을 가진 채로 다른 주택을 처분했으면 한때 3주택 이상이었던 세대
  const caution = i.tempTwoNewAcqDate && i.tempTwoNewAcqDate <= d.date ? THREE_TO_TWO_CAUTION : undefined;
  if (i.tempTwoNewAcqDate && i.tempTwoNewAcqDate < HOLDING_RESTART.from && i.saleDate < "2021-11-02")
    return {
      ...no("신규 주택을 2020.12.31. 이전에 취득했고 2021.11.2. 전에 양도했어요.", `${MOEF_953} 사례2 단서, ${MOEF_194} 쟁점1`),
      caution,
    };
  return {
    restart: true,
    startDate: d.date,
    reason: "다른 주택을 처분해 1주택(또는 2주택)이 된 날부터 보유기간을 다시 세요. 거주 요건이 있으면 거주기간도 다시 세요.",
    source: `${HOLDING_RESTART.source}, ${i.tempTwoNewAcqDate ? `${MOEF_953} 사례2·3` : `${MOEF_194} 쟁점5·7, ${MOEF_35}`}, ${COURT_RESTART}`,
    caution,
  };
}

/** 비주택을 주택으로 바꾼 경우 주거용으로 쓴 날부터 보유기간을 세는 규정(제154조 제5항 단서) 시행일 */
export const CONVERTED_HOUSE_HOLDING_FROM = "2024-02-29";

/* ───────── 일시적 2주택 처분기한 (시행령 제155조 제1항) ───────── */

/** 종전 주택을 취득한 날부터 이 햇수가 지난 뒤 신규 주택을 취득해야 해요. 2017년 이후 바뀌지 않았어요 */
export const TEMP_TWO_MIN_GAP_YEARS = 1;

export type TempTwoInput = {
  /** 종전 주택 양도일 */
  saleDate: string;
  /** 신규 주택 취득일 */
  newAcqDate: string;
  /** 신규 주택(취득할 수 있는 권리 포함) 매매계약을 맺고 계약금을 낸 날 */
  newContractDate?: string;
  /**
   * 종전 주택이 조정대상지역에 있는 상태에서 조정대상지역에 있는 신규 주택을 취득했는지.
   * 조정대상지역 공고일 이전에 신규 주택을 취득했거나 계약하고 계약금을 낸 경우는 false 로 넣어요(조문 괄호).
   */
  bothAdjusted: boolean;
};

export type TempTwoRule = {
  /** 신규 주택 취득일부터 종전 주택을 양도해야 하는 기한(년) */
  years: 1 | 2 | 3;
  /** 신규 주택 취득일부터 1년 안에 세대 전원 이사·전입신고도 필요한지 */
  moveInWithinYear: boolean;
  source: string;
  note?: string;
};

const SRC_155_1 = "소득세법 시행령 제155조 제1항";

/** 일시적 2주택 처분기한. 수록 전 양도일이면 null */
export function tempTwoHouseRule(i: TempTwoInput): TempTwoRule | null {
  if (i.saleDate < EXEMPTION_HISTORY_FROM) return null;
  const three = (source: string, note?: string): TempTwoRule => ({ years: 3, moveInWithinYear: false, source, note });
  const two = (source: string): TempTwoRule => ({ years: 2, moveInWithinYear: false, source });
  if (!i.bothAdjusted) return three(SRC_155_1);

  // 부칙의 "취득하거나 계약하고 계약금을 지급한 날" 가운데 이른 날
  const base = i.newContractDate && i.newContractDate < i.newAcqDate ? i.newContractDate : i.newAcqDate;
  const s = i.saleDate;

  if (base <= "2018-09-13") return three(`${SRC_155_1}, 대통령령 제29242호 부칙 제2조 제2항(2018.9.13. 이전 취득·계약분은 종전 규정)`);
  // 2023.1.12. 이후 양도분은 지역과 관계없이 3년, 2026.10.1. 개정 전까지
  const after2023 = (): TempTwoRule =>
    base >= "2026-08-04" && s >= "2026-10-01"
      ? two(`${SRC_155_1} 제1호(대통령령 제36737호 부칙 제2조: 2026.8.4. 이후 신규 주택 취득 + 2026.10.1. 이후 양도)`)
      : three(
          `${SRC_155_1}(대통령령 제33267호 부칙 제8조: 2023.1.12. 이후 양도분)`,
          s >= "2026-10-01" ? "2026.8.3. 이전 취득·계약분이라 종전 3년이에요(대통령령 제36737호 부칙 제2조 제2항)." : undefined,
        );
  if (s >= "2023-01-12") return after2023();
  if (s < "2018-10-23") return three(`${SRC_155_1}(2018.10.23. 개정 전), 대통령령 제29242호 부칙 제2조 제1항`);
  if (base <= "2019-12-16" || s < "2020-02-11")
    return two(`구 ${SRC_155_1}(대통령령 제29242호, 2018.10.23. 이후 양도분), 대통령령 제30395호 부칙 제15조 제2항`);
  if (s <= "2022-05-09")
    return {
      years: 1,
      moveInWithinYear: true,
      source: `구 ${SRC_155_1} 제2호(대통령령 제30395호 부칙 제15조: 2020.2.11. 이후 양도, 2019.12.17. 이후 취득·계약분)`,
      note: "신규 주택 취득일 현재 기존 임차인이 살고 있고 임대차 종료일이 취득일부터 1년 뒤면, 두 기한이 임대차 종료일까지(취득일부터 최대 2년)로 늘었어요.",
    };
  return two(`구 ${SRC_155_1} 제2호(대통령령 제32654호 부칙 제3조: 2022.5.10. 이후 종전 주택 양도분, 전입 요건 삭제)`);
}

/* ───────── 동거봉양·혼인 합가 기한 (시행령 제155조 제4항·제5항) ───────── */

export const PARENT_SUPPORT_MERGE: Span<{ years: number }>[] = [
  { from: "2017-01-01", to: "2018-02-12", years: 5, source: "구 소득세법 시행령 제155조 제4항(2018.2.13. 개정 전)" },
  {
    from: "2018-02-13",
    to: null,
    years: 10,
    source: "소득세법 시행령 제155조 제4항(대통령령 제28637호 부칙 제2조 제2항: 시행 이후 양도분)",
    note: "2019.2.12.부터 중증질환 등으로 요양급여를 받는 60세 미만 직계존속도 포함돼요(제4항 제3호, 대통령령 제29523호 부칙 제2조 제2항).",
  },
];

export const MARRIAGE_MERGE: Span<{ years: number }>[] = [
  { from: "2017-01-01", to: "2024-11-11", years: 5, source: "구 소득세법 시행령 제155조 제5항(2024.11.12. 개정 전)" },
  {
    from: "2024-11-12",
    to: null,
    years: 10,
    source: "소득세법 시행령 제155조 제5항(대통령령 제34990호 부칙 제2조: 시행 이후 양도분)",
  },
];

/** 동거봉양으로 세대를 합친 날부터 먼저 양도해야 하는 기한(년). 수록 전이면 null */
export function parentSupportYearsOn(saleDate: string): number | null {
  return spanOn(PARENT_SUPPORT_MERGE, saleDate)?.years ?? null;
}

/** 혼인한 날부터 먼저 양도해야 하는 기한(년). 수록 전이면 null */
export function marriageYearsOn(saleDate: string): number | null {
  return spanOn(MARRIAGE_MERGE, saleDate)?.years ?? null;
}

/* ───────── 장기보유특별공제 표2의 거주 요건 (시행령 제159조의4, 구 제159조의3) ───────── */

/** 이날 이후 양도분부터, 보유기간 중 2년 이상 거주해야 1세대 1주택 공제율 표(표2)를 써요 */
export const LTD_TABLE2_RESIDENCE_FROM = "2020-01-01";
export const LTD_TABLE2_RESIDENCE_YEARS = 2;
export const LTD_TABLE2_RESIDENCE_SOURCE =
  "소득세법 시행령 제159조의4(구 제159조의3, 대통령령 제29242호 부칙 제1조 단서 2020.1.1. 시행·제3조 시행일 이후 양도분)";

/** 양도일에 표2 적용에 필요한 거주 햇수. 요건이 없던 때는 0, 수록 전이면 null */
export function ltdTable2ResidenceYearsOn(saleDate: string): number | null {
  if (saleDate < EXEMPTION_HISTORY_FROM) return null;
  return saleDate >= LTD_TABLE2_RESIDENCE_FROM ? LTD_TABLE2_RESIDENCE_YEARS : 0;
}
