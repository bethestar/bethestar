import type { ReactNode } from "react";

// 계산기 화면은 클라이언트 컴포넌트라 여기서 브라우저 탭 제목을 붙인다.
export const metadata = {
  title: "계산기·도구 | 세무인",
  description: "양도소득세·취득세·종합부동산세·업무용승용차 계산, 간이과세·장부 의무·상생임대 판정, 외화 환산, 월급 실수령액·퇴직정산·연말정산, 원천징수·월 마감·사업자 상태조회·계정과목 사전.",
};

export default function CalculatorLayout({ children }: { children: ReactNode }) {
  return children;
}
