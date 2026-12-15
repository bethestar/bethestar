import AccountBrowser from "@/components/accounts/AccountBrowser";
import { SOURCES } from "@/data/accounts/standardAccounts";

export const metadata = {
  title: "계정과목·코드 사전 | 세무인",
  description: "법인세 신고 표준재무상태표·표준손익계산서(일반법인용)의 계정과목과 코드를 이름이나 번호로 찾아보세요.",
};

export default function AccountsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-extrabold text-gray-900">계정과목·코드 사전</h1>
        <p className="mt-1 text-sm text-gray-500">법인세 신고 때 내는 표준재무상태표·표준손익계산서의 계정과목과 코드예요.</p>
        <div className="mt-6">
          <AccountBrowser />
        </div>
        <div className="mt-8 space-y-1 text-xs leading-relaxed text-gray-400">
          <p>
            출처: {SOURCES.bs.form} {SOURCES.bs.title} (개정 {SOURCES.bs.revised}), {SOURCES.is.form} {SOURCES.is.title} (개정 {SOURCES.is.revised}).
            금융·보험·증권업 법인용 서식은 코드가 달라 여기 넣지 않았어요.
          </p>
          <p>서식 작성방법에 따라, 회사 계정과목과 같은 이름이 없으면 해당 항목의 &quot;기타&quot;란에 적어요.</p>
          <p>법인세법 조문 표시는 조문 제목에 그 계정 이름이 들어 있는 것만 달았어요. 세무조정 여부는 각 조문을 확인하세요.</p>
        </div>
      </div>
    </div>
  );
}
