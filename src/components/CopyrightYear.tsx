"use client";

import { useEffect, useState } from "react";

// 정적 생성 페이지는 빌드한 해의 연도가 HTML에 들어가므로,
// 브라우저에서 한 번 더 현재 연도로 맞춘다(해가 바뀌고 재배포가 없어도 맞게 나옴).
// 첫 렌더는 서버가 준 연도를 그대로 써서 hydration 불일치를 피한다.
export default function CopyrightYear({ initialYear }: { initialYear: number }) {
  const [year, setYear] = useState(initialYear);
  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);
  return <>{year}</>;
}
