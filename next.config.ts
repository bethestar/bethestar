import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 조문별 판례 색인은 서버에서 파일로 읽는다 (src/lib/lawPrecs.ts). 하루 갱신(ISR)·API 에서도 읽히게 함께 싣는다.
  outputFileTracingIncludes: {
    "/api/law-precs": ["./src/data/law-precs/**/*.json"],
    "/tax/**": ["./src/data/law-precs/**/*.json"],
  },
};

export default nextConfig;
