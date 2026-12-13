import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { shiftDeadline } from "@/data/tax-tables/holidays";

/**
 * 다가오는 주요 세무 신고·납부 기한.
 * 근거 조문(현행, 2026-12-08 국가법령정보센터 확인):
 * - 원천세 납부: 징수일이 속하는 달의 다음 달 10일 (소득세법 제128조 제1항)
 * - 부가가치세 예정신고: 예정신고기간(1.1~3.31, 7.1~9.30) 종료 후 25일 이내 (부가가치세법 제48조 제1항)
 * - 부가가치세 확정신고: 과세기간 종료 후 25일 이내 (부가가치세법 제49조 제1항)
 * - 법인세 신고: 사업연도 종료일이 속하는 달의 말일부터 3개월 이내 (법인세법 제60조 제1항) — 12월 결산법인 기준 3.31
 * - 종합소득세 확정신고: 다음 연도 5.1~5.31 (소득세법 제70조 제1항)
 * - 종합부동산세: 12.1~12.15 (종합부동산세법 제16조 제1항·제3항)
 * 날짜는 한국 시간(UTC+9) 기준으로, 요청이 올 때 계산한다.
 * - 기한이 토·일요일, 공휴일·대체공휴일, 노동절이면 다음 날 (국세기본법 제5조 제1항). 공휴일 목록은 src/data/tax-tables/holidays.ts.
 */

interface Deadline {
  date: Date;
  label: string;
  moved: boolean;
  /** 미뤄진 이유 (예: "토요일", "설날") */
  why: string;
}

// 모든 날짜는 UTC 자정 값으로 다루고 getUTC* 로 읽는다(서버 시간대와 무관하게).
const ymd = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

function shiftWeekend(d: Date): { date: Date; moved: boolean; why: string } {
  const r = shiftDeadline(d.toISOString().slice(0, 10));
  return { date: new Date(`${r.date}T00:00:00Z`), moved: r.reasons.length > 0, why: [...new Set(r.reasons)].join("·") };
}

function upcoming(today: Date, count: number): Deadline[] {
  const list: Deadline[] = [];
  const y0 = today.getUTCFullYear();
  for (let y = y0; y <= y0 + 1; y++) {
    for (let m = 0; m < 12; m++) {
      const prev = m === 0 ? 12 : m;
      list.push({ ...shiftWeekend(ymd(y, m, 10)), label: `${prev}월분 원천세 납부` });
    }
    list.push({ ...shiftWeekend(ymd(y, 0, 25)), label: `부가가치세 ${y - 1}년 2기 확정신고·납부` });
    list.push({ ...shiftWeekend(ymd(y, 3, 25)), label: `부가가치세 ${y}년 1기 예정신고·납부` });
    list.push({ ...shiftWeekend(ymd(y, 6, 25)), label: `부가가치세 ${y}년 1기 확정신고·납부` });
    list.push({ ...shiftWeekend(ymd(y, 9, 25)), label: `부가가치세 ${y}년 2기 예정신고·납부` });
    list.push({ ...shiftWeekend(ymd(y, 2, 31)), label: `법인세 신고·납부 (12월 결산법인)` });
    list.push({ ...shiftWeekend(ymd(y, 4, 31)), label: `종합소득세 확정신고·납부` });
    list.push({ ...shiftWeekend(ymd(y, 11, 15)), label: `종합부동산세 납부` });
  }
  const start = ymd(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return list
    .filter((d) => d.date >= start)
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, count);
}

/** 한국 시간(UTC+9) 기준 오늘. connection() 뒤에서만 부른다. */
function koreaToday(): Date {
  return new Date(Date.now() + 9 * 60 * 60 * 1000);
}

const DAY = ["일", "월", "화", "수", "목", "금", "토"];

export default function TaxCalendar() {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-gray-900">다가오는 세무 일정</h2>
        <Link href="/close" className="shrink-0 text-sm font-semibold text-brand-600 hover:text-brand-700">
          월 마감 도우미 →
        </Link>
      </div>
      <Suspense fallback={<ul className="min-h-[220px]" />}>
        <CalendarList />
      </Suspense>
      <p className="mt-2 text-xs leading-relaxed text-gray-400">
        기한이 토·일요일, 공휴일·대체공휴일, 노동절이면 다음 날로 미뤄져요(국세기본법 제5조 제1항). 임시공휴일은 지정되면 반영해요.
      </p>
    </section>
  );
}

async function CalendarList() {
  await connection();
  const items = upcoming(koreaToday(), 6);
  return (
    <ul className="min-h-[220px]">
      {items.map((d) => (
        <li
          key={d.label + d.date.getTime()}
          className="grid grid-cols-[76px_minmax(0,1fr)] gap-3 border-b border-gray-100 py-3 last:border-0"
        >
          <span className="whitespace-nowrap text-[15px] font-bold text-brand-600">
            {d.date.getUTCMonth() + 1}.{d.date.getUTCDate()}
            <span className="ml-1 text-xs font-medium text-gray-400">({DAY[d.date.getUTCDay()]})</span>
          </span>
          <span className="text-[15px] text-gray-800">
            {d.label}
            {d.moved && <span className="ml-1 text-xs text-gray-400">· {d.why}이라 미뤄짐</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
