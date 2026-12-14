import "server-only";
import { MAX_PER_CALL, toBizStatus, type BizStatus } from "./bizStatus";

const RAW = (process.env.DATA_GO_KR_API_KEY ?? "").trim();
// 포털은 같은 키를 "인코딩"·"디코딩" 두 모양으로 보여 준다. 인코딩 모양(%)이 들어와도 한 번만 인코딩되게 푼다.
const KEY = RAW.includes("%") ? decodeURIComponent(RAW) : RAW;
const URL_BASE = "https://api.odcloud.kr/api/nts-businessman/v1/status";

export const bizStatusConfigured = Boolean(KEY);

export class BizStatusError extends Error {}

async function callOnce(bNos: string[]): Promise<BizStatus[]> {
  const res = await fetch(`${URL_BASE}?${new URLSearchParams({ serviceKey: KEY })}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ b_no: bNos }),
    cache: "no-store",
  });
  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BizStatusError(`응답을 읽지 못했어요 (HTTP ${res.status})`);
  }
  if (!res.ok || json.status_code !== "OK") {
    // 키·주소는 넣지 않고 사유 코드만 보인다.
    const code = typeof json.status_code === "string" ? json.status_code : typeof json.msg === "string" ? json.msg : `HTTP ${res.status}`;
    throw new BizStatusError(`국세청 조회 오류: ${code.slice(0, 80)}`);
  }
  const data = Array.isArray(json.data) ? (json.data as Record<string, unknown>[]) : [];
  return data.map(toBizStatus);
}

/** 100개씩 나눠 부르고, 요청한 순서대로 돌려준다. */
export async function lookupBizStatus(bNos: string[]): Promise<BizStatus[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < bNos.length; i += MAX_PER_CALL) chunks.push(bNos.slice(i, i + MAX_PER_CALL));
  const results = await Promise.all(chunks.map(callOnce));
  const byNo = new Map(results.flat().map((r) => [r.bNo, r]));
  return bNos.map(
    (b) =>
      byNo.get(b) ?? { bNo: b, sttCd: "", stt: "", taxTypeCd: "", taxType: "결과 없음", endDt: "", taxTypeChangeDt: "", invoiceApplyDt: "", rbfTaxType: "", utcc: false },
  );
}
