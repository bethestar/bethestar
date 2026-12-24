import LtcgSaved from "@/components/calc/LtcgSaved";

export const metadata = {
  title: "같은 해 양도소득세 합산 | 세무인",
  description: "저장한 양도소득세 계산을 골라 같은 해에 판 부동산의 세액을 합산합니다.",
  robots: { index: false },
};

export default function LtcgSavedPage() {
  return <LtcgSaved />;
}
