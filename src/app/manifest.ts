import type { MetadataRoute } from "next";

// 폰 홈 화면·삼성 브라우저 바로가기 아이콘. 아이콘은 로고의 "인" 말풍선을 흰색으로,
// 바탕은 대표색 brand-600(#e8590c)으로 만든 것(만든 과정: project-files semuin-icon/).
// display 는 "browser": 홈 화면에서 열어도 지금처럼 브라우저로 열린다(앱처럼 바뀌지 않게).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "세무인",
    short_name: "세무인",
    description: "세무 전문가를 위한 통합 플랫폼",
    start_url: "/",
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#e8590c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
