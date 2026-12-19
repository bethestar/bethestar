import DemoPlayer from "@/components/guide/DemoPlayer";

export const metadata = { title: "사용법 | 세무인" };

// 첫 방문자 시연(홈 한 줄 안내의 창)과 같은 내용을 펼쳐 둔 화면. 푸터 "사용법"에서 들어온다.
export default function GuidePage() {
  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <h1 className="text-2xl font-bold text-gray-900">세무인 사용법</h1>
      <p className="mt-1 text-sm text-gray-500">법령 읽기·계산·조회·묻고 답하기·놓치지 않기, 주요 기능을 시연으로 보여 드려요.</p>
      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <DemoPlayer keyboard />
      </div>
    </div>
  );
}
