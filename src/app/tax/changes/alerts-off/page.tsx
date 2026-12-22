import UnsubscribeForm from "./UnsubscribeForm";

export const metadata = { title: "개정 알림 그만 받기 | 세무인", robots: { index: false } };

// 메일 속 '알림 그만 받기' 링크. 메일 앱의 링크 미리 열기로 지워지지 않도록 버튼을 눌러야 지운다(월 마감 알림 /close/alerts-off 와 같은 방식).
export default async function LawAlertsOffPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-16">
      <h1 className="text-xl font-extrabold text-gray-900">개정 알림 그만 받기</h1>
      <p className="mt-2 text-sm text-gray-500">버튼을 누르면 즐겨찾기 조문 개정 알림을 더 보내지 않고, 알림용으로 받은 이메일 주소를 지워요.</p>
      <UnsubscribeForm token={t ?? ""} />
    </div>
  );
}
