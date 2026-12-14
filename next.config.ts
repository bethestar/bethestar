import type { NextConfig } from "next";

// 검색엔진 노출 스위치. src/lib/siteIndexing.ts 와 같은 환경변수를 본다 (오픈 때 SITE_INDEXING=on).
const siteIndexable = process.env.SITE_INDEXING === "on";

const nextConfig: NextConfig = {
  devIndicators: false,
  // 오픈 전: 모든 응답(페이지·API·이미지·robots.txt 포함)에 X-Robots-Tag 를 붙여 색인을 막는다.
  async headers() {
    if (siteIndexable) return [];
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
    ];
  },
  // 조문별 판례 색인은 서버에서 파일로 읽는다 (src/lib/lawPrecs.ts). 하루 갱신(ISR)·API 에서도 읽히게 함께 싣는다.
  outputFileTracingIncludes: {
    "/api/law-precs": ["./src/data/law-precs/**/*.json"],
    "/tax/**": ["./src/data/law-precs/**/*.json"],
  },
};

export default nextConfig;
