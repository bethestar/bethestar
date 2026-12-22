import type { NextConfig } from "next";

// 검색엔진 노출 스위치. src/lib/siteIndexing.ts 와 같은 환경변수를 본다 (오픈 때 SITE_INDEXING=on).
const siteIndexable = process.env.SITE_INDEXING === "on";
// 대표 주소의 호스트. src/lib/siteIndexing.ts 의 SITE_HOST 와 같은 값이다.
const SITE_HOST = "www.semuin.co.kr";

const nextConfig: NextConfig = {
  // 오픈 전: 모든 응답(페이지·API·이미지·robots.txt 포함)에 X-Robots-Tag 를 붙여 색인을 막는다.
  // 오픈 뒤에도 두 가지는 계속 막는다.
  //  - 대표 주소(www.semuin.co.kr)가 아닌 호스트: bethestar.vercel.app 은 운영과 같은 배포라 그대로 두면
  //    같은 화면이 두 주소로 검색에 올라간다. 크론·점검 도구가 이 주소를 쓰므로 넘기지 않고 noindex 만 붙인다.
  //  - /api: 화면이 아니라 자료 응답이다. (화면을 그릴 때 필요하므로 robots.txt 로 수집을 막지는 않는다.)
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }];
    if (!siteIndexable) return [{ source: "/:path*", headers: noindex }];
    return [
      { source: "/:path*", missing: [{ type: "host", value: SITE_HOST }], headers: noindex },
      { source: "/api/:path*", headers: noindex },
    ];
  },
  // 조문별 판례 색인은 서버에서 파일로 읽는다 (src/lib/lawPrecs.ts). 하루 갱신(ISR)·API 에서도 읽히게 함께 싣는다.
  outputFileTracingIncludes: {
    "/api/law-precs": ["./src/data/law-precs/**/*.json"],
    "/tax/**": ["./src/data/law-precs/**/*.json"],
  },
};

export default nextConfig;
