import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import YearendBoard from "@/components/yearend/YearendBoard";
import YearendGuide from "@/components/yearend/YearendGuide";
import { YEAREND_YEAR } from "@/lib/yearend";

export const metadata = {
  title: "연말정산 진행판 | 세무인",
  description: "직원별 간소화 자료 일괄제공 동의·공제신고서·추가 서류를 한 표에서 체크하고, 명단 등록·동의 기한을 D-day로 챙겨요.",
};

/** 한국 시간(UTC+9) 기준 오늘 YYYY-MM-DD. connection() 뒤에서만 부른다. */
function koreaToday(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default function YearendPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-extrabold text-gray-900">연말정산 진행판</h1>
        <p className="mt-1 text-sm text-gray-500">
          {YEAREND_YEAR}년 귀속 연말정산, 직원별로 동의·공제신고서·서류를 받았는지 체크하고 기한을 챙기세요.
        </p>
        <Suspense fallback={<div className="mt-6 min-h-[480px]" />}>
          <Body />
        </Suspense>
        <p className="mt-6 text-xs leading-relaxed text-gray-400">
          일정은 국세청 안내와 소득세법 조문 기준이에요. 세무인은 진행 관리만 돕고 신고·제출은 하지 않아요. 매달 기한은{" "}
          <Link href="/close" className="underline hover:text-gray-600">
            월 마감 도우미
          </Link>
          에서 볼 수 있어요.
        </p>
      </div>
    </div>
  );
}

async function Body() {
  await connection();
  return (
    <div className="mt-6">
      <YearendGuide />
      <YearendBoard today={koreaToday()} />
    </div>
  );
}
