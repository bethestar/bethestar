import type { MetadataRoute } from "next";
import { siteIndexable } from "@/lib/siteIndexing";

// 오픈 전(SITE_INDEXING 이 on 이 아님): src/lib/siteIndexing.ts 참고.
// - 구글(Googlebot)은 2026-12-09 기준 이미 첫 화면을 색인했다. robots.txt 로 막으면 noindex 를 읽지 못해
//   검색 결과에 계속 남을 수 있으므로(Google 검색 센터 "noindex로 검색 색인 생성 차단하기"),
//   구글은 수집을 허용하고 페이지마다 noindex 로 빼게 한다.
// - 그 밖의 모든 로봇(네이버 Yeti, 다음 Daumoa 등)은 수집 자체를 막는다.
// - 단 사이트 아이콘 파일은 허용한다. 브라우저 바로가기(삼성 인터넷 빠른 실행 등)가 아이콘을
//   서버에서 받아 갈 때 robots.txt 를 따르면 아이콘 대신 글자 아이콘이 나올 수 있어서다.
//   아이콘은 검색 노출과 무관하고, 모든 경로에 X-Robots-Tag noindex 가 붙는 것은 그대로다.
const ICON_PATHS = [
  "/favicon.ico",
  "/icon.png",
  "/apple-icon.png",
  "/apple-touch-icon.png",
  "/apple-touch-icon-precomposed.png",
  "/manifest.webmanifest",
  "/icons/",
];

export default function robots(): MetadataRoute.Robots {
  if (!siteIndexable) {
    return {
      rules: [
        { userAgent: "Googlebot", allow: "/" },
        { userAgent: "*", allow: ICON_PATHS, disallow: "/" },
      ],
    };
  }
  return { rules: { userAgent: "*", allow: "/" } };
}
