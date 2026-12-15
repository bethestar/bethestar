import type { ReactNode } from "react";

// 계산기 화면은 클라이언트 컴포넌트라 여기서 브라우저 탭 제목을 붙인다.
export const metadata = {
  title: "계산기 | 세무인",
  description: "업무용승용차 비용, 4대보험 퇴직정산, 월급 실수령액, 장부 의무·간이과세 판정, 종합부동산세, 취득세 계산기.",
};

export default function CalculatorLayout({ children }: { children: ReactNode }) {
  return children;
}
