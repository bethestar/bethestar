/**
 * 국세청 사업자등록 상태조회 (공공데이터포털 15081808 "국세청_사업자등록정보 진위확인 및 상태조회 서비스").
 * POST https://api.odcloud.kr/api/nts-businessman/v1/status?serviceKey=…  본문 {"b_no": ["0000000000", …]} (한 번에 100개까지)
 * 응답 항목 이름·코드표는 포털이 내놓은 명세(api-docs, BusinessStatus)에서 옮겼다(2026-12-14 확인).
 * 조회한 번호는 어디에도 저장하지 않는다(로그에도 남기지 않는다).
 */

export type BizStatus = {
  bNo: string;
  /** 01 계속사업자, 02 휴업자, 03 폐업자. 등록되지 않은 번호면 빈 값 */
  sttCd: string;
  stt: string;
  taxTypeCd: string;
  /** 등록되지 않았거나 삭제된 번호면 "국세청에 등록되지 않은 사업자등록번호입니다" */
  taxType: string;
  /** 폐업일 YYYY-MM-DD */
  endDt: string;
  /** 최근 과세유형 전환일 YYYY-MM-DD */
  taxTypeChangeDt: string;
  /** 세금계산서 적용일 YYYY-MM-DD */
  invoiceApplyDt: string;
  /** 직전 과세유형(99 해당없음이면 빈 값) */
  rbfTaxType: string;
  /** 단위과세 전환 폐업 여부 */
  utcc: boolean;
};

export const MAX_PER_CALL = 100;
export const MAX_PER_REQUEST = 1000;

/** 붙여 넣은 글에서 10자리 사업자등록번호를 뽑는다(하이픈·공백 무시, 같은 번호는 한 번만). 10자리가 아닌 덩어리는 따로 돌려준다. */
export function extractNumbers(text: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  // 줄·쉼표·탭·세미콜론으로 나눈 뒤, 한 덩어리 안의 숫자만 모은다(123-45-67890 → 1234567890).
  for (const chunk of text.split(/[\n\r,;\t]+/)) {
    const t = chunk.trim();
    if (!t) continue;
    const digits = t.replace(/\D/g, "");
    if (digits.length === 10) {
      if (!seen.has(digits)) {
        seen.add(digits);
        valid.push(digits);
      }
    } else if (digits.length > 0) {
      // 공백으로 여러 번호를 이어 쓴 경우
      const parts = t.split(/\s+/).map((p) => p.replace(/\D/g, ""));
      if (parts.length > 1 && parts.every((p) => p.length === 10 || p.length === 0)) {
        for (const p of parts) {
          if (!p || seen.has(p)) continue;
          seen.add(p);
          valid.push(p);
        }
      } else invalid.push(t.slice(0, 40));
    }
  }
  return { valid, invalid };
}

export const formatBNo = (b: string) => (/^\d{10}$/.test(b) ? `${b.slice(0, 3)}-${b.slice(3, 5)}-${b.slice(5)}` : b);

const s = (v: unknown) => (v === undefined || v === null ? "" : String(v).trim());
const ymd = (v: unknown) => {
  const t = s(v);
  return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : "";
};

export function toBizStatus(r: Record<string, unknown>): BizStatus {
  const rbfCd = s(r.rbf_tax_type_cd);
  return {
    bNo: s(r.b_no),
    sttCd: s(r.b_stt_cd),
    stt: s(r.b_stt),
    taxTypeCd: s(r.tax_type_cd),
    taxType: s(r.tax_type),
    endDt: ymd(r.end_dt),
    taxTypeChangeDt: ymd(r.tax_type_change_dt),
    invoiceApplyDt: ymd(r.invoice_apply_dt),
    rbfTaxType: rbfCd && rbfCd !== "99" ? s(r.rbf_tax_type) : "",
    utcc: s(r.utcc_yn) === "Y",
  };
}
