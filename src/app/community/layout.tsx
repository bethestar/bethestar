import type { Metadata } from "next";

/**
 * 커뮤니티 화면(목록·글·글쓰기) 전체는 검색엔진에 올리지 않는다 (2026-12-20 결정).
 * 로그아웃 상태에서도 글 제목·닉네임·하시는 일이 보이므로, 검색 노출을 켠 뒤에도 여기는 빠진다.
 * 다시 올리려면 이 robots 설정을 빼고 src/app/sitemap.ts 에 커뮤니티 주소를 넣는다.
 * (robots.txt 로 수집을 막지는 않는다. 수집을 막으면 검색엔진이 noindex 를 읽지 못한다.)
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function CommunityLayout({ children }: { children: React.ReactNode }) {
  return children;
}
