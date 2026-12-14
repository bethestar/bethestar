/**
 * 장부 의무 판정 — 간편장부대상자인지 복식부기의무자인지.
 *
 * 근거(2026-12-14 국가법령정보센터 현행본 확인)
 * - 소득세법 제160조①: 사업자는 복식부기 장부. ②③: 업종별 일정 규모 미만은 간편장부대상자, 그 외는 복식부기의무자.
 * - 소득세법 시행령 제208조⑤: 간편장부대상자
 *   1호 해당 과세기간에 신규로 사업을 개시한 사업자
 *   2호 직전 과세기간 수입금액(결정·경정으로 증가된 금액 포함, 사업용 유형자산 양도 수입금액 제외) 합계가
 *       가목 3억원 / 나목 1억5천만원 / 다목 7천500만원 에 미달하는 사업자
 *   단서: 제147조의2 사업자(의료업·수의업·약국)와 부가세법 시행령 제109조②7호 사업자(변호사업·세무사업 등 전문직)는 제외.
 * - 소득세법 시행규칙 제95조의2: 영세사업(욕탕업)은 1억5천만원.
 * - 소득세법 시행령 제208조⑦: 겸영·사업장 2 이상이면
 *   주업종 수입금액 + 주업종 외 업종 수입금액 × (주업종 기준금액 ÷ 그 업종 기준금액)
 *   주업종 = 수입금액이 가장 큰 업종.
 */

export type Group = "a" | "b" | "c" | "bath";

export const GROUP_LIMIT: Record<Group, number> = {
  a: 300_000_000,
  b: 150_000_000,
  c: 75_000_000,
  bath: 150_000_000,
};

export const GROUP_LABEL: Record<Group, string> = {
  a: "가목 3억원",
  b: "나목 1억5천만원",
  c: "다목 7천500만원",
  bath: "욕탕업 1억5천만원",
};

/** 영 제208조⑤2호 각 목의 업종(원문 순서). 고르면 기준금액이 정해진다. */
export const INDUSTRIES: { value: string; label: string; group: Group }[] = [
  { value: "agri", label: "농업·임업·어업", group: "a" },
  { value: "mining", label: "광업", group: "a" },
  { value: "trade", label: "도매·소매업(상품중개업 제외)", group: "a" },
  { value: "re-sale", label: "부동산매매업(영 제122조①)", group: "a" },
  { value: "etc-a", label: "그 밖에 나목·다목에 없는 사업", group: "a" },
  { value: "mfg", label: "제조업", group: "b" },
  { value: "food", label: "숙박·음식점업", group: "b" },
  { value: "utility", label: "전기·가스·증기·공기조절 공급업", group: "b" },
  { value: "water", label: "수도·하수·폐기물처리·원료재생업", group: "b" },
  { value: "build", label: "건설업(비주거용 건물 건설업 제외)", group: "b" },
  { value: "re-dev", label: "부동산 개발·공급업(주거용 건물 개발·공급업만)", group: "b" },
  { value: "transport", label: "운수·창고업", group: "b" },
  { value: "ict", label: "정보통신업", group: "b" },
  { value: "finance", label: "금융·보험업", group: "b" },
  { value: "broker", label: "상품중개업", group: "b" },
  { value: "rent", label: "부동산임대업(법 제45조②)", group: "c" },
  { value: "re-etc", label: "부동산업(부동산매매업 제외)", group: "c" },
  { value: "pro", label: "전문·과학·기술서비스업", group: "c" },
  { value: "facility", label: "사업시설관리·사업지원·임대서비스업", group: "c" },
  { value: "edu", label: "교육서비스업", group: "c" },
  { value: "health", label: "보건업·사회복지서비스업", group: "c" },
  { value: "arts", label: "예술·스포츠·여가 관련 서비스업", group: "c" },
  { value: "assoc", label: "협회·단체", group: "c" },
  { value: "repair", label: "수리·기타 개인서비스업", group: "c" },
  { value: "household", label: "가구내 고용활동", group: "c" },
  { value: "bath", label: "욕탕업(영세사업 특례)", group: "bath" },
];

export const industryGroup = (v: string): Group => INDUSTRIES.find((x) => x.value === v)?.group ?? "a";
export const industryLabel = (v: string) => INDUSTRIES.find((x) => x.value === v)?.label ?? v;

/** 단서로 늘 복식부기의무자가 되는 사업자 */
export type Always = "none" | "medical" | "pro";

export interface DutyInput {
  /** 판정할 과세기간(연도) */
  year: number;
  /** 그 해에 사업을 새로 시작했는지 */
  isNew: boolean;
  always: Always;
  /** 직전 과세기간 업종별 수입금액 */
  rows: { industry: string; amount: number }[];
}

export interface DutyResult {
  duty: "simple" | "double";
  /** 판정 이유 한 줄 */
  reason: string;
  /** 겸영 환산 수입금액(신규·전문직이면 null) */
  converted: number | null;
  limit: number | null;
  mainIndustry: string | null;
  steps: string[];
}

const won = (n: number) => Math.floor(n).toLocaleString("ko-KR");

export function judgeDuty(i: DutyInput): DutyResult {
  const steps: string[] = [];
  if (i.always !== "none") {
    const who = i.always === "medical" ? "의료업·수의업·약국(영 제147조의2)" : "전문직 사업자(부가가치세법 시행령 제109조②7호)";
    steps.push(`${who}은 수입금액과 관계없이 간편장부대상자에서 빠집니다(영 제208조⑤ 단서).`);
    return { duty: "double", reason: `${who} → 늘 복식부기의무자`, converted: null, limit: null, mainIndustry: null, steps };
  }
  if (i.isNew) {
    steps.push(`${i.year}년에 새로 사업을 시작했으면 그해는 간편장부대상자입니다(영 제208조⑤1호).`);
    steps.push(`${i.year + 1}년 의무는 ${i.year}년 수입금액으로 다시 판정합니다.`);
    return { duty: "simple", reason: "그해 신규 개시 → 간편장부대상자", converted: null, limit: null, mainIndustry: null, steps };
  }

  // 같은 업종을 두 줄로 넣었으면 합친다
  const byInd = new Map<string, number>();
  for (const r of i.rows) {
    if (!r.industry) continue;
    byInd.set(r.industry, (byInd.get(r.industry) ?? 0) + Math.max(0, Math.floor(r.amount || 0)));
  }
  const rows = [...byInd.entries()].map(([industry, amount]) => ({ industry, amount, limit: GROUP_LIMIT[industryGroup(industry)] }));
  if (rows.length === 0) {
    return { duty: "simple", reason: "수입금액을 넣어 주세요", converted: 0, limit: null, mainIndustry: null, steps };
  }
  // 주업종 = 수입금액이 가장 큰 업종(같으면 먼저 넣은 줄)
  const main = rows.reduce((m, r) => (r.amount > m.amount ? r : m), rows[0]);
  let converted = main.amount;
  steps.push(`주업종: ${industryLabel(main.industry)} ${won(main.amount)}원 (기준금액 ${won(main.limit)}원)`);
  for (const r of rows) {
    if (r === main) continue;
    // 영 제208조⑦: 주업종 외 수입금액 × (주업종 기준금액 ÷ 그 업종 기준금액)
    const add = (r.amount * main.limit) / r.limit;
    converted += add;
    steps.push(`+ ${industryLabel(r.industry)} ${won(r.amount)}원 × (${won(main.limit)} ÷ ${won(r.limit)}) = ${won(add)}원`);
  }
  if (rows.length > 1) steps.push(`환산 수입금액 합계 ${won(converted)}원 (영 제208조⑦)`);
  const simple = converted < main.limit;
  steps.push(`${won(converted)}원 ${simple ? "<" : "≥"} 기준금액 ${won(main.limit)}원 → ${simple ? "미달이라 간편장부대상자" : "미달이 아니라 복식부기의무자"}`);
  return {
    duty: simple ? "simple" : "double",
    reason: simple ? `${i.year - 1}년 수입금액이 기준금액 미달` : `${i.year - 1}년 수입금액이 기준금액 이상`,
    converted,
    limit: main.limit,
    mainIndustry: main.industry,
    steps,
  };
}
