import LaborContractForm from "@/components/calc/LaborContractForm";

export const metadata = {
  title: "근로계약서 작성기 | 세무인",
  description: "법정 명시사항을 빠짐없이 채우는 근로계약서 — 정규·기간제·단시간, 최저임금·휴게시간 점검, 인쇄·PDF·한글 저장",
};

export default function LaborContractPage() {
  return <LaborContractForm />;
}
