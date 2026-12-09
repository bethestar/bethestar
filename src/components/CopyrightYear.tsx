"use client";

import { useSyncExternalStore } from "react";

// 사이트를 연 해. 저작권 표시는 "© 2026" → 이후 "© 2026–현재연도".
const START_YEAR = 2026;

// 정적 생성 페이지는 빌드한 해의 연도가 HTML에 들어가므로,
// 브라우저에서는 현재 연도로 다시 그린다(해가 바뀌고 재배포가 없어도 맞게 나옴).
// hydration 때는 서버가 준 연도(initialYear)를 써서 불일치를 피한다.
const subscribe = () => () => {};
const currentYear = () => new Date().getFullYear();

export function formatYearRange(year: number) {
  return year > START_YEAR ? `${START_YEAR}–${year}` : `${START_YEAR}`;
}

export default function CopyrightYear({ initialYear }: { initialYear: number }) {
  const year = useSyncExternalStore(subscribe, currentYear, () => initialYear);
  return <>{formatYearRange(year)}</>;
}
