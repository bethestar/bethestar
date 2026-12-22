import { CURRENCIES, FX_USES } from "@/lib/calc/fx";

/** 한 건·여러 건 화면이 같이 쓰는 문구와 선택지 */
export const FX_NOTES = [
  "환율은 한국수출입은행 환율 API가 주는 서울외국환중개 매매기준율입니다. 신고 전에 서울외국환중개(smbs.biz) 고시 환율과 대조하세요.",
  "기준일이 토·일요일·공휴일이면 직전 고시일 환율을 씁니다. 기본통칙은 외화자산·부채의 발생일에 관한 규정이고, 다른 세목에도 같은 방법을 쓰는 것은 해석입니다.",
  "원 미만은 버립니다. 엔·루피아는 100단위로 고시돼 100으로 나눕니다.",
  "해외주식 양도는 현행 조문의 적용 경로를 확인하지 못해 용도에 넣지 않았습니다. 수입물품의 관세 과세가격은 관세청 과세환율을 쓰므로 이 도구로 계산하지 않습니다.",
  "2026년 12월 23일 국가법령정보센터 현행 조문으로 확인했습니다.",
];

export const USE_OPTIONS = FX_USES.map((u) => ({ value: u.id, label: u.label }));
export const CUR_OPTIONS = CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} ${c.name}` }));
