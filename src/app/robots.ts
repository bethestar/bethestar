import type { MetadataRoute } from "next";
import { siteIndexable } from "@/lib/siteIndexing";

// 오픈 전(SITE_INDEXING 이 on 이 아님): src/lib/siteIndexing.ts 참고.
// - 구글(Googlebot)은 2026-12-09 기준 이미 첫 화면을 색인했다. robots.txt 로 막으면 noindex 를 읽지 못해
//   검색 결과에 계속 남을 수 있으므로(Google 검색 센터 "noindex로 검색 색인 생성 차단하기"),
//   구글은 수집을 허용하고 페이지마다 noindex 로 빼게 한다.
// - 그 밖의 모든 로봇(네이버 Yeti, 다음 Daumoa 등)은 수집 자체를 막는다.
export default function robots(): MetadataRoute.Robots {
  if (!siteIndexable) {
    return {
      rules: [
        { userAgent: "Googlebot", allow: "/" },
        { userAgent: "*", disallow: "/" },
      ],
    };
  }
  return { rules: { userAgent: "*", allow: "/" } };
}
